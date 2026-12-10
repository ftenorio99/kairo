"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type KeyboardEvent,
} from "react";

import { interpretCapture } from "@/app/actions/capture";
import { createEvent } from "@/app/actions/events";
import { createTask } from "@/app/actions/tasks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  describeInterpretation,
  toEventInput,
  toTaskInput,
  type Interpretation,
} from "@/lib/capture/interpretation";
import { todayInSaoPaulo } from "@/lib/tasks/format";
import { taskTitle } from "@/lib/tasks/schema";

export const CAPTURE_ERROR = "Não foi possível adicionar a tarefa.";
export const EVENT_CAPTURE_ERROR = "Não foi possível adicionar o evento.";
export const TASK_SAVED = "Tarefa adicionada.";
export const EVENT_SAVED = "Evento adicionado.";
export const CAPTURE_FALLBACK =
  "Não deu para interpretar a frase: ela foi salva como tarefa na caixa de entrada.";

// Captura rápida (F13, SPEC-71) com linguagem natural (F14, SPEC-74): a frase vai para a
// IA, que devolve tipo, título, data e hora, e o usuário confirma antes de salvar. Se a IA
// falhar, a frase vira o título de uma tarefa na caixa de entrada, como na F13.
export function QuickCapture() {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  // O isPending só muda depois de renderizar: a ref barra o segundo Enter na hora.
  const sending = useRef(false);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [interpreting, setInterpreting] = useState(false);
  const [pending, setPending] = useState<Interpretation | null>(null);
  const [isPending, startTransition] = useTransition();

  // O painel abre com o foco no "Salvar": Enter confirma e Esc cancela. O botão só recebe o
  // foco depois que a transição termina, porque até lá ele está desabilitado.
  const panelOpen = pending !== null;
  useEffect(() => {
    if (panelOpen && !isPending) saveRef.current?.focus();
  }, [panelOpen, isPending]);

  function finish(message: string) {
    setTitle("");
    setError(null);
    setPending(null);
    setStatus(message);
  }

  // Volta à F13: a frase vira uma tarefa na caixa de entrada, sem confirmação.
  async function saveFallback(phrase: string) {
    try {
      const result = await createTask({ title: phrase });
      if (!result.ok) {
        setError(result.errors.title?.[0] ?? CAPTURE_ERROR);
        return;
      }
      finish(CAPTURE_FALLBACK);
    } catch {
      setError(CAPTURE_ERROR);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || pending) return;

    const parsed = taskTitle.safeParse(title);
    if (!parsed.success) {
      setStatus("");
      setError(parsed.error.issues[0]?.message ?? CAPTURE_ERROR);
      return;
    }

    sending.current = true;
    setInterpreting(true);
    startTransition(async () => {
      try {
        let result: Awaited<ReturnType<typeof interpretCapture>>;
        try {
          result = await interpretCapture(parsed.data);
        } catch {
          result = { ok: false };
        }

        if (result.ok) {
          setError(null);
          setStatus("");
          setPending(result.data);
          return;
        }
        await saveFallback(parsed.data);
        inputRef.current?.focus();
      } finally {
        sending.current = false;
        setInterpreting(false);
      }
    });
  }

  function cancel() {
    setPending(null);
    inputRef.current?.focus();
  }

  function save() {
    if (!pending || sending.current) return;
    const interpretation = pending;

    sending.current = true;
    startTransition(async () => {
      try {
        if (interpretation.kind === "task") {
          const result = await createTask(toTaskInput(interpretation));
          if (!result.ok) {
            setError(CAPTURE_ERROR);
            return;
          }
          finish(TASK_SAVED);
        } else {
          const result = await createEvent(toEventInput(interpretation));
          if (!result.ok) {
            setError(EVENT_CAPTURE_ERROR);
            return;
          }
          finish(EVENT_SAVED);
        }
        inputRef.current?.focus();
      } catch {
        setError(
          interpretation.kind === "task" ? CAPTURE_ERROR : EVENT_CAPTURE_ERROR,
        );
      } finally {
        sending.current = false;
      }
    });
  }

  function handlePanelKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Escape") return;
    event.preventDefault();
    cancel();
  }

  const summary = pending
    ? describeInterpretation(pending, todayInSaoPaulo())
    : null;

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="mx-auto w-full max-w-[840px] space-y-1 px-4 pt-4 pb-0 md:px-8 md:pt-6"
    >
      <div className="flex gap-2">
        <Input
          ref={inputRef}
          id={`${id}-title`}
          aria-label="Captura rápida"
          placeholder="Anotar uma tarefa…"
          autoComplete="off"
          value={title}
          readOnly={interpreting}
          onChange={(event) => {
            setTitle(event.target.value);
            // A interpretação era da frase anterior.
            setPending(null);
            setStatus("");
            setError(null);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          // Sem contorno lateral/superior em repouso, com fio inferior discreto (SPEC-114).
          // O foco e o erro continuam com o contorno completo do Input.
          className="h-9 border-transparent border-b-border"
        />
        <Button type="submit" disabled={isPending} className="h-9">
          {interpreting ? "Interpretando…" : "Adicionar"}
        </Button>
      </div>
      {summary ? (
        <div
          role="group"
          aria-label="Confirmar captura"
          // Sem atalhos de teclado enquanto a confirmação está aberta (#133).
          data-shortcuts-blocked=""
          onKeyDown={handlePanelKey}
          className="flex flex-wrap items-center gap-2 border border-rule bg-card p-2 text-sm"
        >
          <p className="min-w-0 flex-1">
            <span className="font-medium">{summary.kind}</span>
            {" · "}
            <span>{summary.title}</span>
            {" · "}
            <span className="font-mono text-muted-foreground">
              {summary.when}
            </span>
          </p>
          <div className="flex gap-2">
            <Button
              ref={saveRef}
              type="button"
              size="sm"
              onClick={save}
              disabled={isPending}
            >
              Salvar
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={cancel}
              disabled={isPending}
            >
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {status}
      </p>
    </form>
  );
}
