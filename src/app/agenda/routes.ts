// Endereços da agenda (SPEC-17). Fica fora dos módulos "use client", para os Server
// Components poderem importar os valores (lição da #16).

export const DAY_PARAM = "dia";

export function dayHref(date: string) {
  return `/?${DAY_PARAM}=${date}`;
}

export function weekHref(date: string) {
  return `/semana?${DAY_PARAM}=${date}`;
}

export function monthHref(date: string) {
  return `/mes?${DAY_PARAM}=${date}`;
}
