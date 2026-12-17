import { NextResponse, type NextRequest } from "next/server";

import { getSession } from "@/lib/auth/session";
import { logRequestError } from "@/lib/log/log-request-error";

type Decision =
  | { action: "next" }
  | { action: "redirect"; to: string }
  | { action: "unauthorized" };

export function decide(pathname: string, hasSession: boolean): Decision {
  if (pathname === "/login") {
    return hasSession ? { action: "redirect", to: "/" } : { action: "next" };
  }
  if (hasSession) return { action: "next" };
  if (pathname.startsWith("/api/")) return { action: "unauthorized" };
  return { action: "redirect", to: "/login" };
}

// Confere a sessão no banco em toda requisição coberta pelo matcher. Server
// Actions e route handlers ainda chamam requireSession() (ADR 0003). A API de
// leitura (/api/v1/*) fica fora: cada rota dela exige o token de API (ADR 0016).
//
// Um erro aqui (como o banco fora do ar no getSession) é gravado como
// `request.error` e relançado, para o Next responder como sempre. Com o proxy em
// Node, o Next 16.4 não repassa esse erro ao onRequestError (#59, ADR 0008).
export async function proxy(request: NextRequest) {
  try {
    return await handle(request);
  } catch (error) {
    logRequestError(
      error,
      { method: request.method, path: request.nextUrl.pathname },
      { routePath: "/proxy", routeType: "proxy" },
    );
    throw error;
  }
}

async function handle(request: NextRequest) {
  const session = await getSession(request.headers);
  const decision = decide(request.nextUrl.pathname, session !== null);

  switch (decision.action) {
    case "redirect":
      return NextResponse.redirect(new URL(decision.to, request.url));
    case "unauthorized":
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    default:
      return NextResponse.next();
  }
}

export const config = {
  // Fora: rotas do Better Auth, healthcheck do deploy, a API de leitura, que se
  // autentica por token em cada rota (apiRoute, ADR 0016), arquivos estáticos e os
  // arquivos públicos do PWA, que o Chrome busca sem sessão (manifesto, service worker
  // e ícones; ADR 0009).
  matcher: [
    "/((?!api/auth(?:/|$)|api/health(?:/|$)|api/v1(?:/|$)|_next/static|_next/image|favicon.ico|apple-icon\\.png$|manifest\\.webmanifest$|sw\\.js$|icons/|brand/).*)",
  ],
};
