import "server-only";
import type { Prisma } from "@prisma/client";
import {
  parseNumber,
  TEMPLATES,
  type ImportType,
  type Row,
} from "@/app/_lib/import-format";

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
    return createMissing(rows, existing, "nome", (row) => {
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
};

/** Use dentro de uma transação: se uma linha falhar, nada é gravado. */
export async function importRows(
  context: Context,
  type: ImportType,
  rows: Row[],
) {
  const result = await importers[type](context, rows);
  return { ...result, label: TEMPLATES[type].label };
}
