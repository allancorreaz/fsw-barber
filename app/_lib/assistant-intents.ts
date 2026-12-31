/** Intenções do assistente por regras: interpreta o pedido em português.
 * Sem IA generativa e sem banco: só classifica. Quem busca os números reais
 * e executa é o servidor, respeitando o perfil de quem está logado. */

export type AssistantIntentKind =
  | "parar"
  | "naosei"
  | "corrigir"
  | "confirmar"
  | "negar"
  | "desfazer"
  | "agenda"
  | "barbeiros"
  | "servicos"
  | "caixa"
  | "financeiro"
  | "comissoes"
  | "estoque"
  | "sumidos"
  | "aniversariantes"
  | "metas"
  | "planos"
  | "sistema"
  | "buscar-cliente"
  | "concluir"
  | "agendar"
  | "abrir"
  | "desconhecido";

export type AssistantIntent = {
  kind: AssistantIntentKind;
  /** Dia pedido (AAAA-MM-DD) quando a pergunta cita hoje/amanhã/data. */
  dateKey?: string;
  /** Hora pedida (HH:MM) para agendar. */
  time?: string;
  /** Termo livre (nome do cliente, tela etc.). */
  term?: string;
  /** Aba do painel para abrir. */
  tab?: string;
};

export const normalizeText = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

const TABS: Array<[string, string[]]> = [
  ["agenda", ["agenda", "agendamentos"]],
  ["cash", ["caixa"]],
  ["finance", ["financeiro", "relatorios", "relatorio"]],
  ["products", ["estoque", "produtos", "insumos"]],
  ["sales", ["vendas", "balcao"]],
  ["services", ["servicos"]],
  ["professionals", ["barbeiros", "profissionais", "equipe"]],
  ["subscribers", ["assinantes", "assinaturas"]],
  ["plans", ["planos dos clientes", "pacotes"]],
  ["team", ["acessos", "permissoes"]],
  ["settings", ["configuracoes", "configuracao"]],
  ["billing", ["mensalidade"]],
  ["import", ["importar", "dados"]],
  ["", ["inicio", "visao geral", "resumo do dia"]],
];

function shiftDay(dateKey: string, days: number) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function extractDate(text: string, todayKey: string) {
  const iso = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return iso[0];
  const br = text.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/);
  if (br)
    return `${br[3] ?? todayKey.slice(0, 4)}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`;
  if (/\bamanha\b/.test(text)) return shiftDay(todayKey, 1);
  if (/\bontem\b/.test(text)) return shiftDay(todayKey, -1);
  if (/\bhoje\b/.test(text)) return todayKey;
  return undefined;
}

function extractTime(text: string) {
  const match =
    text.match(/\b([01]?\d|2[0-3])[:h]([0-5]\d)?\b/) ??
    text.match(/\bas\s+([01]?\d|2[0-3])\b/);
  if (!match) return undefined;
  return `${match[1].padStart(2, "0")}:${(match[2] ?? "00").padStart(2, "0")}`;
}

export function parseAssistantIntent(
  question: string,
  todayKey: string,
): AssistantIntent {
  const raw = question.trim();
  const text = normalizeText(raw);
  if (!text) return { kind: "desconhecido" };
  if (/^(para|parar|cancela|cancelar|stop|pare|chega)[.!]?$/.test(text))
    return { kind: "parar" };
  if (/^(nao sei|nao entendi|sei la|tanto faz)[.!]?$/.test(text))
    return { kind: "naosei" };
  if (/^(corrigir|corrigi|mudar isso)[.!]?$/.test(text))
    return { kind: "corrigir" };
  if (/^(sim|pode|confirmo|confirma|ok|isso|confirmar)[.!]?$/.test(text))
    return { kind: "confirmar" };
  if (/^(nao|nao pode|deixa)[.!]?$/.test(text)) return { kind: "negar" };
  if (/^(desfazer|desfaz|desfaca)[.!]?$/.test(text))
    return { kind: "desfazer" };

  const dateKey = extractDate(text, todayKey);
  const time = extractTime(text);

  // Comandos que alteram dado (o servidor pede confirmação antes).
  if (
    /^(conclui|concluir|finaliza|finalizar|termina|terminar|fecha|fechar)\b/.test(
      text,
    ) &&
    /(atendimento|servico|corte|cliente)/.test(text)
  ) {
    const term = raw
      .replace(
        /^(conclui|concluir|finaliza|finalizar|termina|terminar|fecha|fechar)\s+(o\s+)?(atendimento|serviço|servico|corte)?\s*(do|da|de)?\s*/i,
        "",
      )
      .trim();
    return { kind: "concluir", term: term || undefined, dateKey };
  }
  if (/^(agenda|agendar|marca|marcar)\b/.test(text) && !/agenda do dia|agenda de hoje|agenda de amanha/.test(text))
    return { kind: "agendar", dateKey: dateKey ?? todayKey, time, term: raw };

  if (/^(abre|abrir|vai para|ir para|mostra|mostrar|leva para)\b/.test(text)) {
    for (const [tab, names] of TABS)
      if (names.some((name) => text.includes(name)))
        return { kind: "abrir", tab };
    return { kind: "desconhecido" };
  }
  if (
    /(planos?|mensalidade do sistema|quanto custa|preco do sistema|comparativo|qual plano)/.test(
      text,
    ) &&
    !/(plano do cliente|assinante)/.test(text)
  )
    return { kind: "planos" };
  if (
    /(o que (o sistema|ele) faz|modulos|recursos|funcionalidades|explica o sistema|como funciona o sistema|tudo que tem)/.test(
      text,
    )
  )
    return { kind: "sistema" };

  if (/(clientes? sumidos?|quem sumiu|sumidos|nao (vem|voltou|aparece) faz tempo)/.test(text))
    return { kind: "sumidos" };
  if (/aniversari/.test(text)) return { kind: "aniversariantes" };
  if (/\bmetas?\b/.test(text)) return { kind: "metas" };
  if (/comiss/.test(text)) return { kind: "comissoes" };
  if (/(estoque|insumos?|repor|acabando|produtos? baixos?)/.test(text))
    return { kind: "estoque" };
  if (/(caixa|gaveta|troco|sangria)/.test(text) && !/como (fecho|abro)/.test(text))
    return { kind: "caixa" };
  if (
    /(financeiro|faturamento|quanto (entrou|faturei|ganhamos)|receita (do mes|de hoje|da semana)|ranking)/.test(
      text,
    )
  )
    return { kind: "financeiro" };
  if (/(agenda|atendimentos?|horarios?|quem (vem|esta marcado)|marcados?)/.test(text))
    return { kind: "agenda", dateKey: dateKey ?? todayKey };
  if (/(barbeiros?|profissionais|equipe)/.test(text) && /(quais|quem|lista|quantos)/.test(text))
    return { kind: "barbeiros" };
  if (/(servicos?|precos?|duracao)/.test(text) && /(quais|lista|quanto|preco)/.test(text))
    return { kind: "servicos" };

  const search = raw.match(
    /^(?:busca|buscar|procura|procurar|encontra|encontrar|acha|achar)\s+(?:o\s+cliente\s+|a\s+cliente\s+|cliente\s+)?(.+)$/i,
  );
  if (search) return { kind: "buscar-cliente", term: search[1].trim() };

  return { kind: "desconhecido" };
}

/** Módulos reais do sistema, para explicar sem inventar função. */
export const SYSTEM_MODULES: Array<{
  title: string;
  tab: string;
  what: string;
  how: string;
}> = [
  {
    title: "Agenda",
    tab: "agenda",
    what: "Atendimentos do dia, confirmação, início, conclusão, falta e atendimento sem agendamento (balcão).",
    how: "O barbeiro abre os horários dele; o cliente assina um plano e marca pelo link da barbearia, ou a recepção registra quem chegou na hora.",
  },
  {
    title: "Assinantes e planos dos clientes",
    tab: "subscribers",
    what: "Planos mensais para clientes, quem está ativo, atrasado ou cancelado e desbloqueio por faltas.",
    how: "Crie o plano em Planos, o cliente assina e os serviços inclusos não são cobrados de novo no atendimento.",
  },
  {
    title: "Serviços e barbeiros",
    tab: "services",
    what: "Serviços com preço e duração, profissionais, jornada, folgas e bloqueios.",
    how: "Cadastre em Serviços e Profissionais; cada barbeiro só vê a própria agenda quando o perfil é Barbeiro.",
  },
  {
    title: "Caixa",
    tab: "cash",
    what: "Abertura com troco, entradas, saídas, sangria e fechamento com a diferença entre contado e esperado.",
    how: "Abra o caixa no começo do dia e feche contando a gaveta; o sistema soma serviços, planos e vendas em dinheiro.",
  },
  {
    title: "Financeiro",
    tab: "finance",
    what: "Receita por período e forma de pagamento, separando planos, avulsos e produtos, com ranking de clientes.",
    how: "Escolha o período na tela Financeiro; os números vêm dos pagamentos confirmados.",
  },
  {
    title: "Vendas e estoque",
    tab: "products",
    what: "Venda de produtos no balcão, estoque mínimo com aviso para repor, compras, ajustes e insumos baixados a cada serviço concluído.",
    how: "Cadastre produtos e insumos em Estoque e vincule o insumo ao serviço para baixar sozinho na conclusão.",
  },
  {
    title: "Equipe e acessos",
    tab: "team",
    what: "Perfis de proprietário, gerente, recepção e barbeiro, cada um vendo só o que precisa.",
    how: "Convide em Equipe e escolha o perfil; recepção não vê financeiro, barbeiro só a própria agenda.",
  },
  {
    title: "Dados, importação e exportação",
    tab: "import",
    what: "Importação por planilha com modelos prontos, exportação dos dados e demonstração com dados fictícios.",
    how: "Baixe o modelo na tela Dados, preencha e envie o arquivo; a exportação sai na mesma tela.",
  },
  {
    title: "Mensalidade da plataforma",
    tab: "billing",
    what: "Plano da barbearia, teste grátis, vencimento e pagamento da mensalidade do sistema.",
    how: "Veja e pague na tela Mensalidade; em atraso há tolerância antes da suspensão e nenhum dado é apagado.",
  },
];

/** O que nenhum plano oferece hoje (comparativo honesto). */
export const NOT_OFFERED = [
  "Emissão de nota fiscal (o comprovante por e-mail não tem valor fiscal)",
  "Envio automático de WhatsApp (o cliente usa o calendário do celular)",
  "Comissão automática de barbeiro e metas cadastradas (ainda não existem no sistema)",
  "Aniversário de cliente (não há esse cadastro)",
];
