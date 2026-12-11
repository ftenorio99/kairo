import { authenticateApiRequest } from "@/lib/api/auth";
import { csvOk } from "@/lib/api/responses";
import { toTasksCsv } from "@/lib/tasks/csv";
import { listTasksForExport } from "@/lib/tasks/service";

// Exportação das tarefas em CSV (SPEC-185, ADR 0016): a exceção ao envelope JSON. Só GET; os
// outros métodos recebem o 405 do Next. Aceita os dois escopos, porque só lê. Os parâmetros
// desde, inicio e fim são ignorados: sai tudo o que está ativo. Token e limite vêm do
// authenticateApiRequest, que também grava o último uso.
export async function GET(request: Request): Promise<Response> {
  const auth = await authenticateApiRequest(request);
  if (!auth.ok) return auth.response;

  const rows = await listTasksForExport(auth.userId);
  return csvOk(toTasksCsv(rows), "tarefas.csv");
}
