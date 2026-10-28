import { sql } from "drizzle-orm";
import { getDb, type Database } from "./index";

// Nunca lança: qualquer falha (variável faltando, banco fora do ar) vira `false`
// e o detalhe vai só para o log do servidor.
export async function checkDatabase(db?: Database): Promise<boolean> {
  try {
    await (db ?? getDb()).execute(sql`select 1`);
    return true;
  } catch (error) {
    console.error("Falha ao consultar o banco:", error);
    return false;
  }
}
