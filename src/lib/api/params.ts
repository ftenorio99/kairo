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
