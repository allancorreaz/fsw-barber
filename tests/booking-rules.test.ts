import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canChange,
  respectsNotice,
  slotsFromWindows,
} from "../app/_lib/booking-rules";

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

test("antecedência mínima e prazo para remarcar", () => {
  const now = new Date("2027-01-10T12:00:00Z");
  const at = (hours: number) => new Date(now.getTime() + hours * 3600_000);
  assert.equal(respectsNotice(at(0.5), now, 60), false);
  assert.equal(respectsNotice(at(2), now, 60), true);
  assert.equal(respectsNotice(at(0.1), now, 0), true);
  assert.equal(canChange(at(1), now), false);
  assert.equal(canChange(at(3), now), true);
});
