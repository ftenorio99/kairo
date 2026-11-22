import { cn } from "cn";

// Linha da agenda (SPEC-93, SPEC-113): no computador (`md`), coluna de horário de 12
// caracteres, coluna da caixa (vazia nos eventos) e o conteúdo; no celular, o horário
// vai acima do título para não espremer o texto.
export const ROW_CLASS =
  "grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-x-3 gap-y-1 border bg-card p-3 md:grid-cols-[12ch_1rem_minmax(0,1fr)] md:gap-y-0";

// O horário em mono, alinhado como coluna de tabela no computador. No celular, ocupa a
// primeira linha acima do conteúdo e some quando vazio.
export function TimeCell({ label }: { label: string | null }) {
  return (
    <span
      data-slot="time-cell"
      className={cn(
        "col-start-2 row-start-1 text-xs wrap-break-word text-muted-foreground font-mono tabular-nums md:col-start-1 md:pt-0.5 md:text-sm",
        !label && "hidden md:block",
      )}
    >
      {label}
    </span>
  );
}
