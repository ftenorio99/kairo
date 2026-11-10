"use client";

import { useState } from "react";

import { Sheet } from "@/components/ui/sheet";

import { EventForm, type EventFormInitial } from "./event-form";

// Criação (SPEC-93, CA10): a linha cria como antes; "Mais detalhes" abre o painel "Novo
// evento" com o que já foi preenchido.
export function NewEvent({
  today,
  allDayTime,
}: {
  today: string;
  allDayTime: string | null;
}) {
  const [initial, setInitial] = useState<EventFormInitial | null>(null);
  // Recria a linha depois de criar pelo painel, para os valores levados para lá saírem dela.
  const [round, setRound] = useState(0);

  return (
    <section aria-label="Novo evento">
      <EventForm
        key={round}
        mode="create"
        today={today}
        allDayTime={allDayTime}
        onMoreDetails={setInitial}
      />
      <Sheet
        open={initial !== null}
        onOpenChange={(open) => {
          if (!open) setInitial(null);
        }}
        title="Novo evento"
      >
        {initial && (
          <EventForm
            mode="create"
            detailed
            initial={initial}
            today={today}
            allDayTime={allDayTime}
            onDone={() => {
              setInitial(null);
              setRound((value) => value + 1);
            }}
            onCancel={() => setInitial(null)}
          />
        )}
      </Sheet>
    </section>
  );
}
