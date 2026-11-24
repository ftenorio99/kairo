import { authenticateApiRequest } from "@/lib/api/auth";
import { databaseNow } from "@/lib/api/handler";
import { parseDueDate } from "@/lib/api/params";
import {
  apiItemOk,
  forbidden,
  invalidDueDate,
  notFound,
} from "@/lib/api/responses";
import { completeTaskForApi } from "@/lib/tasks/service";

// Tipo local: RouteContext depende da geração de tipos do Next, que o make lint não roda.
type Context = { params: Promise<{ id: string }> };

// Conclusão de tarefa pela API (F20, SPEC-121, ADR 0020): a única escrita da v1. Só POST;
// os outros métodos recebem o 405 do Next. O corpo é ignorado. Ordem: token e limite (no
// authenticateApiRequest, que também grava o último uso), escopo, vencimento, syncedAt e
// conclusão. O syncedAt é lido antes da conclusão, como na leitura (ADR 0016).
export async function POST(request: Request, ctx: Context): Promise<Response> {
  const auth = await authenticateApiRequest(request);
  if (!auth.ok) return auth.response;
  if (auth.scope !== "read_complete") return forbidden();

  const params = parseDueDate(new URL(request.url).searchParams);
  if (!params.ok) return invalidDueDate();

  const { id } = await ctx.params;
  const syncedAt = await databaseNow();
  const result = await completeTaskForApi(auth.userId, id, params.dueDate);
  if (!result) return notFound();
  return apiItemOk({ data: result.data, next: result.next, syncedAt });
}
