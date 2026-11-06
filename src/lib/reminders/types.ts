// Lembrete como as telas e as actions o veem (SPEC-26): uma antecedência em minutos, para
// itens com hora, ou "day-before", para itens sem hora.
export type ReminderValue = number | "day-before";

export type ReminderTarget = { kind: "event" | "task"; id: string };
