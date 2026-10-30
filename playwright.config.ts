import { defineConfig, devices } from "@playwright/test";

// Porta própria, para não conflitar com o `make dev` na 3000 (ADR 0005).
const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

const e2eDatabaseUrl = process.env.E2E_DATABASE_URL;
if (!e2eDatabaseUrl) {
  throw new Error(
    "E2E_DATABASE_URL não definida: copie .env.example para .env",
  );
}

export default defineConfig({
  testDir: "e2e",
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
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["setup"],
    },
  ],
  // Build de produção, como recomenda a doc do Next. Nunca reaproveita um servidor
  // já de pé: ele poderia estar ligado ao banco de desenvolvimento.
  webServer: {
    command: `pnpm build && pnpm start --port ${PORT}`,
    // Espera a porta, não uma rota: o banco kairo_e2e só é criado pelo projeto
    // `setup`, que roda depois de o servidor subir.
    port: PORT,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      DATABASE_URL: e2eDatabaseUrl,
      BETTER_AUTH_URL: baseURL,
    },
  },
});
