/** Assistente por regras: compara as palavras da pergunta com as respostas cadastradas. Sem IA generativa. */
import { HELP_TOPICS } from "./help-topics";

export type Answer = {
  id: string;
  title: string;
  text: string;
  steps?: readonly string[];
  link?: { href: string; label: string };
  /** Aba do painel onde a tarefa é feita. */
  tab?: string;
};

type Entry = Answer & { keys: string; extra: string };

const TOPIC_KEYS: Record<string, string> = {
  "primeiros-passos": "comecar inicio configurar passos implantar instalar",
  overview: "visao geral resumo inicio painel pendente confirmacao",
  agenda:
    "agenda agendamento horario marcar confirmar iniciar concluir faltou avulso chegou sem marcar encaixe lista espera abrir liberar fechar",
  subscribers:
    "assinante assinatura balcao desbloquear faltas cancelar liberar segundo",
  plans: "plano pacote mensal mensalista criar",
  services: "servico corte barba preco duracao desativar",
  professionals: "profissional barbeiro jornada folga ferias almoco bloqueio",
  import:
    "importar exportar planilha excel csv arquivo demonstracao teste backup",
  sales: "venda vender bebida cerveja produto balcao estornar",
  products: "estoque insumo produto compra entrada ajuste consumo repor",
  team: "acesso equipe permissao recepcao gerente login funcionario usuario",
  finance:
    "financeiro faturamento receita ganho relatorio ranking quanto entrou",
  settings:
    "configuracao endereco mapa regra antecedencia asaas receber pagamento online",
  billing:
    "mensalidade pagar pix cartao teste gratis atraso vencimento suspenso",
  cash: "caixa gaveta troco sangria fechar abrir dinheiro sobrou faltou",
  comprovante: "comprovante recibo email brevo enviar nota",
  calendario: "calendario agenda google iphone celular lembrete sincronizar",
  cliente: "cliente assinar remarcar cancelar link conta agendar",
};

const TOPIC_TABS: Record<string, string> = {
  overview: "",
  agenda: "agenda",
  subscribers: "subscribers",
  plans: "plans",
  services: "services",
  professionals: "professionals",
  import: "import",
  sales: "sales",
  products: "products",
  team: "team",
  finance: "finance",
  settings: "settings",
  billing: "billing",
  cash: "cash",
  comprovante: "settings",
};

const FAQ: Entry[] = [
  {
    id: "preco",
    title: "Preços",
    keys: "preco valor custa custo quanto plataforma sistema assinar mensalidade solo equipe ilimitado",
    extra: "",
    text: "São três planos, com as mesmas funcionalidades. Muda o tamanho da equipe. Os valores atuais estão na página inicial.",
    link: { href: "/#planos", label: "Ver planos" },
  },
  {
    id: "nota",
    title: "Nota fiscal",
    keys: "nota fiscal nfe nfce imposto emite emitir",
    extra: "",
    text: "O sistema ainda não emite nota fiscal. O comprovante enviado por e-mail não tem valor fiscal.",
  },
  {
    id: "whatsapp",
    title: "WhatsApp",
    keys: "whatsapp zap mensagem automatica sms lembrete",
    extra: "",
    text: "Ainda não há envio automático por WhatsApp. O cliente pode colocar o horário no calendário do celular, que avisa por ele.",
    link: { href: "/ajuda#calendario", label: "Calendário do celular" },
  },
  {
    id: "senha",
    title: "Senha",
    keys: "senha esqueci recuperar redefinir trocar entrar acessar",
    extra: "",
    text: "Na tela de entrada, use a opção de recuperar a senha. Nunca escreva sua senha aqui no chat.",
    link: { href: "/reset-password", label: "Redefinir senha" },
  },
  {
    id: "dados",
    title: "Privacidade e dados",
    keys: "privacidade lgpd dados excluir apagar conta seguranca cookies termos",
    extra: "",
    text: "Seus dados podem ser exportados na aba Dados. As regras de uso e privacidade estão nas páginas legais.",
    link: { href: "/privacidade", label: "Política de Privacidade" },
  },
  {
    id: "reembolso",
    title: "Reembolso e cancelamento",
    keys: "reembolso estorno devolver arrependimento cancelar cobranca",
    extra: "",
    text: "As condições de cancelamento e reembolso estão na página própria.",
    link: { href: "/reembolso", label: "Ver reembolso" },
  },
  {
    id: "suporte",
    title: "Falar com uma pessoa",
    keys: "suporte contato humano atendente pessoa falar ajuda problema erro bug",
    extra: "",
    text: "Escreva para dev@contatoallancorrea.com.br contando o que você estava fazendo e a mensagem que apareceu.",
    link: {
      href: "mailto:dev@contatoallancorrea.com.br",
      label: "Enviar e-mail",
    },
  },
  {
    id: "oi",
    title: "Olá",
    keys: "oi ola bom dia boa tarde noite",
    extra: "",
    text: "Olá! Pergunte como fazer algo no sistema, por exemplo: como fecho o caixa?",
  },
  {
    id: "obrigado",
    title: "Por nada",
    keys: "obrigado obrigada valeu",
    extra: "",
    text: "Por nada! Se precisar, é só perguntar.",
  },
];

const ENTRIES: Entry[] = [
  ...HELP_TOPICS.map((topic) => ({
    id: topic.id,
    title: topic.title,
    keys: TOPIC_KEYS[topic.id] ?? "",
    extra: `${topic.summary} ${topic.steps.join(" ")}`,
    text: topic.summary,
    steps: topic.steps,
    link: { href: `/ajuda#${topic.id}`, label: "Ver na Central de Ajuda" },
    tab: TOPIC_TABS[topic.id],
  })),
  ...FAQ,
];

const STOP = new Set(
  "a o as os um uma de do da dos das em no na nos nas para pra por com que como e ou eu meu minha se faco fazer faz quero preciso posso consigo onde qual quais isso esse essa la tem ver".split(
    " ",
  ),
);

/** Minúsculas, sem acento, sem plural simples e sem palavras vazias. */
export function tokens(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1 && !STOP.has(word))
    .map((word) => (word.length > 4 ? word.replace(/(es|s)$/, "") : word));
}

const matches = (word: string, list: string[]) =>
  list.some(
    (item) =>
      item === word ||
      (word.length >= 4 &&
        item.length >= 4 &&
        (item.startsWith(word) || word.startsWith(item))),
  );

const INDEX = ENTRIES.map((entry) => ({
  entry,
  keys: tokens(entry.keys),
  title: tokens(entry.title),
  extra: tokens(entry.extra),
}));

/** Melhores respostas, da mais para a menos provável. Lista vazia: não entendeu. */
export function findAnswers(question: string): Answer[] {
  const words = tokens(question);
  return INDEX.map(({ entry, keys, title, extra }) => ({
    entry,
    score: words.reduce(
      (sum, word) =>
        sum +
        (matches(word, keys) ? 3 : 0) +
        (matches(word, title) ? 2 : 0) +
        (matches(word, extra) ? 0.5 : 0),
      0,
    ),
  }))
    .filter((item) => item.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((item) => item.entry);
}

export function answerById(id: string) {
  return ENTRIES.find((entry) => entry.id === id);
}
