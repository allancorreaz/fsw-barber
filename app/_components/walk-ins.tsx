import { inputClass } from "@/app/_components/dashboard-shell";
import {
  addWalkIn,
  cancelWalkIn,
} from "@/app/dashboard/[barbershopId]/agenda/walk-in-actions";
import { brl, formatTime } from "@/app/_lib/format";
import { db } from "@/app/_lib/prisma";

export async function WalkIns({
  barbershopId,
  returnTo,
  from,
  to,
  ownId,
  frontDesk,
}: {
  barbershopId: string;
  returnTo: string;
  from: Date;
  to: Date;
  ownId?: string;
  frontDesk: boolean;
}) {
  const [services, professionals, rows] = await Promise.all([
    db.barbershopService.findMany({
      where: { barbershopId },
      orderBy: { name: "asc" },
    }),
    db.professional.findMany({
      where: {
        barbershopId,
        active: true,
        ...(!frontDesk && { id: ownId ?? "" }),
      },
      orderBy: { name: "asc" },
    }),
    db.billingPayment.findMany({
      where: {
        barbershopId,
        gateway: "balcao",
        status: "CONFIRMED",
        paidAt: { gte: from, lt: to },
        ...(!frontDesk && { professionalId: ownId ?? "" }),
      },
      orderBy: { paidAt: "desc" },
    }),
  ]);
  const names = new Map(professionals.map((item) => [item.id, item.name]));

  return (
    <section className="surface mb-6 rounded-2xl p-5">
      <h2 className="font-bold">Atendimento sem agendamento</h2>
      <p className="mt-1 text-sm text-neutral-400">
        Para quem chega na hora. Entra no caixa e no financeiro.
      </p>
      <form
        action={addWalkIn.bind(null, barbershopId, returnTo)}
        className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
      >
        <select
          name="serviceId"
          required
          className={inputClass}
          aria-label="Serviço"
        >
          <option value="">Serviço</option>
          {services.map((service) => (
            <option key={service.id} value={service.id}>
              {service.name} · {brl(service.price)}
            </option>
          ))}
        </select>
        <select
          name="professionalId"
          required
          className={inputClass}
          aria-label="Profissional"
          defaultValue={ownId ?? ""}
        >
          <option value="">Profissional</option>
          {professionals.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <select
          name="method"
          required
          className={inputClass}
          aria-label="Pagamento"
        >
          <option value="">Pagou com</option>
          <option value="pix">Pix</option>
          <option value="dinheiro">Dinheiro</option>
          <option value="cartao">Cartão</option>
        </select>
        <input
          name="client"
          maxLength={80}
          placeholder="Nome do cliente (opcional)"
          className={inputClass}
        />
        <button className="accent-button min-h-11 rounded-xl px-4 py-2.5 text-sm font-bold">
          Registrar
        </button>
      </form>
      {rows.length > 0 && (
        <ul className="mt-4 divide-y divide-white/10 text-sm">
          {rows.map((row) => (
            <li
              key={row.id}
              className="flex items-center justify-between gap-3 py-2"
            >
              <span>
                {row.paidAt && formatTime(row.paidAt)} · {row.description}
                <span className="block text-xs text-neutral-500">
                  {names.get(row.professionalId ?? "") ?? ""} ·{" "}
                  {brl(row.amount)}
                </span>
              </span>
              {frontDesk && (
                <form
                  action={cancelWalkIn.bind(
                    null,
                    barbershopId,
                    returnTo,
                    row.id,
                  )}
                >
                  <button className="min-h-11 rounded-lg border border-red-400/20 px-3 text-xs text-red-200">
                    Cancelar
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
