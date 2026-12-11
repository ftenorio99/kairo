import { describe, expect, it } from "vitest";

import { escapeCsvField, neutralizeFormula, tasksToCsv } from "./csv";

const base = {
  title: "Pagar a luz",
  description: null,
  listName: null,
  dueDate: null,
  completed: false,
};

describe("escapeCsvField", () => {
  it("deixa o texto simples como está", () => {
    expect(escapeCsvField("Pão")).toBe("Pão");
  });

  it.each([
    ["a,b", '"a,b"'],
    ['diz "oi"', '"diz ""oi"""'],
    ["linha1\nlinha2", '"linha1\nlinha2"'],
    ["linha1\r\nlinha2", '"linha1\r\nlinha2"'],
  ])("coloca %j entre aspas", (input, expected) => {
    expect(escapeCsvField(input)).toBe(expected);
  });
});

describe("neutralizeFormula", () => {
  it.each(["=SOMA(A1)", "+1", "-1", "@cmd", "\tx", "\rx"])(
    "prefixa %j com apóstrofo",
    (input) => {
      expect(neutralizeFormula(input)).toBe(`'${input}`);
    },
  );

  it("não mexe em texto comum nem em sinal no meio", () => {
    expect(neutralizeFormula("a=b")).toBe("a=b");
    expect(neutralizeFormula("Pão")).toBe("Pão");
  });
});

describe("tasksToCsv", () => {
  it("começa com BOM e o cabeçalho, e termina com quebra de linha CRLF", () => {
    const csv = tasksToCsv([]);
    expect(csv).toBe("﻿título,descrição,lista,vencimento,concluída\r\n");
  });

  it("escreve uma linha por tarefa com vencimento AAAA-MM-DD e concluída sim/não", () => {
    const csv = tasksToCsv([
      {
        title: "Pagar a luz",
        description: "Vence dia 10",
        listName: "Casa",
        dueDate: "2026-11-10",
        completed: true,
      },
      base,
    ]);
    expect(csv.split("\r\n")).toEqual([
      "﻿título,descrição,lista,vencimento,concluída",
      "Pagar a luz,Vence dia 10,Casa,2026-11-10,sim",
      "Pagar a luz,,,,não",
      "",
    ]);
  });

  it("escapa vírgula, aspas e quebra de linha, e neutraliza fórmulas", () => {
    const csv = tasksToCsv([
      {
        ...base,
        title: "=1+1",
        description: 'a, "b"\nc',
        listName: "@casa",
      },
    ]);
    expect(csv).toContain('\'=1+1,"a, ""b""\nc",\'@casa,,não\r\n');
  });

  it("neutraliza antes de colocar entre aspas quando há vírgula", () => {
    const csv = tasksToCsv([{ ...base, title: "=A1,B1" }]);
    expect(csv).toContain('"\'=A1,B1",,,,não');
  });
});
