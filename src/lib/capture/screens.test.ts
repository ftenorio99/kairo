import { describe, expect, it } from "vitest";

import { showsQuickCapture } from "./screens";

describe("showsQuickCapture", () => {
  it.each(["/", "/semana"])("mostra a captura em %s", (pathname) => {
    expect(showsQuickCapture(pathname)).toBe(true);
  });

  it.each([
    "/mes",
    "/tarefas",
    "/eventos",
    "/eventos/abc",
    "/busca",
    "/ajustes",
    "/semana/x",
  ])("esconde a captura em %s", (pathname) => {
    expect(showsQuickCapture(pathname)).toBe(false);
  });
});
