import { describe, expect, it } from "vitest";

import { parseSince } from "./params";

function parse(query: string) {
  return parseSince(new URLSearchParams(query));
}

// SPEC-70, CA6: "desde" precisa ser um instante ISO 8601 com fuso.
describe("parseSince", () => {
  it("devolve since nulo sem o parâmetro e ignora os desconhecidos", () => {
    expect(parse("")).toEqual({ ok: true, since: null });
    expect(parse("lista=abc")).toEqual({ ok: true, since: null });
  });

  it.each([
    ["2026-11-08T13:00:00Z", "2026-11-08T13:00:00.000Z"],
    ["2026-11-08T13:00:00.123Z", "2026-11-08T13:00:00.123Z"],
    ["2026-11-08T10:00:00-03:00", "2026-11-08T13:00:00.000Z"],
    ["2026-11-08T10:00:00.5-03:00", "2026-11-08T13:00:00.500Z"],
  ])("aceita %s", (value, expected) => {
    const result = parse(`desde=${encodeURIComponent(value)}`);
    expect(result.ok).toBe(true);
    expect(result.ok && result.since?.toISOString()).toBe(expected);
  });

  it.each([
    ["2026-11-08T10:00:00"],
    ["2026-11-08"],
    [""],
    ["ontem"],
    ["2026-13-40T10:00:00Z"],
    ["1731070800000"],
  ])("recusa %j", (value) => {
    expect(parse(`desde=${encodeURIComponent(value)}`)).toEqual({ ok: false });
  });
});
