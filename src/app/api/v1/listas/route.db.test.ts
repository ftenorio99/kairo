import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { user } from "@/db/schema";
import { createApiToken } from "@/lib/api-tokens/service";
import { createList, deleteList } from "@/lib/lists/service";
import { resetAuthTables } from "@/test/db";

import { GET } from "./route";

const OWNER = "user-owner";
const OTHER = "user-other";
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

function get(query = "", token?: string) {
  return GET(
    new Request(`http://localhost:3000/api/v1/listas${query}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    }),
  );
}

describe("GET /api/v1/listas", () => {
  let token: string;

  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values([
        { id: OWNER, name: "Dono", email: "dono@exemplo.com" },
        { id: OTHER, name: "Outro", email: "outro@exemplo.com" },
      ]);
    ({ token } = await createApiToken(OWNER, { name: "App" }));
  });

  // SPEC-70, CA3.
  it("devolve só as listas não excluídas do dono do token, no envelope", async () => {
    const casa = await createList(OWNER, { name: "Casa" });
    const removed = await createList(OWNER, { name: "Excluída" });
    await deleteList(OWNER, removed.id);
    await createList(OTHER, { name: "Do outro" });

    const response = await get("", token);

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = await response.json();
    expect(body.syncedAt).toMatch(ISO_UTC);
    expect(body.data).toEqual([
      {
        id: casa.id,
        name: "Casa",
        archivedAt: null,
        createdAt: expect.stringMatching(ISO_UTC),
        updatedAt: expect.stringMatching(ISO_UTC),
        deletedAt: null,
      },
    ]);
  });

  // SPEC-70, CA5.
  it("com desde, traz a lista excluída com deletedAt", async () => {
    const casa = await createList(OWNER, { name: "Casa" });
    const first = await (await get("", token)).json();

    await deleteList(OWNER, casa.id);
    const body = await (
      await get(`?desde=${encodeURIComponent(first.syncedAt)}`, token)
    ).json();

    expect(body.data).toHaveLength(1);
    expect(body.data[0]).toMatchObject({ id: casa.id });
    expect(body.data[0].deletedAt).toMatch(ISO_UTC);
  });

  // SPEC-70, CA6.
  it("responde 400 com desde sem fuso", async () => {
    const response = await get("?desde=2026-11-08T10:00:00", token);

    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("invalid_request");
  });

  // SPEC-70, CA1.
  it("responde 401 com token falso", async () => {
    const response = await get("", `kairo_${"a".repeat(43)}`);

    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
  });
});
