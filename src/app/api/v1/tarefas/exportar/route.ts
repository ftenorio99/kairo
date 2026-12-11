import { authenticateApiRequest } from "@/lib/api/auth";
import { tasksToCsv } from "@/lib/tasks/csv";
import { listTasksForCsv } from "@/lib/tasks/service";

// Exportação das tarefas em CSV pela API (ADR 0016). Só GET. Não usa o apiRoute porque a
// resposta é um arquivo, e não o envelope { data, syncedAt }; a autenticação por token (e o
// limite de requisições) é a mesma das outras rotas v1. Os dois escopos de token leem.
export async function GET(request: Request): Promise<Response> {
  const auth = await authenticateApiRequest(request);
  if (!auth.ok) return auth.response;

  const csv = tasksToCsv(await listTasksForCsv(auth.userId));
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="tarefas.csv"',
      "Cache-Control": "no-store",
    },
  });
}
