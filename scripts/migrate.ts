// Aplica as migrações de drizzle/ no banco de DATABASE_URL (ADR 0002).
// Na imagem Docker, roda empacotado como tools/migrate.mjs, antes de o app subir (ADR 0007).
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não definida.");

  const migrationsFolder = process.env.MIGRATIONS_FOLDER ?? "./drizzle";
  const client = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(client), { migrationsFolder });
    console.log("Migrações aplicadas.");
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error("Falha nas migrações:", error);
  process.exit(1);
});
