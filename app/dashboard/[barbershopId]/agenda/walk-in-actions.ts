"use server";

import { ALL_STAFF, assertBarbershopRole } from "@/app/_lib/access";
import { runAction, text } from "@/app/_lib/actions";
import { consumeSupplies } from "@/app/_lib/inventory";
import { db } from "@/app/_lib/prisma";

const METHODS = ["pix", "dinheiro", "cartao"];

export async function addWalkIn(
  barbershopId: string,
  returnTo: string,
  form: FormData,
) {
  await runAction(returnTo, async () => {
    const { user } = await assertBarbershopRole(barbershopId, ALL_STAFF);
    const frontDesk = user.memberships.some(
      (item) => item.barbershopId === barbershopId && item.role !== "BARBER",
    );
    const method = text(form, "method", 12);
    if (!METHODS.includes(method))
      throw new Error("Escolha a forma de pagamento.");
    const service = await db.barbershopService.findFirst({
      where: { id: text(form, "serviceId", 60), barbershopId },
    });
    if (!service) throw new Error("Escolha o serviço.");
    // Barbeiro só lança no próprio nome.
    const professional = await db.professional.findFirst({
      where: frontDesk
        ? { id: text(form, "professionalId", 60), barbershopId }
        : { barbershopId, userId: user.id },
    });
    if (!professional) throw new Error("Escolha o profissional.");
    const client = text(form, "client", 80).trim();

    await db.$transaction(async (tx) => {
      const payment = await tx.billingPayment.create({
        data: {
          purpose: "SERVICE",
          status: "CONFIRMED",
          amount: service.price,
          method,
          gateway: "balcao",
          description: client ? `${service.name} · ${client}` : service.name,
          barbershopId,
          professionalId: professional.id,
          paidAt: new Date(),
        },
      });
      await consumeSupplies(
        tx,
        { id: payment.id, serviceId: service.id },
        user.id,
      );
    });
    return "Atendimento registrado.";
  });
}

export async function cancelWalkIn(
  barbershopId: string,
  returnTo: string,
  id: string,
) {
  await runAction(returnTo, async () => {
    const { user } = await assertBarbershopRole(barbershopId, ALL_STAFF);
    const frontDesk = user.memberships.some(
      (item) => item.barbershopId === barbershopId && item.role !== "BARBER",
    );
    if (!frontDesk)
      throw new Error("Só a recepção ou o gestor pode cancelar um lançamento.");
    await db.$transaction(async (tx) => {
      const changed = await tx.billingPayment.updateMany({
        where: { id, barbershopId, gateway: "balcao", status: "CONFIRMED" },
        data: { status: "CANCELLED" },
      });
      if (changed.count === 0) throw new Error("Lançamento não encontrado.");
      const used = await tx.stockMovement.findMany({
        where: { bookingId: id, type: "CONSUMPTION" },
      });
      for (const item of used) {
        await tx.product.update({
          where: { id: item.productId },
          data: { stock: { increment: item.quantity.negated() } },
        });
      }
      await tx.stockMovement.deleteMany({ where: { bookingId: id } });
    });
    return "Lançamento cancelado.";
  });
}
