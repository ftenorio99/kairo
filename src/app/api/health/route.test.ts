// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { checkDatabase } from "@/db/health";

import { GET } from "./route";

vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));
vi.mock("@/db/health", () => ({ checkDatabase: vi.fn() }));

describe("GET /api/health", () => {
  beforeEach(() => {
    vi.mocked(checkDatabase).mockReset();
  });

  it("responde 200 quando o banco está de pé", async () => {
    vi.mocked(checkDatabase).mockResolvedValue(true);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "ok", database: "ok" });
  });

  it("responde 503 sem dados de conexão quando o banco está fora do ar", async () => {
    vi.mocked(checkDatabase).mockResolvedValue(false);

    const response = await GET();
    const body = await response.text();

    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(JSON.parse(body)).toEqual({
      status: "error",
      database: "unavailable",
    });
    expect(body).not.toMatch(/postgres:|kairo|5432/);
  });
});
