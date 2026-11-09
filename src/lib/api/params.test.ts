import { describe, expect, it } from "vitest";

import { parseRange, parseSince } from "./params";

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

function range(query: string, required: boolean) {
  return parseRange(new URLSearchParams(query), { required });
}

// SPEC-80, CA2: "inicio" e "fim" em AAAA-MM-DD, com fim a partir de inicio e até 366 dias.
describe("parseRange", () => {
  it("sem os dois, devolve null quando é opcional e recusa quando é obrigatório", () => {
    expect(range("", false)).toEqual({ ok: true, range: null });
    expect(range("desde=x", false)).toEqual({ ok: true, range: null });
    expect(range("", true)).toEqual({ ok: false });
  });

  it.each([
    ["inicio=2026-11-09&fim=2026-11-09"],
    ["inicio=2026-01-01&fim=2027-01-02"],
    ["inicio=2028-02-29&fim=2028-03-01"],
  ])("aceita %s", (query) => {
    const [from, to] = [...new URLSearchParams(query).values()];
    expect(range(query, true)).toEqual({ ok: true, range: { from, to } });
    expect(range(query, false)).toEqual({ ok: true, range: { from, to } });
  });

  it.each([
    ["inicio=2026-11-09"],
    ["fim=2026-11-09"],
    ["inicio=2026-01-01&fim=2027-01-03"],
    ["inicio=2026-11-10&fim=2026-11-09"],
    ["inicio=2026-02-30&fim=2026-03-01"],
    ["inicio=2026-11-9&fim=2026-11-30"],
    ["inicio=09/11/2026&fim=2026-11-30"],
    ["inicio=2026-11-09T10:00:00&fim=2026-11-30"],
    ["inicio=&fim="],
  ])("recusa %s", (query) => {
    expect(range(query, true)).toEqual({ ok: false });
    expect(range(query, false)).toEqual({ ok: false });
  });
});
