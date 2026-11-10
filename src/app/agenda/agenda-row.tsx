// Linha da agenda (SPEC-93): coluna de horário de 12 caracteres, a coluna da caixa (vazia
// nos eventos) e o conteúdo, para os títulos começarem todos na mesma posição.
export const ROW_CLASS =
  "grid grid-cols-[12ch_1rem_minmax(0,1fr)] items-start gap-x-3 border bg-card p-3";

// O horário em mono, alinhado como coluna de tabela. Um rótulo maior que a coluna
// ("a partir das 09:00") quebra dentro dela; sem rótulo, a coluna fica vazia.
export function TimeCell({ label }: { label: string | null }) {
  return (
    <span
      data-slot="time-cell"
      className="pt-0.5 text-sm wrap-break-word text-muted-foreground font-mono tabular-nums"
    >
      {label}
    </span>
  );
}
