import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  generateApiToken,
  hashApiToken,
  isApiTokenFormat,
  tokenPrefix,
} from "./token";

// SPEC-69, CA1 e CA2: formato, prefixo e hash do token.
describe("token de API", () => {
  it("tem o formato kairo_ seguido de 43 caracteres base64url", () => {
    expect(generateApiToken()).toMatch(/^kairo_[A-Za-z0-9_-]{43}$/);
  });

  it("é diferente a cada geração", () => {
    const tokens = new Set(Array.from({ length: 100 }, generateApiToken));
    expect(tokens.size).toBe(100);
  });

  it("tem prefixo de 11 caracteres: kairo_ e mais 5", () => {
    const token = generateApiToken();
    expect(tokenPrefix(token)).toHaveLength(11);
    expect(token.startsWith(tokenPrefix(token))).toBe(true);
    expect(tokenPrefix(token).startsWith("kairo_")).toBe(true);
  });

  it("tem hash SHA-256 em hex, determinístico e diferente para tokens diferentes", () => {
    const token = generateApiToken();
    const hash = hashApiToken(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(createHash("sha256").update(token).digest("hex"));
    expect(hashApiToken(token)).toBe(hash);
    expect(hashApiToken(generateApiToken())).not.toBe(hash);
  });
});

// SPEC-70: o formato é conferido antes de ir ao banco.
describe("isApiTokenFormat", () => {
  it("aceita um token gerado", () => {
    expect(isApiTokenFormat(generateApiToken())).toBe(true);
  });

  it.each([
    [""],
    ["kairo_"],
    ["kairo_curto"],
    [`kairo_${"a".repeat(44)}`],
    [`outro_${"a".repeat(43)}`],
    [`kairo_${"a".repeat(42)}=`],
    [` kairo_${"a".repeat(43)}`],
  ])("recusa %j", (token) => {
    expect(isApiTokenFormat(token)).toBe(false);
  });
});
