import { NextResponse } from "next/server";
import { getCurrentUser } from "@/app/_lib/auth";
import { findUsableConsumerSubscription } from "@/app/_lib/billing";
import { readJson } from "@/app/_lib/body";
import { localDateKey } from "@/app/_lib/format";
import { db } from "@/app/_lib/prisma";

const fail = (status: number, error: string) =>
  NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return fail(401, "Entre na sua conta.");
  let payload: { serviceId?: unknown; day?: unknown };
  try {
    payload = (await readJson(request)) as typeof payload;
  } catch {
    return fail(400, "Corpo da solicitação inválido.");
  }
  const serviceId =
    typeof payload.serviceId === "string" ? payload.serviceId : "";
  const day = typeof payload.day === "string" ? payload.day : "";
  if (
    !serviceId ||
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    Number.isNaN(Date.parse(day)) ||
    day < localDateKey()
  )
    return fail(400, "Escolha um dia válido.");

  const service = await db.barbershopService.findFirst({
    where: { id: serviceId, active: true },
    select: { barbershopId: true },
  });
  if (!service) return fail(404, "Serviço não encontrado.");
  const subscription = await findUsableConsumerSubscription(
    user.id,
    service.barbershopId,
  );
  if (!subscription) return fail(403, "Assine um plano desta barbearia.");
  if (day > localDateKey(subscription.currentPeriodEnd!))
    return fail(400, "Seu plano vence antes dessa data.");
  const mine = await db.waitlistEntry.count({
    where: {
      userId: user.id,
      barbershopId: service.barbershopId,
      day: { gte: localDateKey() },
    },
  });
  if (mine >= 3) return fail(409, "Você já está em 3 listas de espera.");
  const key = {
    barbershopId: service.barbershopId,
    userId: user.id,
    day,
  };
  await db.waitlistEntry.upsert({
    where: { barbershopId_userId_day: key },
    create: { ...key, serviceId },
    update: { serviceId },
  });
  return NextResponse.json(
    {
      message:
        "Você entrou na lista de espera. Se surgir vaga, a oferta aparece em Minha conta.",
    },
    { status: 201 },
  );
}
