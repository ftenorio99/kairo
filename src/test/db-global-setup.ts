import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

export const migrationsFolder = "./drizzle";

// Roda uma vez antes do projeto `db`: aplica as migrações no banco de teste e faz o
// app (getDb) apontar para ele, para os testes nunca tocarem no banco de desenvolvimento.
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    const message =
      "TEST_DATABASE_URL não definida: copie .env.example para .env";
    // O Vitest 5 pode falhar ao formatar erros do globalSetup e esconder a mensagem.
    console.error(message);
    throw new Error(message);
  }

  const client = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(client), { migrationsFolder });
  } finally {
    await client.end();
  }

  process.env.DATABASE_URL = url;
}
