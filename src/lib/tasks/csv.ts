// CSV das tarefas para a exportação pela API (SPEC-185, ADR 0016): UTF-8 com BOM, separador
// vírgula, CRLF e cabeçalho na primeira linha (RFC 4180).

export type TaskExportRow = {
  title: string;
  description: string | null;
  listName: string | null;
  // AAAA-MM-DD (ADR 0004), sem a hora.
  dueDate: string | null;
  completed: boolean;
};

const BOM = "﻿";
const HEADER = ["titulo", "descricao", "lista", "vencimento", "concluida"];
const FORMULA_START = /^[=+\-@\t\r]/;

// Um campo do CSV. Com neutralize, o texto que começa como fórmula (=, +, -, @, tabulação
// ou CR) ganha um apóstrofo na frente, a mitigação da OWASP para CSV injection. Depois vem
// o escape do RFC 4180: vírgula, aspas ou quebra de linha pedem aspas, com as internas dobradas.
export function csvField(
  value: string,
  { neutralize }: { neutralize: boolean },
): string {
  const text = neutralize && FORMULA_START.test(value) ? `'${value}` : value;
  if (!/[",\r\n]/.test(text)) return text;
  return `"${text.replaceAll('"', '""')}"`;
}

export function toTasksCsv(rows: TaskExportRow[]): string {
  const lines = rows.map((row) =>
    [
      csvField(row.title, { neutralize: true }),
      csvField(row.description ?? "", { neutralize: true }),
      csvField(row.listName ?? "", { neutralize: true }),
      csvField(row.dueDate ?? "", { neutralize: false }),
      csvField(row.completed ? "sim" : "não", { neutralize: false }),
    ].join(","),
  );
  return BOM + [HEADER.join(","), ...lines].join("\r\n") + "\r\n";
}
