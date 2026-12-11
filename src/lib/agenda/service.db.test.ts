import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { event, task, user } from "@/db/schema";
import { createEvent } from "@/lib/events/service";
import { createList } from "@/lib/lists/service";
import { todayInSaoPaulo } from "@/lib/tasks/format";
import {
  completeTask,
  createTask,
  deleteCompletedInList,
  deleteTask,
  reopenTask,
} from "@/lib/tasks/service";
import { resetAuthTables } from "@/test/db";

import { addDays } from "./dates";
import { getDayAgenda, getMonthAgenda, getWeekAgenda } from "./service";
import type { AgendaItem } from "./types";

const OWNER = "user-owner";
const OTHER = "user-other";
const TODAY = "2026-11-10";

function titles(items: AgendaItem[]) {
  return items.map((item) =>
    item.kind === "event" ? item.event.title : item.task.title,
  );
}

describe("serviço da agenda", () => {
  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values([
        { id: OWNER, name: "Dono", email: "dono@exemplo.com" },
        { id: OTHER, name: "Outro", email: "outro@exemplo.com" },
      ]);
  });

  describe("getDayAgenda", () => {
    beforeEach(async () => {
      await createTask(OWNER, { title: "Atrasada", dueDate: "2026-11-08" });
      await createTask(OWNER, { title: "De hoje", dueDate: TODAY });
      const done = await createTask(OWNER, {
        title: "Feita hoje",
        dueDate: TODAY,
        dueTime: "08:00",
      });
      await completeTask(OWNER, done.id);
      await createEvent(OWNER, {
        title: "Reunião",
        allDay: false,
        startDate: TODAY,
        startTime: "09:00",
        endDate: TODAY,
        endTime: "10:00",
      });
      await createTask(OTHER, { title: "De outro", dueDate: TODAY });
      await createTask(OTHER, {
        title: "Atrasada de outro",
        dueDate: "2026-11-01",
      });
    });

    it("hoje traz os itens do dia, o progresso e as atrasadas do usuário", async () => {
      const agenda = await getDayAgenda(OWNER, {
        date: TODAY,
        today: TODAY,
        nowTime: "12:00",
      });

      expect(agenda.today).toBe(TODAY);
      // #150: a hora de agora volta junto, para a tela marcar as vencidas de hoje.
      expect(agenda.nowTime).toBe("12:00");
      expect(titles(agenda.day.items)).toEqual([
        "De hoje",
        "Feita hoje",
        "Reunião",
      ]);
      expect(agenda.day.progress).toEqual({ completed: 1, total: 2 });
      expect(agenda.overdue.map((item) => item.title)).toEqual(["Atrasada"]);
    });

    it("um dia que não é hoje não traz atrasadas", async () => {
      const tomorrow = await getDayAgenda(OWNER, {
        date: "2026-11-11",
        today: TODAY,
        nowTime: "12:00",
      });
      expect(tomorrow.overdue).toEqual([]);

      const past = await getDayAgenda(OWNER, {
        date: "2026-11-08",
        today: TODAY,
        nowTime: "12:00",
      });
      expect(past.overdue).toEqual([]);
      // No dia do vencimento, a atrasada continua no dia.
      expect(titles(past.day.items)).toEqual(["Atrasada"]);
    });
  });

  // #158: o contador "N concluídas hoje" da visão do dia.
  describe("getDayAgenda: concluídas hoje", () => {
    // Grava o completed_at direto no banco, para fixar o instante da conclusão.
    async function completeAt(id: string, instant: string | Date) {
      await getDb()
        .update(task)
        .set({ completedAt: new Date(instant) })
        .where(eq(task.id, id));
    }

    async function completedToday(today: string, date: string = today) {
      const agenda = await getDayAgenda(OWNER, {
        date,
        today,
        nowTime: "12:00",
      });
      return agenda.completedToday;
    }

    // CA1
    it("conta as concluídas hoje do usuário, qualquer que seja o vencimento", async () => {
      // 12:00 em São Paulo do dia TODAY.
      const noon = "2026-11-10T15:00:00Z";
      const dueToday = await createTask(OWNER, {
        title: "Vence hoje",
        dueDate: TODAY,
      });
      const duePast = await createTask(OWNER, {
        title: "Venceu antes",
        dueDate: "2026-11-01",
      });
      const dueFuture = await createTask(OWNER, {
        title: "Vence depois",
        dueDate: "2026-11-20",
      });
      const noDue = await createTask(OWNER, { title: "Sem data" });
      for (const item of [dueToday, duePast, dueFuture, noDue]) {
        await completeAt(item.id, noon);
      }

      await createTask(OWNER, { title: "Aberta", dueDate: TODAY });
      const otherDay = await createTask(OWNER, {
        title: "Concluída ontem",
        dueDate: TODAY,
      });
      await completeAt(otherDay.id, "2026-11-09T15:00:00Z");
      const theirs = await createTask(OTHER, {
        title: "De outro",
        dueDate: TODAY,
      });
      await completeAt(theirs.id, noon);

      expect(await completedToday(TODAY)).toBe(4);
    });

    // CA1: a próxima da série nasce aberta e fica de fora.
    it("concluir uma tarefa recorrente conta 1", async () => {
      const today = todayInSaoPaulo();
      const series = await createTask(OWNER, {
        title: "Regar as plantas",
        dueDate: today,
        repeat: "daily",
      });

      await completeTask(OWNER, series.id, today);

      expect(await completedToday(today)).toBe(1);
    });

    // CA2
    it("segue a borda do dia em São Paulo, não em UTC", async () => {
      const lastSecond = await createTask(OWNER, { title: "23:59:59 do dia" });
      await completeAt(lastSecond.id, "2026-11-11T02:59:59Z");
      const dayBefore = await createTask(OWNER, {
        title: "23:59:59 da véspera",
      });
      await completeAt(dayBefore.id, "2026-11-10T02:59:59Z");
      const nextMidnight = await createTask(OWNER, {
        title: "00:00 do dia seguinte",
      });
      await completeAt(nextMidnight.id, "2026-11-11T03:00:00Z");

      expect(await completedToday(TODAY)).toBe(1);
    });

    // CA3
    it("um dia que não é hoje devolve 0, mesmo com concluídas no dia pedido e hoje", async () => {
      const onPast = await createTask(OWNER, { title: "Concluída no dia 8" });
      await completeAt(onPast.id, "2026-11-08T15:00:00Z");
      const onFuture = await createTask(OWNER, {
        title: "Concluída no dia 11",
      });
      await completeAt(onFuture.id, "2026-11-11T15:00:00Z");
      const onToday = await createTask(OWNER, { title: "Concluída hoje" });
      await completeAt(onToday.id, "2026-11-10T15:00:00Z");

      expect(await completedToday(TODAY)).toBe(1);
      expect(await completedToday(TODAY, "2026-11-08")).toBe(0);
      expect(await completedToday(TODAY, "2026-11-11")).toBe(0);
    });

    // CA4
    it("acompanha a reabertura e a conclusão repetida", async () => {
      const today = todayInSaoPaulo();
      const doneNow = await createTask(OWNER, { title: "Feita agora" });
      await completeTask(OWNER, doneNow.id, today);
      expect(await completedToday(today)).toBe(1);

      await reopenTask(OWNER, doneNow.id);
      expect(await completedToday(today)).toBe(0);

      // Concluída ontem: concluir de novo mantém a data da primeira conclusão.
      const yesterday = await createTask(OWNER, { title: "Feita ontem" });
      await completeAt(
        yesterday.id,
        new Date(Date.now() - 24 * 60 * 60 * 1000),
      );
      await completeTask(OWNER, yesterday.id, today);
      expect(await completedToday(today)).toBe(0);

      // Reabrir e concluir hoje a põe na contagem.
      await reopenTask(OWNER, yesterday.id);
      await completeTask(OWNER, yesterday.id, today);
      expect(await completedToday(today)).toBe(1);
    });

    // CA5
    it("não conta as excluídas, nem pelo Limpar concluídas nem por deleteTask", async () => {
      const today = todayInSaoPaulo();
      const casa = await createList(OWNER, { name: "Casa" });
      const inList = await createTask(OWNER, {
        title: "Na lista",
        listId: casa.id,
      });
      const noList = await createTask(OWNER, { title: "Sem lista" });
      await completeTask(OWNER, inList.id, today);
      await completeTask(OWNER, noList.id, today);
      expect(await completedToday(today)).toBe(2);

      await deleteTask(OWNER, noList.id);
      expect(await completedToday(today)).toBe(1);

      await deleteCompletedInList(OWNER, casa.id);
      expect(await completedToday(today)).toBe(0);
    });
  });

  // #186: o contador "N concluídas nesta semana" da visão de hoje.
  describe("getDayAgenda: concluídas na semana", () => {
    async function doneAt(title: string, instant: string) {
      const created = await createTask(OWNER, { title });
      await getDb()
        .update(task)
        .set({ completedAt: new Date(instant) })
        .where(eq(task.id, created.id));
      return created;
    }

    async function completedThisWeek(today: string, date: string = today) {
      const agenda = await getDayAgenda(OWNER, {
        date,
        today,
        nowTime: "12:00",
      });
      return agenda.completedThisWeek;
    }

    // TODAY (terça, 10/11) está na semana de segunda 09/11 a domingo 15/11.
    it("conta de segunda a domingo, nas bordas em São Paulo, e só do usuário", async () => {
      await doneAt("Segunda 00:00", "2026-11-09T03:00:00Z");
      await doneAt("Hoje", "2026-11-10T15:00:00Z");
      await doneAt("Domingo 23:59:59", "2026-11-16T02:59:59Z");
      // Fora da semana: domingo anterior às 23:59:59 e a segunda seguinte às 00:00.
      await doneAt("Domingo anterior", "2026-11-09T02:59:59Z");
      await doneAt("Segunda seguinte", "2026-11-16T03:00:00Z");
      const theirs = await createTask(OTHER, { title: "De outro" });
      await getDb()
        .update(task)
        .set({ completedAt: new Date("2026-11-10T15:00:00Z") })
        .where(eq(task.id, theirs.id));

      expect(await completedThisWeek(TODAY)).toBe(3);
    });

    it("sem concluídas na semana, devolve 0", async () => {
      await doneAt("Semana passada", "2026-11-05T15:00:00Z");

      expect(await completedThisWeek(TODAY)).toBe(0);
    });

    it("não conta as excluídas", async () => {
      const today = todayInSaoPaulo();
      const gone = await createTask(OWNER, { title: "Excluída" });
      await completeTask(OWNER, gone.id, today);
      const kept = await createTask(OWNER, { title: "Mantida" });
      await completeTask(OWNER, kept.id, today);
      expect(await completedThisWeek(today)).toBe(2);

      await deleteTask(OWNER, gone.id);
      expect(await completedThisWeek(today)).toBe(1);
    });

    it("um dia que não é hoje devolve 0", async () => {
      await doneAt("Hoje", "2026-11-10T15:00:00Z");

      expect(await completedThisWeek(TODAY, "2026-11-11")).toBe(0);
      expect(await completedThisWeek(TODAY, "2026-11-03")).toBe(0);
    });
  });

  describe("getWeekAgenda", () => {
    it("devolve a semana de segunda a domingo com um evento de 3 dias em cada dia", async () => {
      await createEvent(OWNER, {
        title: "Viagem",
        allDay: true,
        startDate: "2026-11-12",
        startTime: null,
        endDate: "2026-11-14",
        endTime: null,
      });
      await createTask(OWNER, { title: "Domingo", dueDate: "2026-11-15" });
      await createTask(OWNER, {
        title: "Semana seguinte",
        dueDate: "2026-11-16",
      });

      const week = await getWeekAgenda(OWNER, {
        date: "2026-11-13",
        today: TODAY,
      });

      expect(week.start).toBe("2026-11-09");
      expect(week.days.map((day) => day.date)).toEqual([
        "2026-11-09",
        "2026-11-10",
        "2026-11-11",
        "2026-11-12",
        "2026-11-13",
        "2026-11-14",
        "2026-11-15",
      ]);
      expect(week.days.map((day) => titles(day.items))).toEqual([
        [],
        [],
        [],
        ["Viagem"],
        ["Viagem"],
        ["Viagem"],
        ["Domingo"],
      ]);
    });
  });

  describe("desempenho com um ano de dados", () => {
    it("responde o dia e a semana em menos de 1 s", async () => {
      // 3.650 tarefas (10 por dia) e 1.000 eventos ao longo de um ano.
      const tasks = Array.from({ length: 3650 }, (_, index) => ({
        userId: OWNER,
        title: `Tarefa ${index}`,
        dueDate: addDays("2026-01-01", Math.floor(index / 10)),
        dueTime: index % 2 ? "09:00" : null,
      }));
      const events = Array.from({ length: 1000 }, (_, index) => {
        const startDate = addDays("2026-01-01", Math.floor(index * 0.365));
        return {
          userId: OWNER,
          title: `Evento ${index}`,
          startDate,
          startTime: index % 3 ? "14:00" : null,
          endDate: index % 5 ? startDate : addDays(startDate, 2),
          endTime: index % 3 ? "15:00" : null,
        };
      });
      for (let i = 0; i < tasks.length; i += 500)
        await getDb()
          .insert(task)
          .values(tasks.slice(i, i + 500));
      for (let i = 0; i < events.length; i += 500)
        await getDb()
          .insert(event)
          .values(events.slice(i, i + 500));

      const startedWeek = performance.now();
      const week = await getWeekAgenda(OWNER, { date: TODAY, today: TODAY });
      const weekMs = performance.now() - startedWeek;

      const startedDay = performance.now();
      const day = await getDayAgenda(OWNER, {
        date: TODAY,
        today: TODAY,
        nowTime: "12:00",
      });
      const dayMs = performance.now() - startedDay;

      expect(week.days.flatMap((item) => item.items).length).toBeGreaterThan(0);
      expect(day.overdue.length).toBeGreaterThan(0);
      expect(weekMs).toBeLessThan(1000);
      expect(dayMs).toBeLessThan(1000);
    });
  });

  // SPEC-49, CA5 e CA9.
  describe("eventos recorrentes", () => {
    it("a semana mostra a ocorrência de uma série semanal antiga só no dia certo", async () => {
      // 10 semanas antes de 09/11 (segunda), numa quarta: 02/09/2026.
      await createEvent(OWNER, {
        title: "Feira",
        allDay: true,
        startDate: "2026-09-02",
        startTime: null,
        endDate: "2026-09-02",
        endTime: null,
        repeat: "weekly",
      });
      await createEvent(OWNER, {
        title: "Acabou",
        allDay: true,
        startDate: "2026-09-03",
        startTime: null,
        endDate: "2026-09-03",
        endTime: null,
        repeat: "weekly",
        repeatUntil: "2026-11-05",
      });

      const week = await getWeekAgenda(OWNER, { date: TODAY, today: TODAY });

      expect(week.days.map((day) => titles(day.items))).toEqual([
        [],
        [],
        ["Feira"],
        [],
        [],
        [],
        [],
      ]);
      expect(week.days[2].date).toBe("2026-11-11");
    });

    it("responde a semana com 50 séries diárias de um ano em menos de 1 s", async () => {
      const series = Array.from({ length: 50 }, (_, index) => ({
        userId: OWNER,
        title: `Série ${index}`,
        startDate: "2025-11-10",
        startTime: index % 2 ? "07:00" : null,
        endDate: "2025-11-10",
        endTime: index % 2 ? "07:30" : null,
        repeat: "daily" as const,
      }));
      await getDb().insert(event).values(series);

      const started = performance.now();
      const week = await getWeekAgenda(OWNER, { date: TODAY, today: TODAY });
      const elapsed = performance.now() - started;

      expect(week.days.every((day) => day.items.length === 50)).toBe(true);
      expect(elapsed).toBeLessThan(1000);
    });
  });

  // SPEC-52, CA3 e CA4.
  describe("getMonthAgenda", () => {
    function itemsOf(
      agenda: { days: { date: string; items: AgendaItem[] }[] },
      date: string,
    ) {
      return titles(agenda.days.find((day) => day.date === date)!.items);
    }

    it("devolve a grade com os itens de cada dia na ordem da SPEC-17", async () => {
      // Atravessa a virada de outubro para novembro.
      await createEvent(OWNER, {
        title: "Viagem",
        allDay: true,
        startDate: "2026-10-31",
        startTime: null,
        endDate: "2026-11-02",
        endTime: null,
      });
      await createEvent(OWNER, {
        title: "Feira",
        allDay: true,
        startDate: "2026-10-07",
        startTime: null,
        endDate: "2026-10-07",
        endTime: null,
        repeat: "weekly",
      });
      await createTask(OWNER, {
        title: "Aberta",
        dueDate: "2026-11-13",
        dueTime: "18:00",
      });
      const done = await createTask(OWNER, {
        title: "Feita",
        dueDate: "2026-11-13",
      });
      await completeTask(OWNER, done.id);
      await createTask(OWNER, { title: "Atrasada", dueDate: "2026-11-03" });
      await createTask(OWNER, { title: "Sem data" });
      await createTask(OTHER, { title: "De outro", dueDate: "2026-11-13" });

      const agenda = await getMonthAgenda(OWNER, {
        date: "2026-11-17",
        today: TODAY,
      });

      expect(agenda).toMatchObject({
        today: TODAY,
        month: "2026-11-01",
        start: "2026-10-26",
      });
      expect(agenda.days).toHaveLength(42);
      expect(agenda.days.at(-1)!.date).toBe("2026-12-06");
      for (const date of ["2026-10-31", "2026-11-01", "2026-11-02"])
        expect(itemsOf(agenda, date)).toContain("Viagem");
      // As abertas antes das concluídas (SPEC-128).
      expect(itemsOf(agenda, "2026-11-13")).toEqual(["Aberta", "Feita"]);
      // A atrasada fica no dia do vencimento, sem a seção de atrasadas.
      expect(itemsOf(agenda, "2026-11-03")).toEqual(["Atrasada"]);
      // A série semanal de quarta aparece em cada semana da grade.
      const wednesdays = agenda.days.filter((day) =>
        titles(day.items).includes("Feira"),
      );
      expect(wednesdays.map((day) => day.date)).toEqual([
        "2026-10-28",
        "2026-11-04",
        "2026-11-11",
        "2026-11-18",
        "2026-11-25",
        "2026-12-02",
      ]);
      expect(agenda.days.flatMap((day) => titles(day.items))).not.toContain(
        "Sem data",
      );
    });

    it("responde um mês com um ano de dados em menos de 1 s", async () => {
      const tasks = Array.from({ length: 365 }, (_, index) => ({
        userId: OWNER,
        title: `Tarefa ${index}`,
        dueDate: addDays("2026-01-01", index),
      }));
      const events = Array.from({ length: 365 }, (_, index) => ({
        userId: OWNER,
        title: `Evento ${index}`,
        startDate: addDays("2026-01-01", index),
        endDate: addDays("2026-01-01", index),
      }));
      const series = Array.from({ length: 20 }, (_, index) => ({
        userId: OWNER,
        title: `Série ${index}`,
        startDate: "2026-01-01",
        endDate: "2026-01-01",
        repeat: "daily" as const,
      }));
      await getDb().insert(task).values(tasks);
      await getDb()
        .insert(event)
        .values([...events, ...series]);

      const started = performance.now();
      const agenda = await getMonthAgenda(OWNER, {
        date: TODAY,
        today: TODAY,
      });
      const elapsed = performance.now() - started;

      expect(agenda.days.every((day) => day.items.length === 22)).toBe(true);
      expect(elapsed).toBeLessThan(1000);
    });
  });
});
