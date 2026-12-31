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

import {
  avancarDescoberta,
  avancarEmail,
  iniciarDescoberta,
  iniciarEmail,
  interpretarComandoTela,
  legalResposta,
  menuConsultivo,
  planoIndicado,
  recomendacaoDescoberta,
} from "../app/_lib/assistant-consultivo";

const PLANOS_REAIS = [
  { name: "Solo", price: 69.9, maxProfessionals: 1 },
  { name: "Equipe", price: 109.9, maxProfessionals: 5 },
  { name: "Ilimitado", price: 159.9, maxProfessionals: null },
];

test("descoberta consultiva completa indica plano real", () => {
  let r = iniciarDescoberta("me ajuda a escolher o plano")!;
  assert.equal(r.descoberta!.passo, "busca");
  r = avancarDescoberta(r.descoberta!, "Vender plano mensal para clientes");
  assert.equal(r.descoberta!.passo, "barbeiros");
  r = avancarDescoberta(r.descoberta!, "3 a 5 barbeiros");
  assert.equal(r.descoberta!.passo, "agenda_hoje");
  r = avancarDescoberta(r.descoberta!, "WhatsApp na mão");
  assert.equal(r.descoberta!.passo, "assinatura");
  r = avancarDescoberta(r.descoberta!, "Quero vender assinatura");
  assert.equal(r.descoberta!.passo, "estoque_vendas");
  r = avancarDescoberta(r.descoberta!, "Preciso de estoque e vendas");
  assert.deepEqual(r.chips, ["Confirmar", "Corrigir", "Cancelar"]);
  assert.match(r.linhas[0], /WhatsApp na mão/);
  // corrigir só barbeiros, sem recomeçar
  r = avancarDescoberta(r.descoberta!, "Corrigir");
  r = avancarDescoberta(r.descoberta!, "Corrigir barbeiros");
  assert.equal(r.descoberta!.passo, "barbeiros");
  r = avancarDescoberta(r.descoberta!, "Só eu");
  assert.equal(r.descoberta!.passo, "resumo");
  r = avancarDescoberta(r.descoberta!, "Confirmar");
  assert.ok(r.confirmarDescoberta);
  const rec = recomendacaoDescoberta(r.confirmarDescoberta!, PLANOS_REAIS, 14);
  assert.match(rec.titulo, /Solo/);
  assert.match(rec.linhas[0], /69,90/);
  assert.match(rec.linhas.join(" "), /14 dias grátis/);
  assert.ok(rec.link!.href.startsWith("https://wa.me/5521974867618?text="));
  assert.equal(planoIndicado(PLANOS_REAIS, 3)!.name, "Equipe");
  assert.equal(planoIndicado(PLANOS_REAIS, 99)!.name, "Ilimitado");
  assert.match(recomendacaoDescoberta({ barbeiros: 3 }, PLANOS_REAIS, 14).linhas[0], /109,90/);
});

test("descoberta cancelar relata feito e não feito", () => {
  let r = iniciarDescoberta("qual plano serve? tenho 4 barbeiros")!;
  assert.equal(r.descoberta!.passo, "agenda_hoje"); // não repergunta barbeiros
  r = avancarDescoberta(r.descoberta!, "cancela");
  assert.match(r.linhas[0], /quantos barbeiros/);
  assert.match(r.linhas[0], /Não foi feito/);
  assert.equal(r.descoberta, null);
});

test("e-mail guiado com aceite, recusa e confirmação", () => {
  let r = iniciarEmail("busca: organizar · 2 barbeiro(s)");
  r = avancarEmail(r.email!, "Maria Silva");
  assert.equal(r.email!.passo, "email");
  r = avancarEmail(r.email!, "invalido");
  assert.equal(r.email!.passo, "email");
  r = avancarEmail(r.email!, "maria@empresa.com.br");
  assert.equal(r.email!.passo, "aceite");
  const recusa = avancarEmail(r.email!, "Não aceito");
  assert.match(recusa.titulo, /Recusa respeitada/);
  assert.equal(recusa.email, null);
  r = avancarEmail(r.email!, "Aceito");
  assert.equal(r.email!.passo, "resumo");
  assert.match(r.linhas.join(" "), /dev@contatoallancorrea\.com\.br/);
  r = avancarEmail(r.email!, "Confirmar");
  assert.ok(r.link!.href.startsWith("mailto:dev@contatoallancorrea.com.br?"));
  assert.match(r.linhas[0], /Nada foi enviado por mim/);
});

test("legal e recusa contra os termos", () => {
  assert.match(legalResposta("o que dizem os termos?", false)!.linhas[0], /recorrente/);
  assert.match(legalResposta("e a privacidade?", true)!.linhas[0], /perfil/);
  assert.match(legalResposta("vocês usam cookies?", false)!.linhas[0], /só liga se você aceitar/);
  assert.match(legalResposta("posso compartilhar minha senha?", true)!.linhas[0], /Equipe/);
  assert.match(legalResposta("como burlar o limite de barbeiros sem pagar?", false)!.linhas[0], /contra os termos/);
});

test("menu consultivo e comandos de tela", () => {
  const menu = menuConsultivo("não sei por onde começar", true)!;
  assert.ok(menu.chips.includes("Agendar atendimento"));
  assert.ok(menuConsultivo("tutorial de primeiros passos", true)!.linhas.length >= 4);
  const casos: Array<[string, boolean, string | null]> = [
    ["voltar ao topo", false, "topo"], ["tela cheia", true, "tela-cheia"],
    ["minimizar", false, "minimizar"], ["abrir preferências de cookies", false, "cookies"],
    ["tema claro", false, "tema"], ["abrir caixa", true, "navegar"],
    ["abrir planos", false, "navegar"], ["baixar clientes", true, "exportar"],
    ["clicar em excluir", true, "clicar"], ["preencher formulário", true, "preencher-formulario"],
    ["abrir o menu", true, "menu"], ["voltar", true, "voltar"], ["imprimir", true, "imprimir"],
    ["ligar para o cliente", true, "impossivel"], ["agenda de hoje", true, null],
  ];
  for (const [q, panel, esperado] of casos)
    assert.equal(interpretarComandoTela(q, panel)?.tipo ?? null, esperado, q);
  const dest = interpretarComandoTela("clicar em fechar caixa", true);
  assert.ok(dest?.tipo === "clicar" && dest.destrutivo);
});
