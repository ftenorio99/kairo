import { unstable_rethrow } from "next/navigation";

import { getOpenCountsByList } from "@/app/actions/tasks";

// Pendentes por lista para o filtro de /tarefas (#147, CA8). Uma falha na leitura não
// derruba a página: o filtro aparece sem números. Os erros internos do Next (redirect,
// interrupções da pré-renderização) seguem adiante.
export async function loadListCounts(): Promise<Record<string, number>> {
  try {
    return await getOpenCountsByList();
  } catch (error) {
    unstable_rethrow(error);
    return {};
  }
}
