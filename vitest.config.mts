import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
    },
  },
  test: {
    projects: [
      {
        // Testes de componente e unitários, sem banco.
        extends: true,
        test: {
          name: "unit",
          environment: "jsdom",
          include: ["src/**/*.test.{ts,tsx}"],
          exclude: ["src/**/*.db.test.ts"],
          setupFiles: ["src/test/setup.ts"],
        },
      },
      {
        // Testes contra o Postgres real (kairo_test), com as migrações aplicadas antes.
        extends: true,
        test: {
          name: "db",
          environment: "node",
          include: ["src/**/*.db.test.ts"],
          globalSetup: ["src/test/db-global-setup.ts"],
          // Os arquivos dividem o mesmo banco e limpam as tabelas: um de cada vez.
          fileParallelism: false,
        },
      },
    ],
  },
});
