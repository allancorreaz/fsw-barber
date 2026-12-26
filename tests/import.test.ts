import { test } from "node:test";
import assert from "node:assert/strict";
import {
  decodeFile,
  IMPORT_TYPES,
  parseCsv,
  parseNumber,
  templateCsv,
} from "../app/_lib/import-format";

test("todo modelo baixado pode ser lido de volta", () => {
  for (const type of IMPORT_TYPES)
    assert.ok(parseCsv(type, templateCsv(type)).length > 0, type);
});

test("aceita vírgula, aspas e quebra de linha dentro do campo", () => {
  const [row] = parseCsv(
    "servicos",
    'nome,descricao,preco,duracao_min\n"Corte, barba","diz ""oi""\nsempre",40.5,30\n',
  );
  assert.equal(row.values.nome, "Corte, barba");
  assert.equal(row.values.descricao, 'diz "oi"\nsempre');
  assert.equal(row.line, 2);
});

test("recusa arquivo sem as colunas do modelo ou sem dados", () => {
  assert.throws(() => parseCsv("servicos", "a;b\n1;2"), /Colunas faltando/);
  assert.throws(
    () => parseCsv("servicos", "nome;descricao;preco;duracao_min\n"),
    /nenhuma linha/,
  );
});

test("entende preço brasileiro e rejeita texto e negativo", () => {
  assert.equal(parseNumber("R$ 1.200,50"), 1200.5);
  assert.equal(parseNumber("40"), 40);
  assert.equal(parseNumber("-1"), null);
  assert.equal(parseNumber("abc"), null);
});

test("lê o CSV do Excel em Windows-1252", () => {
  const bytes = new Uint8Array([0x4a, 0x6f, 0xe3, 0x6f]);
  assert.equal(decodeFile(bytes.buffer), "João");
});
