import { headers } from "next/headers";

import { getAuth } from "./index";

export async function getSession(requestHeaders: Headers) {
  return getAuth().api.getSession({ headers: requestHeaders });
}

// Obrigatório no início de toda Server Action e todo route handler protegido:
// o proxy cobre as páginas, mas não é a única barreira (docs/adr/0003-autenticacao.md).
export async function requireSession() {
  const session = await getSession(await headers());
  if (!session) throw new Error("Não autenticado");
  return session;
}
