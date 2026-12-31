import { getPaymentProvider, hasOnlinePayments } from "@/app/_lib/payments";
import Link from "next/link";
import { ResetLinkForm } from "@/app/admin/reset-link";
import { Flash } from "@/app/_components/flash";
import { requirePlatformAdmin } from "@/app/_lib/access";
import { computePlatformState } from "@/app/_lib/billing";
import { brl, formatDate } from "@/app/_lib/format";
import { db } from "@/app/_lib/prisma";
import { grantMonths, setShopPlan, suspendNow } from "./actions";
import { Plans } from "./plans";

export const dynamic = "force-dynamic";

const STATE_LABEL = {
  trial: "Teste",
  active: "Em dia",
  grace: "Atrasada (tolerância)",
  suspended: "Suspensa",
} as const;
const STATE_TONE = {
  trial: "text-sky-200",
  active: "text-[#ededed]",
  grace: "text-amber-100",
  suspended: "text-red-200",
} as const;

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  await requirePlatformAdmin();
  const query = await searchParams;
  const shops = await db.barbershop.findMany({
    include: {
      saasSubscription: true,
      members: {
        where: { role: "OWNER" },
        include: { user: { select: { name: true, email: true } } },
      },
      mercadoPagoAccount: { select: { id: true } },
      paymentAccount: { select: { id: true } },
      _count: {
        select: {
          consumerSubscriptions: {
            where: { status: { in: ["ACTIVE", "PAST_DUE"] } },
          },
          bookings: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
  const plans = await db.saasPlan.findMany({ orderBy: { price: "asc" } });
  const rows = shops.map((shop) => ({
    shop,
    state: shop.saasSubscription
      ? computePlatformState(shop.saasSubscription)
      : ("trial" as const),
  }));
  const order = { suspended: 0, grace: 1, trial: 2, active: 3 };
  rows.sort((a, b) => order[a.state] - order[b.state]);
  const late = rows.filter(
    (row) => row.state === "grace" || row.state === "suspended",
  ).length;
  const paying = rows.filter((row) => row.state === "active").length;
  const mrr = rows
    .filter((row) => row.state === "active")
    .reduce(
      (acc, row) => acc + Number(row.shop.saasSubscription?.amount ?? 0),
      0,
    );

  return (
    <main className="container-shell min-h-screen py-10">
      <header className="flex items-center justify-between border-b border-white/10 pb-6">
        <Link href="/" className="text-xl font-black">
          barber<span className="accent-text">.</span>{" "}
          <span className="text-sm font-normal text-neutral-500">admin</span>
        </Link>
        <Link
          href="/account"
          className="text-sm text-neutral-400 hover:text-white"
        >
          Minha conta
        </Link>
      </header>
      <h1 className="mt-8 text-3xl font-black">Barbearias na plataforma</h1>
      <p className="mt-2 text-sm text-neutral-400">
        {shops.length} cadastradas · {late} atrasadas ou suspensas · {paying}{" "}
        pagantes · {brl(mrr)}/mês recorrente
      </p>
      <div className="mt-6">
        <Flash ok={query.ok} error={query.error} />
        <ResetLinkForm />
      </div>
      <Plans plans={plans} />

      <div className="space-y-3">
        {rows.map(({ shop, state }) => {
          const owner = shop.members[0]?.user;
          const digits = (shop.phones[0] ?? "").replace(/\D/g, "");
          const charge = `Olá! A mensalidade da ${shop.name} no Barber venceu em ${formatDate(shop.saasSubscription?.currentPeriodEnd)}. Valor: ${brl(shop.saasSubscription?.amount ?? 0)}. Posso te ajudar a regularizar?`;
          return (
            <article key={shop.id} className="surface rounded-2xl p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <Link
                    href={`/barbershops/${shop.id}`}
                    className="text-lg font-bold hover:underline"
                  >
                    {shop.name}
                  </Link>
                  <p className="text-xs text-neutral-500">
                    {owner
                      ? `${owner.name} · ${owner.email}`
                      : "Sem proprietário"}{" "}
                    · desde {formatDate(shop.createdAt)}
                  </p>
                  <p className="mt-2 text-xs text-neutral-400">
                    {shop._count.consumerSubscriptions} assinantes ·{" "}
                    {shop._count.bookings} agendamentos ·{" "}
                    {getPaymentProvider().displayName}{" "}
                    {hasOnlinePayments(shop) ? "conectado" : "não conectado"} ·{" "}
                    {shop.latitude ? "no mapa" : "sem localização"}
                  </p>
                </div>
                <div className="text-right text-sm">
                  <p className={`font-bold ${STATE_TONE[state]}`}>
                    {STATE_LABEL[state]}
                  </p>
                  <p className="text-xs text-neutral-500">
                    até {formatDate(shop.saasSubscription?.currentPeriodEnd)}
                    {shop.saasSubscription?.gateway
                      ? ` · ${shop.saasSubscription.gateway}`
                      : ""}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-white/[0.07] pt-4">
                <form
                  action={grantMonths}
                  className="flex items-center gap-2 text-xs"
                >
                  <input type="hidden" name="barbershopId" value={shop.id} />
                  <input
                    name="months"
                    type="number"
                    min={1}
                    max={24}
                    defaultValue={1}
                    className="w-16 rounded-lg border border-white/10 bg-[#222222] px-2 py-1.5"
                    aria-label="Meses"
                  />
                  <label className="flex items-center gap-1 text-neutral-400">
                    <input
                      type="checkbox"
                      name="paid"
                      className="accent-[#d4d4d8]"
                    />{" "}
                    recebi o pagamento
                  </label>
                  <button className="rounded-lg border border-[#d4d4d8]/30 px-3 py-1.5 font-semibold text-[#ededed]">
                    Liberar meses
                  </button>
                </form>
                <form
                  action={setShopPlan}
                  className="flex items-center gap-2 text-xs"
                >
                  <input type="hidden" name="barbershopId" value={shop.id} />
                  <select
                    name="planId"
                    aria-label="Plano"
                    defaultValue={shop.saasSubscription?.planId}
                    className="rounded-lg border border-white/10 bg-[#222222] px-2 py-1.5"
                  >
                    {plans.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.name}
                      </option>
                    ))}
                  </select>
                  <button className="rounded-lg border border-white/10 px-3 py-1.5">
                    Trocar plano
                  </button>
                  <span className="text-neutral-400">
                    {brl(shop.saasSubscription?.amount ?? 0)}
                  </span>
                </form>
                {(state === "grace" || state === "suspended") &&
                  digits.length >= 10 && (
                    <a
                      href={`https://wa.me/55${digits}?text=${encodeURIComponent(charge)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-white/10 px-3 py-1.5 text-xs"
                    >
                      Cobrar no WhatsApp
                    </a>
                  )}
                {state !== "suspended" && (
                  <form action={suspendNow}>
                    <input type="hidden" name="barbershopId" value={shop.id} />
                    <button className="rounded-lg border border-red-400/20 px-3 py-1.5 text-xs text-red-200">
                      Suspender agora
                    </button>
                  </form>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </main>
  );
}
