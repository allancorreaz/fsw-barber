import "server-only";
import type { MemberRole } from "@prisma/client";
import { professionalForUser } from "@/app/_lib/access";
import {
  NOT_OFFERED,
  SYSTEM_MODULES,
  normalizeText,
  parseAssistantIntent,
} from "@/app/_lib/assistant-intents";
import { cashSummary } from "@/app/_lib/cash";
import { SAAS } from "@/app/_lib/config";
import {
  BOOKING_STATUS_LABEL,
  brl,
  formatDate,
  formatTime,
  localDateKey,
  startOfLocalDay,
} from "@/app/_lib/format";
import { consumeSupplies } from "@/app/_lib/inventory";
import { db } from "@/app/_lib/prisma";

export type AssistantReply = {
  title: string;
  lines: string[];
  tab?: string;
  link?: { href: string; label: string };
  /** Ação que altera dado: só executa depois do "sim" da pessoa. */
  pending?: PendingAction;
  /** Desfazer disponível para a última ação executada. */
  undo?: UndoAction;
  /** Planos reais do banco (descoberta consultiva indica sem inventar preço). */
  plans?: Array<{ name: string; price: number; maxProfessionals: number | null }>;
};

export type PendingAction =
  | { type: "complete-booking"; bookingId: string; summary: string }
  | {
      type: "create-booking";
      summary: string;
      clientId: string;
      serviceId: string;
      professionalId: string;
      dateISO: string;
    };

export type UndoAction =
  | { type: "revert-booking"; bookingId: string; previousStatus: string }
  | { type: "cancel-booking"; bookingId: string };

type Context = {
  barbershopId: string;
  userId: string;
  roles: MemberRole[];
};

const DAY = 24 * 60 * 60 * 1000;
const isFrontDesk = (roles: MemberRole[]) =>
  roles.some((role) => role !== "BARBER");
const isManagement = (roles: MemberRole[]) =>
  roles.some((role) => role === "OWNER" || role === "MANAGER");

async function ownProfessionalId(ctx: Context) {
  if (isFrontDesk(ctx.roles)) return undefined;
  const own = await professionalForUser(ctx.barbershopId, ctx.userId);
  return own?.id ?? "__none__";
}

const denied = (what: string): AssistantReply => ({
  title: "Sem permissão para isso",
  lines: [
    `Seu perfil não pode ver ${what}. Peça para o proprietário ou gerente, ou pergunte outra coisa da sua agenda.`,
  ],
});

/** Planos reais do banco, com comparativo honesto. Público: sem dado de cliente. */
export async function plansReply(): Promise<AssistantReply> {
  const plans = await db.saasPlan.findMany({
    where: { active: true },
    orderBy: { price: "asc" },
  });
  if (!plans.length)
    return {
      title: "Planos",
      lines: [
        "Os planos ainda não estão publicados nesta página. Fale com dev@contatoallancorrea.com.br para saber os valores atuais — não vou inventar preço.",
      ],
      link: { href: "/#planos", label: "Ver a página de planos" },
    };
  return {
    title: "Planos do sistema",
    lines: [
      `São ${plans.length} plano(s), todos com os mesmos módulos. Muda o tamanho da equipe. Teste de ${SAAS.trialDays} dias grátis, com tudo liberado e sem cobrança no período.`,
      ...plans.map(
        (plan) =>
          `• ${plan.name}: ${brl(plan.price)}/mês — ${
            plan.maxProfessionals === null
              ? "profissionais sem limite"
              : plan.maxProfessionals === 1
                ? "1 profissional"
                : `até ${plan.maxProfessionals} profissionais`
          }${plan.description ? `. ${plan.description}` : ""}`,
      ),
      "Todos incluem: " +
        SYSTEM_MODULES.map((module) => module.title).join(", ") +
        ".",
      "Nenhum plano oferece hoje: " + NOT_OFFERED.join("; ") + ".",
    ],
    link: { href: "/#planos", label: "Comparar na página de planos" },
    plans: plans.map((plan) => ({
      name: plan.name,
      price: Number(plan.price),
      maxProfessionals: plan.maxProfessionals,
    })),
  };
}

export function systemReply(): AssistantReply {
  return {
    title: "O que o sistema faz",
    lines: [
      "Funciono por regras, com as informações deste sistema — sem inteligência artificial. Os módulos são:",
      ...SYSTEM_MODULES.map(
        (module) => `• ${module.title}: ${module.what} Como usar: ${module.how}`,
      ),
      "Ainda não oferece: " + NOT_OFFERED.join("; ") + ".",
      "Pergunte \"quais são os planos?\" para o comparativo com valores, ou abra a Central de Ajuda para o passo a passo de cada tela.",
    ],
    link: { href: "/ajuda", label: "Abrir a Central de Ajuda" },
  };
}

async function agendaReply(
  ctx: Context,
  dateKey: string,
): Promise<AssistantReply> {
  const start = startOfLocalDay(dateKey);
  const ownId = await ownProfessionalId(ctx);
  const bookings = await db.booking.findMany({
    where: {
      barbershopId: ctx.barbershopId,
      date: { gte: start, lt: new Date(start.getTime() + DAY) },
      ...(ownId ? { professionalId: ownId } : {}),
    },
    include: {
      user: { select: { name: true } },
      service: { select: { name: true } },
      professional: { select: { name: true } },
      payments: { select: { status: true } },
    },
    orderBy: { date: "asc" },
    take: 60,
  });
  const open = bookings.filter((b) =>
    ["REQUESTED", "CONFIRMED", "IN_PROGRESS"].includes(b.status),
  );
  const done = bookings.filter((b) => b.status === "COMPLETED");
  const expected = open
    .filter((b) => !b.coveredByPlan)
    .reduce((sum, b) => sum + Number(b.priceAtBooking ?? 0), 0);
  return {
    title: `Agenda de ${formatDate(start)}`,
    tab: "agenda",
    lines: bookings.length
      ? [
          `${bookings.length} atendimento(s): ${open.length} em aberto, ${done.length} concluído(s). Valor avulso ainda a receber dos em aberto: ${brl(expected)}.`,
          ...bookings.map(
            (b) =>
              `• ${formatTime(b.date)} — ${b.user.name}, ${b.service.name}${
                b.professional ? ` com ${b.professional.name}` : ""
              } · ${BOOKING_STATUS_LABEL[b.status]}${
                b.coveredByPlan
                  ? " · incluso no plano"
                  : ` · ${brl(b.priceAtBooking)}${
                      b.payments.some((p) => p.status === "CONFIRMED")
                        ? " (pago)"
                        : " (a receber)"
                    }`
              }`,
          ),
        ]
      : [
          ownId === "__none__"
            ? "Seu acesso não está vinculado a um profissional, então não há agenda para mostrar."
            : "Nenhum atendimento neste dia.",
        ],
  };
}

async function cashReply(ctx: Context): Promise<AssistantReply> {
  if (!isFrontDesk(ctx.roles)) return denied("o caixa");
  const session = await db.cashSession.findFirst({
    where: { barbershopId: ctx.barbershopId, closedAt: null },
    orderBy: { openedAt: "desc" },
  });
  if (!session) {
    const last = await db.cashSession.findFirst({
      where: { barbershopId: ctx.barbershopId },
      orderBy: { openedAt: "desc" },
    });
    return {
      title: "Caixa",
      tab: "cash",
      lines: [
        "O caixa está fechado agora.",
        last?.closedAt
          ? `Último fechamento em ${formatDate(last.closedAt)}: esperado ${brl(last.expectedAmount)}, contado ${brl(last.countedAmount)}.`
          : "Ainda não houve abertura de caixa registrada.",
      ],
    };
  }
  const summary = await cashSummary(session);
  return {
    title: "Caixa aberto",
    tab: "cash",
    lines: [
      `Aberto em ${formatDate(session.openedAt)} às ${formatTime(session.openedAt)} com troco de ${brl(session.openingAmount)}.`,
      ...summary.byMethod.map(
        (row) => `• Entrou em ${row.method}: ${brl(row.total)}`,
      ),
      `Entradas manuais: ${brl(summary.inflow)} · Saídas/sangrias: ${brl(summary.outflow)}.`,
      `Dinheiro esperado na gaveta agora: ${brl(summary.expected)}.`,
    ],
  };
}

async function financeReply(
  ctx: Context,
  commissions: boolean,
): Promise<AssistantReply> {
  if (!isManagement(ctx.roles))
    return denied(commissions ? "comissões e financeiro" : "o financeiro");
  const start = startOfLocalDay(localDateKey().slice(0, 8) + "01");
  const payments = await db.billingPayment.findMany({
    where: {
      barbershopId: ctx.barbershopId,
      purpose: { in: ["CONSUMER_PLAN", "SERVICE"] },
      status: "CONFIRMED",
      paidAt: { gte: start },
    },
    select: { amount: true, purpose: true, method: true, professionalId: true },
  });
  const sales = await db.sale.aggregate({
    where: {
      barbershopId: ctx.barbershopId,
      cancelledAt: null,
      createdAt: { gte: start },
    },
    _sum: { total: true },
    _count: true,
  });
  const sum = (rows: typeof payments) =>
    rows.reduce((total, row) => total + Number(row.amount), 0);
  const lines = [
    `Este mês, até agora: serviços avulsos ${brl(sum(payments.filter((p) => p.purpose === "SERVICE")))}, planos de clientes ${brl(sum(payments.filter((p) => p.purpose === "CONSUMER_PLAN")))}, vendas de produtos ${brl(sales._sum.total)} em ${sales._count} venda(s).`,
    `Total confirmado no mês: ${brl(sum(payments) + Number(sales._sum.total ?? 0))}.`,
  ];
  if (commissions) {
    const professionals = await db.professional.findMany({
      where: { barbershopId: ctx.barbershopId },
      select: { id: true, name: true },
    });
    const bookings = await db.booking.findMany({
      where: {
        barbershopId: ctx.barbershopId,
        status: "COMPLETED",
        date: { gte: start },
      },
      select: { professionalId: true, priceAtBooking: true },
    });
    lines.unshift(
      "Comissão automática ainda não existe no sistema (não há percentual cadastrado), então não vou inventar valor de comissão. O que dá para ver é o movimento por profissional:",
    );
    for (const professional of professionals) {
      const own = bookings.filter(
        (b) => b.professionalId === professional.id,
      );
      const walkIns = payments.filter(
        (p) => p.professionalId === professional.id,
      );
      lines.push(
        `• ${professional.name}: ${own.length} atendimento(s) concluído(s) no mês, ${brl(own.reduce((s, b) => s + Number(b.priceAtBooking ?? 0), 0))} em serviços marcados e ${brl(sum(walkIns))} em atendimentos de balcão pagos.`,
      );
    }
  }
  return { title: commissions ? "Comissões" : "Financeiro do mês", tab: "finance", lines };
}

async function stockReply(ctx: Context): Promise<AssistantReply> {
  if (!isManagement(ctx.roles)) return denied("o estoque");
  const products = await db.product.findMany({
    where: { barbershopId: ctx.barbershopId, active: true },
    orderBy: { name: "asc" },
  });
  const low = products.filter(
    (p) => Number(p.stock) <= Number(p.minStock),
  );
  return {
    title: "Estoque",
    tab: "products",
    lines: products.length
      ? [
          `${products.length} item(ns) ativo(s), ${low.length} no mínimo ou abaixo.`,
          ...(low.length
            ? low.map(
                (p) =>
                  `• Repor ${p.name}: saldo ${Number(p.stock)} ${p.unit}, mínimo ${Number(p.minStock)} ${p.unit} — faltam ${Math.max(0, Number(p.minStock) - Number(p.stock))} ${p.unit} para voltar ao mínimo.`,
              )
            : ["Nenhum item abaixo do mínimo."]),
        ]
      : ["Nenhum produto ou insumo cadastrado ainda."],
  };
}

async function clientsOfShop(ctx: Context) {
  const ownId = await ownProfessionalId(ctx);
  const bookings = await db.booking.findMany({
    where: {
      barbershopId: ctx.barbershopId,
      ...(ownId ? { professionalId: ownId } : {}),
    },
    select: {
      userId: true,
      date: true,
      status: true,
      user: { select: { name: true, email: true } },
    },
    orderBy: { date: "desc" },
    take: 2000,
  });
  const byClient = new Map<
    string,
    { name: string; email: string; last: Date; visits: number; next?: Date }
  >();
  for (const booking of bookings) {
    const current = byClient.get(booking.userId);
    if (!current)
      byClient.set(booking.userId, {
        name: booking.user.name,
        email: booking.user.email,
        last: booking.date,
        visits: booking.status === "COMPLETED" ? 1 : 0,
        next:
          booking.date > new Date() &&
          ["REQUESTED", "CONFIRMED"].includes(booking.status)
            ? booking.date
            : undefined,
      });
    else if (booking.status === "COMPLETED") current.visits += 1;
  }
  return [...byClient.values()];
}

async function missingClientsReply(ctx: Context): Promise<AssistantReply> {
  const clients = await clientsOfShop(ctx);
  const now = Date.now();
  const missing = clients
    .map((client) => ({
      ...client,
      days: Math.floor((now - client.last.getTime()) / DAY),
    }))
    .filter((client) => client.days >= 45 && !client.next)
    .sort((a, b) => b.days - a.days);
  return {
    title: "Clientes sumidos",
    tab: "subscribers",
    lines: missing.length
      ? [
          `${missing.length} cliente(s) sem visita há 45 dias ou mais e sem horário marcado. O sistema não guarda telefone do cliente nem manda WhatsApp automático; o contato é pelo e-mail cadastrado ou na próxima visita.`,
          ...missing
            .slice(0, 15)
            .map(
              (client) =>
                `• ${client.name} — última visita há ${client.days} dia(s), ${client.visits} atendimento(s) concluído(s). Mensagem pronta para você enviar: "Oi, ${client.name.split(" ")[0]}! Faz um tempo que você não aparece por aqui. Quer que eu separe um horário esta semana?"`,
            ),
        ]
      : ["Nenhum cliente sumido pelos registros: todo mundo veio ou tem horário marcado."],
  };
}

async function searchClientReply(
  ctx: Context,
  term: string,
): Promise<AssistantReply> {
  const clients = await clientsOfShop(ctx);
  const wanted = normalizeText(term);
  const found = clients.filter((client) =>
    normalizeText(client.name).includes(wanted),
  );
  return {
    title: `Cliente: ${term}`,
    tab: "agenda",
    lines: found.length
      ? found.slice(0, 8).map(
          (client) =>
            `• ${client.name} — ${client.visits} atendimento(s) concluído(s), última visita em ${formatDate(client.last)}${client.next ? `, próximo horário em ${formatDate(client.next)} às ${formatTime(client.next)}` : ", sem horário marcado"}.`,
        )
      : [
          `Não encontrei cliente com "${term}" nos atendimentos desta barbearia${isFrontDesk(ctx.roles) ? "" : " da sua agenda"}. Confira a grafia ou cadastre pelo atendimento de balcão.`,
        ],
  };
}

async function completeIntent(
  ctx: Context,
  term?: string,
): Promise<AssistantReply> {
  const start = startOfLocalDay(localDateKey());
  const ownId = await ownProfessionalId(ctx);
  const open = await db.booking.findMany({
    where: {
      barbershopId: ctx.barbershopId,
      status: { in: ["REQUESTED", "CONFIRMED", "IN_PROGRESS"] },
      date: { gte: start, lt: new Date(start.getTime() + DAY) },
      ...(ownId ? { professionalId: ownId } : {}),
    },
    include: {
      user: { select: { name: true } },
      service: { select: { name: true } },
      professional: { select: { name: true } },
    },
    orderBy: { date: "asc" },
  });
  const wanted = term ? normalizeText(term) : "";
  const matches = wanted
    ? open.filter((b) => normalizeText(b.user.name).includes(wanted))
    : open.filter((b) => b.status === "IN_PROGRESS");
  if (matches.length !== 1)
    return {
      title: "Concluir atendimento",
      tab: "agenda",
      lines: [
        matches.length === 0
          ? term
            ? `Não achei atendimento em aberto hoje para "${term}".`
            : "Nenhum atendimento em andamento agora. Diga o nome: \"conclui o atendimento da Maria\"."
          : `Achei ${matches.length} atendimentos possíveis. Diga o nome completo do cliente para eu não concluir o errado.`,
        ...open
          .slice(0, 8)
          .map(
            (b) =>
              `• ${formatTime(b.date)} — ${b.user.name}, ${b.service.name} (${BOOKING_STATUS_LABEL[b.status]})`,
          ),
      ],
    };
  const booking = matches[0];
  const summary = `concluir o atendimento de ${booking.user.name} (${booking.service.name}, ${formatTime(booking.date)}${booking.professional ? `, com ${booking.professional.name}` : ""}), baixando os insumos do serviço`;
  return {
    title: "Confirmar conclusão",
    tab: "agenda",
    lines: [`Posso ${summary}?`],
    pending: { type: "complete-booking", bookingId: booking.id, summary },
  };
}

async function bookIntent(
  ctx: Context,
  question: string,
  dateKey: string,
  time?: string,
): Promise<AssistantReply> {
  if (!time)
    return {
      title: "Agendar",
      tab: "agenda",
      lines: [
        "Para agendar eu preciso de cliente, serviço, barbeiro, dia e hora. Exemplo: \"agenda corte para Maria amanhã às 14h com João\".",
      ],
    };
  const text = normalizeText(question);
  const [clients, services, professionals] = await Promise.all([
    clientsOfShop(ctx),
    db.barbershopService.findMany({
      where: { barbershopId: ctx.barbershopId, active: true },
      select: { id: true, name: true, price: true, durationMinutes: true },
    }),
    db.professional.findMany({
      where: { barbershopId: ctx.barbershopId, active: true },
      select: { id: true, name: true, userId: true },
    }),
  ]);
  const findByName = <T extends { name: string }>(rows: T[]) =>
    rows.filter((row) => {
      const first = normalizeText(row.name).split(" ")[0];
      return first.length > 2 && new RegExp(`\\b${first}\\b`).test(text);
    });
  const serviceMatches = services.filter((service) =>
    text.includes(normalizeText(service.name)),
  );
  const clientMatches = findByName(clients);
  const ownId = await ownProfessionalId(ctx);
  const professionalMatches = isFrontDesk(ctx.roles)
    ? findByName(professionals)
    : professionals.filter((p) => p.id === ownId);
  const missing: string[] = [];
  if (serviceMatches.length !== 1) missing.push("o serviço (nome igual ao cadastrado)");
  if (clientMatches.length !== 1)
    missing.push("o cliente (precisa já ter atendimento aqui, para eu achar o cadastro)");
  if (professionalMatches.length !== 1) missing.push("o barbeiro");
  if (missing.length)
    return {
      title: "Agendar",
      tab: "agenda",
      lines: [
        `Faltou identificar ${missing.join(", ")}. Exemplo completo: "agenda ${services[0]?.name ?? "corte"} para ${clients[0]?.name.split(" ")[0] ?? "Maria"} amanhã às 14h com ${professionals[0]?.name.split(" ")[0] ?? "João"}".`,
        `Serviços cadastrados: ${services.map((s) => s.name).join(", ") || "nenhum"}. Barbeiros: ${professionals.map((p) => p.name).join(", ") || "nenhum"}.`,
      ],
    };
  const [service] = serviceMatches;
  const [professional] = professionalMatches;
  const client = clientMatches[0];
  const clientUser = await db.user.findFirst({
    where: { email: client.email },
    select: { id: true },
  });
  if (!clientUser)
    return { title: "Agendar", lines: ["Não achei o cadastro desse cliente."] };
  const date = new Date(`${dateKey}T${time}:00.000-03:00`);
  if (date.getTime() < Date.now() - 5 * 60 * 1000)
    return {
      title: "Agendar",
      lines: ["Esse horário já passou. Diga um dia e hora futuros."],
    };
  const end = new Date(date.getTime() + service.durationMinutes * 60 * 1000);
  const clash = await db.booking.findFirst({
    where: {
      barbershopId: ctx.barbershopId,
      professionalId: professional.id,
      status: { in: ["REQUESTED", "CONFIRMED", "IN_PROGRESS"] },
      date: { lt: end },
    },
    include: { service: { select: { durationMinutes: true } } },
    orderBy: { date: "desc" },
  });
  if (
    clash &&
    clash.date.getTime() +
      (clash.durationMinutes ?? clash.service.durationMinutes) * 60 * 1000 >
      date.getTime()
  )
    return {
      title: "Horário ocupado",
      tab: "agenda",
      lines: [
        `${professional.name} já tem atendimento nesse horário (${formatTime(clash.date)}). Escolha outra hora ou outro barbeiro.`,
      ],
    };
  const summary = `agendar ${service.name} (${brl(service.price)}, ${service.durationMinutes} min) para ${client.name} com ${professional.name} em ${formatDate(date)} às ${time}`;
  return {
    title: "Confirmar agendamento",
    tab: "agenda",
    lines: [`Posso ${summary}?`],
    pending: {
      type: "create-booking",
      summary,
      clientId: clientUser.id,
      serviceId: service.id,
      professionalId: professional.id,
      dateISO: date.toISOString(),
    },
  };
}

/** Responde a partir dos dados reais, no limite do perfil de quem perguntou. */
export async function assistantAnswer(
  ctx: Context,
  question: string,
): Promise<AssistantReply | null> {
  const intent = parseAssistantIntent(question, localDateKey());
  switch (intent.kind) {
    case "planos":
      return plansReply();
    case "sistema":
      return systemReply();
    case "agenda":
      return agendaReply(ctx, intent.dateKey ?? localDateKey());
    case "caixa":
      return cashReply(ctx);
    case "financeiro":
      return financeReply(ctx, false);
    case "comissoes":
      return financeReply(ctx, true);
    case "estoque":
      return stockReply(ctx);
    case "sumidos":
      return missingClientsReply(ctx);
    case "aniversariantes":
      return {
        title: "Aniversariantes",
        lines: [
          "O sistema ainda não cadastra data de nascimento do cliente, então não há aniversariantes para listar — não vou inventar. Quando esse cadastro existir, eu passo a avisar por aqui.",
        ],
      };
    case "metas":
      return {
        title: "Metas",
        tab: "finance",
        lines: [
          "Ainda não há metas cadastradas no sistema (semanal ou mensal), então não tenho número de meta para comparar. O que existe é o financeiro do mês: pergunte \"quanto entrou este mês?\".",
        ],
      };
    case "barbeiros": {
      const professionals = await db.professional.findMany({
        where: { barbershopId: ctx.barbershopId },
        select: { name: true, active: true },
        orderBy: { name: "asc" },
      });
      return {
        title: "Barbeiros",
        tab: "professionals",
        lines: professionals.length
          ? [
              `${professionals.filter((p) => p.active).length} ativo(s) de ${professionals.length} cadastrado(s):`,
              ...professionals.map(
                (p) => `• ${p.name}${p.active ? "" : " (inativo)"}`,
              ),
            ]
          : ["Nenhum barbeiro cadastrado ainda."],
      };
    }
    case "servicos": {
      const services = await db.barbershopService.findMany({
        where: { barbershopId: ctx.barbershopId },
        orderBy: { name: "asc" },
      });
      return {
        title: "Serviços",
        tab: "services",
        lines: services.length
          ? services.map(
              (s) =>
                `• ${s.name}: ${brl(s.price)}, ${s.durationMinutes} min${s.active ? "" : " (inativo)"}`,
            )
          : ["Nenhum serviço cadastrado ainda."],
      };
    }
    case "buscar-cliente":
      return searchClientReply(ctx, intent.term ?? "");
    case "concluir":
      return completeIntent(ctx, intent.term);
    case "agendar":
      return bookIntent(
        ctx,
        question,
        intent.dateKey ?? localDateKey(),
        intent.time,
      );
    case "abrir":
      return {
        title: "Abrindo a tela",
        tab: intent.tab,
        lines: ["Abrindo a tela pedida e destacando o conteúdo."],
      };
    default:
      return null;
  }
}

/** Executa a ação confirmada, revalidando permissão e estado atual. */
export async function assistantExecute(
  ctx: Context,
  pending: PendingAction,
): Promise<AssistantReply> {
  if (pending.type === "complete-booking") {
    const booking = await db.booking.findFirst({
      where: { id: pending.bookingId, barbershopId: ctx.barbershopId },
      include: {
        professional: { select: { userId: true } },
        user: { select: { name: true } },
        service: { select: { name: true } },
      },
    });
    if (!booking) throw new Error("Agendamento não encontrado.");
    if (
      !isFrontDesk(ctx.roles) &&
      booking.professional?.userId !== ctx.userId
    )
      throw new Error("Você só pode concluir os seus próprios atendimentos.");
    const previousStatus = booking.status;
    await db.$transaction(async (tx) => {
      const changed = await tx.booking.updateMany({
        where: {
          id: booking.id,
          status: { in: ["REQUESTED", "CONFIRMED", "IN_PROGRESS"] },
        },
        data: { status: "COMPLETED" },
      });
      if (changed.count === 0)
        throw new Error("Esse atendimento já foi atualizado.");
      await consumeSupplies(tx, booking, ctx.userId);
    });
    return {
      title: "Atendimento concluído",
      tab: "agenda",
      lines: [
        `Pronto: concluí o atendimento de ${booking.user.name} (${booking.service.name}) e baixei os insumos do serviço. Se foi engano, toque em Desfazer.`,
      ],
      undo: {
        type: "revert-booking",
        bookingId: booking.id,
        previousStatus,
      },
    };
  }
  const [service, professional] = await Promise.all([
    db.barbershopService.findFirst({
      where: { id: pending.serviceId, barbershopId: ctx.barbershopId, active: true },
    }),
    db.professional.findFirst({
      where: { id: pending.professionalId, barbershopId: ctx.barbershopId, active: true },
    }),
  ]);
  if (!service || !professional)
    throw new Error("Serviço ou barbeiro não está mais disponível.");
  if (!isFrontDesk(ctx.roles) && professional.userId !== ctx.userId)
    throw new Error("Você só pode agendar na sua própria agenda.");
  const booking = await db.booking.create({
    data: {
      barbershopId: ctx.barbershopId,
      userId: pending.clientId,
      serviceId: service.id,
      professionalId: professional.id,
      date: new Date(pending.dateISO),
      status: "CONFIRMED",
      priceAtBooking: service.price,
      durationMinutes: service.durationMinutes,
      internalNotes: "Agendado pelo assistente, com confirmação da equipe.",
    },
    include: { user: { select: { name: true } } },
  });
  return {
    title: "Agendamento criado",
    tab: "agenda",
    lines: [
      `Pronto: ${service.name} para ${booking.user.name} com ${professional.name} em ${formatDate(booking.date)} às ${formatTime(booking.date)}, por ${brl(service.price)}. Se foi engano, toque em Desfazer.`,
    ],
    undo: { type: "cancel-booking", bookingId: booking.id },
  };
}

export async function assistantUndo(
  ctx: Context,
  undo: UndoAction,
): Promise<AssistantReply> {
  const booking = await db.booking.findFirst({
    where: { id: undo.bookingId, barbershopId: ctx.barbershopId },
    include: { professional: { select: { userId: true } } },
  });
  if (!booking) throw new Error("Agendamento não encontrado.");
  if (!isFrontDesk(ctx.roles) && booking.professional?.userId !== ctx.userId)
    throw new Error("Você só pode desfazer os seus próprios atendimentos.");
  if (undo.type === "cancel-booking") {
    await db.booking.updateMany({
      where: { id: booking.id, status: { in: ["REQUESTED", "CONFIRMED"] } },
      data: { status: "CANCELLED" },
    });
    return {
      title: "Desfeito",
      tab: "agenda",
      lines: ["Desfeito: cancelei o agendamento que eu tinha acabado de criar."],
    };
  }
  const previous = ["REQUESTED", "CONFIRMED", "IN_PROGRESS"].includes(
    undo.previousStatus,
  )
    ? (undo.previousStatus as "REQUESTED" | "CONFIRMED" | "IN_PROGRESS")
    : "CONFIRMED";
  await db.$transaction(async (tx) => {
    const changed = await tx.booking.updateMany({
      where: { id: booking.id, status: "COMPLETED" },
      data: { status: previous },
    });
    if (changed.count === 0) throw new Error("Esse atendimento já mudou.");
    const used = await tx.stockMovement.findMany({
      where: { bookingId: booking.id, type: "CONSUMPTION" },
    });
    for (const item of used)
      await tx.product.update({
        where: { id: item.productId },
        data: { stock: { increment: item.quantity.negated() } },
      });
    await tx.stockMovement.deleteMany({ where: { bookingId: booking.id } });
  });
  return {
    title: "Desfeito",
    tab: "agenda",
    lines: [
      "Desfeito: o atendimento voltou ao status anterior e os insumos foram devolvidos ao estoque.",
    ],
  };
}
