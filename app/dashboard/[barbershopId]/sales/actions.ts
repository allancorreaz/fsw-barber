"use server";

import {
  FRONT_DESK,
  MANAGEMENT,
  assertBarbershopRole,
} from "@/app/_lib/access";
import { runAction, text } from "@/app/_lib/actions";
import { db } from "@/app/_lib/prisma";

const path = (barbershopId: string) => `/dashboard/${barbershopId}/sales`;
const METHODS = ["pix", "dinheiro", "cartao"];

export async function createSale(barbershopId: string, form: FormData) {
  await runAction(path(barbershopId), async () => {
    const { user } = await assertBarbershopRole(barbershopId, FRONT_DESK);
    const method = text(form, "method", 12);
    if (!METHODS.includes(method))
      throw new Error("Escolha a forma de pagamento.");

    // Preço e custo vêm sempre do banco, nunca do formulário.
    const products = await db.product.findMany({
      where: { barbershopId, kind: "SALE", active: true },
      orderBy: { id: "asc" },
    });
    const lines = products.flatMap((product) => {
      const quantity = Number(text(form, `q_${product.id}`, 5) || "0");
      if (!quantity) return [];
      if (!Number.isInteger(quantity) || quantity < 0 || quantity > 999)
        throw new Error(`Quantidade inválida para ${product.name}.`);
      if (product.price.lte(0))
        throw new Error(`Defina o preço de ${product.name} antes de vender.`);
      return [{ product, quantity }];
    });
    if (lines.length === 0)
      throw new Error("Informe a quantidade de pelo menos um produto.");

    const cents = lines.reduce(
      (sum, line) =>
        sum + Math.round(Number(line.product.price) * 100) * line.quantity,
      0,
    );

    await db.$transaction(async (tx) => {
      const sale = await tx.sale.create({
        data: {
          barbershopId,
          sellerId: user.id,
          method,
          total: cents / 100,
          items: {
            create: lines.map(({ product, quantity }) => ({
              productId: product.id,
              name: product.name,
              quantity,
              unitPrice: product.price,
              unitCost: product.cost,
            })),
          },
        },
      });
      for (const { product, quantity } of lines) {
        // Só baixa se ainda houver saldo, mesmo com duas vendas ao mesmo tempo.
        const updated = await tx.product.updateMany({
          where: { id: product.id, stock: { gte: quantity } },
          data: { stock: { decrement: quantity } },
        });
        if (updated.count === 0)
          throw new Error(`Estoque insuficiente de ${product.name}.`);
        await tx.stockMovement.create({
          data: {
            productId: product.id,
            type: "SALE",
            quantity: -quantity,
            saleId: sale.id,
            userId: user.id,
          },
        });
      }
    });
    return "Venda registrada.";
  });
}

export async function cancelSale(barbershopId: string, saleId: string) {
  await runAction(path(barbershopId), async () => {
    const { user } = await assertBarbershopRole(barbershopId, MANAGEMENT);
    await db.$transaction(async (tx) => {
      const changed = await tx.sale.updateMany({
        where: { id: saleId, barbershopId, cancelledAt: null },
        data: { cancelledAt: new Date() },
      });
      if (changed.count === 0)
        throw new Error("Venda não encontrada ou já cancelada.");
      const items = await tx.saleItem.findMany({ where: { saleId } });
      for (const item of items) {
        await tx.product.update({
          where: { id: item.productId },
          data: { stock: { increment: item.quantity } },
        });
        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            type: "ADJUSTMENT",
            quantity: item.quantity,
            note: "Venda cancelada",
            saleId,
            userId: user.id,
          },
        });
      }
    });
    return "Venda cancelada e estoque devolvido.";
  });
}
