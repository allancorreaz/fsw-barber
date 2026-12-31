import assert from "node:assert";
import test from "node:test";
import {
  NOT_OFFERED,
  SYSTEM_MODULES,
  parseAssistantIntent,
} from "../app/_lib/assistant-intents";
import {
  avancarFluxo,
  chipsContextuais,
  comandoDoFluxo,
  corrigirFluxo,
  novoFluxoAgendar,
  perguntaDoPasso,
  recuperacao,
  resumoCancelamento,
} from "../app/_lib/assistant-chips";

const today = "2026-12-31";
const intent = (q: string) => parseAssistantIntent(q, today);

test("parar, confirmar, negar e desfazer", () => {
  assert.equal(intent("para").kind, "parar");
  assert.equal(intent("cancela").kind, "parar");
  assert.equal(intent("stop").kind, "parar");
  assert.equal(intent("sim").kind, "confirmar");
  assert.equal(intent("não").kind, "negar");
  assert.equal(intent("desfazer").kind, "desfazer");
});

test("informações do dia a dia", () => {
  assert.deepEqual(intent("agenda de hoje"), {
    kind: "agenda",
    dateKey: "2026-12-31",
  });
  assert.equal(intent("quem vem amanhã?").dateKey, "2027-01-01");
  assert.equal(intent("como está o caixa?").kind, "caixa");
  assert.equal(intent("estoque baixo").kind, "estoque");
  assert.equal(intent("quem sumiu?").kind, "sumidos");
  assert.equal(intent("clientes sumidos").kind, "sumidos");
  assert.equal(intent("quanto entrou este mês?").kind, "financeiro");
  assert.equal(intent("quais barbeiros temos?").kind, "barbeiros");
  assert.equal(intent("quais serviços e preços?").kind, "servicos");
});

test("honestidade: o que não existe vira intenção própria", () => {
  assert.equal(intent("aniversariantes do mês").kind, "aniversariantes");
  assert.equal(intent("quanto falta pra meta?").kind, "metas");
  assert.equal(intent("comissões dos barbeiros").kind, "comissoes");
  assert.ok(NOT_OFFERED.some((item) => /nota fiscal/i.test(item)));
  assert.ok(NOT_OFFERED.some((item) => /WhatsApp/i.test(item)));
});

test("planos e explicação do sistema", () => {
  assert.equal(intent("quais são os planos?").kind, "planos");
  assert.equal(intent("quanto custa o sistema?").kind, "planos");
  assert.equal(intent("o que o sistema faz?").kind, "sistema");
  assert.ok(SYSTEM_MODULES.length >= 8);
  assert.ok(SYSTEM_MODULES.every((m) => m.title && m.what && m.how));
});

test("comandos com confirmação", () => {
  const done = intent("conclui o atendimento da Maria");
  assert.equal(done.kind, "concluir");
  assert.equal(done.term, "Maria");
  const book = intent("agenda corte para Maria amanhã às 14h");
  assert.equal(book.kind, "agendar");
  assert.equal(book.dateKey, "2027-01-01");
  assert.equal(book.time, "14:00");
  assert.equal(intent("busca cliente João").term, "João");
  assert.equal(intent("abre o caixa").tab, "cash");
  assert.equal(intent("vai para a agenda").tab, "agenda");
});

test("desconhecido não inventa", () => {
  assert.equal(intent("blablabla").kind, "desconhecido");
  assert.equal(intent("").kind, "desconhecido");
});


test("chips contextuais por assunto, aba, cliente e confirmação", () => {
  assert.deepEqual(chipsContextuais({ panel: true, pending: true }), [
    "Confirmar",
    "Corrigir",
    "Cancelar",
  ]);
  assert.ok(
    chipsContextuais({ panel: true, assunto: "agenda" }).includes(
      "Agendar atendimento",
    ),
  );
  assert.ok(
    chipsContextuais({ panel: true, cliente: "Maria" })[0].includes("Maria"),
  );
  assert.ok(
    !chipsContextuais({
      panel: true,
      assunto: "caixa",
      respondidos: ["Agenda de hoje"],
    }).includes("Agenda de hoje"),
  );
  assert.ok(!chipsContextuais({ panel: false }).some((c) => /caixa|estoque/i.test(c)));
});

test("não sei: recuperação contextual", () => {
  assert.equal(intent("não sei").kind, "naosei");
  assert.equal(intent("corrigir").kind, "corrigir");
  const rec = recuperacao({ panel: true, assunto: "sumidos" });
  assert.match(rec.texto, /sumidos/);
  assert.ok(rec.chips.includes("Agendar atendimento"));
});

test("fluxo agendar guiado: passos, resumo, corrigir e comando validável", () => {
  let f = novoFluxoAgendar({ cliente: "Maria" });
  assert.equal(f.passo, "servico"); // não repergunta o cliente
  f = avancarFluxo(f, { servico: "Corte" });
  f = avancarFluxo(f, { barbeiro: "João" });
  f = avancarFluxo(f, { dia: "amanhã" });
  f = avancarFluxo(f, { hora: "14:00" });
  assert.equal(f.passo, "resumo");
  assert.match(perguntaDoPasso(f), /resumo do agendamento/);
  assert.deepEqual(chipsContextuais({ panel: true, fluxo: f }), [
    "Confirmar",
    "Corrigir",
    "Cancelar",
  ]);
  const corrigido = corrigirFluxo(f, "hora");
  assert.equal(corrigido.passo, "hora");
  assert.equal(corrigido.escolhas.cliente, "Maria"); // mantém o resto
  assert.equal(
    comandoDoFluxo(f),
    "agenda Corte para Maria amanhã às 14:00 com João",
  );
  assert.match(resumoCancelamento(f), /Não foi feito: resumo/);
});
