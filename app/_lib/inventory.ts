import "server-only";
import type { Prisma } from "@prisma/client";

/** Baixa os insumos do serviço. O saldo pode ficar negativo: é uma estimativa a conferir. */
export async function consumeSupplies(
  tx: Prisma.TransactionClient,
  booking: { id: string; serviceId: string },
  userId: string,
) {
  const supplies = await tx.serviceSupply.findMany({
    where: { serviceId: booking.serviceId },
  });
  for (const supply of supplies) {
    await tx.product.update({
      where: { id: supply.productId },
      data: { stock: { decrement: supply.quantity } },
    });
    await tx.stockMovement.create({
      data: {
        productId: supply.productId,
        type: "CONSUMPTION",
        quantity: supply.quantity.negated(),
        bookingId: booking.id,
        userId,
      },
    });
  }
}
