import { DashboardShell, inputClass } from "@/app/_components/dashboard-shell";
import { Flash } from "@/app/_components/flash";
import { FRONT_DESK, requireDashboard } from "@/app/_lib/access";
import { cashSummary } from "@/app/_lib/cash";
import { brl, formatDateTime } from "@/app/_lib/format";
import { db } from "@/app/_lib/prisma";
import { addCashEntry, closeCash, openCash } from "./actions";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ barbershopId: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
};

const LABEL: Record<string, string> = {
  dinheiro: "Dinheiro",
  pix: "Pix",
  cartao: "Cartão",
  presencial: "Balcão (sem forma)",
};

export default async function CashPage({ params, searchParams }: Props) {
  const { barbershopId } = await params;
  const { ok, error } = await searchParams;
  const ctx = await requireDashboard(barbershopId, FRONT_DESK);
  const [open, closed] = await Promise.all([
    db.cashSession.findFirst({ where: { barbershopId, closedAt: null } }),
    db.cashSession.findMany({
      where: { barbershopId, closedAt: { not: null } },
      orderBy: { openedAt: "desc" },
      take: 15,
    }),
  ]);
  const summary = open ? await cashSummary(open) : null;
  const button = "accent-button rounded-xl px-4 py-2.5 text-sm font-bold";

  return (
    <DashboardShell
      barbershop={ctx.barbershop}
      roles={ctx.roles}
      userName={ctx.user.name}
      access={ctx.access}
      active="cash"
      title="Caixa"
      description="Abra com o troco, lance entradas e saídas e feche contando o dinheiro."
    >
      <Flash ok={ok} error={error} />

      {!open || !summary ? (
        <form
          action={openCash.bind(null, barbershopId)}
          className="surface flex flex-wrap items-end gap-3 rounded-2xl p-6"
        >
          <label className="text-sm">
            Troco inicial (R$)
            <input
              name="openingAmount"
              inputMode="decimal"
              defaultValue="0,00"
              required
              className={`${inputClass} mt-1`}
            />
          </label>
          <button className={button}>Abrir caixa</button>
        </form>
      ) : (
        <>
          <dl className="surface grid grid-cols-2 gap-4 rounded-2xl p-6 text-sm sm:grid-cols-5">
            {[
              ["Troco inicial", Number(open.openingAmount)],
              ["Recebido em dinheiro", summary.cash],
              ["Entradas", summary.inflow],
              ["Saídas", summary.outflow],
              ["Deve ter na gaveta", summary.expected],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-neutral-500">{label}</dt>
                <dd className="mt-1 text-lg font-bold tabular-nums">
                  {brl(value)}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-neutral-500">
            Aberto em {formatDateTime(open.openedAt)}. Recebido por forma:{" "}
            {summary.byMethod.length
              ? summary.byMethod
                  .map((m) => `${LABEL[m.method] ?? m.method} ${brl(m.total)}`)
                  .join(" · ")
              : "nada ainda"}
            .
          </p>

          <form
            action={addCashEntry.bind(null, barbershopId)}
            className="surface mt-6 grid gap-3 rounded-2xl p-6 sm:grid-cols-[140px_120px_1fr_auto] sm:items-end"
          >
            <label className="text-sm">
              Tipo
              <select name="type" className={`${inputClass} mt-1`}>
                <option value="SAIDA">Saída</option>
                <option value="ENTRADA">Entrada</option>
              </select>
            </label>
            <label className="text-sm">
              Valor (R$)
              <input
                name="amount"
                inputMode="decimal"
                required
                className={`${inputClass} mt-1`}
              />
            </label>
            <label className="text-sm">
              Descrição
              <input
                name="description"
                maxLength={120}
                required
                placeholder="Sangria, café, troco..."
                className={`${inputClass} mt-1`}
              />
            </label>
            <button className={button}>Lançar</button>
          </form>

          {summary.entries.length > 0 && (
            <ul className="surface mt-4 divide-y divide-white/[0.06] rounded-2xl px-5">
              {summary.entries.map((entry) => (
                <li
                  key={entry.id}
                  className="flex justify-between gap-3 py-3 text-sm"
                >
                  <span className="min-w-0">
                    {entry.description}
                    <span className="block text-xs text-neutral-500">
                      {formatDateTime(entry.createdAt)}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {entry.type === "SAIDA" ? "−" : "+"} {brl(entry.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <form
            action={closeCash.bind(null, barbershopId)}
            className="surface mt-6 grid gap-3 rounded-2xl p-6 sm:grid-cols-[160px_1fr_auto] sm:items-end"
          >
            <label className="text-sm">
              Contado na gaveta (R$)
              <input
                name="countedAmount"
                inputMode="decimal"
                required
                className={`${inputClass} mt-1`}
              />
            </label>
            <label className="text-sm">
              Observação
              <input
                name="note"
                maxLength={200}
                className={`${inputClass} mt-1`}
              />
            </label>
            <button className={button}>Fechar caixa</button>
          </form>
        </>
      )}

      {closed.length > 0 && (
        <>
          <h2 className="mt-8 font-bold">Caixas anteriores</h2>
          <ul className="mt-3 space-y-3">
            {closed.map((session) => {
              const difference =
                Number(session.countedAmount) - Number(session.expectedAmount);
              return (
                <li
                  key={session.id}
                  className="surface rounded-2xl p-4 text-sm"
                >
                  <p className="font-semibold">
                    {formatDateTime(session.openedAt)} até{" "}
                    {formatDateTime(session.closedAt)}
                  </p>
                  <p className="text-xs text-neutral-400">
                    Esperado {brl(session.expectedAmount)} · contado{" "}
                    {brl(session.countedAmount)} ·{" "}
                    {Math.abs(difference) < 0.005
                      ? "conferido"
                      : `${difference > 0 ? "sobrou" : "faltou"} ${brl(Math.abs(difference))}`}
                    {session.note ? ` · ${session.note}` : ""}
                  </p>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </DashboardShell>
  );
}
