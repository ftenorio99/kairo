"use server";

import { refresh } from "next/cache";
import type { z } from "zod";

import {
  API_TOKEN_NOT_FOUND,
  apiTokenId,
  createApiTokenInput,
} from "@/lib/api-tokens/schema";
import * as service from "@/lib/api-tokens/service";
import type { ApiToken, CreatedApiToken } from "@/lib/api-tokens/types";
import { requireSession } from "@/lib/auth/session";
import { fieldErrors } from "@/lib/tasks/schema";
import type { ActionResult } from "@/lib/tasks/types";

// Server Actions dos tokens de API (SPEC-69), no padrão do ADR 0004: sessão antes de tudo
// (ADR 0003), validação com zod e refresh() só nas mutações bem-sucedidas. Só a criação
// devolve o token inteiro, uma única vez.

const NOT_FOUND: ActionResult<never> = {
  ok: false,
  errors: { id: [API_TOKEN_NOT_FOUND] },
};

export async function getApiTokens(): Promise<ActionResult<ApiToken[]>> {
  const session = await requireSession();
  return { ok: true, data: await service.listApiTokens(session.user.id) };
}

export async function createApiToken(
  input: z.input<typeof createApiTokenInput>,
): Promise<ActionResult<CreatedApiToken>> {
  const session = await requireSession();
  const parsed = createApiTokenInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  const created = await service.createApiToken(session.user.id, parsed.data);
  refresh();
  return { ok: true, data: created };
}

export async function revokeApiToken(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const session = await requireSession();
  const parsed = apiTokenId.safeParse(id);
  if (!parsed.success) return NOT_FOUND;

  const revoked = await service.revokeApiToken(session.user.id, parsed.data);
  if (!revoked) return NOT_FOUND;
  refresh();
  return { ok: true, data: { id: parsed.data } };
}
