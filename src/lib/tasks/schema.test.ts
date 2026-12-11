// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  REPEAT_UNTIL_BEFORE_START,
  REPEAT_UNTIL_WITHOUT_REPEAT,
} from "@/lib/events/recurrence";

import {
  addChecklistItemInput,
  createTaskInput,
  fieldErrors,
  listTasksInput,
  REPEAT_NEEDS_DATE,
  REPEAT_NEEDS_DUE,
  updateTaskInput,
} from "./schema";

function errorsOf(result: ReturnType<typeof createTaskInput.safeParse>) {
  if (result.success) throw new Error("esperava erro de validação");
  return fieldErrors(result.error);
}

describe("createTaskInput", () => {
  it("aceita uma tarefa completa e tira os espaços das pontas do título", () => {
    const result = createTaskInput.safeParse({
      title: "  Pagar a conta de luz  ",
      description: "Vence no dia 10",
      dueDate: "2026-11-10",
      dueTime: "09:30",
    });

    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      title: "Pagar a conta de luz",
      description: "Vence no dia 10",
      dueDate: "2026-11-10",
      dueTime: "09:30",
    });
  });

  it("aceita só o título", () => {
    expect(createTaskInput.safeParse({ title: "Ler" }).success).toBe(true);
  });

  it("aceita data sem hora", () => {
    const result = createTaskInput.safeParse({
      title: "Ler",
      dueDate: "2026-11-10",
      dueTime: null,
    });
    expect(result.success).toBe(true);
  });

  it("transforma a descrição vazia em null", () => {
    const result = createTaskInput.safeParse({ title: "Ler", description: "" });
    expect(result.data?.description).toBeNull();
  });

  it("aceita título com 200 caracteres e descrição com 5.000", () => {
    const result = createTaskInput.safeParse({
      title: "a".repeat(200),
      description: "b".repeat(5000),
    });
    expect(result.success).toBe(true);
  });

  it.each([
    ["vazio", ""],
    ["só com espaços", "   "],
    ["com 201 caracteres", "a".repeat(201)],
  ])("recusa título %s", (_, title) => {
    const errors = errorsOf(createTaskInput.safeParse({ title }));
    expect(Object.keys(errors)).toEqual(["title"]);
  });

  it("recusa título ausente", () => {
    expect(errorsOf(createTaskInput.safeParse({})).title).toEqual([
      "Informe o título.",
    ]);
  });

  it("recusa descrição com 5.001 caracteres", () => {
    const errors = errorsOf(
      createTaskInput.safeParse({
        title: "Ler",
        description: "b".repeat(5001),
      }),
    );
    expect(errors.description).toEqual([
      "A descrição tem no máximo 5000 caracteres.",
    ]);
  });

  it.each(["2026-13-01", "2026-02-30", "10/11/2026", "2026-1-5"])(
    "recusa a data %s",
    (dueDate) => {
      const errors = errorsOf(
        createTaskInput.safeParse({ title: "Ler", dueDate }),
      );
      expect(Object.keys(errors)).toEqual(["dueDate"]);
    },
  );

  it.each(["25:00", "12:60", "9:30", "09:30:00"])(
    "recusa a hora %s",
    (dueTime) => {
      const errors = errorsOf(
        createTaskInput.safeParse({
          title: "Ler",
          dueDate: "2026-11-10",
          dueTime,
        }),
      );
      expect(Object.keys(errors)).toEqual(["dueTime"]);
    },
  );

  it.each([
    ["sem data", undefined],
    ["com data nula", null],
  ])("recusa hora %s", (_, dueDate) => {
    const errors = errorsOf(
      createTaskInput.safeParse({ title: "Ler", dueDate, dueTime: "09:30" }),
    );
    expect(errors.dueTime).toEqual(["Informe a data para usar uma hora."]);
  });

  it("devolve os erros de vários campos de uma vez", () => {
    const errors = errorsOf(
      createTaskInput.safeParse({ title: "", dueDate: "2026-13-01" }),
    );
    expect(Object.keys(errors).sort()).toEqual(["dueDate", "title"]);
  });
});

describe("updateTaskInput", () => {
  it("aceita só o id e um campo", () => {
    const result = updateTaskInput.safeParse({ id: "abc", title: " Novo " });
    expect(result.data).toEqual({ id: "abc", title: "Novo" });
  });

  it("aceita dueDate null para limpar o vencimento", () => {
    const result = updateTaskInput.safeParse({ id: "abc", dueDate: null });
    expect(result.data).toEqual({ id: "abc", dueDate: null });
  });

  it("recusa id ausente", () => {
    const result = updateTaskInput.safeParse({ title: "Novo" });
    expect(result.success).toBe(false);
    if (!result.success) expect(fieldErrors(result.error).id).toBeDefined();
  });

  it("aplica as mesmas regras de campo da criação", () => {
    const result = updateTaskInput.safeParse({ id: "abc", title: "" });
    expect(result.success).toBe(false);
  });

  it("recusa uma hora enviada sem a data", () => {
    const result = updateTaskInput.safeParse({ id: "abc", dueTime: "09:30" });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(fieldErrors(result.error).dueTime).toEqual([
        "Informe a data para usar uma hora.",
      ]);
  });
});

// #176, CA2 e CA3: a prioridade na criação e na edição.
describe("prioridade", () => {
  const inputs = [
    ["createTaskInput", createTaskInput, { title: "Ler" }],
    ["updateTaskInput", updateTaskInput, { id: "abc" }],
  ] as const;

  it.each(inputs)(
    "%s aceita as três prioridades e a ausência dela",
    (_, schema, base) => {
      for (const priority of ["high", "medium", "low"]) {
        expect(schema.safeParse({ ...base, priority }).data).toEqual({
          ...base,
          priority,
        });
      }
      expect(schema.safeParse(base).data).toEqual(base);
    },
  );

  it.each(inputs)("%s recusa um valor fora das três", (_, schema, base) => {
    for (const priority of ["urgent", "", null]) {
      const result = schema.safeParse({ ...base, priority });
      expect(result.success).toBe(false);
      expect(fieldErrors(result.error!).priority).toEqual([
        "Prioridade inválida.",
      ]);
    }
  });
});

// SPEC-51, CA2: regras da repetição.
describe("repetição", () => {
  const due = { title: "Regar as plantas", dueDate: "2026-11-09" };

  it("aceita tarefa com data, Toda semana e Até válido", () => {
    const result = createTaskInput.safeParse({
      ...due,
      repeat: "weekly",
      repeatUntil: "2026-12-20",
    });
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({
      repeat: "weekly",
      repeatUntil: "2026-12-20",
    });
  });

  it("aceita o Até no próprio dia do vencimento", () => {
    const result = createTaskInput.safeParse({
      ...due,
      repeat: "daily",
      repeatUntil: "2026-11-09",
    });
    expect(result.success).toBe(true);
  });

  it("recusa o Até antes da data", () => {
    const errors = errorsOf(
      createTaskInput.safeParse({
        ...due,
        repeat: "weekly",
        repeatUntil: "2026-11-08",
      }),
    );
    expect(errors.repeatUntil).toEqual([REPEAT_UNTIL_BEFORE_START]);
  });

  it("recusa o Até sem repetição", () => {
    const errors = errorsOf(
      createTaskInput.safeParse({
        ...due,
        repeat: null,
        repeatUntil: "2026-12-20",
      }),
    );
    expect(errors.repeatUntil).toEqual([REPEAT_UNTIL_WITHOUT_REPEAT]);
  });

  it("recusa repetição sem data", () => {
    const errors = errorsOf(
      createTaskInput.safeParse({ title: "Regar", repeat: "daily" }),
    );
    expect(errors.repeat).toEqual([REPEAT_NEEDS_DATE]);
  });

  it("recusa uma repetição desconhecida", () => {
    const errors = errorsOf(
      createTaskInput.safeParse({ ...due, repeat: "hourly" }),
    );
    expect(errors.repeat).toEqual(["Repetição inválida."]);
  });

  it("na edição parcial, recusa a repetição enviada sem a data", () => {
    const result = updateTaskInput.safeParse({ id: "abc", repeat: "weekly" });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(fieldErrors(result.error).repeat).toEqual([REPEAT_NEEDS_DUE]);
  });

  it("na edição parcial, aceita tirar a repetição sem mandar a data", () => {
    const result = updateTaskInput.safeParse({
      id: "abc",
      repeat: null,
      repeatUntil: null,
    });
    expect(result.success).toBe(true);
  });

  it("na edição parcial, aceita a repetição com a data", () => {
    const result = updateTaskInput.safeParse({
      id: "abc",
      dueDate: "2026-11-09",
      repeat: "monthly",
    });
    expect(result.success).toBe(true);
  });
});

describe("listTasksInput", () => {
  it("usa as abertas por padrão", () => {
    expect(listTasksInput.parse(undefined)).toEqual({ status: "open" });
    expect(listTasksInput.parse({})).toEqual({ status: "open" });
  });

  it("recusa um status desconhecido", () => {
    expect(listTasksInput.safeParse({ status: "all" }).success).toBe(false);
  });
});

// #180, CA1 e CA2
describe("addChecklistItemInput", () => {
  const parse = (text: string) =>
    addChecklistItemInput.safeParse({ taskId: "t1", text });

  it.each([
    ["a", "a"],
    ["  Encaixotar  ", "Encaixotar"],
    [` ${"a".repeat(200)} `, "a".repeat(200)],
  ])("aceita de 1 a 200 caracteres, sem os espaços das pontas (%#)", (t, v) => {
    expect(parse(t).data?.text).toBe(v);
  });

  it.each([
    ["", "Informe o item."],
    ["   ", "Informe o item."],
    ["a".repeat(201), "O item tem no máximo 200 caracteres."],
  ])("recusa o texto inválido (%#)", (text, message) => {
    const result = parse(text);

    expect(result.success).toBe(false);
    expect(fieldErrors(result.error!)).toEqual({ text: [message] });
  });
});
