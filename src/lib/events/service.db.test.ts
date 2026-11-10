import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { event, eventException, user } from "@/db/schema";
import { resetAuthTables } from "@/test/db";

import type { CreateEventInput } from "./schema";
import {
  createEvent,
  deleteEvent,
  deleteEventOccurrence,
  getEvent,
  listEvents,
  listEventsForApi,
  listEventsInRange,
  searchEvents,
  updateEvent,
  updateEventOccurrence,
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

  // SPEC-72, CA3.
  describe("searchEvents", () => {
    it("acha pelo título e pela descrição, sem acento, divide em próximos e passados e deixa o resto de fora", async () => {
      await createEvent(
        OWNER,
        allDay("Reunião de pais", "2026-11-20", "2026-11-20"),
      );
      await createEvent(OWNER, {
        ...timed("Café", "2026-11-03", "10:00", "2026-11-03", "11:00"),
        description: "Pauta da REUNIAO",
      });
      // Série semanal sem fim, que começou no passado: fica nos próximos, uma vez só.
      await createEvent(OWNER, {
        ...timed(
          "Reunião semanal",
          "2026-10-06",
          "09:00",
          "2026-10-06",
          "10:00",
        ),
        repeat: "weekly",
      });
      // Série encerrada antes de hoje: fica nos passados.
      await createEvent(OWNER, {
        ...timed(
          "Reunião antiga",
          "2026-09-01",
          "09:00",
          "2026-09-01",
          "10:00",
        ),
        repeat: "weekly",
        repeatUntil: "2026-09-29",
      });
      await createEvent(OWNER, {
        ...allDay("Almoço", "2026-11-21", "2026-11-21"),
        location: "Sala de reunião",
      });
      const gone = await createEvent(
        OWNER,
        allDay("Reunião excluída", "2026-11-22", "2026-11-22"),
      );
      await deleteEvent(OWNER, gone.id);
      await createEvent(
        OTHER,
        allDay("Reunião alheia", "2026-11-20", "2026-11-20"),
      );

      const found = await searchEvents(OWNER, {
        query: "reuniao",
        today: TODAY,
      });

      expect(titles(found.upcoming)).toEqual([
        "Reunião semanal",
        "Reunião de pais",
      ]);
      expect(titles(found.past)).toEqual(["Café", "Reunião antiga"]);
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

  // SPEC-50: exceções das séries. A série semanal começa na segunda, 02/11/2026.
  describe("exceções", () => {
    const meeting = timed(
      "Reunião",
      "2026-11-02",
      "10:00",
      "2026-11-02",
      "11:00",
    );

    async function weekly(overrides: Partial<CreateEventInput> = {}) {
      return createEvent(OWNER, { ...meeting, repeat: "weekly", ...overrides });
    }

    async function occurrences(from: string, to: string) {
      return (await listEventsInRange(OWNER, from, to)).map((item) => [
        item.occurrenceDate,
        item.startDate,
        item.title,
      ]);
    }

    async function activeExceptions() {
      return getDb()
        .select()
        .from(eventException)
        .where(sql`${eventException.deletedAt} is null`);
    }

    it("CA3: excluir só este tira a ocorrência e mantém as vizinhas", async () => {
      const series = await weekly();

      expect(
        await deleteEventOccurrence(OWNER, {
          id: series.id,
          occurrenceDate: "2026-11-09",
          scope: "this",
        }),
      ).toBe(true);

      expect(await occurrences("2026-11-01", "2026-11-22")).toEqual([
        ["2026-11-02", "2026-11-02", "Reunião"],
        ["2026-11-16", "2026-11-16", "Reunião"],
      ]);
      expect(
        await deleteEventOccurrence(OWNER, {
          id: series.id,
          occurrenceDate: "2026-11-09",
          scope: "this",
        }),
      ).toBe(false);
    });

    it("CA4: editar só este grava uma exceção por data e pode mover a ocorrência", async () => {
      const series = await weekly();
      const edit = (title: string, date: string) =>
        updateEventOccurrence(OWNER, {
          ...timed(title, date, "15:00", date, "16:00"),
          id: series.id,
          occurrenceDate: "2026-11-09",
          scope: "this",
        });

      const edited = await edit("Reunião remarcada", "2026-11-09");
      expect(edited).toMatchObject({
        id: series.id,
        title: "Reunião remarcada",
        startTime: "15:00",
        occurrenceDate: "2026-11-09",
      });
      expect(await occurrences("2026-11-09", "2026-11-09")).toEqual([
        ["2026-11-09", "2026-11-09", "Reunião remarcada"],
      ]);

      await edit("Reunião na quinta", "2026-11-12");
      expect(await activeExceptions()).toHaveLength(1);
      expect(await occurrences("2026-11-09", "2026-11-09")).toEqual([]);
      expect(await occurrences("2026-11-12", "2026-11-12")).toEqual([
        ["2026-11-09", "2026-11-12", "Reunião na quinta"],
      ]);
    });

    it("CA4: a ocorrência movida para longe aparece no intervalo novo", async () => {
      const series = await weekly({ repeatUntil: "2026-11-30" });
      await updateEventOccurrence(OWNER, {
        ...timed(
          "Reunião em janeiro",
          "2027-01-05",
          "10:00",
          "2027-01-05",
          "11:00",
        ),
        id: series.id,
        occurrenceDate: "2026-11-30",
        scope: "this",
      });

      expect(await occurrences("2027-01-01", "2027-01-31")).toEqual([
        ["2026-11-30", "2027-01-05", "Reunião em janeiro"],
      ]);
    });

    it("CA5: este e os próximos encerra a série na véspera e cria uma série nova", async () => {
      const series = await weekly({ reminders: [15] });

      const created = await updateEventOccurrence(OWNER, {
        ...timed("Reunião nova", "2026-11-16", "14:00", "2026-11-16", "15:00"),
        repeat: "weekly",
        repeatUntil: null,
        reminders: [15, 60],
        id: series.id,
        occurrenceDate: "2026-11-16",
        scope: "following",
      });

      expect(created).toMatchObject({
        title: "Reunião nova",
        startDate: "2026-11-16",
        repeat: "weekly",
        reminders: [60, 15],
      });
      expect(created!.id).not.toBe(series.id);
      expect((await getEvent(OWNER, series.id))?.repeatUntil).toBe(
        "2026-11-15",
      );
      expect(await occurrences("2026-11-01", "2026-11-30")).toEqual([
        ["2026-11-02", "2026-11-02", "Reunião"],
        ["2026-11-09", "2026-11-09", "Reunião"],
        ["2026-11-16", "2026-11-16", "Reunião nova"],
        ["2026-11-23", "2026-11-23", "Reunião nova"],
        ["2026-11-30", "2026-11-30", "Reunião nova"],
      ]);
    });

    it("CA5: na primeira ocorrência, este e os próximos edita a própria série", async () => {
      const series = await weekly();

      const updated = await updateEventOccurrence(OWNER, {
        ...meeting,
        title: "Reunião renomeada",
        repeat: "weekly",
        repeatUntil: null,
        id: series.id,
        occurrenceDate: "2026-11-02",
        scope: "following",
      });

      expect(updated?.id).toBe(series.id);
      const all = await listEventsInRange(OWNER, "2026-11-01", "2026-11-30");
      expect(new Set(all.map((item) => item.id))).toEqual(new Set([series.id]));
      expect(titles(all).every((title) => title === "Reunião renomeada")).toBe(
        true,
      );
    });

    it("CA6: excluir este e os próximos encurta a série ou, na primeira, a exclui", async () => {
      const series = await weekly();

      await deleteEventOccurrence(OWNER, {
        id: series.id,
        occurrenceDate: "2026-11-16",
        scope: "following",
      });
      expect(
        (await occurrences("2026-11-01", "2026-12-31")).map((item) => item[0]),
      ).toEqual(["2026-11-02", "2026-11-09"]);

      await deleteEventOccurrence(OWNER, {
        id: series.id,
        occurrenceDate: "2026-11-02",
        scope: "following",
      });
      expect(await getEvent(OWNER, series.id)).toBeNull();
    });

    it("CA7: editar Todos mantém as exceções que continuam valendo e descarta as outras", async () => {
      const series = await weekly();
      await deleteEventOccurrence(OWNER, {
        id: series.id,
        occurrenceDate: "2026-11-09",
        scope: "this",
      });
      await updateEventOccurrence(OWNER, {
        ...timed("Editada", "2026-11-16", "15:00", "2026-11-16", "16:00"),
        id: series.id,
        occurrenceDate: "2026-11-16",
        scope: "this",
      });

      // Só o título: as duas exceções continuam.
      await updateEvent(OWNER, series.id, {
        ...meeting,
        title: "Reunião geral",
        repeat: "weekly",
      });
      expect(await occurrences("2026-11-01", "2026-11-22")).toEqual([
        ["2026-11-02", "2026-11-02", "Reunião geral"],
        ["2026-11-16", "2026-11-16", "Editada"],
      ]);

      // Diária: as datas continuam sendo da regra, e as exceções ficam.
      await updateEvent(OWNER, series.id, { ...meeting, repeat: "daily" });
      expect(await activeExceptions()).toHaveLength(2);

      // Começando numa terça, toda semana: 09/11 e 16/11 deixam de ser da regra.
      await updateEvent(OWNER, series.id, {
        ...timed("Reunião", "2026-11-03", "10:00", "2026-11-03", "11:00"),
        repeat: "weekly",
      });
      expect(await activeExceptions()).toEqual([]);
    });

    it("CA7: em este e os próximos, a exceção posterior passa para a série nova", async () => {
      const series = await weekly();
      await deleteEventOccurrence(OWNER, {
        id: series.id,
        occurrenceDate: "2026-11-23",
        scope: "this",
      });

      const created = await updateEventOccurrence(OWNER, {
        ...meeting,
        startDate: "2026-11-16",
        endDate: "2026-11-16",
        title: "Reunião nova",
        repeat: "weekly",
        repeatUntil: null,
        id: series.id,
        occurrenceDate: "2026-11-16",
        scope: "following",
      });

      const [moved] = await activeExceptions();
      expect(moved).toMatchObject({
        eventId: created!.id,
        occurrenceDate: "2026-11-23",
        cancelled: true,
      });
      expect(
        (await occurrences("2026-11-16", "2026-11-30")).map((item) => item[0]),
      ).toEqual(["2026-11-16", "2026-11-30"]);
    });

    it("CA5: em este e os próximos, a exceção da própria ocorrência dá lugar ao formulário", async () => {
      const series = await weekly();
      for (const date of ["2026-11-02", "2026-11-16"]) {
        await updateEventOccurrence(OWNER, {
          ...timed("Só esta", date, "15:00", date, "16:00"),
          id: series.id,
          occurrenceDate: date,
          scope: "this",
        });
      }

      const following = (
        title: string,
        date: string,
        repeatUntil: string | null = null,
      ) =>
        updateEventOccurrence(OWNER, {
          ...timed(title, date, "10:00", date, "11:00"),
          repeat: "weekly",
          repeatUntil,
          id: series.id,
          occurrenceDate: date,
          scope: "following",
        });
      await following("Daqui em diante", "2026-11-16");
      // A série original já termina em 15/11, e o formulário vem com esse Até.
      await following("Desde o início", "2026-11-02", "2026-11-15");

      expect(await occurrences("2026-11-01", "2026-11-22")).toEqual([
        ["2026-11-02", "2026-11-02", "Desde o início"],
        ["2026-11-09", "2026-11-09", "Desde o início"],
        ["2026-11-16", "2026-11-16", "Daqui em diante"],
      ]);
      expect(await activeExceptions()).toEqual([]);
    });

    it("CA9: a ocorrência de outro usuário, excluída ou fora da regra não é encontrada", async () => {
      const series = await weekly();
      const other = await createEvent(OTHER, { ...meeting, repeat: "weekly" });
      const input = (id: string, occurrenceDate: string) => ({
        ...meeting,
        id,
        occurrenceDate,
        scope: "this" as const,
      });

      expect(
        await updateEventOccurrence(OWNER, input(other.id, "2026-11-09")),
      ).toBeNull();
      expect(
        await updateEventOccurrence(OWNER, input(series.id, "2026-11-10")),
      ).toBeNull();
      expect(
        await deleteEventOccurrence(OWNER, {
          id: series.id,
          occurrenceDate: "2026-11-10",
          scope: "following",
        }),
      ).toBe(false);

      await deleteEvent(OWNER, series.id);
      expect(
        await updateEventOccurrence(OWNER, input(series.id, "2026-11-09")),
      ).toBeNull();
    });

    it("CA11: a próxima ocorrência da lista pula a data cancelada", async () => {
      // TODAY é 10/11: a próxima seria 16/11.
      const series = await weekly();
      await deleteEventOccurrence(OWNER, {
        id: series.id,
        occurrenceDate: "2026-11-16",
        scope: "this",
      });

      const [listed] = await listEvents(OWNER, {
        period: "upcoming",
        today: TODAY,
      });
      expect(listed.occurrenceDate).toBe("2026-11-23");
    });
  });

  // SPEC-80: ocorrências para a API de leitura.
  describe("listEventsForApi", () => {
    const RANGE = { from: "2026-11-09", to: "2026-11-22" };
    const meeting = timed(
      "Reunião",
      "2026-11-02",
      "10:00",
      "2026-11-02",
      "11:00",
    );

    // Recua todos os eventos e exceções em uma hora e devolve um "desde" no meio do caminho:
    // o que for escrito depois disso conta como alterado.
    async function sinceNow() {
      const db = getDb();
      await db
        .update(event)
        .set({ updatedAt: sql`${event.updatedAt} - interval '1 hour'` });
      await db.update(eventException).set({
        updatedAt: sql`${eventException.updatedAt} - interval '1 hour'`,
      });
      return new Date(Date.now() - 30 * 60_000);
    }

    function rows(data: { occurrenceDate: string; title: string }[]) {
      return data.map((item) => [item.occurrenceDate, item.title]);
    }

    it("CA3: sem desde, devolve as ocorrências ativas no intervalo, com os 15 campos", async () => {
      const series = await createEvent(OWNER, {
        ...meeting,
        repeat: "weekly",
        reminders: [15],
      });
      await createEvent(
        OWNER,
        timed("Consulta", "2026-11-12", "08:00", "2026-11-12", "09:00"),
      );
      await createEvent(OWNER, allDay("Viagem", "2026-11-07", "2026-11-10"));
      await createEvent(OWNER, allDay("Fora", "2026-11-23", "2026-11-23"));
      const daily = await createEvent(OWNER, {
        ...allDay("Remédio", "2026-11-20", "2026-11-20"),
        repeat: "daily",
      });
      await deleteEventOccurrence(OWNER, {
        id: series.id,
        occurrenceDate: "2026-11-16",
        scope: "this",
      });
      // A ocorrência de 30/11 é movida para dentro do intervalo.
      await updateEventOccurrence(OWNER, {
        ...timed(
          "Reunião adiantada",
          "2026-11-21",
          "15:00",
          "2026-11-21",
          "16:00",
        ),
        id: series.id,
        occurrenceDate: "2026-11-30",
        scope: "this",
      });
      await createEvent(
        OTHER,
        timed("Do outro", "2026-11-12", "08:00", "2026-11-12", "09:00"),
      );

      const { data, changedEventIds } = await listEventsForApi(
        OWNER,
        null,
        RANGE,
      );

      expect(changedEventIds).toBeNull();
      expect(rows(data)).toEqual([
        ["2026-11-07", "Viagem"],
        ["2026-11-09", "Reunião"],
        ["2026-11-12", "Consulta"],
        ["2026-11-20", "Remédio"],
        ["2026-11-21", "Remédio"],
        ["2026-11-22", "Remédio"],
        ["2026-11-30", "Reunião adiantada"],
      ]);
      expect(data.every((item) => item.deletedAt === null)).toBe(true);

      const moved = data.find((item) => item.title === "Reunião adiantada")!;
      expect(Object.keys(moved).sort()).toEqual([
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
      expect(moved).toMatchObject({
        id: series.id,
        allDay: false,
        startDate: "2026-11-21",
        startTime: "15:00",
        endDate: "2026-11-21",
        endTime: "16:00",
        repeat: "weekly",
        repeatUntil: null,
        occurrenceDate: "2026-11-30",
      });
      expect(data.filter((item) => item.id === daily.id)).toHaveLength(3);
    });

    it("CA4: com desde, traz os alterados, as canceladas e os excluídos com deletedAt", async () => {
      const series = await createEvent(OWNER, { ...meeting, repeat: "weekly" });
      const untouched = await createEvent(
        OWNER,
        timed("Parada", "2026-11-12", "08:00", "2026-11-12", "09:00"),
      );
      const edited = await createEvent(
        OWNER,
        timed("Consulta", "2026-11-13", "08:00", "2026-11-13", "09:00"),
      );
      const removed = await createEvent(
        OWNER,
        allDay("Feriado", "2026-11-20", "2026-11-20"),
      );
      const farAway = await createEvent(
        OWNER,
        allDay("Longe", "2027-03-01", "2027-03-01"),
      );
      const other = await createEvent(
        OTHER,
        allDay("Do outro", "2026-11-12", "2026-11-12"),
      );
      const since = await sinceNow();

      await deleteEventOccurrence(OWNER, {
        id: series.id,
        occurrenceDate: "2026-11-16",
        scope: "this",
      });
      await updateEvent(
        OWNER,
        edited.id,
        timed(
          "Consulta remarcada",
          "2026-11-14",
          "08:00",
          "2026-11-14",
          "09:00",
        ),
      );
      const deleted = await deleteEvent(OWNER, removed.id);
      await deleteEvent(OWNER, farAway.id);
      await deleteEvent(OTHER, other.id);

      const { data, changedEventIds } = await listEventsForApi(
        OWNER,
        since,
        RANGE,
      );

      expect([...changedEventIds!].sort()).toEqual(
        [series.id, edited.id, removed.id, farAway.id].sort(),
      );
      expect(changedEventIds).not.toContain(untouched.id);
      expect(rows(data)).toEqual([
        ["2026-11-09", "Reunião"],
        ["2026-11-14", "Consulta remarcada"],
        ["2026-11-16", "Reunião"],
        ["2026-11-20", "Feriado"],
      ]);
      const [exception] = await getDb()
        .select()
        .from(eventException)
        .where(eq(eventException.eventId, series.id));
      const byDate = new Map(data.map((item) => [item.occurrenceDate, item]));
      expect(byDate.get("2026-11-09")!.deletedAt).toBeNull();
      expect(byDate.get("2026-11-14")!.deletedAt).toBeNull();
      expect(byDate.get("2026-11-16")!.deletedAt).toEqual(exception.updatedAt);
      const [removedRow] = await getDb()
        .select()
        .from(event)
        .where(eq(event.id, removed.id));
      expect(byDate.get("2026-11-20")!.deletedAt).toEqual(removedRow.deletedAt);
      expect(deleted).not.toBeNull();
    });

    it("CA4: um evento excluído traz todas as ocorrências do intervalo com deletedAt", async () => {
      const series = await createEvent(OWNER, { ...meeting, repeat: "weekly" });
      const since = await sinceNow();
      await deleteEvent(OWNER, series.id);

      const { data } = await listEventsForApi(OWNER, since, RANGE);

      expect(rows(data)).toEqual([
        ["2026-11-09", "Reunião"],
        ["2026-11-16", "Reunião"],
      ]);
      expect(data.every((item) => item.deletedAt !== null)).toBe(true);
    });

    it("CA5: a divisão este e os próximos traz as duas séries", async () => {
      const series = await createEvent(OWNER, { ...meeting, repeat: "weekly" });
      const since = await sinceNow();

      const created = await updateEventOccurrence(OWNER, {
        ...timed("Reunião nova", "2026-11-16", "14:00", "2026-11-16", "15:00"),
        repeat: "weekly",
        repeatUntil: null,
        id: series.id,
        occurrenceDate: "2026-11-16",
        scope: "following",
      });

      const { data, changedEventIds } = await listEventsForApi(
        OWNER,
        since,
        RANGE,
      );

      expect([...changedEventIds!].sort()).toEqual(
        [series.id, created!.id].sort(),
      );
      expect(
        data.map((item) => [item.id, item.occurrenceDate, item.title]),
      ).toEqual([
        [series.id, "2026-11-09", "Reunião"],
        [created!.id, "2026-11-16", "Reunião nova"],
      ]);
      expect(data.every((item) => item.deletedAt === null)).toBe(true);
    });

    it("CA5: uma série encurtada para antes do intervalo volta só em changedEventIds", async () => {
      const series = await createEvent(OWNER, { ...meeting, repeat: "weekly" });
      const since = await sinceNow();

      await deleteEventOccurrence(OWNER, {
        id: series.id,
        occurrenceDate: "2026-11-09",
        scope: "following",
      });

      const { data, changedEventIds } = await listEventsForApi(
        OWNER,
        since,
        RANGE,
      );

      expect(changedEventIds).toEqual([series.id]);
      expect(data).toEqual([]);
    });

    it("CA6: nada de outro usuário aparece, com ou sem desde", async () => {
      const since = await sinceNow();
      const other = await createEvent(OTHER, { ...meeting, repeat: "weekly" });
      await deleteEventOccurrence(OTHER, {
        id: other.id,
        occurrenceDate: "2026-11-16",
        scope: "this",
      });

      expect(await listEventsForApi(OWNER, null, RANGE)).toEqual({
        data: [],
        changedEventIds: null,
      });
      expect(await listEventsForApi(OWNER, since, RANGE)).toEqual({
        data: [],
        changedEventIds: [],
      });
    });

    it("CA7: ordena por data da ocorrência, sem hora antes de com hora, e id", async () => {
      const late = await createEvent(
        OWNER,
        timed("Tarde", "2026-11-10", "15:00", "2026-11-10", "16:00"),
      );
      const early = await createEvent(
        OWNER,
        timed("Manhã", "2026-11-10", "08:00", "2026-11-10", "09:00"),
      );
      const first = await createEvent(
        OWNER,
        allDay("Dia A", "2026-11-10", "2026-11-10"),
      );
      const second = await createEvent(
        OWNER,
        allDay("Dia B", "2026-11-10", "2026-11-10"),
      );
      await createEvent(
        OWNER,
        timed("Antes", "2026-11-09", "23:00", "2026-11-09", "23:30"),
      );

      const { data } = await listEventsForApi(OWNER, null, RANGE);

      const allDayIds = [first.id, second.id].sort();
      expect(data.map((item) => item.id)).toEqual([
        data[0].id,
        ...allDayIds,
        early.id,
        late.id,
      ]);
      expect(data[0].title).toBe("Antes");
    });
  });
});
