import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/app/_lib/prisma";

/**
 * Impede passar do número de profissionais do plano. No teste grátis tudo é liberado,
 * e o limite só vale se houver um plano maior à venda (para ninguém ficar sem saída).
 */
export async function assertProfessionalSlot(
  barbershopId: string,
  client: Prisma.TransactionClient | typeof db = db,
) {
  const sub = await client.saasSubscription.findUnique({
    where: { barbershopId },
    include: { plan: true },
  });
  const max = sub?.plan.maxProfessionals;
  if (!sub || sub.status === "PENDING" || !max) return;
  const count = await client.professional.count({
    where: { barbershopId, active: true },
  });
  if (count < max) return;
  const bigger = await client.saasPlan.count({
    where: {
      active: true,
      OR: [{ maxProfessionals: null }, { maxProfessionals: { gt: max } }],
    },
  });
  if (bigger)
    throw new Error(
      `O plano ${sub.plan.name} permite ${max} profissional(is). Troque de plano na aba Mensalidade.`,
    );
}
