import { assertProfessionalSlot } from "@/app/_lib/plan-limits";
import "server-only";
import type { Prisma } from "@prisma/client";
import {
  parseDay,
  parseNumber,
  TEMPLATES,
  type ImportType,
  type Row,
} from "@/app/_lib/import-format";
import { localDateKey } from "@/app/_lib/format";

type Tx = Prisma.TransactionClient;
type Context = { tx: Tx; barbershopId: string; userId: string };

const WEEK_DAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const key = (value: string) => value.trim().toLocaleLowerCase("pt-BR");

function fail(row: Row, message: string): never {
  throw new Error(`Linha ${row.line}: ${message}`);
}

function name(row: Row, column: string, max = 100) {
  const value = row.values[column];
  if (value.length < 2 || value.length > max)
    fail(row, `"${column}" deve ter de 2 a ${max} caracteres.`);
  return value;
}

function number(row: Row, column: string, max: number, fallback?: number) {
  if (!row.values[column] && fallback !== undefined) return fallback;
  const value = parseNumber(row.values[column]);
  if (value === null || value > max)
    fail(row, `"${column}" precisa ser um número de 0 a ${max}.`);
  return Math.round(value * 1000) / 1000;
}

function find<T extends { name: string }>(
  row: Row,
  list: T[],
  wanted: string,
  what: string,
) {
  return (
    list.find((item) => key(item.name) === key(wanted)) ??
    fail(row, `${what} "${wanted}" não encontrado. Importe ou cadastre antes.`)
  );
}

function servicesOf(row: Row, services: { id: string; name: string }[]) {
  const names = row.values.servicos.split("|").map((item) => item.trim());
  return [
    ...new Set(
      names.filter(Boolean).map((n) => find(row, services, n, "Serviço").id),
    ),
  ];
}

type Importer = (
  context: Context,
  rows: Row[],
) => Promise<{ created: number; skipped: number }>;

/** Cria o que ainda não existe (pelo nome). Quem já existe é ignorado. */
async function createMissing(
  rows: Row[],
  existing: { name: string }[],
  column: string,
  create: (row: Row) => Promise<unknown>,
) {
  const seen = new Set(existing.map((item) => key(item.name)));
  let created = 0;
  for (const row of rows) {
    const id = key(row.values[column]);
    if (seen.has(id)) continue;
    await create(row);
    seen.add(id);
    created++;
  }
  return { created, skipped: rows.length - created };
}

const importers: Record<ImportType, Importer> = {
  async servicos({ tx, barbershopId }, rows) {
    const existing = await tx.barbershopService.findMany({
      where: { barbershopId },
    });
    return createMissing(rows, existing, "nome", (row) => {
      const durationMinutes = number(row, "duracao_min", 480);
      if (!Number.isInteger(durationMinutes) || durationMinutes < 5)
        fail(row, "a duração deve ser de 5 a 480 minutos.");
      return tx.barbershopService.create({
        data: {
          barbershopId,
          name: name(row, "nome"),
          description: row.values.descricao.slice(0, 1000),
          imageUrl: "",
          price: number(row, "preco", 100_000),
          durationMinutes,
        },
      });
    });
  },

  async profissionais({ tx, barbershopId }, rows) {
    const [existing, services] = await Promise.all([
      tx.professional.findMany({ where: { barbershopId } }),
      tx.barbershopService.findMany({ where: { barbershopId, active: true } }),
    ]);
    return createMissing(rows, existing, "nome", async (row) => {
      await assertProfessionalSlot(barbershopId, tx);
      const email = row.values.email.toLowerCase();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        fail(row, "e-mail inválido.");
      return tx.professional.create({
        data: {
          barbershopId,
          name: name(row, "nome"),
          email: email.slice(0, 254) || null,
          phone: row.values.telefone.slice(0, 30) || null,
          services: {
            create: servicesOf(row, services).map((serviceId) => ({
              serviceId,
            })),
          },
        },
      });
    });
  },

  async horarios({ tx, barbershopId }, rows) {
    const professionals = await tx.professional.findMany({
      where: { barbershopId },
      include: { workingHours: true },
    });
    const taken = new Map(
      professionals.map((p) => [p.id, [...p.workingHours]]),
    );
    let created = 0;
    for (const row of rows) {
      const professional = find(
        row,
        professionals,
        row.values.profissional,
        "Profissional",
      );
      const weekDay = WEEK_DAYS.indexOf(
        key(row.values.dia).replace("á", "a").slice(0, 3),
      );
      const { inicio: startTime, fim: endTime } = row.values;
      if (weekDay < 0) fail(row, "dia deve ser dom, seg, ter... sab.");
      if (!TIME.test(startTime) || !TIME.test(endTime) || startTime >= endTime)
        fail(row, "use horários como 09:00, com início antes do fim.");
      const list = taken.get(professional.id)!;
      const same = list.filter((h) => h.weekDay === weekDay);
      if (same.some((h) => h.startTime === startTime && h.endTime === endTime))
        continue;
      if (same.some((h) => startTime < h.endTime && h.startTime < endTime))
        fail(row, "esse período se sobrepõe a outro do mesmo dia.");
      list.push(
        await tx.professionalWorkingHour.create({
          data: {
            professionalId: professional.id,
            weekDay,
            startTime,
            endTime,
          },
        }),
      );
      created++;
    }
    return { created, skipped: rows.length - created };
  },

  async produtos({ tx, barbershopId, userId }, rows) {
    const existing = await tx.product.findMany({ where: { barbershopId } });
    return createMissing(rows, existing, "nome", (row) => {
      const type = key(row.values.tipo);
      if (type !== "venda" && type !== "insumo")
        fail(row, 'tipo deve ser "venda" ou "insumo".');
      const stock = number(row, "estoque", 100_000, 0);
      return tx.product.create({
        data: {
          barbershopId,
          name: name(row, "nome", 80),
          kind: type === "venda" ? "SALE" : "SUPPLY",
          unit: row.values.unidade.slice(0, 10) || "un",
          price: type === "venda" ? number(row, "preco", 100_000) : 0,
          cost: number(row, "custo", 100_000, 0),
          stock,
          minStock: number(row, "estoque_minimo", 100_000, 0),
          movements: stock
            ? {
                create: {
                  type: "ADJUSTMENT",
                  quantity: stock,
                  note: "Estoque inicial",
                  userId,
                },
              }
            : undefined,
        },
      });
    });
  },

  async insumos({ tx, barbershopId }, rows) {
    const [services, products] = await Promise.all([
      tx.barbershopService.findMany({ where: { barbershopId } }),
      tx.product.findMany({ where: { barbershopId, kind: "SUPPLY" } }),
    ]);
    let created = 0;
    for (const row of rows) {
      const serviceId = find(row, services, row.values.servico, "Serviço").id;
      const productId = find(row, products, row.values.produto, "Insumo").id;
      const quantity = number(row, "quantidade", 100_000);
      if (quantity <= 0) fail(row, "a quantidade deve ser maior que zero.");
      const where = { serviceId_productId: { serviceId, productId } };
      if (await tx.serviceSupply.findUnique({ where })) continue;
      await tx.serviceSupply.create({
        data: { serviceId, productId, quantity },
      });
      created++;
    }
    return { created, skipped: rows.length - created };
  },

  async planos({ tx, barbershopId }, rows) {
    const [existing, services] = await Promise.all([
      tx.consumerPlan.findMany({ where: { barbershopId } }),
      tx.barbershopService.findMany({ where: { barbershopId } }),
    ]);
    return createMissing(rows, existing, "nome", (row) => {
      const price = number(row, "preco", 100_000);
      if (price < 1) fail(row, "o valor mínimo do plano é R$ 1,00.");
      const limit = row.values.atendimentos_por_ciclo
        ? number(row, "atendimentos_por_ciclo", 100)
        : null;
      if (limit !== null && (!Number.isInteger(limit) || limit < 1))
        fail(row, "atendimentos por ciclo: de 1 a 100, ou vazio.");
      const serviceIds = servicesOf(row, services);
      if (!serviceIds.length) fail(row, "informe pelo menos um serviço.");
      return tx.consumerPlan.create({
        data: {
          barbershopId,
          name: name(row, "nome", 80),
          description: row.values.descricao.slice(0, 500) || null,
          price,
          bookingsPerCycle: limit,
          services: {
            create: serviceIds.map((serviceId) => ({ serviceId })),
          },
        },
      });
    });
  },

  async folgas({ tx, barbershopId }, rows) {
    const professionals = await tx.professional.findMany({
      where: { barbershopId },
    });
    let created = 0;
    for (const row of rows) {
      const professionalId = find(
        row,
        professionals,
        row.values.profissional,
        "Profissional",
      ).id;
      const startsAt = dateTime(row, "inicio");
      const endsAt = dateTime(row, "fim");
      if (endsAt <= startsAt) fail(row, "o fim precisa ser depois do início.");
      const data = { professionalId, startsAt, endsAt };
      if (await tx.professionalTimeOff.findFirst({ where: data })) continue;
      await tx.professionalTimeOff.create({
        data: { ...data, reason: row.values.motivo.slice(0, 200) || null },
      });
      created++;
    }
    return { created, skipped: rows.length - created };
  },

  async liberacao({ tx, barbershopId }, rows) {
    const professionals = await tx.professional.findMany({
      where: { barbershopId },
    });
    const data = rows.map((row) => {
      const professionalId = find(
        row,
        professionals,
        row.values.profissional,
        "Profissional",
      ).id;
      const day = parseDay(row.values.dia);
      const { inicio: startTime, fim: endTime } = row.values;
      if (!day || day < localDateKey())
        fail(row, "informe um dia válido, de hoje em diante.");
      if (!TIME.test(startTime) || !TIME.test(endTime) || startTime >= endTime)
        fail(row, "use horários como 09:00, com início antes do fim.");
      return { professionalId, day, startTime, endTime };
    });
    const { count } = await tx.agendaRelease.createMany({
      data,
      skipDuplicates: true,
    });
    return { created: count, skipped: rows.length - count };
  },

  async entradas({ tx, barbershopId, userId }, rows) {
    const products = await tx.product.findMany({ where: { barbershopId } });
    for (const row of rows) {
      const product = find(row, products, row.values.produto, "Produto");
      const quantity = number(row, "quantidade", 100_000);
      if (quantity <= 0) fail(row, "a quantidade deve ser maior que zero.");
      await tx.product.update({
        where: { id: product.id },
        data: { stock: { increment: quantity } },
      });
      await tx.stockMovement.create({
        data: {
          productId: product.id,
          type: "PURCHASE",
          quantity,
          note: row.values.observacao.slice(0, 200) || null,
          userId,
        },
      });
    }
    return { created: rows.length, skipped: 0 };
  },

  async assinantes({ tx, barbershopId }, rows) {
    const plans = await tx.consumerPlan.findMany({ where: { barbershopId } });
    let created = 0;
    for (const row of rows) {
      const plan = find(row, plans, row.values.plano, "Plano");
      const months = number(row, "meses", 12, 1);
      if (!Number.isInteger(months) || months < 1)
        fail(row, "meses: de 1 a 12.");
      const user = await tx.user.findUnique({
        where: { email: row.values.email.toLowerCase() },
      });
      if (!user)
        fail(row, "não há conta com esse e-mail. O cliente precisa criar.");
      const now = new Date();
      const active = await tx.consumerSubscription.findFirst({
        where: {
          barbershopId,
          userId: user.id,
          status: "ACTIVE",
          currentPeriodEnd: { gt: now },
        },
      });
      if (active) continue;
      const end = new Date(now);
      end.setMonth(end.getMonth() + months);
      const subscription = await tx.consumerSubscription.create({
        data: {
          barbershopId,
          userId: user.id,
          planId: plan.id,
          status: "ACTIVE",
          amount: plan.price,
          gateway: "manual",
          currentPeriodStart: now,
          currentPeriodEnd: end,
        },
      });
      await tx.billingPayment.create({
        data: {
          purpose: "CONSUMER_PLAN",
          status: "CONFIRMED",
          amount: Number(plan.price) * months,
          method: "presencial",
          gateway: "manual",
          description: plan.name,
          consumerSubscriptionId: subscription.id,
          barbershopId,
          userId: user.id,
          paidAt: now,
        },
      });
      created++;
    }
    return { created, skipped: rows.length - created };
  },

  async caixa({ tx, barbershopId, userId }, rows) {
    const session = await tx.cashSession.findFirst({
      where: { barbershopId, closedAt: null },
    });
    if (!session) throw new Error("Abra o caixa antes de importar.");
    await tx.cashEntry.createMany({
      data: rows.map((row) => {
        const type = key(row.values.tipo).replace("í", "i");
        if (type !== "entrada" && type !== "saida")
          fail(row, 'tipo deve ser "entrada" ou "saida".');
        const amount = number(row, "valor", 100_000);
        if (amount <= 0) fail(row, "o valor deve ser maior que zero.");
        return {
          sessionId: session.id,
          type: type.toUpperCase(),
          amount,
          description: name(row, "descricao", 120),
          userId,
        };
      }),
    });
    return { created: rows.length, skipped: 0 };
  },
};

function dateTime(row: Row, column: string) {
  const [date, time = ""] = row.values[column].split(/[ T]+/);
  const day = parseDay(date);
  if (!day || !TIME.test(time)) fail(row, `"${column}" como 31/12/2030 08:00.`);
  return new Date(`${day}T${time}:00-03:00`);
}

/** Use dentro de uma transação: se uma linha falhar, nada é gravado. */
export async function importRows(
  context: Context,
  type: ImportType,
  rows: Row[],
) {
  const result = await importers[type](context, rows);
  return { ...result, label: TEMPLATES[type].label };
}
