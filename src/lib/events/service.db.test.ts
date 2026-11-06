import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { event, user } from "@/db/schema";
import { resetAuthTables } from "@/test/db";

import type { CreateEventInput } from "./schema";
import {
  createEvent,
  deleteEvent,
  listEvents,
  listEventsInRange,
  updateEvent,
} from "./service";

const OWNER = "user-owner";
const OTHER = "user-other";
const TODAY = "2026-11-10";

function timed(
  title: string,
  startDate: string,
  startTime: string,
  endDate: string,
  endTime: string,
): CreateEventInput {
  return {
    title,
    description: null,
    location: null,
    allDay: false,
    startDate,
    startTime,
    endDate,
    endTime,
  };
}

function allDay(
  title: string,
  startDate: string,
  endDate: string,
): CreateEventInput {
  return {
    title,
    description: null,
    location: null,
    allDay: true,
    startDate,
    startTime: null,
    endDate,
    endTime: null,
  };
}

// Recua o updated_at gravado em um segundo e devolve o novo valor (veja o teste das tarefas).
async function backdate(id: string) {
  const [row] = await getDb()
    .update(event)
    .set({ updatedAt: sql`${event.updatedAt} - interval '1 second'` })
    .where(eq(event.id, id))
    .returning();
  return row.updatedAt;
}

function titles(events: { title: string }[]) {
  return events.map((item) => item.title);
}

describe("serviço de eventos", () => {
  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values([
        { id: OWNER, name: "Dono", email: "dono@exemplo.com" },
        { id: OTHER, name: "Outro", email: "outro@exemplo.com" },
      ]);
  });

  describe("createEvent", () => {
    it("grava o evento do usuário, com allDay derivado e as horas em HH:MM", async () => {
      const created = await createEvent(OWNER, {
        ...timed("Dentista", TODAY, "09:00", TODAY, "10:30"),
        location: "Rua A, 10",
        description: "Levar exames",
      });

      expect(created).toMatchObject({
        title: "Dentista",
        location: "Rua A, 10",
        description: "Levar exames",
        allDay: false,
        startDate: TODAY,
        startTime: "09:00",
        endDate: TODAY,
        endTime: "10:30",
      });

      const [row] = await getDb()
        .select()
        .from(event)
        .where(eq(event.id, created.id));
      expect(row.userId).toBe(OWNER);
      expect(row.deletedAt).toBeNull();
    });

    it("grava o dia inteiro sem horas", async () => {
      const created = await createEvent(
        OWNER,
        allDay("Viagem", "2026-11-13", "2026-11-15"),
      );
      expect(created).toMatchObject({
        allDay: true,
        startTime: null,
        endTime: null,
      });
    });
  });

  describe("checks do banco", () => {
    const base = { userId: OWNER, title: "Inválido" };

    it.each([
      [
        "só a hora de início",
        { startDate: TODAY, startTime: "09:00", endDate: TODAY, endTime: null },
      ],
      [
        "só a hora de fim",
        { startDate: TODAY, startTime: null, endDate: TODAY, endTime: "10:00" },
      ],
      [
        "fim igual ao início",
        {
          startDate: TODAY,
          startTime: "09:00",
          endDate: TODAY,
          endTime: "09:00",
        },
      ],
      [
        "fim antes do início no mesmo dia",
        {
          startDate: TODAY,
          startTime: "09:00",
          endDate: TODAY,
          endTime: "08:00",
        },
      ],
      [
        "fim num dia anterior, com hora",
        {
          startDate: TODAY,
          startTime: "09:00",
          endDate: "2026-11-09",
          endTime: "11:00",
        },
      ],
      [
        "dia inteiro com o fim antes do início",
        {
          startDate: TODAY,
          startTime: null,
          endDate: "2026-11-09",
          endTime: null,
        },
      ],
      [
        "repetição desconhecida",
        { startDate: TODAY, endDate: TODAY, repeat: "hourly" as "daily" },
      ],
      [
        "fim da repetição sem repetição",
        { startDate: TODAY, endDate: TODAY, repeatUntil: "2026-12-31" },
      ],
      [
        "fim da repetição antes do início",
        {
          startDate: TODAY,
          endDate: TODAY,
          repeat: "weekly" as const,
          repeatUntil: "2026-11-09",
        },
      ],
    ])("recusa %s", async (_, values) => {
      await expect(
        getDb()
          .insert(event)
          .values({ ...base, ...values }),
      ).rejects.toThrow();
    });
  });

  describe("updateEvent", () => {
    it("substitui todos os campos e renova updated_at", async () => {
      const created = await createEvent(OWNER, {
        ...timed("Dentista", TODAY, "09:00", TODAY, "10:00"),
        location: "Rua A",
      });
      const before = await backdate(created.id);

      const updated = await updateEvent(
        OWNER,
        created.id,
        timed("Médico", "2026-11-11", "14:00", "2026-11-11", "15:00"),
      );

      expect(updated).toMatchObject({
        title: "Médico",
        location: null,
        startDate: "2026-11-11",
        startTime: "14:00",
        endTime: "15:00",
      });
      expect(updated!.updatedAt.getTime()).toBeGreaterThan(before.getTime());
    });

    it("troca entre com hora e dia inteiro, nos dois sentidos", async () => {
      const created = await createEvent(
        OWNER,
        timed("Congresso", TODAY, "09:00", TODAY, "18:00"),
      );

      const whole = await updateEvent(
        OWNER,
        created.id,
        allDay("Congresso", TODAY, "2026-11-12"),
      );
      expect(whole).toMatchObject({
        allDay: true,
        startTime: null,
        endTime: null,
        endDate: "2026-11-12",
      });

      const back = await updateEvent(
        OWNER,
        created.id,
        timed("Congresso", TODAY, "09:00", TODAY, "18:00"),
      );
      expect(back).toMatchObject({
        allDay: false,
        startTime: "09:00",
        endTime: "18:00",
      });
    });

    it("devolve null para evento de outro usuário", async () => {
      const created = await createEvent(
        OTHER,
        timed("Alheio", TODAY, "09:00", TODAY, "10:00"),
      );
      expect(
        await updateEvent(
          OWNER,
          created.id,
          timed("Meu", TODAY, "09:00", TODAY, "10:00"),
        ),
      ).toBeNull();
    });
  });

  describe("deleteEvent", () => {
    it("marca deleted_at e updated_at, e o evento some e não pode mais ser editado", async () => {
      const created = await createEvent(
        OWNER,
        timed("Reunião", TODAY, "09:00", TODAY, "10:00"),
      );
      const before = await backdate(created.id);

      const deleted = await deleteEvent(OWNER, created.id);
      expect(deleted!.updatedAt.getTime()).toBeGreaterThan(before.getTime());

      const [row] = await getDb()
        .select()
        .from(event)
        .where(eq(event.id, created.id));
      expect(row.deletedAt).not.toBeNull();

      expect(
        await listEvents(OWNER, { period: "upcoming", today: TODAY }),
      ).toEqual([]);
      expect(
        await updateEvent(
          OWNER,
          created.id,
          timed("Reunião", TODAY, "09:00", TODAY, "10:00"),
        ),
      ).toBeNull();
      expect(await deleteEvent(OWNER, created.id)).toBeNull();
    });
  });

  describe("listEvents", () => {
    beforeEach(async () => {
      // Criados fora de ordem, para a ordenação ser do serviço.
      await createEvent(
        OWNER,
        timed("Amanhã 9h", "2026-11-11", "09:00", "2026-11-11", "10:00"),
      );
      await createEvent(
        OWNER,
        timed("Hoje 14h", TODAY, "14:00", TODAY, "15:00"),
      );
      await createEvent(OWNER, allDay("Hoje dia inteiro", TODAY, TODAY));
      await createEvent(
        OWNER,
        timed("Hoje 7h, já acabou", TODAY, "07:00", TODAY, "08:00"),
      );
      await createEvent(
        OWNER,
        allDay("Viagem em andamento", "2026-11-08", "2026-11-12"),
      );
      await createEvent(
        OWNER,
        timed("Hoje 14h, criado depois", TODAY, "14:00", TODAY, "14:30"),
      );
      await createEvent(
        OWNER,
        timed("Ontem 20h", "2026-11-09", "20:00", "2026-11-09", "21:00"),
      );
      await createEvent(
        OWNER,
        allDay("Ontem dia inteiro", "2026-11-09", "2026-11-09"),
      );
      await createEvent(
        OWNER,
        timed("Semana passada", "2026-11-03", "10:00", "2026-11-03", "11:00"),
      );
      await createEvent(
        OWNER,
        timed("Virou a noite", "2026-11-09", "22:00", TODAY, "02:00"),
      );
      await createEvent(
        OTHER,
        timed("De outro usuário", TODAY, "09:00", TODAY, "10:00"),
      );
    });

    it("lista os próximos: terminam hoje ou depois, por início, com os sem hora primeiro", async () => {
      const upcoming = await listEvents(OWNER, {
        period: "upcoming",
        today: TODAY,
      });

      expect(titles(upcoming)).toEqual([
        "Viagem em andamento",
        "Virou a noite",
        "Hoje dia inteiro",
        "Hoje 7h, já acabou",
        "Hoje 14h",
        "Hoje 14h, criado depois",
        "Amanhã 9h",
      ]);
    });

    it("lista os passados: terminaram antes de hoje, do mais recente ao mais antigo", async () => {
      const past = await listEvents(OWNER, { period: "past", today: TODAY });

      expect(titles(past)).toEqual([
        "Ontem 20h",
        "Ontem dia inteiro",
        "Semana passada",
      ]);
    });
  });

  describe("listEventsInRange", () => {
    it("devolve os eventos que ocupam algum dia do intervalo", async () => {
      const from = "2026-11-10";
      const to = "2026-11-16";
      await createEvent(
        OWNER,
        allDay("Termina antes", "2026-11-05", "2026-11-09"),
      );
      await createEvent(
        OWNER,
        allDay("Começa antes", "2026-11-08", "2026-11-10"),
      );
      await createEvent(
        OWNER,
        timed("Dentro", "2026-11-12", "09:00", "2026-11-12", "10:00"),
      );
      await createEvent(
        OWNER,
        allDay("Termina depois", "2026-11-16", "2026-11-18"),
      );
      await createEvent(
        OWNER,
        allDay("Cobre tudo", "2026-11-01", "2026-11-30"),
      );
      await createEvent(
        OWNER,
        allDay("Começa depois", "2026-11-17", "2026-11-17"),
      );
      const removed = await createEvent(OWNER, allDay("Excluído", from, from));
      await deleteEvent(OWNER, removed.id);
      await createEvent(OTHER, allDay("De outro", from, from));

      const result = await listEventsInRange(OWNER, from, to);

      expect(titles(result)).toEqual([
        "Cobre tudo",
        "Começa antes",
        "Dentro",
        "Termina depois",
      ]);
    });
  });

  // SPEC-49, CA4 e a parte de serviço do CA6.
  describe("repetição", () => {
    it("grava e devolve a regra, e editar para não repetir limpa as duas colunas", async () => {
      const created = await createEvent(OWNER, {
        ...allDay("Feira", "2026-11-13", "2026-11-13"),
        repeat: "weekly",
        repeatUntil: "2026-12-31",
      });
      expect(created).toMatchObject({
        repeat: "weekly",
        repeatUntil: "2026-12-31",
        occurrenceDate: "2026-11-13",
      });

      const updated = await updateEvent(OWNER, created.id, {
        ...allDay("Feira", "2026-11-13", "2026-11-13"),
        repeat: null,
        repeatUntil: "2026-12-31",
      });
      expect(updated).toMatchObject({ repeat: null, repeatUntil: null });

      const [row] = await getDb()
        .select()
        .from(event)
        .where(eq(event.id, created.id));
      expect(row).toMatchObject({ repeat: null, repeatUntil: null });
    });

    it("lista a série uma vez, nos próximos, com a próxima ocorrência", async () => {
      // 02/11 é segunda; hoje (10/11) é terça: a próxima é 16/11.
      await createEvent(OWNER, {
        ...allDay("Reunião", "2026-11-02", "2026-11-02"),
        repeat: "weekly",
      });
      await createEvent(OWNER, allDay("Avulso", "2026-11-12", "2026-11-12"));

      const upcoming = await listEvents(OWNER, {
        period: "upcoming",
        today: TODAY,
      });
      expect(
        upcoming.map((item) => [
          item.title,
          item.occurrenceDate,
          item.startDate,
        ]),
      ).toEqual([
        ["Avulso", "2026-11-12", "2026-11-12"],
        ["Reunião", "2026-11-16", "2026-11-02"],
      ]);
      expect(
        titles(await listEvents(OWNER, { period: "past", today: TODAY })),
      ).toEqual([]);
    });

    it("a série em andamento hoje continua nos próximos", async () => {
      // Sábado a segunda, toda semana: a de 07/11 termina em 09/11; a de 14/11 é a próxima.
      await createEvent(OWNER, {
        ...allDay("Fim de semana", "2026-11-07", "2026-11-09"),
        repeat: "weekly",
      });
      const [item] = await listEvents(OWNER, {
        period: "upcoming",
        today: "2026-11-09",
      });
      expect(item.occurrenceDate).toBe("2026-11-07");
    });

    it("a série cujo Até já passou vai para os passados, com a última ocorrência", async () => {
      await createEvent(OWNER, {
        ...allDay("Curso", "2026-10-05", "2026-10-05"),
        repeat: "weekly",
        repeatUntil: "2026-10-30",
      });

      expect(
        titles(await listEvents(OWNER, { period: "upcoming", today: TODAY })),
      ).toEqual([]);
      const past = await listEvents(OWNER, { period: "past", today: TODAY });
      expect(past.map((item) => [item.title, item.occurrenceDate])).toEqual([
        ["Curso", "2026-10-26"],
      ]);
    });

    it("listEventsInRange devolve uma entrada por ocorrência no intervalo", async () => {
      await createEvent(OWNER, {
        ...timed("Aula", "2026-09-01", "19:00", "2026-09-01", "20:00"),
        repeat: "weekly",
      });
      await createEvent(OWNER, {
        ...allDay("Terminou", "2026-09-02", "2026-09-02"),
        repeat: "weekly",
        repeatUntil: "2026-11-03",
      });

      const result = await listEventsInRange(OWNER, "2026-11-01", "2026-11-14");

      expect(
        result.map((item) => [item.title, item.startDate, item.startTime]),
      ).toEqual([
        ["Aula", "2026-11-03", "19:00"],
        ["Aula", "2026-11-10", "19:00"],
      ]);
    });
  });
});
