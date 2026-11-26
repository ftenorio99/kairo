import { defineConfig, devices } from "@playwright/test";
import webPush from "web-push";

import { AUTH_FILE } from "./e2e/test-user";

// Porta própria, para não conflitar com o `make dev` na 3000 (ADR 0005).
const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;
// OpenRouter simulado (SPEC-74): o e2e nunca chama a API real.
const OPENROUTER_MOCK_PORT = 3101;

const e2eDatabaseUrl = process.env.E2E_DATABASE_URL;
if (!e2eDatabaseUrl) {
  throw new Error(
    "E2E_DATABASE_URL não definida: copie .env.example para .env",
  );
}

// Par VAPID novo a cada execução, para a tela de ajustes ter as notificações configuradas
// sem nenhuma chave no repositório nem no CI (SPEC-25). O push real não é testado aqui.
const vapid = webPush.generateVAPIDKeys();

export default defineConfig({
  testDir: "e2e",
  testIgnore: "**/telas/**",
  // Todos os testes dividem o mesmo banco e o mesmo usuário: um de cada vez.
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  forbidOnly: !!process.env.CI,
  reporter: [["html", { open: "never" }], ["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    // Cria e migra o banco kairo_e2e e cria o usuário de teste (e2e/db.setup.ts).
    { name: "setup", testMatch: /db\.setup\.ts/ },
    // Faz login uma vez e salva a sessão, para os testes já começarem logados
    // sem esbarrar no limite de logins por minuto (e2e/auth.setup.ts).
    { name: "auth", testMatch: /auth\.setup\.ts/, dependencies: ["setup"] },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], storageState: AUTH_FILE },
      dependencies: ["auth"],
    },
  ],
  // Build de produção, como recomenda a doc do Next. Nunca reaproveita um servidor
  // já de pé: ele poderia estar ligado ao banco de desenvolvimento.
  webServer: [
    {
      command: "pnpm exec tsx e2e/mocks/openrouter-server.ts",
      port: OPENROUTER_MOCK_PORT,
      reuseExistingServer: false,
      env: { OPENROUTER_MOCK_PORT: String(OPENROUTER_MOCK_PORT) },
    },
    {
      command: `pnpm build && pnpm start --port ${PORT}`,
      // Espera a porta, não uma rota: o banco kairo_e2e só é criado pelo projeto
      // `setup`, que roda depois de o servidor subir.
      port: PORT,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        DATABASE_URL: e2eDatabaseUrl,
        BETTER_AUTH_URL: baseURL,
        VAPID_PUBLIC_KEY: vapid.publicKey,
        VAPID_PRIVATE_KEY: vapid.privateKey,
        VAPID_SUBJECT: "mailto:e2e@kairo.invalid",
        // O agendador mandaria push para as inscrições simuladas do e2e (SPEC-26).
        REMINDER_SCHEDULER: "off",
        // A chave do simulado, que não vale no OpenRouter real (e2e/mocks/openrouter-server.ts).
        OPENROUTER_API_KEY: "e2e",
        OPENROUTER_BASE_URL: `http://localhost:${OPENROUTER_MOCK_PORT}/api/v1`,
      },
    },
  ],
});
