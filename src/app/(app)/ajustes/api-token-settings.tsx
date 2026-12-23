"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useState,
  useTransition,
  type FormEvent,
} from "react";

import { createApiToken, revokeApiToken } from "@/app/actions/api-tokens";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type {
  ApiToken,
  ApiTokenScope,
  CreatedApiToken,
} from "@/lib/api-tokens/types";

export const SAVE_ERROR = "Não foi possível salvar. Tente de novo.";
export const ONE_TIME_WARNING =
  "Copie agora: este token não será mostrado de novo.";
export const COPY_ERROR = "Não foi possível copiar. Selecione e copie o token.";

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

// Escopos do token (SPEC-121, ADR 0020): rótulo do rádio e texto da linha do token.
const SCOPE_OPTIONS: { value: ApiTokenScope; label: string }[] = [
  { value: "read", label: "Leitura" },
  { value: "read_complete", label: "Leitura e conclusão" },
];

export const SCOPE_TEXT: Record<ApiTokenScope, string> = {
  read: "leitura",
  read_complete: "leitura e conclusão",
};

// "dd/mm/aaaa HH:mm" no fuso do app.
export function formatDateTime(date: Date): string {
  return dateTime.format(date).replace(",", "");
}

// Datas como dados, em mono (docs/design.md, "Números como dados"; SPEC-95).
function TokenDate({ date }: { date: Date }) {
  return (
    <time dateTime={date.toISOString()} className="font-mono">
      {formatDateTime(date)}
    </time>
  );
}

function firstError(errors: Record<string, string[]>) {
  return Object.values(errors)[0]?.[0] ?? SAVE_ERROR;
}

type ApiTokenSettingsProps = {
  // Lista dos tokens ativos, vinda do servidor; o refresh() das actions a renova.
  initialTokens: ApiToken[];
};

// Seção Tokens de API dos Ajustes (SPEC-69): gera um token, mostrado inteiro uma única vez,
// lista os ativos e revoga cada um com confirmação na própria linha.
export function ApiTokenSettings({ initialTokens }: ApiTokenSettingsProps) {
  const router = useRouter();
  const [created, setCreated] = useState<{
    id: string;
    token: string;
  } | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <NewTokenForm
        onCreated={(createdToken) => {
          setListError(null);
          setCreated({
            id: createdToken.apiToken.id,
            token: createdToken.token,
          });
        }}
      />
      {created && (
        <CreatedToken token={created.token} onClose={() => setCreated(null)} />
      )}
      {listError && (
        <p role="alert" className="text-sm text-destructive">
          {listError}
        </p>
      )}
      {initialTokens.length === 0 ? (
        <p className="text-muted-foreground">Nenhum token ativo.</p>
      ) : (
        <ul aria-label="Tokens ativos" className="space-y-2">
          {initialTokens.map((token) => (
            <TokenRow
              key={token.id}
              token={token}
              onRevoked={() => {
                setListError(null);
                // O quadro de cópia some se o token exibido for o revogado (#221).
                setCreated((current) =>
                  current?.id === token.id ? null : current,
                );
              }}
              onError={(message, notFound) => {
                setListError(message);
                // O token pode ter sido revogado em outra aba: a lista volta a refletir o banco.
                if (notFound) router.refresh();
              }}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function NewTokenForm({
  onCreated,
}: {
  onCreated: (created: CreatedApiToken) => void;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const [scope, setScope] = useState<ApiTokenScope>("read");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const result = await createApiToken({ name, scope });
        if (!result.ok) {
          setError(firstError(result.errors));
          return;
        }
        setName("");
        setScope("read");
        onCreated(result.data);
      } catch {
        setError(SAVE_ERROR);
      }
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-wrap items-start gap-2"
      noValidate
    >
      <div className="min-w-0 flex-1 space-y-1">
        <Label htmlFor={id}>Nome do token</Label>
        <Input
          id={id}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
          placeholder="Ex.: App de leitura"
          autoComplete="off"
          readOnly={isPending}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        {error && (
          <p id={`${id}-error`} className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      {/* Escopo fixo depois da criação; "Leitura" por padrão (SPEC-121). Mesmo padrão do
          grupo Tema (theme-settings.tsx). Vem antes do botão para a ordem de tabulação
          seguir a de leitura. */}
      <fieldset className="basis-full space-y-1" disabled={isPending}>
        <legend className="text-sm font-medium">Escopo</legend>
        <div className="flex flex-wrap gap-4">
          {SCOPE_OPTIONS.map((option) => (
            <label
              key={option.value}
              htmlFor={`${id}-scope-${option.value}`}
              className="flex min-h-11 items-center gap-2 text-sm"
            >
              <input
                id={`${id}-scope-${option.value}`}
                type="radio"
                name={`${id}-scope`}
                value={option.value}
                checked={scope === option.value}
                onChange={() => {
                  setScope(option.value);
                  setError(null);
                }}
                // Rádio quadrado: o nativo do navegador é redondo.
                className="size-4 shrink-0 appearance-none border border-input bg-transparent bg-clip-content p-[3px] checked:border-primary checked:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
      <Button type="submit" className="mt-6" disabled={isPending}>
        Gerar token
      </Button>
    </form>
  );
}

// O token inteiro só existe no estado deste quadro: fechar, recarregar ou sair o descarta.
function CreatedToken({
  token,
  onClose,
}: {
  token: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
    } catch {
      setCopyError(true);
    }
  }

  return (
    <section
      aria-label="Token gerado"
      className="space-y-2 border border-rule p-3"
    >
      <p className="font-medium">{ONE_TIME_WARNING}</p>
      <code
        data-testid="created-token"
        className="block bg-muted p-2 font-mono text-sm break-all"
      >
        {token}
      </code>
      {copyError && (
        <p role="alert" className="text-sm text-destructive">
          {COPY_ERROR}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={copy}>
          {copied ? "Copiado" : "Copiar"}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onClose}>
          Fechar
        </Button>
      </div>
    </section>
  );
}

function TokenRow({
  token,
  onRevoked,
  onError,
}: {
  token: ApiToken;
  onRevoked: () => void;
  onError: (message: string, notFound: boolean) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();

  function confirmRevoke() {
    startTransition(async () => {
      try {
        const result = await revokeApiToken(token.id);
        if (result.ok) {
          onRevoked();
          return;
        }
        setConfirming(false);
        onError(firstError(result.errors), true);
      } catch {
        onError(SAVE_ERROR, false);
      }
    });
  }

  return (
    <li className="space-y-2 border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <p className="wrap-anywhere">
            {token.name}{" "}
            <code className="text-sm text-muted-foreground">
              {token.prefix}…
            </code>
          </p>
          <p className="text-sm text-muted-foreground">
            Criado em <TokenDate date={token.createdAt} /> · Último uso:{" "}
            {token.lastUsedAt ? <TokenDate date={token.lastUsedAt} /> : "nunca"}{" "}
            · Escopo: {SCOPE_TEXT[token.scope]}
          </p>
        </div>
        {!confirming && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setConfirming(true)}
            disabled={isPending}
          >
            Revogar
          </Button>
        )}
      </div>
      {confirming && (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm">
            Revogar o token &quot;{token.name}&quot;? O outro app perde o
            acesso.
          </p>
          <Button
            variant="destructive"
            size="sm"
            onClick={confirmRevoke}
            disabled={isPending}
            autoFocus
          >
            Confirmar revogação
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setConfirming(false)}
            disabled={isPending}
          >
            Cancelar
          </Button>
        </div>
      )}
    </li>
  );
}
