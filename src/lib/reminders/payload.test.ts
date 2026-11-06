// @vitest-environment node
import { describe, expect, it } from "vitest";

import { pushPayload } from "@/lib/push/schema";

import { buildReminderPayload } from "./payload";

// SPEC-26, CA10: conteúdo da notificação. 2026-11-10 12:00 em São Paulo (15:00 UTC).
const SENT_AT = new Date("2026-11-10T15:00:00Z");

describe("buildReminderPayload", () => {
  it("evento com hora e local, hoje", () => {
    const payload = buildReminderPayload(
      {
        kind: "event",
        title: "Dentista",
        date: "2026-11-10",
        time: "14:00:00",
        location: "Rua A, 10",
      },
      SENT_AT,
    );
    expect(payload).toEqual({
      title: "Dentista",
      body: "Hoje às 14:00 · Rua A, 10",
      url: "/?dia=2026-11-10",
    });
    expect(pushPayload.safeParse(payload).success).toBe(true);
  });

  it("evento de dia inteiro, amanhã", () => {
    expect(
      buildReminderPayload(
        {
          kind: "event",
          title: "Feriado",
          date: "2026-11-11",
          time: null,
          location: null,
        },
        SENT_AT,
      ),
    ).toEqual({
      title: "Feriado",
      body: "Amanhã · dia inteiro",
      url: "/?dia=2026-11-11",
    });
  });

  it("evento com hora em outro dia mostra o dia da semana e a data", () => {
    expect(
      buildReminderPayload(
        {
          kind: "event",
          title: "Viagem",
          date: "2026-11-13",
          time: "07:00",
          location: null,
        },
        SENT_AT,
      ).body,
    ).toBe("sex., 13/11 às 07:00");
  });

  it("tarefa com hora e tarefa só com data", () => {
    expect(
      buildReminderPayload(
        { kind: "task", title: "Pagar luz", date: "2026-11-10", time: "18:00" },
        SENT_AT,
      ),
    ).toEqual({
      title: "Pagar luz",
      body: "Vence hoje às 18:00",
      url: "/?dia=2026-11-10",
    });
    expect(
      buildReminderPayload(
        { kind: "task", title: "Pagar água", date: "2026-11-11", time: null },
        SENT_AT,
      ),
    ).toEqual({
      title: "Pagar água",
      body: "Vence amanhã",
      url: "/?dia=2026-11-11",
    });
  });

  it("o dia relativo é o de São Paulo, não o UTC", () => {
    // 2026-11-10 22:30 em São Paulo já é dia 11 em UTC.
    const late = new Date("2026-11-11T01:30:00Z");
    expect(
      buildReminderPayload(
        { kind: "task", title: "Ler", date: "2026-11-11", time: null },
        late,
      ).body,
    ).toBe("Vence amanhã");
  });
});
