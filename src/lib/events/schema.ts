import { z } from "zod";

import {
  REPEAT_UNTIL_BEFORE_START,
  REPEAT_UNTIL_WITHOUT_REPEAT,
  repeatSpanError,
} from "@/lib/events/recurrence";
import { REPEAT_VALUES } from "@/lib/events/types";
import { reminderScheduleError, remindersInput } from "@/lib/reminders/schema";
import { DESCRIPTION_MAX, TITLE_MAX } from "@/lib/tasks/schema";

export { fieldErrors } from "@/lib/tasks/schema";

export const LOCATION_MAX = 500;

export const END_BEFORE_START = "O fim precisa ser depois do início.";
export const ALL_DAY_WITH_TIME = "Evento de dia inteiro não tem hora.";
// As mensagens do Até moram na recorrência, que as tarefas também usam (SPEC-51).
export { REPEAT_UNTIL_BEFORE_START, REPEAT_UNTIL_WITHOUT_REPEAT };

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const TIME_ERROR = "Use uma hora válida no formato HH:MM.";
const DATE_ERROR = "Use uma data válida no formato AAAA-MM-DD.";

const title = z
  .string({ error: "Informe o título." })
  .trim()
  .min(1, { error: "Informe o título." })
  .max(TITLE_MAX, { error: `O título tem no máximo ${TITLE_MAX} caracteres.` });

// A string vazia vira null, para o formulário poder apagar o campo.
function optionalText(max: number, invalid: string, tooLong: string) {
  return z
    .string({ error: invalid })
    .max(max, { error: tooLong })
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional();
}

const date = z.iso.date({ error: DATE_ERROR });

const time = z
  .string({ error: TIME_ERROR })
  .regex(TIME_PATTERN, { error: TIME_ERROR })
  .nullable()
  .default(null);

export const eventId = z
  .string({ error: "Evento não encontrado." })
  .min(1, { error: "Evento não encontrado." });

const eventFields = z.object({
  title,
  description: optionalText(
    DESCRIPTION_MAX,
    "Descrição inválida.",
    `A descrição tem no máximo ${DESCRIPTION_MAX} caracteres.`,
  ),
  location: optionalText(
    LOCATION_MAX,
    "Local inválido.",
    `O local tem no máximo ${LOCATION_MAX} caracteres.`,
  ),
  allDay: z.boolean({ error: "Informe se o evento é de dia inteiro." }),
  startDate: date,
  startTime: time,
  endDate: date,
  endTime: time,
  // Ausentes, valem null: a edição substitui todos os campos (SPEC-49).
  repeat: z
    .enum(REPEAT_VALUES, { error: "Repetição inválida." })
    .nullable()
    .default(null),
  repeatUntil: date.nullable().default(null),
  // Ausente na edição, mantém os lembretes; [] remove todos (SPEC-26).
  reminders: remindersInput.optional(),
});

type EventFields = z.output<typeof eventFields>;

// Regras de horário do ADR 0006. Datas AAAA-MM-DD e horas HH:MM comparam certo como texto.
type ScheduleFields = Pick<
  EventFields,
  "allDay" | "startDate" | "startTime" | "endDate" | "endTime"
>;

function checkSchedule(input: ScheduleFields, ctx: z.RefinementCtx) {
  const issue = (path: keyof EventFields, message: string) =>
    ctx.addIssue({ code: "custom", message, path: [path] });

  if (input.allDay) {
    if (input.startTime !== null) issue("startTime", ALL_DAY_WITH_TIME);
    if (input.endTime !== null) issue("endTime", ALL_DAY_WITH_TIME);
    if (input.endDate < input.startDate) issue("endDate", END_BEFORE_START);
    return;
  }

  if (input.startTime === null) issue("startTime", "Informe a hora de início.");
  if (input.endTime === null) issue("endTime", "Informe a hora de fim.");
  if (input.startTime === null || input.endTime === null) return;

  if (input.endDate < input.startDate) issue("endDate", END_BEFORE_START);
  else if (
    input.endDate === input.startDate &&
    input.endTime <= input.startTime
  )
    issue("endTime", END_BEFORE_START);
}

// As regras de horário só rodam com as datas e as horas válidas: o zod 4 roda os
// refinamentos mesmo com erros de campo, e uma hora malformada daria um segundo erro.
const SCHEDULE_FIELDS: (PropertyKey | undefined)[] = [
  "allDay",
  "startDate",
  "startTime",
  "endDate",
  "endTime",
];

// Regras da repetição (SPEC-49, CA3): o fim vem com uma repetição e não antes do início, e
// a ocorrência termina antes de a seguinte começar.
function checkRepeat(input: EventFields, ctx: z.RefinementCtx) {
  const issue = (path: keyof EventFields, message: string) =>
    ctx.addIssue({ code: "custom", message, path: [path] });

  if (input.repeatUntil !== null) {
    if (input.repeat === null)
      issue("repeatUntil", REPEAT_UNTIL_WITHOUT_REPEAT);
    else if (input.repeatUntil < input.startDate)
      issue("repeatUntil", REPEAT_UNTIL_BEFORE_START);
  }

  const span = repeatSpanError(input);
  if (span) issue("repeat", span);
}

// Lembretes compatíveis com o horário: com hora, antecedência; dia inteiro, "no dia anterior".
function checkReminders(input: EventFields, ctx: z.RefinementCtx) {
  const message = reminderScheduleError(input.reminders ?? [], {
    hasDate: true,
    timed: !input.allDay,
  });
  if (message) ctx.addIssue({ code: "custom", message, path: ["reminders"] });
}

const remindersAreValid = {
  when: (payload: z.core.ParsePayload) =>
    payload.issues.every(
      (issue) =>
        issue.path?.[0] !== "reminders" && issue.path?.[0] !== "allDay",
    ),
};

// A repetição só é conferida com o horário inteiro válido, sem erro de horário nem dela.
const repeatIsValid = {
  when: (payload: z.core.ParsePayload) =>
    payload.issues.every(
      (issue) =>
        !SCHEDULE_FIELDS.includes(issue.path?.[0]) &&
        issue.path?.[0] !== "repeat" &&
        issue.path?.[0] !== "repeatUntil",
    ),
};

const scheduleIsValid = {
  when: (payload: z.core.ParsePayload) =>
    payload.issues.every((issue) => !SCHEDULE_FIELDS.includes(issue.path?.[0])),
};

export const createEventInput = eventFields
  .superRefine(checkSchedule, scheduleIsValid)
  .superRefine(checkRepeat, repeatIsValid)
  .superRefine(checkReminders, remindersAreValid);

// A edição substitui todos os campos: as regras de horário cruzam vários deles (SPEC-16).
export const updateEventInput = eventFields
  .extend({ id: eventId })
  .superRefine(checkSchedule, scheduleIsValid)
  .superRefine(checkRepeat, repeatIsValid)
  .superRefine(checkReminders, remindersAreValid);

// Ocorrência de uma série (SPEC-50): o id da série e a data original da ocorrência.
export const OCCURRENCE_NOT_FOUND = "Ocorrência não encontrada.";

const occurrenceKey = {
  id: eventId,
  occurrenceDate: z.iso.date({ error: OCCURRENCE_NOT_FOUND }),
};

// "Só este": os campos da ocorrência, sem repetição nem lembretes (que são da série), e só
// as regras de horário: a duração contra o intervalo não vale para uma ocorrência sozinha.
export const updateOccurrenceThisInput = eventFields
  .omit({ repeat: true, repeatUntil: true, reminders: true })
  .extend({ ...occurrenceKey, scope: z.literal("this") })
  .superRefine(checkSchedule, scheduleIsValid);

// "Este e os próximos": uma série nova a partir da ocorrência, com todas as regras.
export const updateOccurrenceFollowingInput = eventFields
  .extend({ ...occurrenceKey, scope: z.literal("following") })
  .superRefine(checkSchedule, scheduleIsValid)
  .superRefine(checkRepeat, repeatIsValid)
  .superRefine(checkReminders, remindersAreValid);

export const deleteOccurrenceInput = z.object({
  ...occurrenceKey,
  scope: z.enum(["this", "following"], { error: "Alcance inválido." }),
});

export const eventPeriod = z.enum(["upcoming", "past"], {
  error: "Período inválido.",
});

export const listEventsInput = z
  .object({ period: eventPeriod.default("upcoming") })
  .default({ period: "upcoming" });

// A repetição é opcional para quem chama o serviço direto: ausente, o evento não repete.
type ParsedEventInput = z.output<typeof createEventInput>;
export type CreateEventInput = Omit<
  ParsedEventInput,
  "repeat" | "repeatUntil"
> &
  Partial<Pick<ParsedEventInput, "repeat" | "repeatUntil">>;
export type UpdateEventInput = z.output<typeof updateEventInput>;
export type UpdateOccurrenceThisInput = z.output<
  typeof updateOccurrenceThisInput
>;
export type UpdateOccurrenceFollowingInput = z.output<
  typeof updateOccurrenceFollowingInput
>;
export type DeleteOccurrenceInput = z.output<typeof deleteOccurrenceInput>;
export type EventPeriod = z.output<typeof eventPeriod>;
