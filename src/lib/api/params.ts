import { z } from "zod";

// Parâmetro "desde" da API de leitura (SPEC-70, ADR 0016): instante ISO 8601 com fuso
// obrigatório (Z ou ±HH:MM). Sem fuso seria ambíguo entre o horário local e o UTC.
const sinceSchema = z.iso.datetime({ offset: true });

export type SinceResult = { ok: true; since: Date | null } | { ok: false };

export function parseSince(searchParams: URLSearchParams): SinceResult {
  const raw = searchParams.get("desde");
  if (raw === null) return { ok: true, since: null };
  const parsed = sinceSchema.safeParse(raw);
  if (!parsed.success) return { ok: false };
  const since = new Date(parsed.data);
  if (Number.isNaN(since.getTime())) return { ok: false };
  return { ok: true, since };
}

// Intervalo de datas da API de leitura (SPEC-80, ADR 0016): "inicio" e "fim" em AAAA-MM-DD,
// datas locais (America/Sao_Paulo), inclusivas, com fim a partir de inicio e no máximo
// 366 dias depois. O z.iso.date recusa datas que não existem, como 2026-02-30.
const dateSchema = z.iso.date();

export const MAX_RANGE_DAYS = 366;

export type DateRange = { from: string; to: string };

export type RangeResult = { ok: true; range: DateRange | null } | { ok: false };

function daysFrom(from: string, to: string) {
  return (
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
    86_400_000
  );
}

export function parseRange(
  searchParams: URLSearchParams,
  { required }: { required: boolean },
): RangeResult {
  const from = searchParams.get("inicio");
  const to = searchParams.get("fim");
  if (from === null && to === null) {
    return required ? { ok: false } : { ok: true, range: null };
  }
  if (!dateSchema.safeParse(from).success) return { ok: false };
  if (!dateSchema.safeParse(to).success) return { ok: false };
  const days = daysFrom(from!, to!);
  if (days < 0 || days > MAX_RANGE_DAYS) return { ok: false };
  return { ok: true, range: { from: from!, to: to! } };
}

// Parâmetro "vencimento" da conclusão pela API (SPEC-121, ADR 0020): opcional, em
// AAAA-MM-DD, com a mesma validação de data do intervalo. Vazio ou data inexistente recusa.
export type DueDateResult =
  { ok: true; dueDate: string | null } | { ok: false };

export function parseDueDate(searchParams: URLSearchParams): DueDateResult {
  const raw = searchParams.get("vencimento");
  if (raw === null) return { ok: true, dueDate: null };
  if (!dateSchema.safeParse(raw).success) return { ok: false };
  return { ok: true, dueDate: raw };
}
