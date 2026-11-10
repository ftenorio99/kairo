import { sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

// Busca por texto (F15, SPEC-72): sem diferença de maiúsculas nem de acentos, nos dois
// lados da comparação, sem a extensão unaccent (sem migração).

export const SEARCH_MAX = 200;

// As letras acentuadas do português (e o ñ e o ý), já em minúsculas, e as sem acento
// na mesma posição. O texto buscado passa pela mesma troca no JavaScript.
const ACCENTED = "áàâãäåéèêëíìîïóòôõöúùûüçñý";
const PLAIN = "aaaaaaeeeeiiiiooooouuuucny";

// Corta as pontas, passa para minúsculas, tira os acentos e limita a 200 caracteres.
// Texto vazio ou só com espaços devolve null: não há busca.
export function normalizeSearch(text: string): string | null {
  const trimmed = text
    .normalize("NFC")
    .trim()
    .slice(0, SEARCH_MAX)
    .toLowerCase();
  let normalized = "";
  for (const char of trimmed) {
    const index = ACCENTED.indexOf(char);
    normalized += index === -1 ? char : PLAIN[index];
  }
  return normalized.trim() === "" ? null : normalized;
}

// Padrão de LIKE para o texto já normalizado: %, _ e \ valem como os próprios caracteres.
export function searchPattern(normalized: string): string {
  return `%${normalized.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

// A coluna em minúsculas e sem acento, no SQL.
export function unaccentSql(column: AnyPgColumn): SQL {
  return sql`translate(lower(${column}), ${ACCENTED}, ${PLAIN})`;
}

// A coluna casa com o texto normalizado. O escape padrão do LIKE no Postgres é a barra.
export function matches(column: AnyPgColumn, normalized: string): SQL {
  return sql`${unaccentSql(column)} like ${searchPattern(normalized)}`;
}
