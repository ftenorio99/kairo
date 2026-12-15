// Regras da pilha de produção no padrão do stoa (ADR 0021, issue #207). Confere a saída de
// `docker compose config --format json` de deploy/prod/compose.yaml, o texto do próprio arquivo
// (para o que o Compose já resolveu, como o `name` e a tag) e o deploy/prod/app.conf.
// Devolve uma mensagem por regra quebrada; lista vazia quer dizer pilha de acordo.

type ComposeService = {
  image?: string;
  profiles?: string[];
  container_name?: string;
  ports?: unknown[];
  mem_limit?: string | number;
  logging?: { driver?: string; options?: Record<string, string> };
  networks?: Record<string, unknown> | string[];
  environment?: Record<string, string | null>;
  healthcheck?: { test?: string[] | string; disable?: boolean };
  security_opt?: string[];
  volumes?: { type?: string; source?: string; target?: string }[];
};

export type ComposeConfig = {
  name?: string;
  services?: Record<string, ComposeService>;
  networks?: Record<
    string,
    { name?: string; internal?: boolean; external?: boolean } | null
  >;
  volumes?: Record<string, { name?: string } | null>;
};

export type ProdStackInput = {
  composeText: string;
  config: ComposeConfig;
  appConf: string;
};

export const OWN_IMAGE = "kairo-prod";
export const DB_VOLUME = "kairo-prod-pgdata19";
const OLD_DB_VOLUME = /kairo-prod-pgdata(?!19)/;
const PROXY_NETWORK = "npm_default";
const HEALTH_URL = "http://127.0.0.1:3000/api/health";
const APP_ENV_REQUIRED = [
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "AUTH_IP_HEADER",
];
const APP_ENV_OPTIONAL = [
  "VAPID_PUBLIC_KEY",
  "VAPID_PRIVATE_KEY",
  "VAPID_SUBJECT",
  "OPENROUTER_API_KEY",
  "OPENROUTER_MODEL",
];
const APP_CONF_EXPECTED: Record<string, string> = {
  IMAGES: OWN_IMAGE,
  DB_SERVICE: "db",
  MIGRATE_SERVICE: "migrate",
  SERVICES: "app",
  CANDIDATES: "app-candidate",
};

function networkNames(service: ComposeService): string[] {
  const { networks } = service;
  if (!networks) return [];
  return Array.isArray(networks) ? networks : Object.keys(networks);
}

function sameSet(actual: string[], expected: string[]): boolean {
  return (
    actual.length === expected.length &&
    expected.every((item) => actual.includes(item))
  );
}

// Aceita bytes ("402653184") ou a forma curta do Compose ("384m"). Devolve MiB, ou null.
export function memLimitMib(value: string | number | undefined): number | null {
  if (value === undefined || value === "") return null;
  const match = /^(\d+)([bkmg]?)$/i.exec(String(value).trim());
  if (!match) return null;
  const amount = Number(match[1]);
  const factor = { "": 1, b: 1, k: 1024, m: 1024 ** 2, g: 1024 ** 3 }[
    match[2].toLowerCase() as "" | "b" | "k" | "m" | "g"
  ];
  return (amount * factor) / 1024 ** 2;
}

// Mesmo formato que o app-deploy lê: KEY=valor por linha, comentários com #.
export function parseAppConf(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const index = line.indexOf("=");
    if (index <= 0) continue;
    result[line.slice(0, index)] = line.slice(index + 1);
  }
  return result;
}

function isOwnImage(image: string): boolean {
  return image.startsWith(`${OWN_IMAGE}:`);
}

// Versão exata: um digest, ou uma tag que começa com pelo menos maior.menor (ex.: 19.0-alpine).
function hasExactVersion(image: string): boolean {
  if (image.includes("@sha256:")) return true;
  const slash = image.lastIndexOf("/");
  const colon = image.lastIndexOf(":");
  if (colon <= slash) return false;
  return /^\d+\.\d+/.test(image.slice(colon + 1));
}

function healthTest(service: ComposeService): string {
  const test = service.healthcheck?.test;
  return Array.isArray(test) ? test.join(" ") : (test ?? "");
}

export function checkProdStack({
  composeText,
  config,
  appConf,
}: ProdStackInput): string[] {
  const errors: string[] = [];
  const services = config.services ?? {};
  const networks = config.networks ?? {};

  // Nome do projeto e tag das imagens próprias vêm do app-deploy.
  if (!/^name: \$\{COMPOSE_PROJECT_NAME:\?[^}]*\}\s*$/m.test(composeText)) {
    errors.push(
      "o compose.yaml precisa de `name: ${COMPOSE_PROJECT_NAME:?use o app-deploy}`.",
    );
  }
  const ownImageRefs = composeText.match(/image: kairo-prod:\S+/g) ?? [];
  if (
    ownImageRefs.length === 0 ||
    ownImageRefs.some((ref) => !ref.startsWith("image: kairo-prod:${APP_TAG:?"))
  ) {
    errors.push(
      "as imagens kairo-prod precisam da tag `${APP_TAG:?use o app-deploy}`.",
    );
  }
  if (OLD_DB_VOLUME.test(composeText)) {
    errors.push(
      "o compose.yaml não pode citar o volume antigo kairo-prod-pgdata.",
    );
  }

  // Serviços e perfis.
  for (const name of ["app", "db"]) {
    const service = services[name];
    if (!service) errors.push(`falta o serviço ${name}.`);
    else if (service.profiles?.length)
      errors.push(`o serviço ${name} não pode estar em perfil.`);
  }
  for (const name of ["migrate", "app-candidate"]) {
    const service = services[name];
    if (!service)
      errors.push(`falta o serviço ${name} (rode com --profile deploy).`);
    else if (!service.profiles?.includes("deploy"))
      errors.push(`o serviço ${name} precisa estar no perfil deploy.`);
  }
  for (const name of ["app", "migrate", "app-candidate"]) {
    const image = services[name]?.image;
    if (services[name] && !(image && isOwnImage(image)))
      errors.push(`o serviço ${name} precisa usar a imagem ${OWN_IMAGE}.`);
  }

  // Regras de todo serviço.
  for (const [name, service] of Object.entries(services)) {
    const image = service.image ?? "";
    if (!image) errors.push(`o serviço ${name} não tem imagem.`);
    else if (!isOwnImage(image) && !hasExactVersion(image))
      errors.push(
        `a imagem ${image} do serviço ${name} precisa de versão exata (ex.: 19.0-alpine).`,
      );
    if (service.ports?.length)
      errors.push(`o serviço ${name} não pode publicar porta no host.`);
    if (memLimitMib(service.mem_limit) === null)
      errors.push(`o serviço ${name} precisa de mem_limit.`);
    const log = service.logging;
    if (
      log?.driver !== "json-file" ||
      !log.options?.["max-size"] ||
      !log.options?.["max-file"]
    )
      errors.push(
        `o serviço ${name} precisa de log json-file com max-size e max-file.`,
      );
    if (!service.security_opt?.includes("no-new-privileges:true"))
      errors.push(`o serviço ${name} precisa de no-new-privileges:true.`);
  }

  // Redes.
  const internal = networks.internal;
  if (!internal?.internal)
    errors.push("a rede internal precisa de `internal: true`.");
  const proxyKeys = Object.entries(networks)
    .filter(([, network]) => network?.name === PROXY_NETWORK)
    .map(([key]) => key);
  if (proxyKeys.length !== 1 || !networks[proxyKeys[0]]?.external)
    errors.push(`a rede ${PROXY_NETWORK} precisa ser declarada como externa.`);
  for (const [name, service] of Object.entries(services)) {
    const onProxy = networkNames(service).some((key) =>
      proxyKeys.includes(key),
    );
    if (name === "app" && !onProxy)
      errors.push(`o app precisa estar na rede ${PROXY_NETWORK}.`);
    if (name !== "app" && onProxy)
      errors.push(
        `só o app pode estar na rede ${PROXY_NETWORK}; ${name} está.`,
      );
  }
  for (const name of ["db", "migrate", "app-candidate"]) {
    const service = services[name];
    if (service && !sameSet(networkNames(service), ["internal"]))
      errors.push(`o serviço ${name} precisa ficar só na rede internal.`);
  }

  // Candidato: sem agendador nem envios.
  const candidate = services["app-candidate"];
  if (candidate) {
    if (candidate.environment?.REMINDER_SCHEDULER !== "off")
      errors.push("o app-candidate precisa de REMINDER_SCHEDULER=off.");
    if (candidate.environment?.APP_CANDIDATE !== "1")
      errors.push("o app-candidate precisa de APP_CANDIDATE=1.");
  }

  // Healthchecks.
  for (const name of ["app", "app-candidate"]) {
    const service = services[name];
    if (
      service &&
      (service.healthcheck?.disable ||
        !healthTest(service).includes(HEALTH_URL))
    )
      errors.push(`o serviço ${name} precisa de healthcheck em ${HEALTH_URL}.`);
  }
  const db = services.db;
  if (db && (db.healthcheck?.disable || !healthTest(db).includes("pg_isready")))
    errors.push("o serviço db precisa de healthcheck com pg_isready.");

  // Nomes fixos, banco e volume.
  if (services.app && services.app.container_name !== "kairo-prod-app")
    errors.push("o app precisa de container_name kairo-prod-app.");
  if (db && db.container_name !== "kairo-prod-db")
    errors.push("o db precisa de container_name kairo-prod-db.");
  for (const name of ["migrate", "app-candidate"]) {
    if (services[name]?.container_name)
      errors.push(`o serviço ${name} não pode ter container_name fixo.`);
  }
  if (db) {
    if (
      db.environment?.POSTGRES_USER !== "kairo" ||
      db.environment?.POSTGRES_DB !== "kairo"
    )
      errors.push("o banco precisa de usuário e banco kairo.");
    const mount = db.volumes?.find(
      (volume) => volume.target === "/var/lib/postgresql",
    );
    const volumeName = mount?.source
      ? config.volumes?.[mount.source]?.name
      : undefined;
    if (mount?.type !== "volume" || volumeName !== DB_VOLUME)
      errors.push(
        `o banco precisa do volume ${DB_VOLUME} em /var/lib/postgresql.`,
      );
  }

  // Ambiente do app.
  const appEnv = services.app?.environment ?? {};
  if (services.app) {
    for (const key of APP_ENV_REQUIRED) {
      if (!appEnv[key]) errors.push(`falta ${key} no ambiente do app.`);
    }
    if (appEnv.AUTH_IP_HEADER && appEnv.AUTH_IP_HEADER !== "x-real-ip")
      errors.push("o AUTH_IP_HEADER do app precisa ser x-real-ip.");
    for (const key of APP_ENV_OPTIONAL) {
      if (!(key in appEnv)) errors.push(`falta ${key} no ambiente do app.`);
      else if (appEnv[key])
        errors.push(`${key} precisa ser vazia por padrão no ambiente do app.`);
    }
  }

  // app.conf.
  const conf = parseAppConf(appConf);
  for (const [key, value] of Object.entries(APP_CONF_EXPECTED)) {
    if (conf[key] !== value)
      errors.push(`o app.conf precisa de ${key}=${value}.`);
  }
  const minDeploy = conf.MIN_DEPLOY_MIB;
  if (!/^\d+$/.test(minDeploy ?? "")) {
    errors.push("o app.conf precisa de MIN_DEPLOY_MIB numérico.");
  } else {
    const needed = ["app-candidate", "migrate"].reduce(
      (sum, name) => sum + (memLimitMib(services[name]?.mem_limit) ?? 0),
      0,
    );
    if (Number(minDeploy) < needed)
      errors.push(
        `o MIN_DEPLOY_MIB (${minDeploy}) é menor que os limites do candidato e do migrador (${needed}).`,
      );
  }
  if (!/^\d+$/.test(conf.HEALTH_TIMEOUT ?? ""))
    errors.push("o app.conf precisa de HEALTH_TIMEOUT numérico.");

  return errors;
}
