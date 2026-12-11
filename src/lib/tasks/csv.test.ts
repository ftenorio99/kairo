import { describe, expect, it } from "vitest";

import { csvField, toTasksCsv } from "./csv";

const plain = { neutralize: false };
const safe = { neutralize: true };

describe("csvField", () => {
  // SPEC-185, CA6.
  it("deixa sem aspas o campo sem caracteres especiais", () => {
    expect(csvField("Comprar pão", plain)).toBe("Comprar pão");
  });

  it.each([
    ["a,b", '"a,b"'],
    ["a\nb", '"a\nb"'],
    ["a\rb", '"a\rb"'],
    ['Diz "oi"', '"Diz ""oi"""'],
  ])("coloca %j entre aspas", (input, expected) => {
    expect(csvField(input, plain)).toBe(expected);
  });

  // SPEC-185, CA7.
  it.each([
    ["=SOMA(A1)", "'=SOMA(A1)"],
    ["+55", "'+55"],
    ["-x", "'-x"],
    ["@cmd", "'@cmd"],
    ["\tx", "'\tx"],
    ["\rx", `"'\rx"`],
  ])("prefixa o apóstrofo em %j", (input, expected) => {
    expect(csvField(input, safe)).toBe(expected);
  });

  it("neutraliza antes de escapar", () => {
    expect(csvField("=1,2", safe)).toBe(`"'=1,2"`);
    expect(csvField("=SOMA(A1)", safe)).toBe("'=SOMA(A1)");
  });

  it("não muda o campo com o caractere no meio nem sem neutralizar", () => {
    expect(csvField("a=b", safe)).toBe("a=b");
    expect(csvField("-x", plain)).toBe("-x");
  });
});

describe("toTasksCsv", () => {
  // SPEC-185, CA5.
  it("sem tarefas, devolve só o BOM e o cabeçalho", () => {
    expect(toTasksCsv([])).toBe(
      "﻿titulo,descricao,lista,vencimento,concluida\r\n",
    );
  });

  // SPEC-185, CA2 e CA4.
  it("escreve uma linha por tarefa, todas terminadas em CRLF", () => {
    const csv = toTasksCsv([
      {
        title: "Pagar a luz",
        description: "Linha 1\nLinha 2",
        listName: "Casa",
        dueDate: "2026-11-10",
        completed: true,
      },
      {
        title: "=cmd",
        description: null,
        listName: null,
        dueDate: null,
        completed: false,
      },
    ]);
    expect(csv).toBe(
      "﻿titulo,descricao,lista,vencimento,concluida\r\n" +
        'Pagar a luz,"Linha 1\nLinha 2",Casa,2026-11-10,sim\r\n' +
        "'=cmd,,,,não\r\n",
    );
  });

  // SPEC-185, CA7: a neutralização vale para titulo, descricao e lista.
  it("neutraliza fórmula em titulo, descricao e lista", () => {
    const csv = toTasksCsv([
      {
        title: "-a",
        description: "+1",
        listName: "@x",
        dueDate: null,
        completed: false,
      },
      {
        title: "b",
        description: "=a,b",
        listName: "=y",
        dueDate: null,
        completed: false,
      },
    ]);
    expect(csv).toBe(
      "﻿titulo,descricao,lista,vencimento,concluida\r\n" +
        "'-a,'+1,'@x,,não\r\n" +
        `b,"'=a,b",'=y,,não\r\n`,
    );
  });
});
