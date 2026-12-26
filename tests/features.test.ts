import { test } from "node:test";
import assert from "node:assert/strict";
import { toCsv } from "../app/_lib/csv";
import { toIcs } from "../app/_lib/ics";
import { parseDay } from "../app/_lib/import-format";
import { receiptHtml } from "../app/_lib/receipt-format";

test("CSV não deixa o Excel executar fórmula, mas mantém números", () => {
  const csv = toCsv(["a", "b"], [["=1+1", "-5,00"]]);
  assert.match(csv, /'=1\+1;-5,00/);
});

test("data precisa existir", () => {
  assert.equal(parseDay("31/12/2030"), "2030-12-31");
  assert.equal(parseDay("31/02/2030"), null);
});

test("comprovante escapa HTML digitado pelo usuário", () => {
  const html = receiptHtml({
    shop: "<img src=x>",
    address: "",
    client: "<script>",
    message: "a\nb",
    lines: [],
  });
  assert.doesNotMatch(html, /<script>|<img/);
  assert.match(html, /a<br>b/);
});

test("calendário escapa texto e não deixa criar linhas novas", () => {
  const ics = toIcs("x", [
    {
      id: "1",
      start: new Date("2030-01-01T12:00:00Z"),
      minutes: 30,
      title: "Corte, barba\r\nEND:VCALENDAR",
      location: "Rua; 1",
    },
  ]);
  assert.match(ics, /DTEND:20300101T123000Z/);
  assert.equal(ics.match(/^END:VCALENDAR/gm)!.length, 1);
});
