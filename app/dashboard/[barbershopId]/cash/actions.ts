"use server";

import { FRONT_DESK, assertBarbershopRole } from "@/app/_lib/access";
import { money, runAction, text } from "@/app/_lib/actions";
import { cashSummary } from "@/app/_lib/cash";
import { brl } from "@/app/_lib/format";
import { db } from "@/app/_lib/prisma";

const path = (barbershopId: string) => `/dashboard/${barbershopId}/cash`;

async function openSession(barbershopId: string) {
  const session = await db.cashSession.findFirst({
    where: { barbershopId, closedAt: null },
  });
  if (!session) throw new Error("Não há caixa aberto.");
  return session;
}

export async function openCash(barbershopId: string, form: FormData) {
  await runAction(path(barbershopId), async () => {
    const { user } = await assertBarbershopRole(barbershopId, FRONT_DESK);
    const openingAmount = money(form, "openingAmount");
    if (
      await db.cashSession.findFirst({
        where: { barbershopId, closedAt: null },
      })
    )
      throw new Error("Já existe um caixa aberto.");
    await db.cashSession.create({
      data: { barbershopId, openedById: user.id, openingAmount },
    });
    return "Caixa aberto.";
  });
}

export async function addCashEntry(barbershopId: string, form: FormData) {
  await runAction(path(barbershopId), async () => {
    const { user } = await assertBarbershopRole(barbershopId, FRONT_DESK);
    const type = text(form, "type", 10);
    if (type !== "ENTRADA" && type !== "SAIDA")
      throw new Error("Escolha entrada ou saída.");
    const amount = money(form, "amount");
    const description = text(form, "description", 120);
    if (amount <= 0) throw new Error("Informe um valor maior que zero.");
    if (description.length < 2) throw new Error("Descreva o lançamento.");
    const session = await openSession(barbershopId);
    await db.cashEntry.create({
      data: {
        sessionId: session.id,
        type,
        amount,
        description,
        userId: user.id,
      },
    });
    return "Lançamento registrado.";
  });
}

export async function closeCash(barbershopId: string, form: FormData) {
  await runAction(path(barbershopId), async () => {
    const { user } = await assertBarbershopRole(barbershopId, FRONT_DESK);
    if (!text(form, "countedAmount", 20))
      throw new Error("Conte o dinheiro e informe o valor.");
    const countedAmount = money(form, "countedAmount");
    const session = await openSession(barbershopId);
    const { expected } = await cashSummary(session);
    const changed = await db.cashSession.updateMany({
      where: { id: session.id, closedAt: null },
      data: {
        closedAt: new Date(),
        closedById: user.id,
        countedAmount,
        expectedAmount: expected,
        note: text(form, "note", 200) || null,
      },
    });
    if (!changed.count) throw new Error("Esse caixa já foi fechado.");
    const difference = Math.round((countedAmount - expected) * 100) / 100;
    return difference === 0
      ? "Caixa fechado. Tudo certo."
      : `Caixa fechado. ${difference > 0 ? "Sobrou" : "Faltou"} ${brl(Math.abs(difference))}.`;
  });
}
