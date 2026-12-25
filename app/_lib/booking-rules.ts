/** Regras de agendamento, sem banco de dados, para poderem ser testadas sozinhas. */
export const SLOT_STEP_MINUTES = 15;

/** Um atendimento continua "em aberto" até este tempo depois do horário marcado. */
export const OPEN_BOOKING_TOLERANCE_MS = 2 * 60 * 60 * 1000;

export type Window = { startTime: string; endTime: string };

export function toMinutes(value: string) {
  const [hour, minute] = value.split(":").map(Number);
  return hour * 60 + minute;
}

/** Inícios possíveis dentro dos horários liberados, de 15 em 15 minutos. */
export function slotsFromWindows(windows: Window[], durationMinutes: number) {
  const slots = new Set<string>();
  for (const window of windows) {
    const closing = toMinutes(window.endTime);
    for (
      let minute = toMinutes(window.startTime);
      minute + durationMinutes <= closing;
      minute += SLOT_STEP_MINUTES
    ) {
      const hh = String(Math.floor(minute / 60)).padStart(2, "0");
      const mm = String(minute % 60).padStart(2, "0");
      slots.add(`${hh}:${mm}`);
    }
  }
  return [...slots].sort();
}

export const ACTIVE_BOOKING_MESSAGE =
  "Você já tem um agendamento em aberto nesta barbearia. Para marcar outro, peça a liberação ao barbeiro.";
