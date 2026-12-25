import { DashboardShell, inputClass } from "@/app/_components/dashboard-shell";
import { Flash } from "@/app/_components/flash";
import { FRONT_DESK, requireDashboard } from "@/app/_lib/access";
import { brl, formatDateTime } from "@/app/_lib/format";
import { db } from "@/app/_lib/prisma";
import { cancelSale, createSale } from "./actions";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ barbershopId: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
};

export default async function SalesPage({ params, searchParams }: Props) {
  const { barbershopId } = await params;
  const { ok, error } = await searchParams;
  const ctx = await requireDashboard(barbershopId, FRONT_DESK);
  const canCancel = ctx.roles.some(
    (role) => role === "OWNER" || role === "MANAGER",
  );
  const [products, sales] = await Promise.all([
    db.product.findMany({
      where: { barbershopId, kind: "SALE", active: true },
      orderBy: { name: "asc" },
    }),
    db.sale.findMany({
      where: { barbershopId },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { items: true },
    }),
  ]);

  return (
    <DashboardShell
      barbershop={ctx.barbershop}
      roles={ctx.roles}
      userName={ctx.user.name}
      access={ctx.access}
      active="sales"
      title="Vendas"
      description="Bebidas, pomadas e outros itens vendidos no balcão."
    >
      <Flash ok={ok} error={error} />

      {products.length === 0 ? (
        <p className="surface rounded-2xl p-5 text-sm text-neutral-400">
          Nenhum produto à venda. O proprietário ou gerente cadastra em Estoque.
        </p>
      ) : (
        <form
          action={createSale.bind(null, barbershopId)}
          className="surface rounded-2xl p-5"
        >
          <ul className="divide-y divide-white/[0.06]">
            {products.map((product) => (
              <li key={product.id} className="flex items-center gap-3 py-3">
                <label htmlFor={`q_${product.id}`} className="min-w-0 flex-1">
                  <span className="block font-semibold">{product.name}</span>
                  <span className="text-xs text-neutral-500">
                    {brl(product.price)} · {Number(product.stock)} em estoque
                  </span>
                </label>
                <input
                  id={`q_${product.id}`}
                  name={`q_${product.id}`}
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  placeholder="0"
                  className={`${inputClass} max-w-20 text-center`}
                />
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <select
              name="method"
              aria-label="Forma de pagamento"
              className={`${inputClass} flex-1`}
            >
              <option value="pix">Pix</option>
              <option value="dinheiro">Dinheiro</option>
              <option value="cartao">Cartão</option>
            </select>
            <button className="accent-button rounded-xl px-5 py-2.5 text-sm font-bold">
              Registrar venda
            </button>
          </div>
        </form>
      )}

      <h2 className="mt-8 font-bold">Últimas vendas</h2>
      {sales.length === 0 ? (
        <p className="mt-3 text-sm text-neutral-500">
          Nenhuma venda registrada.
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {sales.map((sale) => (
            <li
              key={sale.id}
              className={`surface flex items-center justify-between gap-3 rounded-2xl p-4 text-sm ${sale.cancelledAt ? "opacity-50" : ""}`}
            >
              <div className="min-w-0">
                <p className="font-semibold">
                  {sale.items
                    .map((item) => `${item.quantity}× ${item.name}`)
                    .join(", ")}
                </p>
                <p className="text-xs text-neutral-500">
                  {formatDateTime(sale.createdAt)} · {sale.method}
                  {sale.cancelledAt ? " · cancelada" : ""}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-bold tabular-nums">{brl(sale.total)}</p>
                {canCancel && !sale.cancelledAt && (
                  <form action={cancelSale.bind(null, barbershopId, sale.id)}>
                    <button className="text-xs text-red-300">Cancelar</button>
                  </form>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </DashboardShell>
  );
}
