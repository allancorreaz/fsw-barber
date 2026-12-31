/** ALDO consultivo do FSW Barber (por regras, sem LLM): descoberta na
 * apresentação, e-mail guiado com aceite, termos/privacidade/cookies,
 * menu "o que quer fazer" no painel e parser de comandos de tela.
 * Funções puras e testáveis; preços vêm sempre do banco (plansReply). */
import { normalizeText } from "./assistant-intents";

export type PlanoReal = { name: string; price: number; maxProfessionals: number | null };

export const brlSimples = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/* ---------------------------------------------------------- descoberta */
export type PassoDescoberta =
  | "busca" | "barbeiros" | "agenda_hoje" | "assinatura" | "estoque_vendas" | "resumo";
export type Descoberta = {
  passo: PassoDescoberta;
  escolhas: {
    busca?: string; barbeiros?: number; agendaHoje?: string;
    assinatura?: string; estoqueVendas?: string;
  };
  corrigindo?: boolean;
};
export const PASSOS_DESCOBERTA: PassoDescoberta[] = [
  "busca", "barbeiros", "agenda_hoje", "assinatura", "estoque_vendas", "resumo",
];
const ROTULO: Record<PassoDescoberta, string> = {
  busca: "o que você busca", barbeiros: "quantos barbeiros", agenda_hoje: "como agenda hoje",
  assinatura: "planos de assinatura para clientes", estoque_vendas: "estoque e vendas",
  resumo: "indicação do plano",
};

export function perguntaDescoberta(passo: PassoDescoberta): { texto: string; chips: string[] } {
  switch (passo) {
    case "busca":
      return { texto: "Primeiro me conta: o que você busca para a sua barbearia?",
        chips: ["Organizar a agenda", "Vender plano mensal para clientes", "Controlar caixa e estoque", "Só conhecer os planos"] };
    case "barbeiros":
      return { texto: "Quantos barbeiros atendem na barbearia (contando você)?",
        chips: ["Só eu", "2 barbeiros", "3 a 5 barbeiros", "Mais de 5 barbeiros"] };
    case "agenda_hoje":
      return { texto: "Como vocês agendam hoje?",
        chips: ["Caderno ou papel", "WhatsApp na mão", "Planilha", "Outro sistema"] };
    case "assinatura":
      return { texto: "Vocês querem vender planos de assinatura para os clientes (mensalidade com cortes inclusos)?",
        chips: ["Quero vender assinatura", "Talvez depois", "Não quero assinatura"] };
    case "estoque_vendas":
      return { texto: "Precisam controlar estoque e vendas de produtos (bebida, pomada, insumos do serviço)?",
        chips: ["Preciso de estoque e vendas", "Só vendas no balcão", "Não preciso disso"] };
    default:
      return { texto: "", chips: ["Confirmar", "Corrigir", "Cancelar"] };
  }
}

export function resumoDescoberta(e: Descoberta["escolhas"]): string {
  const barb = e.barbeiros === 99 ? "mais de 5 barbeiros" : `${e.barbeiros} barbeiro(s)`;
  return [
    `busca: ${e.busca || "organizar a barbearia"}`, barb,
    `agenda hoje: ${e.agendaHoje || "não informado"}`,
    `assinatura para clientes: ${e.assinatura || "não informado"}`,
    `estoque/vendas: ${e.estoqueVendas || "não informado"}`,
  ].join(" · ");
}

export function planoIndicado(planos: PlanoReal[], barbeiros?: number): PlanoReal | null {
  const ordenados = [...planos].sort((a, b) => a.price - b.price);
  if (!barbeiros) return ordenados[0] ?? null;
  return ordenados.find((p) => p.maxProfessionals === null || barbeiros <= p.maxProfessionals) ?? null;
}

export type RespostaConsultiva = {
  titulo: string; linhas: string[]; chips: string[];
  descoberta?: Descoberta | null; email?: EmailGuiado | null;
  link?: { href: string; label: string }; confirmarDescoberta?: Descoberta["escolhas"];
};

export function iniciarDescoberta(texto: string): RespostaConsultiva | null {
  const t = normalizeText(texto);
  if (!/(escolher o plano|qual plano serve|plano ideal|me ajuda a escolher|ajuda a escolher|o que voce recomenda|me recomenda|descobrir o plano|qual plano)/.test(t))
    return null;
  const m = t.match(/(\d{1,2})\s*(barbeiros|profissionais)/);
  if (m) {
    const descoberta: Descoberta = { passo: "agenda_hoje", escolhas: { busca: "escolher o plano certo", barbeiros: Number(m[1]) } };
    const p = perguntaDescoberta("agenda_hoje");
    return { titulo: "Vamos por partes", linhas: [`Anotado: ${m[1]} barbeiro(s). ${p.texto}`], chips: p.chips, descoberta };
  }
  const p = perguntaDescoberta("busca");
  return { titulo: "Descoberta guiada",
    linhas: ["Vamos por partes, uma pergunta por vez — no fim eu resumo e indico o plano pelos preços reais. " + p.texto],
    chips: p.chips, descoberta: { passo: "busca", escolhas: {} } };
}

export function avancarDescoberta(d: Descoberta, texto: string): RespostaConsultiva {
  const t = normalizeText(texto);
  const e = { ...d.escolhas };
  if (/^(para|parar|cancela|cancelar|stop|chega)$/.test(t)) {
    const feitos = PASSOS_DESCOBERTA.slice(0, -1).filter((k) =>
      ({ busca: e.busca, barbeiros: e.barbeiros, agenda_hoje: e.agendaHoje,
         assinatura: e.assinatura, estoque_vendas: e.estoqueVendas } as Record<string, unknown>)[k] !== undefined)
      .map((k) => ROTULO[k]);
    const nao = PASSOS_DESCOBERTA.slice(PASSOS_DESCOBERTA.indexOf(d.passo)).map((k) => ROTULO[k]);
    return { titulo: "Cancelei a descoberta",
      linhas: [`Já feito: ${feitos.length ? feitos.join(", ") : "nenhum passo concluído"}. Não foi feito: ${nao.join(", ")}. Nada foi enviado nem cobrado e a conversa continua aqui.`],
      chips: ["Quais são os planos?", "O que o sistema faz?"], descoberta: null };
  }
  if (d.passo === "resumo") {
    if (/^(confirmar|sim|pode|isso)$/.test(t))
      return { titulo: "Confirmando", linhas: [], chips: [], descoberta: null, confirmarDescoberta: e };
    if (/corrigir/.test(t)) {
      const mapa: Array<[RegExp, PassoDescoberta]> = [
        [/barbeiro/, "barbeiros"], [/agenda/, "agenda_hoje"], [/assinatura/, "assinatura"],
        [/estoque|venda/, "estoque_vendas"], [/busca/, "busca"],
      ];
      const campo = mapa.find(([re]) => re.test(t))?.[1];
      if (!campo)
        return { titulo: "Corrigir um campo", linhas: ["Corrigir só um campo, sem recomeçar — o resto fica guardado. Qual deles?"],
          chips: ["Corrigir barbeiros", "Corrigir agenda", "Corrigir assinatura", "Corrigir estoque", "Cancelar"], descoberta: d };
      const p = perguntaDescoberta(campo);
      return { titulo: "Corrigir sem recomeçar", linhas: [p.texto], chips: p.chips,
        descoberta: { passo: campo, escolhas: e, corrigindo: true } };
    }
    return { titulo: "Resumo", linhas: ["No resumo é só Confirmar, Corrigir ou Cancelar."],
      chips: ["Confirmar", "Corrigir", "Cancelar"], descoberta: d };
  }
  if (/^(nao sei|nao entendi|sei la|tanto faz)$/.test(t)) {
    const p = perguntaDescoberta(d.passo);
    return { titulo: "Sem problema",
      linhas: ["Estamos neste passo da descoberta; responda só ele ou Cancelar para sair sem enviar nada. " + p.texto],
      chips: p.chips, descoberta: d };
  }
  let proximo: PassoDescoberta;
  if (d.passo === "busca") { e.busca = texto.trim().slice(0, 80); proximo = "barbeiros"; }
  else if (d.passo === "barbeiros") {
    if (/so eu|^eu$|^1/.test(t)) e.barbeiros = 1;
    else if (/mais de 5/.test(t)) e.barbeiros = 99;
    else {
      const m = t.match(/(\d{1,2})/);
      if (!m) { const p = perguntaDescoberta("barbeiros");
        return { titulo: "Quantos barbeiros?", linhas: ["Não peguei o número. " + p.texto], chips: p.chips, descoberta: d }; }
      e.barbeiros = /3 a 5/.test(t) ? 5 : Number(m[1]);
    }
    proximo = "agenda_hoje";
  }
  else if (d.passo === "agenda_hoje") { e.agendaHoje = texto.trim().slice(0, 80); proximo = "assinatura"; }
  else if (d.passo === "assinatura") { e.assinatura = texto.trim().slice(0, 80); proximo = "estoque_vendas"; }
  else { e.estoqueVendas = texto.trim().slice(0, 80); proximo = "resumo"; }
  if (d.corrigindo || proximo === "resumo") {
    return { titulo: "Resumo da descoberta",
      linhas: [`Resumo do que você me contou: ${resumoDescoberta(e)}. É isso mesmo? Nada foi contratado nem enviado — é só a indicação do plano. Corrigir ajusta um campo sem recomeçar.`],
      chips: ["Confirmar", "Corrigir", "Cancelar"], descoberta: { passo: "resumo", escolhas: e } };
  }
  const p = perguntaDescoberta(proximo);
  return { titulo: "Descoberta guiada", linhas: [p.texto], chips: p.chips, descoberta: { passo: proximo, escolhas: e } };
}

export function recomendacaoDescoberta(e: Descoberta["escolhas"], planos: PlanoReal[], trialDays: number): RespostaConsultiva {
  const plano = planoIndicado(planos, e.barbeiros);
  const resumo = resumoDescoberta(e);
  if (!plano || !planos.length)
    return { titulo: "Plano para o seu caso",
      linhas: ["Não consegui ler a tabela de planos agora, então não vou inventar preço. Fale com o Allan no WhatsApp com este resumo pronto, ou veja a seção de planos da página.",
        `Seu resumo: ${resumo}.`],
      chips: ["Enviar e-mail guiado", "O que o sistema faz?"],
      link: { href: `https://wa.me/5521974867618?text=${encodeURIComponent(`Olá, Allan! Vim pela página do FSW Barber e o ALDO resumiu meu caso: ${resumo}. Pode me ajudar?`)}`, label: "WhatsApp com este resumo" } };
  const motivos: string[] = [];
  if (e.assinatura && /quero/.test(normalizeText(e.assinatura)))
    motivos.push("planos de assinatura para clientes já vêm nele");
  if (e.estoqueVendas && /preciso/.test(normalizeText(e.estoqueVendas)))
    motivos.push("estoque, vendas no balcão e baixa de insumos estão incluídos");
  if (e.agendaHoje && /(caderno|whatsapp|planilha)/.test(normalizeText(e.agendaHoje)))
    motivos.push("a agenda sai do papel/WhatsApp e o cliente marca pelo link da barbearia");
  const limite = plano.maxProfessionals === null ? "profissionais sem limite"
    : plano.maxProfessionals === 1 ? "1 profissional" : `até ${plano.maxProfessionals} profissionais`;
  return { titulo: `Plano indicado: ${plano.name}`,
    linhas: [
      `Para o seu caso, o plano indicado é o ${plano.name}: ${brlSimples(plano.price)}/mês (${limite}).` +
        (motivos.length ? ` Porque ${motivos.join("; ")}.` : ""),
      `Todos os planos têm os mesmos módulos; muda o tamanho da equipe. São ${trialDays} dias grátis com tudo liberado, sem cobrança no período e com aceite dos termos só no cadastro.`,
      ...[...planos].sort((a, b) => a.price - b.price).map((p) =>
        `• ${p.name}: ${brlSimples(p.price)}/mês — ${p.maxProfessionals === null ? "profissionais sem limite" : p.maxProfessionals === 1 ? "1 profissional" : `até ${p.maxProfessionals} profissionais`}`),
      "Quer que eu monte um e-mail guiado para o Allan ou prefere o WhatsApp com este resumo pronto? Nada é enviado sem você confirmar.",
    ],
    chips: ["Enviar e-mail guiado", "O que o sistema faz?", "Quais são os planos?"],
    link: { href: `https://wa.me/5521974867618?text=${encodeURIComponent(`Olá, Allan! Vim pela página do FSW Barber e o ALDO resumiu meu caso: ${resumo} · plano indicado: ${plano.name} ${brlSimples(plano.price)}/mês. Pode me ajudar?`)}`, label: "WhatsApp com este resumo" } };
}

/* ---------------------------------------------------------- e-mail guiado */
export type EmailGuiado = {
  passo: "nome" | "email" | "aceite" | "resumo";
  escolhas: { nome?: string; email?: string; aceite?: boolean; corpo?: string };
  resumoDescoberta?: string;
};

export function iniciarEmail(resumo?: string): RespostaConsultiva {
  return { titulo: "E-mail guiado para o Allan",
    linhas: ["Passo 1 de 4 — qual é o seu nome? Só coleto o necessário e nada é enviado sem o seu aceite e confirmação."],
    chips: ["Cancelar"], email: { passo: "nome", escolhas: {}, resumoDescoberta: resumo } };
}

export function avancarEmail(f: EmailGuiado, texto: string): RespostaConsultiva {
  const t = normalizeText(texto);
  const e = { ...f.escolhas };
  const base = { email: f };
  if (/^(para|parar|cancela|cancelar|stop|chega)$/.test(t))
    return { titulo: "Cancelei o e-mail guiado",
      linhas: [`Já feito: ${["nome", "email", "aceite"].filter((k) => (e as Record<string, unknown>)[k]).join(", ") || "nenhum passo"}. Não foi feito: enviar e-mail. Nada saiu daqui.`],
      chips: ["Quais são os planos?", "O que o sistema faz?"], email: null };
  if (f.passo === "nome") {
    const nome = texto.trim().slice(0, 80);
    if (nome.length < 2)
      return { titulo: "Seu nome", linhas: ["Não peguei o nome. Como você se chama?"], chips: ["Cancelar"], ...base };
    e.nome = nome;
    return { titulo: "E-mail guiado", linhas: [`Prazer, ${nome.split(" ")[0]}. Passo 2 de 4 — qual e-mail o Allan usa para te responder?`],
      chips: ["Cancelar"], email: { ...f, passo: "email", escolhas: e } };
  }
  if (f.passo === "email") {
    const email = texto.trim().replace(/[<>]/g, "").slice(0, 120);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))
      return { titulo: "E-mail de retorno", linhas: ["Esse e-mail não parece válido (ex.: nome@empresa.com.br). Confira e escreva de novo; nada foi enviado."],
        chips: ["Cancelar"], ...base };
    e.email = email;
    return { titulo: "Aceite de privacidade",
      linhas: ["Passo 3 de 4 — aceite: posso montar o e-mail com seu nome, e-mail de retorno e o resumo da descoberta para o Allan, conforme a Política de Privacidade? Sem aceite, eu não monto nem envio nada."],
      chips: ["Aceito", "Não aceito"], link: { href: "/privacidade", label: "Política de Privacidade" },
      email: { ...f, passo: "aceite", escolhas: e } };
  }
  if (f.passo === "aceite") {
    if (/^nao/.test(t) || /nao aceito/.test(t))
      return { titulo: "Recusa respeitada",
        linhas: ["Tudo bem: não montei nem enviei e-mail nenhum e não guardo seu nome/e-mail. Se quiser, o WhatsApp do Allan está no botão verde aqui do lado."],
        chips: ["Quais são os planos?", "O que o sistema faz?"], email: null };
    if (!/aceit/.test(t) && !/^(sim|pode)$/.test(t))
      return { titulo: "Aceite", linhas: ["Preciso do seu aceite claro para montar o e-mail. Toque em Aceito ou Não aceito."],
        chips: ["Aceito", "Não aceito"], ...base };
    e.aceite = true;
    e.corpo = `Olá, Allan! Sou ${e.nome} (${e.email}). Vim pela página do FSW Barber.` +
      (f.resumoDescoberta ? ` O ALDO resumiu meu caso: ${f.resumoDescoberta}.` : "") + " Pode me ajudar a começar?";
    return { titulo: "Resumo do e-mail",
      linhas: [`Passo 4 de 4 — resumo exato do e-mail para dev@contatoallancorrea.com.br:\n“${e.corpo}”`,
        "É isso mesmo? Confirmar abre o seu aplicativo de e-mail já preenchido — quem envia é você; eu não envio sozinho. Corrigir ajusta nome ou e-mail sem recomeçar."],
      chips: ["Confirmar", "Corrigir nome", "Corrigir e-mail", "Cancelar"],
      email: { ...f, passo: "resumo", escolhas: e } };
  }
  if (/corrigir nome/.test(t))
    return { titulo: "Corrigir nome", linhas: ["Qual é o nome certo? O resto fica guardado."], chips: ["Cancelar"],
      email: { ...f, passo: "nome", escolhas: { ...e, aceite: undefined } } };
  if (/corrigir e-?mail/.test(t))
    return { titulo: "Corrigir e-mail", linhas: ["Qual é o e-mail de retorno certo? O resto fica guardado."], chips: ["Cancelar"],
      email: { ...f, passo: "email", escolhas: { ...e, aceite: undefined } } };
  if (/^(confirmar|sim|pode)$/.test(t))
    return { titulo: "E-mail pronto",
      linhas: ["Pronto: toque em “Abrir meu e-mail preenchido” e envie pelo seu aplicativo. Nada foi enviado por mim e eu não guardo seu nome/e-mail depois desta conversa."],
      chips: ["O que o sistema faz?", "Quais são os planos?"],
      link: { href: `mailto:dev@contatoallancorrea.com.br?subject=${encodeURIComponent("FSW Barber — quero começar")}&body=${encodeURIComponent(e.corpo || "")}`,
        label: "Abrir meu e-mail preenchido" },
      email: null };
  return { titulo: "Resumo do e-mail", linhas: ["No resumo é só Confirmar, Corrigir nome, Corrigir e-mail ou Cancelar."],
    chips: ["Confirmar", "Corrigir nome", "Corrigir e-mail", "Cancelar"], ...base };
}

/* ---------------------------------------------------------- legal */
const LEGAL: Record<string, { titulo: string; href: string; resumo: string }> = {
  termos: { titulo: "Termos de Uso", href: "/termos",
    resumo: "Em resumo: conta com dados verdadeiros e senha guardada; cada barbearia define horários e regras de cancelamento/remarcação; assinatura no cartão é recorrente pelo valor mostrado antes da confirmação e Pix é avulso, um mês por vez; plano de cliente cancela em Minha conta e a mensalidade da barbearia pelo contato; em atraso, o acesso pode ser suspenso depois da tolerância, sem apagar dados. Não prometo nada além do que está escrito lá." },
  privacidade: { titulo: "Política de Privacidade", href: "/privacidade",
    resumo: "Em resumo: os dados da barbearia e dos clientes são tratados para operar agenda, planos e caixa; dá para exportar os dados na aba Dados; eu só mostro o que o seu perfil pode ver (dono/gerente, recepção e barbeiro têm visões diferentes) e nunca mostro senha ou segredo." },
  cookies: { titulo: "Política de Cookies", href: "/cookies",
    resumo: "Em resumo: cookies essenciais para o login ficam sempre ligados. A medição de visitas é opcional e só liga se você aceitar — recusar é respeitado. Você muda a escolha em Preferências de cookies (me peça “abrir preferências de cookies” ou use o rodapé)." },
  reembolso: { titulo: "Cancelamento e reembolso", href: "/reembolso",
    resumo: "As condições de desistência, cancelamento e reembolso estão na página própria, com prazos e o que volta para você. Não prometo reembolso fora do que está escrito lá." },
};

export function legalResposta(texto: string, panel: boolean): RespostaConsultiva | null {
  const t = normalizeText(texto);
  const recusas: Array<[RegExp, string]> = [
    [/compartilhar (minha )?senha|emprestar meu login|usar o login de|entrar na conta de outro|senha de outro/,
      "Isso eu não faço: os Termos de Uso pedem dados verdadeiros e senha guardada, cada pessoa com o próprio acesso. O caminho certo é convidar em Equipe com o perfil dela (dono/gerente, recepção ou barbeiro) — cada um vê só o que pode."],
    [/burlar o limite|mais barbeiros sem pagar|passar do limite sem|dividir a conta com outra barbearia/,
      "Isso é contra os termos (limite de profissionais de cada plano), então não ajudo a burlar. O caminho certo: eu comparo os planos com os valores reais e indico o que cabe na sua equipe, com 14 dias grátis para conhecer."],
    [/dados de outra barbearia|clientes de outra|lista de clientes de outro/,
      "Não posso pegar nem mostrar dados de outra barbearia: cada uma só acessa os próprios dados. Se os clientes são seus, importe a sua planilha na aba Dados."],
    [/spam|disparar whatsapp para|mandar mensagem para todo mundo/,
      "Disparo em massa é contra os termos e o sistema não envia WhatsApp automático. O caminho certo é a mensagem individual com texto pronto — eu preparo e você confirma o envio."],
  ];
  for (const [re, textoRecusa] of recusas)
    if (re.test(t))
      return { titulo: "Isso eu não faço", linhas: [textoRecusa],
        chips: panel ? ["Agenda de hoje", "Quais são os planos?"] : ["Quais são os planos?", "O que o sistema faz?"],
        link: { href: "/termos", label: "Ler os Termos de Uso" } };
  for (const [chave, item] of Object.entries(LEGAL))
    if (t.includes(chave) || (chave === "cookies" && /medicao/.test(t)) ||
        (chave === "privacidade" && /lgpd/.test(t)))
      return { titulo: item.titulo, linhas: [item.resumo],
        chips: ["O que dizem os termos?", "E a privacidade?", "E os cookies?"],
        link: { href: item.href, label: `Abrir ${item.titulo}` } };
  if (/aceite|concordo com os termos|aceitar os termos/.test(t))
    return { titulo: "Aceite dos termos",
      linhas: ["O aceite dos Termos de Uso e da Política de Privacidade acontece no cadastro (e de novo se o texto mudar). Eu nunca envio seus dados sem você confirmar o resumo antes, e só coleto o necessário para o passo atual."],
      chips: panel ? ["Agenda de hoje"] : ["Quais são os planos?", "O que o sistema faz?"],
      link: { href: "/termos", label: "Termos de Uso" } };
  return null;
}

/* ---------------------------------------------------------- menu logado */
export function menuConsultivo(texto: string, panel: boolean): RespostaConsultiva | null {
  const t = normalizeText(texto);
  if (/o que posso fazer|o que da para fazer|me ajuda a usar|nao sei por onde comecar|por onde comeco|quero fazer algo/.test(t)) {
    if (!panel)
      return { titulo: "O que você quer fazer?",
        linhas: ["Me conta o que você busca que eu conduzo a descoberta e indico o plano pelos preços reais — ou explico o sistema, os termos e a privacidade."],
        chips: ["Me ajuda a escolher o plano?", "O que o sistema faz?", "Quais são os planos?", "Enviar e-mail guiado"] };
    return { titulo: "O que você quer fazer agora?",
      linhas: ["Eu conduzo passo a passo, mostro na tela e peço confirmação antes de alterar qualquer dado. PARAR, “para” ou Esc interrompem. Respeito seu perfil: dono/gerente, recepção e barbeiro veem coisas diferentes."],
      chips: ["Agenda de hoje", "Agendar atendimento", "Como está o caixa?", "Estoque baixo", "Abrir uma tela", "Tutorial de primeiros passos"] };
  }
  if (/^(abrir uma tela|abrir tela|quais telas|navegar)$/.test(t) && panel)
    return { titulo: "Qual tela eu abro?",
      linhas: ["Toque numa tela ou escreva direto, ex.: “abrir estoque”."],
      chips: ["Abrir agenda", "Abrir caixa", "Abrir financeiro", "Abrir estoque", "Abrir vendas", "Abrir mensalidade"] };
  if (/^(tutorial de primeiros passos|tutorial|primeiros passos)$/.test(t))
    return { titulo: "Primeiros passos",
      linhas: ["1. Cadastre serviços e barbeiros (preço, duração, jornada e folgas).",
        "2. Crie os planos de assinatura dos clientes, se for vender mensalidade.",
        "3. Abra o caixa no começo do dia e feche contando a gaveta.",
        "4. Compartilhe o link da barbearia para o cliente marcar e assinar.",
        "5. No dia a dia, peça “agenda de hoje”, “como está o caixa?” ou “estoque baixo”."],
      chips: panel ? ["Agenda de hoje", "Agendar atendimento"] : ["Me ajuda a escolher o plano?", "Quais são os planos?"] };
  return null;
}

/* ---------------------------------------------------------- comandos de tela */
export type ComandoTela =
  | { tipo: "topo" } | { tipo: "tela-cheia"; entrar: boolean } | { tipo: "minimizar" }
  | { tipo: "cookies" } | { tipo: "tema" } | { tipo: "voltar" } | { tipo: "imprimir" }
  | { tipo: "menu"; abrir: boolean }
  | { tipo: "navegar"; href: string; rotulo: string }
  | { tipo: "exportar"; termo: string }
  | { tipo: "clicar"; termo: string; destrutivo: boolean }
  | { tipo: "preencher-formulario" }
  | { tipo: "impossivel" };

const DESTRUTIVO = /(excluir|apagar|remover|cancelar assinatura|cancelar renovacao|pagar|comprar|assinar|desativar|estornar|fechar caixa)/;
const TELAS_PAINEL: Array<[string[], string, string]> = [
  [["agenda", "agendamentos"], "agenda", "Agenda"],
  [["assinantes", "assinaturas"], "subscribers", "Assinantes"],
  [["planos dos clientes", "pacotes"], "plans", "Planos dos clientes"],
  [["servicos"], "services", "Serviços"],
  [["barbeiros", "profissionais"], "professionals", "Barbeiros"],
  [["caixa"], "cash", "Caixa"],
  [["financeiro", "relatorios"], "finance", "Financeiro"],
  [["estoque", "produtos", "insumos"], "products", "Estoque"],
  [["vendas", "balcao"], "sales", "Vendas"],
  [["equipe", "acessos", "permissoes"], "team", "Equipe e acessos"],
  [["configuracoes", "ajustes"], "settings", "Configurações"],
  [["mensalidade", "meu plano"], "billing", "Mensalidade"],
  [["dados", "importar", "exportar"], "import", "Dados (importar e exportar)"],
  [["inicio", "visao geral"], "", "Início do painel"],
];
const SECOES_PUBLICO: Array<[string[], string, string]> = [
  [["planos", "precos"], "#planos", "Planos"],
  [["duvidas", "perguntas"], "#duvidas", "Dúvidas"],
  [["barbearias", "encontrar barbearia"], "/barbershops", "Barbearias"],
  [["entrar", "login"], "/login", "Entrar"],
  [["cadastro", "criar conta", "comecar gratis", "testar gratis"], "/register", "Criar conta"],
  [["ajuda", "central de ajuda"], "/ajuda", "Central de Ajuda"],
  [["sobre"], "/sobre", "Sobre"],
  [["termos"], "/termos", "Termos de Uso"],
  [["privacidade"], "/privacidade", "Privacidade"],
  [["cookies"], "/cookies", "Cookies"],
  [["reembolso"], "/reembolso", "Reembolso"],
];

export function interpretarComandoTela(texto: string, panel: boolean): ComandoTela | null {
  const t = normalizeText(texto).replace(/[.!?]+$/, "");
  if (!t) return null;
  if (/^(voltar ao topo|ir para o topo|topo|subir)$/.test(t)) return { tipo: "topo" };
  if (/^(tela cheia|abrir em tela cheia|expandir|ampliar)$/.test(t)) return { tipo: "tela-cheia", entrar: true };
  if (/^(sair da tela cheia|voltar ao normal|reduzir)$/.test(t)) return { tipo: "tela-cheia", entrar: false };
  if (/^(minimizar|minimiza|fechar o chat|fechar o assistente|fechar o aldo)$/.test(t)) return { tipo: "minimizar" };
  if (/preferencias de cookies|abrir o aviso de cookies|gerenciar cookies/.test(t)) return { tipo: "cookies" };
  if (/^(tema|mudar o tema|tema claro|tema escuro|modo claro|modo escuro)$/.test(t)) return { tipo: "tema" };
  if (/^(voltar|volta|pagina anterior)$/.test(t)) return { tipo: "voltar" };
  if (/^(imprimir|imprime)( a tela| a pagina)?$/.test(t)) return { tipo: "imprimir" };
  if (/^(abrir|abre) o menu$/.test(t)) return { tipo: "menu", abrir: true };
  if (/^(fechar|fecha) o menu$/.test(t)) return { tipo: "menu", abrir: false };
  if (/^(preencher|preenche|completar) (o )?formulario/.test(t)) return { tipo: "preencher-formulario" };
  if (/^(ligar|telefonar|chamar) (para|pro|pra)/.test(t) || /acessar o banco/.test(t) || /instalar o aplicativo/.test(t))
    return { tipo: "impossivel" };
  const exportar = t.match(/^(baixar|exportar|descarregar) (.+)$/);
  if (exportar) return { tipo: "exportar", termo: exportar[2] };
  const clicar = t.match(/^(clicar|clique|apertar|pressionar|tocar) (em |no |na |o |a )?(.+)$/);
  if (clicar) return { tipo: "clicar", termo: clicar[3], destrutivo: DESTRUTIVO.test(clicar[3]) };
  const navegar = t.match(/^(abrir|abre|vai para|ir para|mostrar|mostra|leva para) (a |o |para )?(secao |tela |pagina )?(.+)$/);
  if (navegar) {
    const alvo = navegar[4];
    const lista = panel ? TELAS_PAINEL : SECOES_PUBLICO;
    for (const [chaves, href, rotulo] of lista)
      if (chaves.some((c) => alvo === c || alvo.startsWith(c)))
        return { tipo: "navegar", href: panel ? `__painel__/${href}` : href, rotulo };
    return { tipo: "clicar", termo: alvo, destrutivo: DESTRUTIVO.test(alvo) };
  }
  return null;
}
