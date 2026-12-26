import { ReceiptSettings } from "@/app/_components/receipt-settings";
import { HelpTip } from "@/app/_components/help-tip";
import {
  DashboardShell,
  Notice,
  inputClass,
} from "@/app/_components/dashboard-shell";
import { Flash } from "@/app/_components/flash";
import { LocationFields } from "@/app/_components/location-fields";
import { OWNER_ONLY, requireDashboard } from "@/app/_lib/access";
import { isMercadoPagoConfigured } from "@/app/_lib/config";
import { formatDate } from "@/app/_lib/format";
import { db } from "@/app/_lib/prisma";
import { getPaymentProvider } from "@/app/_lib/payments";
import {
  connectAsaas,
  disconnectMercadoPago,
  disconnectPaymentAccount,
  updateBarbershopSettings,
  saveBookingRules,
} from "./actions";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ barbershopId: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
};

export default async function SettingsPage({ params, searchParams }: Props) {
  const { barbershopId } = await params;
  const query = await searchParams;
  const ctx = await requireDashboard(barbershopId, OWNER_ONLY, {
    allowSuspended: true,
  });
  const shop = ctx.barbershop;
  const provider = getPaymentProvider();
  const asaas = await db.paymentAccount.findUnique({
    where: { barbershopId },
    select: { accountName: true, liveMode: true, createdAt: true },
  });
  const mp = await db.mercadoPagoAccount.findUnique({
    where: { barbershopId },
    select: { mpUserId: true, liveMode: true, createdAt: true },
  });

  return (
    <DashboardShell
      barbershop={shop}
      roles={ctx.roles}
      userName={ctx.user.name}
      access={ctx.access}
      active="settings"
      title="Configurações"
    >
      <Flash ok={query.ok} error={query.error} />

      <section className="surface mb-6 rounded-2xl p-6">
        <h2 className="text-lg font-bold">Regras de agendamento</h2>
        <p className="mt-2 text-sm text-neutral-400">Use 0 para desligar.</p>
        <form
          action={saveBookingRules.bind(null, barbershopId)}
          className="mt-4 grid gap-3 sm:grid-cols-3"
        >
          {[
            [
              "minNoticeMinutes",
              "Antecedência mínima (minutos)",
              shop.minNoticeMinutes,
              1440,
            ],
            ["noShowLimit", "Faltas até bloquear", shop.noShowLimit, 20],
            [
              "requestExpiryHours",
              "Pedido sem confirmação expira em (horas)",
              shop.requestExpiryHours,
              168,
            ],
          ].map(([name, label, value, max]) => (
            <label key={String(name)} className="text-sm">
              {label}
              <input
                name={String(name)}
                type="number"
                min={0}
                max={Number(max)}
                defaultValue={Number(value)}
                required
                className={`${inputClass} mt-1`}
              />
            </label>
          ))}
          <button className="accent-button rounded-xl px-4 py-2.5 text-sm font-bold sm:col-span-3">
            Salvar regras
          </button>
        </form>
      </section>

      {provider.id === "asaas" ? (
        <section className="surface rounded-2xl p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">Recebimento pelo Asaas</h2>
            <HelpTip
              topic="settings"
              title="Recebimento pelo Asaas"
              text="Ligue sua conta Asaas para o dinheiro de planos e serviços cair direto nela."
            />
          </div>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-400">
            Os planos e os serviços pagos online caem direto na conta Asaas da
            barbearia (a conta é grátis, sem mensalidade). O cliente digita o
            cartão na fatura do Asaas: a plataforma nunca vê nem guarda os dados
            do cartão.
          </p>
          {asaas ? (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
              <Notice tone="success">
                Conectado à conta {asaas.accountName ?? "Asaas"}
                {asaas.liveMode ? "" : " · modo de teste (sandbox)"} desde{" "}
                {formatDate(asaas.createdAt)}.
              </Notice>
              <form action={disconnectPaymentAccount.bind(null, barbershopId)}>
                <button className="rounded-xl border border-red-400/20 px-4 py-2.5 text-sm font-semibold text-red-200 hover:bg-red-400/10">
                  Desconectar
                </button>
              </form>
            </div>
          ) : null}
          <details className="mt-5" open={!asaas}>
            <summary className="cursor-pointer text-sm font-semibold text-neutral-200">
              {asaas ? "Trocar a chave de API" : "Como conectar (3 minutos)"}
            </summary>
            <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm leading-6 text-neutral-400">
              <li>
                Crie ou acesse a conta da barbearia em{" "}
                <a
                  href="https://www.asaas.com"
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                >
                  asaas.com
                </a>{" "}
                (precisa estar aprovada para receber).
              </li>
              <li>
                No Asaas, abra Integrações → Chaves de API e gere uma chave.
              </li>
              <li>Cole a chave abaixo. Ela fica guardada cifrada.</li>
            </ol>
            <form
              action={connectAsaas.bind(null, barbershopId)}
              className="mt-4 flex flex-wrap gap-3"
            >
              <input
                name="apiKey"
                type="password"
                required
                autoComplete="off"
                placeholder="$aact_..."
                className={`${inputClass} min-w-0 flex-1`}
              />
              <button className="accent-button rounded-xl px-5 py-3 text-sm font-bold">
                Conectar Asaas
              </button>
            </form>
          </details>
        </section>
      ) : (
        <section className="surface rounded-2xl p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">Recebimento pelo Mercado Pago</h2>
            <HelpTip
              topic="settings"
              title="Recebimento pelo Mercado Pago"
              text="Ligue sua conta Mercado Pago para o dinheiro dos clientes cair direto nela."
            />
          </div>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-400">
            Os planos e os serviços pagos online caem direto na conta Mercado
            Pago da barbearia. O cliente digita o cartão na página do Mercado
            Pago: a plataforma nunca vê nem guarda os dados do cartão.
          </p>
          <div className="mt-5">
            {mp ? (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <Notice tone="success">
                  Conectado (conta {mp.mpUserId}
                  {mp.liveMode ? "" : " · modo de teste"}) desde{" "}
                  {formatDate(mp.createdAt)}.
                </Notice>
                <form action={disconnectMercadoPago.bind(null, barbershopId)}>
                  <button className="rounded-xl border border-red-400/20 px-4 py-2.5 text-sm font-semibold text-red-200 hover:bg-red-400/10">
                    Desconectar
                  </button>
                </form>
              </div>
            ) : isMercadoPagoConfigured() ? (
              <a
                href={`/api/payments/connect?barbershopId=${barbershopId}`}
                className="accent-button inline-block rounded-xl px-5 py-3 text-sm font-bold"
              >
                Conectar minha conta Mercado Pago
              </a>
            ) : (
              <Notice tone="warning">
                A integração com o Mercado Pago ainda não foi configurada pelo
                administrador da plataforma.
              </Notice>
            )}
          </div>
        </section>
      )}

      <ReceiptSettings barbershopId={barbershopId} shop={shop} />
      <form
        action={updateBarbershopSettings.bind(null, barbershopId)}
        className="surface mt-6 grid gap-4 rounded-2xl p-6 sm:grid-cols-2"
      >
        <div className="flex items-center justify-between gap-3 sm:col-span-2">
          <h2 className="text-lg font-bold">Dados da barbearia</h2>
          <HelpTip
            topic="settings"
            title="Dados da barbearia"
            text="Nome, contato, endereço e localização que os clientes veem. A localização faz a barbearia aparecer na busca próxima."
          />
        </div>
        <label className="text-sm">
          Nome
          <input
            name="name"
            required
            maxLength={120}
            defaultValue={shop.name}
            className={`${inputClass} mt-1`}
          />
        </label>
        <label className="text-sm">
          Telefones{" "}
          <span className="text-neutral-500">(separe por vírgula)</span>
          <input
            name="phones"
            defaultValue={shop.phones.join(", ")}
            className={`${inputClass} mt-1`}
          />
        </label>
        <label className="text-sm sm:col-span-2">
          Endereço completo
          <input
            name="address"
            required
            maxLength={240}
            defaultValue={shop.address}
            className={`${inputClass} mt-1`}
          />
        </label>
        <label className="text-sm sm:col-span-2">
          Descrição
          <textarea
            name="description"
            rows={3}
            maxLength={1000}
            defaultValue={shop.description}
            className={`${inputClass} mt-1`}
          />
        </label>
        <label className="text-sm sm:col-span-2">
          Foto de capa{" "}
          <span className="text-neutral-500">(link https da imagem)</span>
          <input
            name="imageUrl"
            maxLength={500}
            defaultValue={shop.imageUrl}
            className={`${inputClass} mt-1`}
          />
        </label>
        <LocationFields latitude={shop.latitude} longitude={shop.longitude} />
        <div className="flex flex-wrap gap-3 sm:col-span-2">
          <button className="accent-button rounded-xl px-5 py-3 text-sm font-bold">
            Salvar
          </button>
          <button
            name="intent"
            value="geocode"
            className="rounded-xl border border-white/10 px-5 py-3 text-sm font-semibold text-neutral-200"
          >
            Salvar e localizar pelo endereço
          </button>
        </div>
      </form>
    </DashboardShell>
  );
}
