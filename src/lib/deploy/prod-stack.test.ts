import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkProdStack,
  memLimitMib,
  parseAppConf,
  type ComposeConfig,
  type ProdStackInput,
} from "./prod-stack";

// Issue #207: regras da pilha de produção no padrão do stoa. O config abaixo segue a saída de
// `docker compose config --format json --profile deploy` do deploy/prod/compose.yaml; o CI roda
// o verificador sobre a saída real (make prod-stack-check).

const root = path.resolve(import.meta.dirname, "../../..");
const composeText = readFileSync(
  path.join(root, "deploy/prod/compose.yaml"),
  "utf8",
);
const appConf = readFileSync(path.join(root, "deploy/prod/app.conf"), "utf8");

const logging = {
  driver: "json-file",
  options: { "max-size": "10m", "max-file": "3" },
};
const security_opt = ["no-new-privileges:true"];
const appEnv = {
  DATABASE_URL: "postgres://kairo:x@db:5432/kairo",
  BETTER_AUTH_SECRET: "x",
  BETTER_AUTH_URL: "https://exemplo.invalid",
  AUTH_IP_HEADER: "x-real-ip",
  VAPID_PUBLIC_KEY: "",
  VAPID_PRIVATE_KEY: "",
  VAPID_SUBJECT: "",
  OPENROUTER_API_KEY: "",
  OPENROUTER_MODEL: "",
};
const appHealth = {
  test: [
    "CMD",
    "wget",
    "-q",
    "-O",
    "/dev/null",
    "http://127.0.0.1:3000/api/health",
  ],
};

function validConfig(): ComposeConfig {
  return {
    name: "kairo-prod",
    services: {
      app: {
        image: "kairo-prod:0123456789ab",
        container_name: "kairo-prod-app",
        mem_limit: "402653184",
        logging,
        security_opt,
        environment: { ...appEnv },
        networks: { internal: null, egress: null, proxy: null },
        healthcheck: appHealth,
      },
      db: {
        image: "postgres:19.0-alpine",
        container_name: "kairo-prod-db",
        mem_limit: "268435456",
        logging,
        security_opt,
        environment: {
          POSTGRES_USER: "kairo",
          POSTGRES_PASSWORD: "x",
          POSTGRES_DB: "kairo",
        },
        networks: { internal: null },
        volumes: [
          { type: "volume", source: "pgdata", target: "/var/lib/postgresql" },
        ],
        healthcheck: { test: ["CMD-SHELL", "pg_isready -h 127.0.0.1"] },
      },
      migrate: {
        image: "kairo-prod:0123456789ab",
        profiles: ["deploy"],
        mem_limit: "268435456",
        logging,
        security_opt,
        environment: { ...appEnv },
        networks: { internal: null },
        healthcheck: { disable: true },
      },
      "app-candidate": {
        image: "kairo-prod:0123456789ab",
        profiles: ["deploy"],
        mem_limit: "402653184",
        logging,
        security_opt,
        environment: {
          ...appEnv,
          REMINDER_SCHEDULER: "off",
          APP_CANDIDATE: "1",
        },
        networks: { internal: null },
        healthcheck: appHealth,
      },
    },
    networks: {
      internal: { name: "kairo-prod_internal", internal: true },
      egress: { name: "kairo-prod_egress" },
      proxy: { name: "npm_default", external: true },
    },
    volumes: { pgdata: { name: "kairo-prod-pgdata19" } },
  };
}

function check(change: (input: ProdStackInput) => void = () => {}): string[] {
  const input: ProdStackInput = { composeText, config: validConfig(), appConf };
  change(input);
  return checkProdStack(input);
}

function service(input: ProdStackInput, name: string) {
  return input.config.services![name];
}

describe("checkProdStack (#207)", () => {
  it("aceita a pilha de deploy/prod/ como está", () => {
    expect(check()).toEqual([]);
  });

  it("exige o name e a tag do app-deploy no compose.yaml", () => {
    expect(
      check((input) => {
        input.composeText = input.composeText
          .replace("${COMPOSE_PROJECT_NAME:?use o app-deploy}", "kairo-prod")
          .replace(
            "kairo-prod:${APP_TAG:?use o app-deploy}",
            "kairo-prod:latest",
          );
      }),
    ).toEqual([
      "o compose.yaml precisa de `name: ${COMPOSE_PROJECT_NAME:?use o app-deploy}`.",
      "as imagens kairo-prod precisam da tag `${APP_TAG:?use o app-deploy}`.",
    ]);
  });

  it("recusa o volume antigo no compose.yaml", () => {
    expect(
      check((input) => {
        input.composeText += "\n# kairo-prod-pgdata\n";
      }),
    ).toContain(
      "o compose.yaml não pode citar o volume antigo kairo-prod-pgdata.",
    );
  });

  it.each(["postgres:latest", "postgres", "postgres:19-alpine"])(
    "recusa imagem de terceiros sem versão exata: %s",
    (image) => {
      expect(
        check((input) => {
          service(input, "db").image = image;
        }),
      ).toContain(
        `a imagem ${image} do serviço db precisa de versão exata (ex.: 19.0-alpine).`,
      );
    },
  );

  it("recusa ports em qualquer serviço", () => {
    expect(
      check((input) => {
        service(input, "app").ports = [{ target: 3000, published: "3000" }];
      }),
    ).toEqual(["o serviço app não pode publicar porta no host."]);
  });

  it("exige mem_limit em todo serviço", () => {
    expect(
      check((input) => {
        delete service(input, "migrate").mem_limit;
      }),
    ).toContain("o serviço migrate precisa de mem_limit.");
  });

  it("exige log limitado em todo serviço", () => {
    expect(
      check((input) => {
        service(input, "db").logging = { driver: "json-file", options: {} };
      }),
    ).toEqual([
      "o serviço db precisa de log json-file com max-size e max-file.",
    ]);
  });

  it("recusa o banco numa rede além da interna", () => {
    expect(
      check((input) => {
        service(input, "db").networks = { internal: null, egress: null };
      }),
    ).toEqual(["o serviço db precisa ficar só na rede internal."]);
  });

  it("exige internal: true na rede interna", () => {
    expect(
      check((input) => {
        input.config.networks!.internal = { name: "kairo-prod_internal" };
      }),
    ).toEqual(["a rede internal precisa de `internal: true`."]);
  });

  it("deixa só o app na rede do proxy", () => {
    expect(
      check((input) => {
        service(input, "db").networks = { internal: null, proxy: null };
      }),
    ).toContain("só o app pode estar na rede npm_default; db está.");
  });

  it("recusa o candidato fora da rede interna", () => {
    expect(
      check((input) => {
        service(input, "app-candidate").networks = {
          internal: null,
          egress: null,
        };
      }),
    ).toEqual(["o serviço app-candidate precisa ficar só na rede internal."]);
  });

  it("exige REMINDER_SCHEDULER=off e APP_CANDIDATE=1 no candidato", () => {
    expect(
      check((input) => {
        const env = service(input, "app-candidate").environment!;
        delete env.REMINDER_SCHEDULER;
        delete env.APP_CANDIDATE;
      }),
    ).toEqual([
      "o app-candidate precisa de REMINDER_SCHEDULER=off.",
      "o app-candidate precisa de APP_CANDIDATE=1.",
    ]);
  });

  it("exige o migrador e o candidato no perfil deploy, e o app fora de perfil", () => {
    expect(
      check((input) => {
        service(input, "migrate").profiles = ["tools"];
        service(input, "app").profiles = ["deploy"];
      }),
    ).toEqual([
      "o serviço app não pode estar em perfil.",
      "o serviço migrate precisa estar no perfil deploy.",
    ]);
  });

  it("exige os healthchecks do app, do candidato e do banco", () => {
    expect(
      check((input) => {
        service(input, "app").healthcheck = { disable: true };
        delete service(input, "db").healthcheck;
      }),
    ).toEqual([
      "o serviço app precisa de healthcheck em http://127.0.0.1:3000/api/health.",
      "o serviço db precisa de healthcheck com pg_isready.",
    ]);
  });

  it("exige os nomes fixos, o banco kairo e o volume novo", () => {
    expect(
      check((input) => {
        service(input, "app").container_name = "outro";
        service(input, "db").environment!.POSTGRES_DB = "outro";
        input.config.volumes!.pgdata = { name: "kairo-prod-pgdata" };
      }),
    ).toEqual([
      "o app precisa de container_name kairo-prod-app.",
      "o banco precisa de usuário e banco kairo.",
      "o banco precisa do volume kairo-prod-pgdata19 em /var/lib/postgresql.",
    ]);
  });

  it("exige as variáveis do app, com as opcionais vazias", () => {
    expect(
      check((input) => {
        const env = service(input, "app").environment!;
        delete env.BETTER_AUTH_URL;
        env.OPENROUTER_MODEL = "algum/modelo";
      }),
    ).toEqual([
      "falta BETTER_AUTH_URL no ambiente do app.",
      "OPENROUTER_MODEL precisa ser vazia por padrão no ambiente do app.",
    ]);
  });

  it.each([
    "IMAGES",
    "DB_SERVICE",
    "MIGRATE_SERVICE",
    "SERVICES",
    "CANDIDATES",
    "MIN_DEPLOY_MIB",
    "HEALTH_TIMEOUT",
  ])("recusa o app.conf sem %s", (key) => {
    const errors = check((input) => {
      input.appConf = input.appConf
        .split("\n")
        .filter((line) => !line.startsWith(`${key}=`))
        .join("\n");
    });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(key);
  });

  it("recusa MIN_DEPLOY_MIB menor que candidato + migrador", () => {
    expect(
      check((input) => {
        input.appConf = input.appConf.replace(
          /^MIN_DEPLOY_MIB=.*$/m,
          "MIN_DEPLOY_MIB=600",
        );
      }),
    ).toEqual([
      "o MIN_DEPLOY_MIB (600) é menor que os limites do candidato e do migrador (640).",
    ]);
  });
});

describe("memLimitMib e parseAppConf", () => {
  it("lê bytes e a forma curta do Compose", () => {
    expect(memLimitMib("402653184")).toBe(384);
    expect(memLimitMib("256m")).toBe(256);
    expect(memLimitMib("1g")).toBe(1024);
    expect(memLimitMib(undefined)).toBeNull();
  });

  it("lê o app.conf linha a linha, sem comentários", () => {
    expect(
      parseAppConf("# x\nIMAGES=kairo-prod\n\nHEALTH_TIMEOUT=60\n"),
    ).toEqual({ IMAGES: "kairo-prod", HEALTH_TIMEOUT: "60" });
  });
});
