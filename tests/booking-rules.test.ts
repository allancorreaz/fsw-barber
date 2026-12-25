import { test } from "node:test";
import assert from "node:assert/strict";
import { slotsFromWindows } from "../app/_lib/booking-rules";

test("sem horário liberado não há vaga", () => {
  assert.deepEqual(slotsFromWindows([], 30), []);
});

test("o atendimento precisa caber inteiro no horário liberado", () => {
  const slots = slotsFromWindows(
    [{ startTime: "09:00", endTime: "10:00" }],
    30,
  );
  assert.deepEqual(slots, ["09:00", "09:15", "09:30"]);
});

test("horários sobrepostos não duplicam vagas", () => {
  const window = { startTime: "14:00", endTime: "14:30" };
  assert.deepEqual(slotsFromWindows([window, window], 30), ["14:00"]);
});
