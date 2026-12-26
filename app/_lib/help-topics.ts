/** Conteúdo da Central de Ajuda. Os ids são usados pelos botões "?" do painel. */
export const HELP_TOPICS = [
  {
    id: "primeiros-passos",
    title: "Primeiros passos",
    who: "Proprietário",
    summary:
      "O caminho para deixar a barbearia pronta para receber agendamentos.",
    steps: [
      "Crie sua conta e cadastre a barbearia.",
      "Em Configurações, marque a localização e conecte a conta que recebe os pagamentos.",
      "Cadastre os serviços, com preço e duração.",
      "Cadastre os profissionais, os serviços de cada um e a jornada.",
      "Abra a agenda: sem isso o cliente não vê horários.",
      "Crie os planos de assinatura e compartilhe o link público da barbearia.",
    ],
  },
  {
    id: "overview",
    title: "Visão geral",
    who: "Toda a equipe",
    summary: "A primeira tela do painel: o resumo do dia.",
    steps: [
      "Atendimentos hoje não conta os cancelados.",
      "Aguardando confirmação são pedidos de clientes; toque para abrir a agenda.",
      "A lista de configuração mostra o que ainda falta. Cada item leva à tela certa.",
    ],
  },
  {
    id: "agenda",
    title: "Agenda",
    who: "Toda a equipe (o barbeiro mexe só nos próprios atendimentos)",
    summary: "Os atendimentos de cada dia e o andamento de cada um.",
    steps: [
      "Em Abrir agenda para clientes, escolha os dias e horários. O cliente só vê o que você abrir.",
      "Fechar um horário não cancela o que já foi marcado.",
      "Pedido sem confirmação no prazo é cancelado sozinho. Em Configurações o proprietário muda esse prazo, a antecedência mínima e o limite de faltas.",
      "Sem vaga, o cliente entra na lista de espera. Quando há horário livre, a Agenda avisa e você toca em Oferecer. O cliente responde em Minha conta se pode vir; use Avisar por e-mail para chamá-lo.",
      "O pedido do cliente chega como solicitado. Toque em Confirmar.",
      "Use Iniciar quando o atendimento começar e Concluir ao terminar.",
      "Se o cliente faltar, marque Não veio.",
      "Ao concluir, os insumos ligados ao serviço saem do estoque.",
    ],
  },
  {
    id: "subscribers",
    title: "Assinantes",
    who: "Proprietário, gerente e recepção",
    summary: "Quem tem plano na barbearia e a situação de cada um.",
    steps: [
      "Para quem pagou no balcão, use Registrar assinatura paga (de 1 a 12 meses). A pessoa precisa ter conta.",
      "Cada cliente tem um agendamento em aberto por vez. Só o proprietário usa Liberar +1 horário, que vale uma vez.",
      "Ao cancelar, o cliente mantém o acesso até o fim do período já pago.",
    ],
  },
  {
    id: "plans",
    title: "Planos",
    who: "Proprietário e gerente",
    summary: "As assinaturas mensais que o cliente compra.",
    steps: [
      "Defina o preço, os serviços incluídos e o limite de visitas.",
      "Serviço fora do plano, ou acima do limite, é cobrado à parte.",
    ],
  },
  {
    id: "services",
    title: "Serviços",
    who: "Proprietário e gerente",
    summary: "O que a barbearia oferece.",
    steps: [
      "Informe nome, preço e duração.",
      "A duração define os horários livres da agenda.",
      "Desativar um serviço preserva o histórico.",
    ],
  },
  {
    id: "professionals",
    title: "Profissionais",
    who: "Proprietário e gerente",
    summary: "A equipe que atende.",
    steps: [
      "Marque quais serviços cada profissional faz.",
      "Defina os dias e horários de trabalho e registre as folgas.",
      "A jornada serve de modelo: o cliente só vê os dias abertos na Agenda.",
    ],
  },
  {
    id: "import",
    title: "Importar dados",
    who: "Proprietário e gerente",
    summary: "Cadastro em lote por arquivo, e uma demonstração para testar.",
    steps: [
      "Baixe o modelo, preencha no Excel e salve como CSV.",
      "Importe na ordem da tela: serviços primeiro.",
      "Nomes repetidos são ignorados; se uma linha tiver erro, nada é gravado.",
      "A demonstração é uma barbearia separada, apagada em 24 horas.",
    ],
  },
  {
    id: "sales",
    title: "Vendas",
    who: "Proprietário, gerente e recepção",
    summary: "Venda de produtos no balcão.",
    steps: [
      "Informe as quantidades e a forma de pagamento.",
      "O estoque baixa sozinho e a venda não passa do saldo.",
      "Só proprietário e gerente podem cancelar uma venda; o estoque volta.",
    ],
  },
  {
    id: "products",
    title: "Estoque",
    who: "Proprietário e gerente",
    summary: "Produtos à venda e insumos usados no atendimento.",
    steps: [
      "Produto à venda tem preço; insumo é o que se gasta no serviço.",
      "Use Entrada para compras e Ajuste para corrigir a contagem.",
      "Em Consumo por serviço, diga quanto cada atendimento gasta. Exemplo: um frasco que rende 20 barbas gasta 0,05 por barba.",
    ],
  },
  {
    id: "team",
    title: "Acessos",
    who: "Proprietário e gerente",
    summary: "Quem entra no painel e o que pode ver.",
    steps: [
      "A pessoa precisa criar a conta na plataforma antes.",
      "Gerente: quase tudo, menos Configurações e Mensalidade.",
      "Recepção: visão geral, agenda, assinantes e vendas.",
      "Barbeiro: visão geral e a própria agenda.",
      "Só o proprietário adiciona ou remove gerentes.",
    ],
  },
  {
    id: "finance",
    title: "Financeiro",
    who: "Proprietário e gerente",
    summary: "Quanto entrou no período escolhido.",
    steps: [
      "Receita recebida soma planos, serviços avulsos e produtos.",
      "O lucro bruto de produtos desconta o custo cadastrado.",
      "Receita recorrente é quanto os planos ativos geram por mês, se ninguém cancelar.",
    ],
  },
  {
    id: "settings",
    title: "Configurações",
    who: "Proprietário",
    summary: "Dados da barbearia e recebimento dos pagamentos.",
    steps: [
      "Marque a localização para aparecer na busca de barbearias próximas.",
      "Conecte a conta de pagamento: o dinheiro dos clientes cai direto nela.",
    ],
  },
  {
    id: "billing",
    title: "Mensalidade",
    who: "Proprietário",
    summary: "O pagamento da barbearia pelo uso da plataforma.",
    steps: [
      "Há um período de teste grátis no começo.",
      "Pague por cartão recorrente ou Pix, quando disponíveis.",
      "Com atraso há um prazo de tolerância; depois o painel é suspenso até regularizar.",
    ],
  },
  {
    id: "cliente",
    title: "Para o cliente",
    who: "Clientes",
    summary: "Como assinar um plano e agendar.",
    steps: [
      "Crie sua conta, escolha a barbearia e assine um plano.",
      "Escolha serviço, dia, profissional e horário. Só aparecem os dias que o barbeiro abriu.",
      "Você pode ter um agendamento em aberto por vez. Para outro, peça a liberação ao barbeiro.",
      "Em Minha conta dá para remarcar ou cancelar até 2 horas antes. Só é possível marcar dentro da validade do plano.",
      "Para cancelar online, faça isso até 2 horas antes.",
    ],
  },
] as const;

export type HelpTopicId = (typeof HELP_TOPICS)[number]["id"];
