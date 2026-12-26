import "server-only";
import { localDateKey } from "@/app/_lib/format";
import {
  IMPORT_TYPES,
  TEMPLATES,
  type ImportType,
} from "@/app/_lib/import-format";
import { db } from "@/app/_lib/prisma";

const EXTRA = {
  clientes: "Clientes",
  agendamentos: "Agendamentos",
  vendas: "Vendas",
  pagamentos: "Pagamentos recebidos",
  caixas: "Caixas fechados e abertos",
} as const;

export const EXPORTS: Array<{ type: string; label: string }> = [
  ...IMPORT_TYPES.map((type) => ({ type, label: TEMPLATES[type].label })),
  ...Object.entries(EXTRA).map(([type, label]) => ({ type, label })),
];

const WEEK_DAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"];
const money = (value: unknown) =>
  value === null || value === undefined
    ? ""
    : Number(value).toFixed(2).replace(".", ",");
const quantity = (value: unknown) => String(Number(value)).replace(".", ",");
const day = (key: string) => key.split("-").reverse().join("/");
const when = (date: Date | null | undefined) =>
  date
    ? `${day(localDateKey(date))} ${new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(date)}`
    : "";

type Data = { columns: string[]; rows: unknown[][] };
type Loader = (barbershopId: string) => Promise<unknown[][]>;

// As colunas são as mesmas do modelo, para o arquivo poder ser importado de volta.
const SAME_AS_TEMPLATE: Record<ImportType, Loader> = {
  async servicos(barbershopId) {
    const list = await db.barbershopService.findMany({
      where: { barbershopId, active: true },
      orderBy: { name: "asc" },
    });
    return list.map((s) => [
      s.name,
      s.description,
      money(s.price),
      s.durationMinutes,
    ]);
  },
  async profissionais(barbershopId) {
    const list = await db.professional.findMany({
      where: { barbershopId },
      include: { services: { include: { service: true } } },
      orderBy: { name: "asc" },
    });
    return list.map((p) => [
      p.name,
      p.email,
      p.phone,
      p.services.map((s) => s.service.name).join("|"),
    ]);
  },
  async horarios(barbershopId) {
    const list = await db.professionalWorkingHour.findMany({
      where: { active: true, professional: { barbershopId } },
      include: { professional: true },
      orderBy: [
        { professionalId: "asc" },
        { weekDay: "asc" },
        { startTime: "asc" },
      ],
    });
    return list.map((h) => [
      h.professional.name,
      WEEK_DAYS[h.weekDay],
      h.startTime,
      h.endTime,
    ]);
  },
  async produtos(barbershopId) {
    const list = await db.product.findMany({
      where: { barbershopId },
      orderBy: { name: "asc" },
    });
    return list.map((p) => [
      p.name,
      p.kind === "SALE" ? "venda" : "insumo",
      p.unit,
      money(p.price),
      money(p.cost),
      quantity(p.stock),
      quantity(p.minStock),
    ]);
  },
  async insumos(barbershopId) {
    const list = await db.serviceSupply.findMany({
      where: { service: { barbershopId } },
      include: { service: true, product: true },
    });
    return list.map((s) => [
      s.service.name,
      s.product.name,
      quantity(s.quantity),
    ]);
  },
  async planos(barbershopId) {
    const list = await db.consumerPlan.findMany({
      where: { barbershopId },
      include: { services: { include: { service: true } } },
    });
    return list.map((p) => [
      p.name,
      p.description,
      money(p.price),
      p.bookingsPerCycle,
      p.services.map((s) => s.service.name).join("|"),
    ]);
  },
  async folgas(barbershopId) {
    const list = await db.professionalTimeOff.findMany({
      where: { professional: { barbershopId } },
      include: { professional: true },
      orderBy: { startsAt: "asc" },
    });
    return list.map((t) => [
      t.professional.name,
      when(t.startsAt),
      when(t.endsAt),
      t.reason,
    ]);
  },
  async liberacao(barbershopId) {
    const list = await db.agendaRelease.findMany({
      where: {
        professional: { barbershopId },
        day: { gte: localDateKey() },
      },
      include: { professional: true },
      orderBy: [{ day: "asc" }, { startTime: "asc" }],
    });
    return list.map((r) => [
      r.professional.name,
      day(r.day),
      r.startTime,
      r.endTime,
    ]);
  },
  async entradas(barbershopId) {
    const list = await db.stockMovement.findMany({
      where: { type: "PURCHASE", product: { barbershopId } },
      include: { product: true },
      orderBy: { createdAt: "asc" },
    });
    return list.map((m) => [m.product.name, quantity(m.quantity), m.note]);
  },
  async assinantes(barbershopId) {
    const list = await db.consumerSubscription.findMany({
      where: { barbershopId, status: "ACTIVE" },
      include: { user: true, plan: true },
    });
    return list.map((s) => [s.user.email, s.plan.name, 1]);
  },
  async caixa(barbershopId) {
    const list = await db.cashEntry.findMany({
      where: { session: { barbershopId } },
      orderBy: { createdAt: "asc" },
    });
    return list.map((e) => [
      e.type.toLowerCase(),
      money(e.amount),
      e.description,
    ]);
  },
};

async function extra(type: keyof typeof EXTRA, barbershopId: string) {
  if (type === "clientes") {
    const list = await db.user.findMany({
      where: {
        OR: [
          { bookings: { some: { barbershopId } } },
          { consumerSubscriptions: { some: { barbershopId } } },
        ],
      },
      select: { name: true, email: true },
      orderBy: { name: "asc" },
    });
    return {
      columns: ["nome", "email"],
      rows: list.map((u) => [u.name, u.email]),
    };
  }
  if (type === "agendamentos") {
    const list = await db.booking.findMany({
      where: { barbershopId },
      include: { user: true, service: true, professional: true },
      orderBy: { date: "desc" },
      take: 10_000,
    });
    return {
      columns: [
        "data",
        "cliente",
        "email",
        "servico",
        "profissional",
        "situacao",
        "valor",
      ],
      rows: list.map((b) => [
        when(b.date),
        b.user.name,
        b.user.email,
        b.service.name,
        b.professional?.name,
        b.status,
        money(b.priceAtBooking),
      ]),
    };
  }
  if (type === "vendas") {
    const list = await db.sale.findMany({
      where: { barbershopId },
      include: { items: true },
      orderBy: { createdAt: "desc" },
      take: 10_000,
    });
    return {
      columns: ["data", "itens", "forma", "total", "cancelada"],
      rows: list.map((s) => [
        when(s.createdAt),
        s.items.map((i) => `${i.quantity}x ${i.name}`).join(", "),
        s.method,
        money(s.total),
        s.cancelledAt ? "sim" : "nao",
      ]),
    };
  }
  if (type === "pagamentos") {
    const list = await db.billingPayment.findMany({
      where: {
        barbershopId,
        status: "CONFIRMED",
        purpose: { in: ["SERVICE", "CONSUMER_PLAN"] },
      },
      orderBy: { paidAt: "desc" },
      take: 10_000,
    });
    return {
      columns: ["data", "tipo", "descricao", "forma", "valor"],
      rows: list.map((p) => [
        when(p.paidAt),
        p.purpose === "SERVICE" ? "servico" : "assinatura",
        p.description,
        p.method,
        money(p.amount),
      ]),
    };
  }
  const list = await db.cashSession.findMany({
    where: { barbershopId },
    orderBy: { openedAt: "desc" },
  });
  return {
    columns: [
      "abertura",
      "fechamento",
      "troco_inicial",
      "esperado",
      "contado",
      "observacao",
    ],
    rows: list.map((c) => [
      when(c.openedAt),
      when(c.closedAt),
      money(c.openingAmount),
      money(c.expectedAmount),
      money(c.countedAmount),
      c.note,
    ]),
  };
}

export async function exportData(
  type: string,
  barbershopId: string,
): Promise<Data | null> {
  if (Object.hasOwn(SAME_AS_TEMPLATE, type)) {
    const key = type as ImportType;
    return {
      columns: TEMPLATES[key].columns,
      rows: await SAME_AS_TEMPLATE[key](barbershopId),
    };
  }
  return Object.hasOwn(EXTRA, type)
    ? extra(type as keyof typeof EXTRA, barbershopId)
    : null;
}
