import { NextResponse, type NextRequest } from "next/server";

import { getSession } from "@/lib/auth/session";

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
// Actions e route handlers ainda chamam requireSession() (ADR 0003).
export async function proxy(request: NextRequest) {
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
  // Fora: rotas do Better Auth, healthcheck do deploy, arquivos estáticos e os arquivos
  // públicos do PWA, que o Chrome busca sem sessão (manifesto, service worker e
  // ícones; ADR 0009).
  matcher: [
    "/((?!api/auth(?:/|$)|api/health(?:/|$)|_next/static|_next/image|favicon.ico|manifest\\.webmanifest$|sw\\.js$|icons/).*)",
  ],
};
