import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { user } from "@/db/schema";
import { createApiToken } from "@/lib/api-tokens/service";
import { createEvent } from "@/lib/events/service";
import { resetAuthTables } from "@/test/db";

import { GET } from "./route";

const OWNER = "user-owner";
const OTHER = "user-other";
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const RANGE = "?inicio=2026-11-09&fim=2026-11-22";
const INVALID_RANGE = {
  error: "invalid_request",
  message:
    "Os parâmetros inicio e fim precisam ser datas AAAA-MM-DD, com fim a partir de inicio e até 366 dias depois.",
};

function get(query = "", token?: string) {
  return GET(
    new Request(`http://localhost:3000/api/v1/eventos${query}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    }),
  );
}

// SPEC-80: a rota de eventos da API de leitura.
describe("GET /api/v1/eventos", () => {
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

  // CA3.
  it("devolve as ocorrências no envelope, com os 15 campos serializados", async () => {
    const series = await createEvent(OWNER, {
      title: "Reunião",
      description: "Pauta",
      location: "Sala 1",
      allDay: false,
      startDate: "2026-11-02",
      startTime: "10:00",
      endDate: "2026-11-02",
      endTime: "11:00",
      repeat: "weekly",
      repeatUntil: "2027-06-30",
      reminders: [15],
    });
    await createEvent(OTHER, {
      title: "Do outro",
      description: null,
      location: null,
      allDay: true,
      startDate: "2026-11-10",
      startTime: null,
      endDate: "2026-11-10",
      endTime: null,
    });

    const response = await get(RANGE, token);

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = await response.json();
    expect(Object.keys(body)).toEqual(["data", "changedEventIds", "syncedAt"]);
    expect(body.changedEventIds).toBeNull();
    expect(body.syncedAt).toMatch(ISO_UTC);
    expect(body.data).toHaveLength(2);
    const [item] = body.data;
    expect(Object.keys(item).sort()).toEqual([
      "allDay",
      "createdAt",
      "deletedAt",
      "description",
      "endDate",
      "endTime",
      "id",
      "location",
      "occurrenceDate",
      "repeat",
      "repeatUntil",
      "startDate",
      "startTime",
      "title",
      "updatedAt",
    ]);
    expect(item).toMatchObject({
      id: series.id,
      title: "Reunião",
      description: "Pauta",
      location: "Sala 1",
      allDay: false,
      startDate: "2026-11-09",
      startTime: "10:00",
      endDate: "2026-11-09",
      endTime: "11:00",
      repeat: "weekly",
      repeatUntil: "2027-06-30",
      occurrenceDate: "2026-11-09",
      deletedAt: null,
    });
    expect(item.createdAt).toMatch(ISO_UTC);
    expect(item.updatedAt).toMatch(ISO_UTC);
  });

  // CA4: o syncedAt de uma resposta serve de desde para a seguinte.
  it("com o syncedAt como desde, traz changedEventIds e só o que mudou", async () => {
    const first = await (await get(RANGE, token)).json();
    const created = await createEvent(OWNER, {
      title: "Nova",
      description: null,
      location: null,
      allDay: true,
      startDate: "2026-11-12",
      startTime: null,
      endDate: "2026-11-12",
      endTime: null,
    });

    const response = await get(
      `${RANGE}&desde=${encodeURIComponent(first.syncedAt)}`,
      token,
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.changedEventIds).toEqual([created.id]);
    expect(body.data.map((item: { id: string }) => item.id)).toEqual([
      created.id,
    ]);
  });

  // CA2.
  it.each([
    [""],
    ["?inicio=2026-11-09"],
    ["?fim=2026-11-09"],
    ["?inicio=2026-11-10&fim=2026-11-09"],
    ["?inicio=2026-01-01&fim=2027-01-03"],
    ["?inicio=2026-02-30&fim=2026-03-01"],
  ])("responde 400 com o intervalo %j", async (query) => {
    const response = await get(query, token);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual(INVALID_RANGE);
  });

  it("valida o desde antes do intervalo", async () => {
    const response = await get("?desde=ontem", token);

    expect(response.status).toBe(400);
    expect((await response.json()).message).toBe(
      "O parâmetro desde precisa ser um instante ISO 8601 com fuso.",
    );
  });

  // CA1.
  it("responde 401 sem token e com token inválido", async () => {
    for (const value of [undefined, "kairo_falso"]) {
      const response = await get(RANGE, value);

      expect(response.status).toBe(401);
      expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
      expect(await response.json()).toEqual({
        error: "unauthorized",
        message: "Token de API ausente ou inválido.",
      });
    }
  });
});
