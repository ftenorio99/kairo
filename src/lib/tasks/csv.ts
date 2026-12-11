// Exportação de tarefas em CSV (RFC 4180, UTF-8). Funções puras: a consulta fica no serviço.

export type CsvTask = {
  title: string;
  description: string | null;
  listName: string | null;
  dueDate: string | null;
  completed: boolean;
};

// Com BOM, o Excel reconhece o UTF-8 e não estraga os acentos.
const BOM = "﻿";
const HEADER = ["título", "descrição", "lista", "vencimento", "concluída"];

// Planilhas tratam como fórmula a célula que começa com estes caracteres; o apóstrofo a
// transforma em texto. Tab e CR também contam, porque algumas planilhas os ignoram no início.
const FORMULA_START = /^[=+\-@\t\r]/;

export function neutralizeFormula(value: string): string {
  return FORMULA_START.test(value) ? `'${value}` : value;
}

// Campo com vírgula, aspas ou quebra de linha vai entre aspas, e as aspas internas dobram.
export function escapeCsvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function textCell(value: string | null): string {
  return escapeCsvField(neutralizeFormula(value ?? ""));
}

export function tasksToCsv(tasks: CsvTask[]): string {
  const rows = tasks.map((item) =>
    [
      textCell(item.title),
      textCell(item.description),
      textCell(item.listName),
      item.dueDate ?? "",
      item.completed ? "sim" : "não",
    ].join(","),
  );
  return BOM + [HEADER.join(","), ...rows].join("\r\n") + "\r\n";
}
