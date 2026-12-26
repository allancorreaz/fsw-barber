import "server-only";
import { randomUUID } from "node:crypto";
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
];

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
      for (const type of IMPORT_TYPES)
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

      const clients = [];
      for (const [index, name] of CLIENTS.entries())
        clients.push(
          await tx.user.create({
            data: {
              name: `${name} (demo)`,
              email: `cliente${index + 1}@${barbershopId}.demo.invalid`,
            },
          }),
        );

      // Histórico dos últimos 14 dias e alguns horários marcados.
      for (let offset = -14; offset <= 3; offset++) {
        if (offset === 0) continue;
        for (const [slot, time] of ["10:00", "15:00"].entries()) {
          const professional = professionals[slot % professionals.length];
          const options = services.filter((service) =>
            professional.services.some((s) => s.serviceId === service.id),
          );
          const service = options[Math.abs(offset + slot) % options.length];
          const client = clients[Math.abs(offset * 2 + slot) % clients.length];
          const past = offset < 0;
          const booking = await tx.booking.create({
            data: {
              barbershopId,
              userId: client.id,
              serviceId: service.id,
              professionalId: professional.id,
              date: at(offset, time),
              status: past ? "COMPLETED" : slot ? "REQUESTED" : "CONFIRMED",
              priceAtBooking: service.price,
              durationMinutes: service.durationMinutes,
            },
          });
          if (past)
            await tx.billingPayment.create({
              data: {
                purpose: "SERVICE",
                status: "CONFIRMED",
                amount: service.price,
                method: "presencial",
                gateway: "manual",
                description: `${service.name} (demo)`,
                bookingId: booking.id,
                barbershopId,
                userId: client.id,
                paidAt: at(offset, time),
              },
            });
        }
      }

      const plan = await tx.consumerPlan.findFirstOrThrow({
        where: { barbershopId },
        orderBy: { price: "desc" },
      });
      for (const client of clients.slice(0, 2)) {
        const sub = await tx.consumerSubscription.create({
          data: {
            userId: client.id,
            barbershopId,
            planId: plan.id,
            status: "ACTIVE",
            amount: plan.price,
            gateway: "manual",
            currentPeriodStart: at(-5, "09:00"),
            currentPeriodEnd: at(25, "09:00"),
          },
        });
        await tx.billingPayment.create({
          data: {
            purpose: "CONSUMER_PLAN",
            status: "CONFIRMED",
            amount: plan.price,
            method: "presencial",
            gateway: "manual",
            description: `${plan.name} (demo)`,
            consumerSubscriptionId: sub.id,
            barbershopId,
            userId: client.id,
            paidAt: at(-5, "09:00"),
          },
        });
      }

      const products = await tx.product.findMany({
        where: { barbershopId, kind: "SALE" },
        orderBy: { name: "asc" },
      });
      for (let index = 0; index < 8; index++) {
        const product = products[index % products.length];
        const quantity = (index % 2) + 1;
        const sale = await tx.sale.create({
          data: {
            barbershopId,
            sellerId: userId,
            method: ["pix", "dinheiro", "cartao"][index % 3],
            total: Number(product.price) * quantity,
            createdAt: at(-index - 1, "16:00"),
            items: {
              create: {
                productId: product.id,
                name: product.name,
                quantity,
                unitPrice: product.price,
                unitCost: product.cost,
              },
            },
          },
        });
        await tx.product.update({
          where: { id: product.id },
          data: { stock: { decrement: quantity } },
        });
        await tx.stockMovement.create({
          data: {
            productId: product.id,
            type: "SALE",
            quantity: -quantity,
            saleId: sale.id,
            userId,
          },
        });
      }
    },
    { maxWait: 10_000, timeout: 45_000 },
  );
  return barbershopId;
}
