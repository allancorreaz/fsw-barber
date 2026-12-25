"use server";

import { MANAGEMENT, assertBarbershopRole } from "@/app/_lib/access";
import { money, runAction, text } from "@/app/_lib/actions";
import { db } from "@/app/_lib/prisma";

const path = (barbershopId: string) => `/dashboard/${barbershopId}/products`;

function amount(form: FormData, key: string) {
  const value = Number(text(form, key, 12).replace(",", ".") || "0");
  if (!Number.isFinite(value) || Math.abs(value) > 100_000)
    throw new Error("Informe uma quantidade válida.");
  return Math.round(value * 1000) / 1000;
}

function parseProduct(form: FormData) {
  const name = text(form, "name", 80);
  if (name.length < 2) throw new Error("Dê um nome ao produto.");
  const kind: "SALE" | "SUPPLY" =
    text(form, "kind", 10) === "SUPPLY" ? "SUPPLY" : "SALE";
  const minStock = amount(form, "minStock");
  if (minStock < 0) throw new Error("O estoque mínimo não pode ser negativo.");
  return {
    name,
    kind,
    unit: text(form, "unit", 10) || "un",
    price: kind === "SALE" ? money(form, "price") : 0,
    cost: money(form, "cost"),
    minStock,
  };
}

async function ownProduct(barbershopId: string, id: string) {
  const product = await db.product.findFirst({ where: { id, barbershopId } });
  if (!product) throw new Error("Produto não encontrado.");
  return product;
}

export async function createProduct(barbershopId: string, form: FormData) {
  await runAction(path(barbershopId), async () => {
    const { user } = await assertBarbershopRole(barbershopId, MANAGEMENT);
    const data = parseProduct(form);
    const initial = amount(form, "stock");
    if (initial < 0)
      throw new Error("O estoque inicial não pode ser negativo.");
    if (
      await db.product.findFirst({ where: { barbershopId, name: data.name } })
    )
      throw new Error("Já existe um produto com esse nome.");
    await db.product.create({
      data: {
        ...data,
        barbershopId,
        stock: initial,
        movements: initial
          ? {
              create: {
                type: "ADJUSTMENT",
                quantity: initial,
                note: "Estoque inicial",
                userId: user.id,
              },
            }
          : undefined,
      },
    });
    return "Produto cadastrado.";
  });
}

export async function updateProduct(
  barbershopId: string,
  productId: string,
  form: FormData,
) {
  await runAction(path(barbershopId), async () => {
    await assertBarbershopRole(barbershopId, MANAGEMENT);
    await ownProduct(barbershopId, productId);
    const data = parseProduct(form);
    const duplicate = await db.product.findFirst({
      where: { barbershopId, name: data.name, id: { not: productId } },
    });
    if (duplicate) throw new Error("Já existe um produto com esse nome.");
    await db.product.update({
      where: { id: productId },
      data: { ...data, active: form.get("active") === "on" },
    });
    return "Produto atualizado.";
  });
}

/** Entrada de compra (quantidade positiva) ou ajuste de contagem (pode ser negativo). */
export async function moveStock(
  barbershopId: string,
  productId: string,
  form: FormData,
) {
  await runAction(path(barbershopId), async () => {
    const { user } = await assertBarbershopRole(barbershopId, MANAGEMENT);
    await ownProduct(barbershopId, productId);
    const type: "PURCHASE" | "ADJUSTMENT" =
      text(form, "type", 12) === "ADJUSTMENT" ? "ADJUSTMENT" : "PURCHASE";
    const quantity = amount(form, "quantity");
    if (!quantity || (type === "PURCHASE" && quantity < 0))
      throw new Error("Informe uma quantidade maior que zero.");
    await db.$transaction([
      db.product.update({
        where: { id: productId },
        data: { stock: { increment: quantity } },
      }),
      db.stockMovement.create({
        data: {
          productId,
          type,
          quantity,
          note: text(form, "note", 120) || null,
          userId: user.id,
        },
      }),
    ]);
    return "Estoque atualizado.";
  });
}

export async function saveSupply(barbershopId: string, form: FormData) {
  await runAction(path(barbershopId), async () => {
    await assertBarbershopRole(barbershopId, MANAGEMENT);
    const serviceId = text(form, "serviceId", 60);
    const product = await ownProduct(barbershopId, text(form, "productId", 60));
    if (product.kind !== "SUPPLY") throw new Error("Escolha um insumo.");
    const service = await db.barbershopService.findFirst({
      where: { id: serviceId, barbershopId },
    });
    if (!service) throw new Error("Serviço não encontrado.");
    const quantity = amount(form, "quantity");
    if (quantity <= 0)
      throw new Error("Informe quanto o serviço gasta desse insumo.");
    await db.serviceSupply.upsert({
      where: { serviceId_productId: { serviceId, productId: product.id } },
      create: { serviceId, productId: product.id, quantity },
      update: { quantity },
    });
    return "Consumo salvo. Vale para os próximos atendimentos concluídos.";
  });
}

export async function removeSupply(
  barbershopId: string,
  serviceId: string,
  productId: string,
) {
  await runAction(path(barbershopId), async () => {
    await assertBarbershopRole(barbershopId, MANAGEMENT);
    await ownProduct(barbershopId, productId);
    await db.serviceSupply.deleteMany({ where: { serviceId, productId } });
    return "Consumo removido.";
  });
}

const STARTERS = [
  { name: "Lâmina descartável", kind: "SUPPLY", unit: "un" },
  { name: "Espuma de barbear", kind: "SUPPLY", unit: "frasco" },
  { name: "Gola higiênica", kind: "SUPPLY", unit: "un" },
  { name: "Loção pós-barba", kind: "SUPPLY", unit: "frasco" },
  { name: "Pomada modeladora", kind: "SALE", unit: "un" },
  { name: "Óleo para barba", kind: "SALE", unit: "un" },
  { name: "Água", kind: "SALE", unit: "un" },
  { name: "Refrigerante", kind: "SALE", unit: "un" },
  { name: "Cerveja", kind: "SALE", unit: "un" },
] as const;

/** Atalho de implantação: cria os itens mais comuns, sem preço e sem estoque. */
export async function addStarterProducts(barbershopId: string) {
  await runAction(path(barbershopId), async () => {
    await assertBarbershopRole(barbershopId, MANAGEMENT);
    await db.product.createMany({
      data: STARTERS.map((item) => ({ ...item, barbershopId })),
      skipDuplicates: true,
    });
    return "Lista inicial criada. Informe preço, custo e estoque de cada item.";
  });
}
