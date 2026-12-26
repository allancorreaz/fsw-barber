import { HelpTip } from "@/app/_components/help-tip";
import { DashboardShell, inputClass } from "@/app/_components/dashboard-shell";
import { Flash } from "@/app/_components/flash";
import { MANAGEMENT, requireDashboard } from "@/app/_lib/access";
import { brl } from "@/app/_lib/format";
import { db } from "@/app/_lib/prisma";
import {
  addStarterProducts,
  createProduct,
  moveStock,
  removeSupply,
  saveSupply,
  updateProduct,
} from "./actions";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ barbershopId: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
};

const button = "accent-button rounded-xl px-4 py-2.5 text-sm font-bold";
const number = (value: number) =>
  new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(value);

type Values = {
  name?: string;
  kind?: string;
  unit?: string;
  price?: number;
  cost?: number;
  minStock?: number;
};

function ProductFields({ values = {} }: { values?: Values }) {
  const decimal = (value?: number) => value?.toString().replace(".", ",");
  return (
    <>
      <label className="text-sm">
        Nome
        <input
          name="name"
          required
          maxLength={80}
          defaultValue={values.name}
          className={`${inputClass} mt-1`}
        />
      </label>
      <label className="text-sm">
        Tipo
        <select
          name="kind"
          defaultValue={values.kind ?? "SALE"}
          className={`${inputClass} mt-1`}
        >
          <option value="SALE">Para venda</option>
          <option value="SUPPLY">Insumo de atendimento</option>
        </select>
      </label>
      <label className="text-sm">
        Unidade
        <input
          name="unit"
          maxLength={10}
          defaultValue={values.unit ?? "un"}
          className={`${inputClass} mt-1`}
        />
      </label>
      <label className="text-sm">
        Preço de venda (R$)
        <input
          name="price"
          inputMode="decimal"
          defaultValue={values.price?.toFixed(2).replace(".", ",")}
          placeholder="Só para venda"
          className={`${inputClass} mt-1`}
        />
      </label>
      <label className="text-sm">
        Custo por unidade (R$)
        <input
          name="cost"
          inputMode="decimal"
          defaultValue={values.cost?.toFixed(2).replace(".", ",")}
          className={`${inputClass} mt-1`}
        />
      </label>
      <label className="text-sm">
        Estoque mínimo
        <input
          name="minStock"
          inputMode="decimal"
          defaultValue={decimal(values.minStock)}
          className={`${inputClass} mt-1`}
        />
      </label>
    </>
  );
}

export default async function ProductsPage({ params, searchParams }: Props) {
  const { barbershopId } = await params;
  const { ok, error } = await searchParams;
  const ctx = await requireDashboard(barbershopId, MANAGEMENT);
  const [products, services] = await Promise.all([
    db.product.findMany({
      where: { barbershopId },
      orderBy: [{ active: "desc" }, { name: "asc" }],
    }),
    db.barbershopService.findMany({
      where: { barbershopId, active: true },
      orderBy: { name: "asc" },
      include: { supplies: { include: { product: true } } },
    }),
  ]);
  const supplies = products.filter((p) => p.kind === "SUPPLY" && p.active);
  const low = products.filter(
    (p) => p.active && p.minStock.gt(0) && p.stock.lte(p.minStock),
  );

  return (
    <DashboardShell
      barbershop={ctx.barbershop}
      roles={ctx.roles}
      userName={ctx.user.name}
      access={ctx.access}
      active="products"
      title="Estoque"
      description="Produtos à venda e insumos usados nos atendimentos."
    >
      <Flash ok={ok} error={error} />

      {low.length > 0 && (
        <p className="mb-6 rounded-xl border border-amber-300/25 bg-amber-300/[0.07] p-3 text-sm text-amber-100">
          Repor: {low.map((p) => p.name).join(", ")}.
        </p>
      )}

      <details className="surface rounded-2xl p-5" open={products.length === 0}>
        <summary className="cursor-pointer font-bold">
          Cadastrar produto
        </summary>
        <form
          action={createProduct.bind(null, barbershopId)}
          className="mt-4 grid gap-4 sm:grid-cols-3"
        >
          <ProductFields />
          <label className="text-sm">
            Estoque atual
            <input
              name="stock"
              inputMode="decimal"
              className={`${inputClass} mt-1`}
            />
          </label>
          <button className={`${button} sm:col-span-3`}>Cadastrar</button>
        </form>
        {products.length === 0 && (
          <form
            action={addStarterProducts.bind(null, barbershopId)}
            className="mt-4"
          >
            <button className="text-sm font-bold text-[#d4d4d8]">
              Ou começar com uma lista pronta de itens comuns
            </button>
          </form>
        )}
      </details>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {products.map((product) => (
          <article
            key={product.id}
            className={`surface rounded-2xl p-5 ${product.active ? "" : "opacity-60"}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-bold">{product.name}</h2>
                <p className="text-xs text-neutral-500">
                  {product.kind === "SALE"
                    ? `Venda · ${brl(product.price)}`
                    : "Insumo"}{" "}
                  · custo {brl(product.cost)}
                  {product.active ? "" : " · inativo"}
                </p>
              </div>
              <p className="shrink-0 text-right text-xl font-black tabular-nums">
                {number(Number(product.stock))}
                <span className="ml-1 text-xs font-normal text-neutral-500">
                  {product.unit}
                </span>
              </p>
            </div>
            <form
              action={moveStock.bind(null, barbershopId, product.id)}
              className="mt-4 grid grid-cols-[1fr_1fr_auto] gap-2"
            >
              <select
                name="type"
                aria-label="Tipo de lançamento"
                className={inputClass}
              >
                <option value="PURCHASE">Compra (entrada)</option>
                <option value="ADJUSTMENT">Ajuste (+ ou -)</option>
              </select>
              <input
                name="quantity"
                required
                inputMode="text"
                aria-label="Quantidade"
                placeholder="Qtd."
                className={inputClass}
              />
              <button className={button}>Lançar</button>
            </form>
            <details className="mt-3">
              <summary className="cursor-pointer text-sm text-neutral-400">
                Editar
              </summary>
              <form
                action={updateProduct.bind(null, barbershopId, product.id)}
                className="mt-3 grid gap-3 sm:grid-cols-2"
              >
                <ProductFields
                  values={{
                    name: product.name,
                    kind: product.kind,
                    unit: product.unit,
                    price: Number(product.price),
                    cost: Number(product.cost),
                    minStock: Number(product.minStock),
                  }}
                />
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="active"
                    defaultChecked={product.active}
                    className="accent-[#d4d4d8]"
                  />{" "}
                  Ativo
                </label>
                <button className={button}>Salvar</button>
              </form>
            </details>
          </article>
        ))}
      </div>

      <article className="surface mt-6 rounded-2xl p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-bold">Consumo por serviço</h2>
          <HelpTip
            topic="products"
            title="Consumo por serviço"
            text="Diga quanto de cada insumo um serviço gasta. Ao concluir o atendimento, o estoque baixa sozinho."
          />
        </div>
        <p className="mt-1 text-sm text-neutral-400">
          Ao concluir um atendimento, o estoque baixa sozinho. Ex.: um frasco
          que rende 20 barbas gasta 0,05 por barba.
        </p>
        {supplies.length === 0 || services.length === 0 ? (
          <p className="mt-4 text-sm text-neutral-500">
            Cadastre ao menos um serviço e um insumo.
          </p>
        ) : (
          <form
            action={saveSupply.bind(null, barbershopId)}
            className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_120px_auto]"
          >
            <select
              name="serviceId"
              aria-label="Serviço"
              className={inputClass}
            >
              {services.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name}
                </option>
              ))}
            </select>
            <select name="productId" aria-label="Insumo" className={inputClass}>
              {supplies.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
            <input
              name="quantity"
              required
              inputMode="decimal"
              aria-label="Quantidade gasta"
              placeholder="Qtd."
              className={inputClass}
            />
            <button className={button}>Salvar consumo</button>
          </form>
        )}
        <ul className="mt-4 space-y-2 text-sm">
          {services.flatMap((service) =>
            service.supplies.map((supply) => (
              <li
                key={`${service.id}-${supply.productId}`}
                className="flex items-center justify-between gap-3 border-b border-white/[0.05] pb-2"
              >
                <span>
                  {service.name}: {number(Number(supply.quantity))}{" "}
                  {supply.product.unit} de {supply.product.name}
                </span>
                <form
                  action={removeSupply.bind(
                    null,
                    barbershopId,
                    service.id,
                    supply.productId,
                  )}
                >
                  <button className="text-xs text-red-300">Remover</button>
                </form>
              </li>
            )),
          )}
        </ul>
      </article>
    </DashboardShell>
  );
}
