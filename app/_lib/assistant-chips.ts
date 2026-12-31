/** Chips contextuais + fluxo guiado de agendamento do assistente por regras.
 * Funções puras: o servidor continua validando perfil, cadastro e horário
 * antes de qualquer alteração (pending com confirmação). */

import { normalizeText } from "./assistant-intents";

export type FluxoAgendar = {
  passo: "cliente" | "servico" | "barbeiro" | "dia" | "hora" | "resumo" | "fim";
  escolhas: {
    cliente?: string;
    servico?: string;
    barbeiro?: string;
    dia?: string;
    hora?: string;
  };
  feitos: string[];
};

export type ChipContext = {
  panel: boolean;
  tab?: string;
  assunto?: string;
  cliente?: string;
  pending?: boolean;
  fluxo?: FluxoAgendar | null;
  respondidos?: string[];
};

export const PASSOS_AGENDAR = [
  "cliente",
  "servico",
  "barbeiro",
  "dia",
  "hora",
  "resumo",
] as const;

export function novoFluxoAgendar(
  prefill: FluxoAgendar["escolhas"] = {},
): FluxoAgendar {
  const fluxo: FluxoAgendar = { passo: "cliente", escolhas: { ...prefill }, feitos: [] };
  // Pula o que já veio preenchido (memória curta: não repergunta).
  for (const passo of PASSOS_AGENDAR) {
    if (passo === "resumo") break;
    if (fluxo.escolhas[passo]) {
      fluxo.feitos.push(ROTULO_PASSO[passo]);
      fluxo.passo = PROXIMO[passo];
    } else break;
  }
  return fluxo;
}

const ROTULO_PASSO: Record<string, string> = {
  cliente: "cliente escolhido",
  servico: "serviço escolhido",
  barbeiro: "barbeiro escolhido",
  dia: "dia escolhido",
  hora: "hora escolhida",
  resumo: "agendamento confirmado",
};
const PROXIMO: Record<string, FluxoAgendar["passo"]> = {
  cliente: "servico",
  servico: "barbeiro",
  barbeiro: "dia",
  dia: "hora",
  hora: "resumo",
  resumo: "fim",
};

export function chipsDoPasso(fluxo: FluxoAgendar): string[] {
  switch (fluxo.passo) {
    case "dia":
      return ["Hoje", "Amanhã"];
    case "hora":
      return ["09:00", "10:00", "14:00", "15:00"];
    case "resumo":
      return ["Confirmar", "Corrigir", "Cancelar"];
    default:
      return [];
  }
}

export function perguntaDoPasso(fluxo: FluxoAgendar): string {
  const e = fluxo.escolhas;
  const n = PASSOS_AGENDAR.indexOf(fluxo.passo as (typeof PASSOS_AGENDAR)[number]) + 1;
  switch (fluxo.passo) {
    case "cliente":
      return `Agendar guiado, passo ${n} de 6 — cliente. Qual é o nome do cliente? (Precisa já ter atendimento aqui, para eu achar o cadastro.) Para sair: Cancelar, “para” ou Esc.`;
    case "servico":
      return `Passo ${n} de 6 — serviço para ${e.cliente}. Escreva o serviço com o nome igual ao cadastrado (ex.: Corte). Se não souber o nome exato, pergunte “quais serviços e preços?” depois de cancelar.`;
    case "barbeiro":
      return `Passo ${n} de 6 — barbeiro. Com quem ${e.cliente} vai fazer ${e.servico}? Escreva o nome do barbeiro.`;
    case "dia":
      return `Passo ${n} de 6 — dia. ${e.servico} para ${e.cliente} com ${e.barbeiro}: hoje, amanhã ou escreva a data (ex.: 05/01).`;
    case "hora":
      return `Passo ${n} de 6 — hora. Que horas em ${e.dia}? Toque numa opção ou escreva (ex.: 14:30).`;
    case "resumo":
      return `Passo ${n} de 6 — resumo do agendamento:\n• Cliente: ${e.cliente}\n• Serviço: ${e.servico}\n• Barbeiro: ${e.barbeiro}\n• Quando: ${e.dia} às ${e.hora}\nConfirmar confere cadastro, preço e horário livre no servidor e pede a confirmação final; Corrigir ajusta um campo sem recomeçar; Cancelar não agenda nada.`;
    default:
      return "";
  }
}

export function avancarFluxo(
  fluxo: FluxoAgendar,
  escolha: FluxoAgendar["escolhas"],
): FluxoAgendar {
  const feitos = [...fluxo.feitos];
  const rotulo = ROTULO_PASSO[fluxo.passo];
  if (rotulo && !feitos.includes(rotulo)) feitos.push(rotulo);
  return {
    passo: PROXIMO[fluxo.passo],
    escolhas: { ...fluxo.escolhas, ...escolha },
    feitos,
  };
}

/** Corrigir um campo sem recomeçar: volta só àquele passo, mantém o resto. */
export function corrigirFluxo(
  fluxo: FluxoAgendar,
  campo: keyof FluxoAgendar["escolhas"],
): FluxoAgendar {
  return { ...fluxo, passo: campo, escolhas: { ...fluxo.escolhas } };
}

export function resumoCancelamento(fluxo: FluxoAgendar): string {
  const idx = PASSOS_AGENDAR.indexOf(fluxo.passo as (typeof PASSOS_AGENDAR)[number]);
  return `Fluxo cancelado. Já feito: ${fluxo.feitos.length ? fluxo.feitos.join("; ") : "nenhum passo concluído"}. Não foi feito: ${idx >= 0 ? PASSOS_AGENDAR.slice(idx).join(", ") : "nenhum"}. Nenhum agendamento foi criado e a conversa continua aberta.`;
}

/** Comando completo que o servidor já sabe validar (cadastro, preço, choque). */
export function comandoDoFluxo(fluxo: FluxoAgendar): string {
  const e = fluxo.escolhas;
  return `agenda ${e.servico} para ${e.cliente} ${e.dia} às ${e.hora} com ${e.barbeiro}`;
}

export function chipsContextuais(ctx: ChipContext): string[] {
  if (ctx.pending) return ["Confirmar", "Corrigir", "Cancelar"];
  if (ctx.fluxo) return chipsDoPasso(ctx.fluxo);
  let lista: string[];
  if (!ctx.panel) {
    lista =
      ctx.assunto === "planos"
        ? ["O que o sistema faz?", "Como funciona o agendamento?"]
        : ctx.assunto === "sistema"
          ? ["Quais são os planos?", "Como funciona o agendamento?"]
          : ["Quais são os planos?", "O que o sistema faz?"];
  } else if (ctx.cliente) {
    lista = [
      `Concluir atendimento de ${ctx.cliente}`,
      "Agendar atendimento",
      "Agenda de hoje",
      "Clientes sumidos",
    ];
  } else {
    const porAssunto: Record<string, string[]> = {
      agenda: ["Agendar atendimento", "Agenda de amanhã", "Clientes sumidos", "Como está o caixa?"],
      caixa: ["Quanto entrou este mês?", "Agenda de hoje", "Estoque baixo"],
      financeiro: ["Como está o caixa?", "Agenda de hoje", "Estoque baixo"],
      estoque: ["Agenda de hoje", "Como está o caixa?", "Clientes sumidos"],
      sumidos: ["Agendar atendimento", "Agenda de hoje", "Como está o caixa?"],
      servicos: ["Agendar atendimento", "Quais barbeiros temos?", "Agenda de hoje"],
      barbeiros: ["Agendar atendimento", "Agenda de hoje", "Quais serviços e preços?"],
      planos: ["O que o sistema faz?", "Agenda de hoje"],
      sistema: ["Quais são os planos?", "Agenda de hoje"],
    };
    const porAba: Record<string, string[]> = {
      agenda: porAssunto.agenda,
      cash: porAssunto.caixa,
      finance: porAssunto.financeiro,
      products: porAssunto.estoque,
      services: porAssunto.servicos,
      professionals: porAssunto.barbeiros,
      subscribers: ["Agenda de hoje", "Clientes sumidos", "Como está o caixa?"],
    };
    lista =
      (ctx.assunto && porAssunto[ctx.assunto]) ||
      (ctx.tab && porAba[ctx.tab]) ||
      ["Agenda de hoje", "Como está o caixa?", "Estoque baixo", "Clientes sumidos"];
  }
  const feitos = new Set((ctx.respondidos || []).map(normalizeText));
  lista = [...new Set(lista)].filter((c) => !feitos.has(normalizeText(c)));
  return (lista.length ? lista : ["Agenda de hoje"]).slice(0, 4);
}

/** "Não sei": recuperação pelo assunto atual, nunca chips genéricos. */
export function recuperacao(ctx: ChipContext): { texto: string; chips: string[] } {
  const porAssunto: Record<string, string> = {
    agenda: "Sem problema — estávamos na agenda. Daqui dá para agendar guiado, ver amanhã ou quem sumiu:",
    caixa: "Sem problema — estávamos no caixa. Daqui dá para ver o mês, a agenda ou o estoque:",
    estoque: "Sem problema — estávamos no estoque baixo. Daqui dá para voltar à agenda ou ao caixa:",
    sumidos: "Sem problema — estávamos nos clientes sumidos. Posso guiar um agendamento para trazer alguém de volta:",
    planos: "Sem problema — estávamos nos planos. Posso explicar o que o sistema faz:",
    sistema: "Sem problema — estávamos no que o sistema faz. Posso mostrar os planos com os valores reais:",
  };
  const texto =
    porAssunto[ctx.assunto || ""] ||
    (ctx.cliente
      ? `Sem problema — estávamos falando de ${ctx.cliente}. Daqui dá para concluir o atendimento dele(a) ou agendar guiado:`
      : ctx.panel
        ? "Sem problema. Posso mostrar a agenda de hoje, o caixa, o estoque baixo ou guiar um agendamento:"
        : "Sem problema. Posso mostrar os planos com os valores reais ou explicar o que o sistema faz:");
  return { texto, chips: chipsContextuais({ ...ctx, respondidos: [] }) };
}
