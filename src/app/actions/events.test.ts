// @vitest-environment node
import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireSession } from "@/lib/auth/session";
import * as service from "@/lib/events/service";
import type { CalendarEvent } from "@/lib/events/types";
import { todayInSaoPaulo } from "@/lib/tasks/format";

import {
  createEvent,
  deleteEvent,
  deleteEventOccurrence,
  getEvent,
  listEvents,
  updateEvent,
  updateEventOccurrence,
} from "./events";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/lib/tasks/format", () => ({ todayInSaoPaulo: vi.fn() }));
vi.mock("@/lib/events/service", () => ({
  createEvent: vi.fn(),
  updateEvent: vi.fn(),
  deleteEvent: vi.fn(),
  listEvents: vi.fn(),
  getEvent: vi.fn(),
  updateEventOccurrence: vi.fn(),
  deleteEventOccurrence: vi.fn(),
}));

const USER_ID = "u1";
const TODAY = "2026-11-10";

const someSession = { user: { id: USER_ID }, session: { id: "s1" } } as Awaited<
  ReturnType<typeof requireSession>
>;

const fields = {
  title: "Dentista",
  allDay: false,
  startDate: TODAY,
  startTime: "09:00",
  endDate: TODAY,
  endTime: "10:00",
};

const someEvent: CalendarEvent = {
  id: "e1",
  title: "Dentista",
  description: null,
  location: null,
  allDay: false,
  startDate: TODAY,
  startTime: "09:00",
  endDate: TODAY,
  endTime: "10:00",
  repeat: null,
  repeatUntil: null,
  occurrenceDate: TODAY,
  reminders: [],
  createdAt: new Date(),
  updatedAt: new Date(),
};

const calls = [
  ["createEvent", () => createEvent(fields)],
  ["updateEvent", () => updateEvent({ ...fields, id: "e1" })],
  ["deleteEvent", () => deleteEvent("e1")],
  ["listEvents", () => listEvents()],
] as const;

const mutations = calls.filter(([name]) => name !== "listEvents");

function serviceFn(name: (typeof calls)[number][0]) {
  return vi.mocked(
    service[name] as (
      ...args: unknown[]
    ) => Promise<CalendarEvent | CalendarEvent[] | null>,
  );
}

describe("actions de eventos", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(requireSession).mockResolvedValue(someSession);
    vi.mocked(todayInSaoPaulo).mockReturnValue(TODAY);
    for (const [name] of mutations)
      serviceFn(name).mockResolvedValue(someEvent);
    vi.mocked(service.listEvents).mockResolvedValue([someEvent]);
  });

  describe("sem sessão", () => {
    it.each(calls)("%s lança e não chama o serviço", async (name, call) => {
      vi.mocked(requireSession).mockRejectedValue(new Error("Não autenticado"));

      await expect(call()).rejects.toThrow("Não autenticado");

      expect(serviceFn(name)).not.toHaveBeenCalled();
      expect(refresh).not.toHaveBeenCalled();
    });
  });

  describe("com sessão", () => {
    it.each(mutations)(
      "%s passa o usuário da sessão ao serviço e chama refresh",
      async (name, call) => {
        expect(await call()).toEqual({ ok: true, data: someEvent });

        expect(serviceFn(name).mock.calls[0][0]).toBe(USER_ID);
        expect(refresh).toHaveBeenCalledOnce();
      },
    );

    it("createEvent manda a entrada já validada", async () => {
      await createEvent({ ...fields, title: "  Dentista  ", location: "" });

      expect(service.createEvent).toHaveBeenCalledWith(USER_ID, {
        ...fields,
        location: null,
        repeat: null,
        repeatUntil: null,
      });
    });

    it("updateEvent separa o id dos campos", async () => {
      await updateEvent({ ...fields, id: "e1" });

      expect(service.updateEvent).toHaveBeenCalledWith(USER_ID, "e1", {
        ...fields,
        repeat: null,
        repeatUntil: null,
      });
    });

    it("listEvents usa os próximos e o hoje de São Paulo, sem chamar refresh", async () => {
      expect(await listEvents()).toEqual({ ok: true, data: [someEvent] });

      expect(service.listEvents).toHaveBeenCalledWith(USER_ID, {
        period: "upcoming",
        today: TODAY,
      });
      expect(refresh).not.toHaveBeenCalled();
    });

    it("listEvents repassa o período pedido", async () => {
      await listEvents({ period: "past" });

      expect(service.listEvents).toHaveBeenCalledWith(USER_ID, {
        period: "past",
        today: TODAY,
      });
    });

    it.each([
      ["updateEvent", () => updateEvent({ ...fields, id: "e1" })],
      ["deleteEvent", () => deleteEvent("e1")],
    ] as const)(
      "%s responde 'Evento não encontrado.' sem chamar refresh",
      async (name, call) => {
        serviceFn(name).mockResolvedValue(null);

        expect(await call()).toEqual({
          ok: false,
          errors: { id: ["Evento não encontrado."] },
        });
        expect(refresh).not.toHaveBeenCalled();
      },
    );
  });

  describe("erro de validação", () => {
    it("createEvent devolve os erros por campo sem chamar o serviço nem refresh", async () => {
      const result = await createEvent({
        ...fields,
        title: "",
        endTime: "08:00",
      });

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(Object.keys(result.errors).sort()).toEqual(["endTime", "title"]);
      }
      expect(service.createEvent).not.toHaveBeenCalled();
      expect(refresh).not.toHaveBeenCalled();
    });

    it("updateEvent devolve os erros por campo sem chamar o serviço nem refresh", async () => {
      const result = await updateEvent({
        ...fields,
        id: "e1",
        allDay: true,
      });

      expect(result.ok).toBe(false);
      expect(service.updateEvent).not.toHaveBeenCalled();
      expect(refresh).not.toHaveBeenCalled();
    });

    it("um id vazio responde como não encontrado", async () => {
      expect(await deleteEvent("")).toEqual({
        ok: false,
        errors: { id: ["Evento não encontrado."] },
      });
      expect(service.deleteEvent).not.toHaveBeenCalled();
    });

    it("listEvents recusa um período desconhecido", async () => {
      const result = await listEvents({ period: "todos" as "past" });

      expect(result.ok).toBe(false);
      expect(service.listEvents).not.toHaveBeenCalled();
    });
  });
});

// SPEC-50, CA9: as actions das ocorrências exigem a sessão, validam e devolvem
// "Ocorrência não encontrada." quando o serviço não acha a ocorrência.
describe("actions de ocorrências", () => {
  const notFound = {
    ok: false,
    errors: { id: ["Ocorrência não encontrada."] },
  };
  const occurrence = { id: "e1", occurrenceDate: TODAY };

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(requireSession).mockResolvedValue(someSession);
    vi.mocked(service.getEvent).mockResolvedValue(someEvent);
    vi.mocked(service.updateEventOccurrence).mockResolvedValue(someEvent);
    vi.mocked(service.deleteEventOccurrence).mockResolvedValue(true);
  });

  it("sem sessão, não chama o serviço", async () => {
    vi.mocked(requireSession).mockRejectedValue(new Error("redirect"));

    await expect(
      updateEventOccurrence({ ...fields, ...occurrence, scope: "this" }),
    ).rejects.toThrow("redirect");
    await expect(
      deleteEventOccurrence({ ...occurrence, scope: "this" }),
    ).rejects.toThrow("redirect");
    await expect(getEvent("e1")).rejects.toThrow("redirect");
    expect(service.updateEventOccurrence).not.toHaveBeenCalled();
    expect(service.deleteEventOccurrence).not.toHaveBeenCalled();
    expect(service.getEvent).not.toHaveBeenCalled();
  });

  it("só este manda os campos sem repetição nem lembretes e chama refresh", async () => {
    const result = await updateEventOccurrence({
      ...fields,
      ...occurrence,
      scope: "this",
    });

    expect(result).toEqual({ ok: true, data: someEvent });
    expect(service.updateEventOccurrence).toHaveBeenCalledWith(
      USER_ID,
      expect.objectContaining({ ...occurrence, scope: "this" }),
    );
    const [, sent] = vi.mocked(service.updateEventOccurrence).mock.calls[0];
    expect(sent).not.toHaveProperty("repeat");
    expect(sent).not.toHaveProperty("reminders");
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("este e os próximos valida a repetição", async () => {
    const result = await updateEventOccurrence({
      ...fields,
      ...occurrence,
      scope: "following",
      repeat: null,
      repeatUntil: "2026-12-31",
    });

    expect(result.ok).toBe(false);
    expect(service.updateEventOccurrence).not.toHaveBeenCalled();
  });

  it("devolve Ocorrência não encontrada quando o serviço não acha", async () => {
    vi.mocked(service.updateEventOccurrence).mockResolvedValue(null);
    vi.mocked(service.deleteEventOccurrence).mockResolvedValue(false);

    expect(
      await updateEventOccurrence({ ...fields, ...occurrence, scope: "this" }),
    ).toEqual(notFound);
    expect(
      await deleteEventOccurrence({ ...occurrence, scope: "following" }),
    ).toEqual(notFound);
    expect(
      await deleteEventOccurrence({
        id: "e1",
        occurrenceDate: "x",
        scope: "this",
      }),
    ).toEqual(notFound);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("exclui a ocorrência e chama refresh", async () => {
    expect(
      await deleteEventOccurrence({ ...occurrence, scope: "this" }),
    ).toEqual({ ok: true, data: null });
    expect(service.deleteEventOccurrence).toHaveBeenCalledWith(USER_ID, {
      ...occurrence,
      scope: "this",
    });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("getEvent devolve a série ou Evento não encontrado", async () => {
    expect(await getEvent("e1")).toEqual({ ok: true, data: someEvent });
    vi.mocked(service.getEvent).mockResolvedValue(null);
    expect(await getEvent("e1")).toEqual({
      ok: false,
      errors: { id: ["Evento não encontrado."] },
    });
  });
});
