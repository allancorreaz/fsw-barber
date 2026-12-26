import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { ensureSaasSubscription } from "@/app/_lib/billing";
import { localDateKey } from "@/app/_lib/format";
import { importRows } from "@/app/_lib/import";
import { IMPORT_TYPES, parseCsv, templateCsv } from "@/app/_lib/import-format";
import { db } from "@/app/_lib/prisma";

export const DEMO_HOURS = 24;
const DAY = 24 * 60 * 60 * 1000;

const CLIENTS = [
  "Carlos Souza",
  "Marcos Lima",
  "Rafael Alves",
  "Bruno Costa",
  "Diego Rocha",
  "Felipe Nunes",
  "Gustavo Pereira",
  "Henrique Martins",
  "Igor Fernandes",
  "Lucas Carvalho",
  "Matheus Ribeiro",
  "Nicolas Gomes",
  "Otávio Barbosa",
  "Paulo Teixeira",
  "Renan Moreira",
  "Samuel Dias",
  "Thiago Cardoso",
  "Vinícius Araújo",
  "William Freitas",
  "André Monteiro",
  "Caio Mendes",
  "Danilo Farias",
  "Eduardo Pinto",
  "Fábio Correia",
];
const HISTORY_DAYS = 60;
const TIMES = ["09:00", "10:00", "11:00", "14:00", "15:00", "16:00", "17:00"];

/** Data no fuso de São Paulo, a partir de hoje. */
function at(offset: number, time: string) {
  const day = localDateKey(new Date(Date.now() + offset * DAY));
  return new Date(`${day}T${time}:00-03:00`);
}

/** Apaga uma barbearia de demonstração. Nunca apaga uma barbearia real. */
export async function deleteDemo(barbershopId: string) {
  await db.$transaction(
    async (tx) => {
      const demo = await tx.barbershop.findFirst({
        where: { id: barbershopId, demoExpiresAt: { not: null } },
        select: { id: true },
      });
      if (!demo) return;
      const where = { barbershopId };
      // A ordem respeita as chaves estrangeiras sem exclusão em cascata.
      await tx.billingPayment.deleteMany({ where });
      await tx.booking.deleteMany({ where });
      await tx.sale.deleteMany({ where });
      await tx.consumerSubscription.deleteMany({ where });
      await tx.consumerPlan.deleteMany({ where });
      await tx.professional.deleteMany({ where });
      await tx.product.deleteMany({ where });
      await tx.barbershopService.deleteMany({ where });
      await tx.barbershop.delete({ where: { id: barbershopId } });
      await tx.user.deleteMany({
        where: {
          email: { endsWith: `@${barbershopId}.demo.invalid` },
          passwordHash: null,
        },
      });
    },
    { timeout: 30_000 },
  );
}

export async function purgeExpiredDemos() {
  const expired = await db.barbershop.findMany({
    where: { demoExpiresAt: { lt: new Date() } },
    select: { id: true },
    take: 20,
  });
  for (const { id } of expired)
    await deleteDemo(id).catch((error) =>
      console.error("demo purge", id, error),
    );
  return expired.length;
}

export async function createDemo(userId: string) {
  const current = await db.barbershop.findFirst({
    where: {
      demoExpiresAt: { not: null },
      members: { some: { userId, role: "OWNER" } },
    },
    select: { id: true },
  });
  if (current) return current.id;

  const barbershopId = randomUUID();
  await db.$transaction(
    async (tx) => {
      await tx.barbershop.create({
        data: {
          id: barbershopId,
          name: "Barbearia Demonstração",
          address: "Rua de Teste, 100",
          phones: [],
          description: "Dados fictícios para testes.",
          imageUrl: "",
          demoExpiresAt: new Date(Date.now() + DEMO_HOURS * 60 * 60 * 1000),
          members: { create: { userId, role: "OWNER", status: "ACTIVE" } },
        },
      });
      await ensureSaasSubscription(barbershopId, tx);

      // Os mesmos arquivos de modelo que o usuário pode baixar.
      // Só os seis de cadastro: os demais dependem de contas e caixa reais.
      for (const type of IMPORT_TYPES.slice(0, 6))
        await importRows(
          { tx, barbershopId, userId },
          type,
          parseCsv(type, templateCsv(type)),
        );

      const services = await tx.barbershopService.findMany({
        where: { barbershopId },
        orderBy: { name: "asc" },
      });
      const professionals = await tx.professional.findMany({
        where: { barbershopId },
        include: { services: true, workingHours: true },
        orderBy: { name: "asc" },
      });

      // Agenda aberta para os próximos 7 dias, conforme a jornada.
      await tx.agendaRelease.createMany({
        data: professionals.flatMap((professional) =>
          Array.from({ length: 7 }, (_, offset) => {
            const day = localDateKey(new Date(Date.now() + offset * DAY));
            const weekDay = new Date(`${day}T12:00:00Z`).getUTCDay();
            return professional.workingHours
              .filter((hours) => hours.weekDay === weekDay)
              .map(({ startTime, endTime }) => ({
                professionalId: professional.id,
                day,
                startTime,
                endTime,
              }));
          }).flat(),
        ),
      });

      const clients = CLIENTS.map((name, index) => ({
        id: randomUUID(),
        name: `${name} (demo)`,
        email: `cliente${index + 1}@${barbershopId}.demo.invalid`,
      }));
      await tx.user.createMany({ data: clients });

      // Dois meses de histórico, o dia de hoje e os próximos dias.
      // createMany: poucas idas ao banco, mesmo com centenas de linhas.
      const bookings: Prisma.BookingCreateManyInput[] = [];
      const payments: Prisma.BillingPaymentCreateManyInput[] = [];
      let seq = 0;
      for (let offset = -HISTORY_DAYS; offset <= 5; offset++) {
        if (at(offset, "12:00").getUTCDay() === 0) continue; // domingo
        for (const [slot, time] of TIMES.entries()) {
          for (const [chair, professional] of professionals.entries()) {
            seq++;
            // Deixa buracos na agenda; o passado recente é mais cheio.
            const busy = offset < -30 ? 4 : offset <= 0 ? 6 : 3;
            if ((seq * 7 + slot + chair) % 10 >= busy) continue;
            const options = services.filter((service) =>
              professional.services.some((s) => s.serviceId === service.id),
            );
            const service = options[(seq * 3) % options.length];
            const client = clients[(seq * 5) % clients.length];
            const date = at(offset, time);
            const past = date.getTime() < Date.now();
            const status = past
              ? seq % 17 === 0
                ? "NO_SHOW"
                : seq % 23 === 0
                  ? "CANCELLED"
                  : "COMPLETED"
              : seq % 4 === 0
                ? "REQUESTED"
                : "CONFIRMED";
            const id = randomUUID();
            bookings.push({
              id,
              barbershopId,
              userId: client.id,
              serviceId: service.id,
              professionalId: professional.id,
              date,
              status,
              priceAtBooking: service.price,
              durationMinutes: service.durationMinutes,
              createdAt: new Date(Math.min(date.getTime() - DAY, Date.now())),
            });
            if (status === "COMPLETED")
              payments.push({
                purpose: "SERVICE",
                status: "CONFIRMED",
                amount: service.price,
                method: ["pix", "dinheiro", "cartao"][seq % 3],
                gateway: "manual",
                description: `${service.name} (demo)`,
                bookingId: id,
                barbershopId,
                userId: client.id,
                paidAt: date,
              });
          }
        }
      }

      const plans = await tx.consumerPlan.findMany({
        where: { barbershopId },
        orderBy: { price: "desc" },
      });
      const subscriptions = clients.slice(0, 14).map((client, index) => {
        const plan = plans[index % plans.length];
        const start = -((index % 25) + 1);
        return {
          id: randomUUID(),
          userId: client.id,
          barbershopId,
          planId: plan.id,
          status: "ACTIVE" as const,
          amount: plan.price,
          gateway: "manual",
          currentPeriodStart: at(start, "09:00"),
          currentPeriodEnd: at(start + 30, "09:00"),
          createdAt: at(start, "09:00"),
        };
      });
      await tx.consumerSubscription.createMany({ data: subscriptions });
      for (const sub of subscriptions)
        payments.push({
          purpose: "CONSUMER_PLAN",
          status: "CONFIRMED",
          amount: sub.amount,
          method: "presencial",
          gateway: "manual",
          description: "Assinatura (demo)",
          consumerSubscriptionId: sub.id,
          barbershopId,
          userId: sub.userId,
          paidAt: sub.currentPeriodStart,
        });
      await tx.cashSession.create({
        data: {
          barbershopId,
          openedById: userId,
          openingAmount: 100,
          openedAt: at(0, "08:30"),
          entries: {
            create: {
              type: "SAIDA",
              amount: 25,
              description: "Café e copos",
              userId,
            },
          },
        },
      });
      await tx.booking.createMany({ data: bookings });
      await tx.billingPayment.createMany({ data: payments });

      // Vendas do balcão. O estoque inicial é reforçado para sobrar saldo.
      const products = await tx.product.findMany({
        where: { barbershopId, kind: "SALE" },
        orderBy: { name: "asc" },
      });
      const sales: Prisma.SaleCreateManyInput[] = [];
      const items: Prisma.SaleItemCreateManyInput[] = [];
      const movements: Prisma.StockMovementCreateManyInput[] = [];
      const sold = new Map<string, number>();
      for (let index = 0; index < 90; index++) {
        const product = products[(index * 3) % products.length];
        const quantity = (index % 2) + 1;
        const createdAt = at(-(Math.floor((index * 2) / 3) + 1), "16:00");
        const id = randomUUID();
        sales.push({
          id,
          barbershopId,
          sellerId: userId,
          method: ["pix", "dinheiro", "cartao"][index % 3],
          total: Number(product.price) * quantity,
          createdAt,
        });
        items.push({
          saleId: id,
          productId: product.id,
          name: product.name,
          quantity,
          unitPrice: product.price,
          unitCost: product.cost,
        });
        movements.push({
          productId: product.id,
          type: "SALE",
          quantity: -quantity,
          saleId: id,
          userId,
          createdAt,
        });
        sold.set(product.id, (sold.get(product.id) ?? 0) + quantity);
      }
      await tx.sale.createMany({ data: sales });
      await tx.saleItem.createMany({ data: items });
      await tx.stockMovement.createMany({ data: movements });
      for (const [index, product] of products.entries()) {
        const quantity = sold.get(product.id) ?? 0;
        // Um produto fica abaixo do mínimo, para mostrar o aviso de reposição.
        const left = index === 0 ? 2 : Number(product.stock);
        await tx.product.update({
          where: { id: product.id },
          data: { stock: left },
        });
        await tx.stockMovement.create({
          data: {
            productId: product.id,
            type: "PURCHASE",
            quantity: left + quantity - Number(product.stock),
            userId,
            createdAt: at(-HISTORY_DAYS, "08:00"),
          },
        });
      }
    },
    { maxWait: 10_000, timeout: 45_000 },
  );
  return barbershopId;
}
