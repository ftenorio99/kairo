import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import * as schema from "./schema";

// Esconde os valores das queries que falharam na impressão de erros (#60).
import "./redact-query-error";

export type Database = PostgresJsDatabase<typeof schema> & { $client: Sql };

// Em desenvolvimento o hot reload reavalia o módulo; guardar a instância em globalThis
// evita abrir um pool de conexões novo a cada edição.
const globalForDb = globalThis as unknown as { kairoDb?: Database };

let db: Database | undefined;

export function createDb(url: string): Database {
  const client = postgres(url, { connect_timeout: 5, onnotice: () => {} });
  return drizzle(client, { schema });
}

// A conexão só é criada na primeira chamada, nunca na importação: assim o `next build`
// e os testes que não usam banco funcionam sem DATABASE_URL.
export function getDb(): Database {
  if (db) return db;
  if (globalForDb.kairoDb) {
    db = globalForDb.kairoDb;
    return db;
  }

  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL não definida: copie .env.example para .env");
  }

  db = createDb(url);
  if (process.env.NODE_ENV !== "production") globalForDb.kairoDb = db;
  return db;
}
