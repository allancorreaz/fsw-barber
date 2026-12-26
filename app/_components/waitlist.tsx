import {
  offerSlot,
  removeFromWaitlist,
} from "@/app/dashboard/[barbershopId]/agenda/actions";
import { inputClass } from "@/app/_components/dashboard-shell";
import { freeSlots } from "@/app/_lib/booking-policy";
import { localDateKey } from "@/app/_lib/format";
import { db } from "@/app/_lib/prisma";

/** Fila de quem quer vaga. Avisa o barbeiro quando um horário fica livre. */
export async function Waitlist({ barbershopId }: { barbershopId: string }) {
  const entries = await db.waitlistEntry.findMany({
    where: { barbershopId, day: { gte: localDateKey() } },
    include: { user: { select: { name: true, email: true } } },
    orderBy: [{ day: "asc" }, { createdAt: "asc" }],
    take: 30,
  });
  if (entries.length === 0) return null;
  const services = await db.barbershopService.findMany({
    where: { barbershopId, id: { in: entries.map((item) => item.serviceId) } },
  });
  const rows = await Promise.all(
    entries.map(async (entry) => {
      const service = services.find((item) => item.id === entry.serviceId);
      return {
        entry,
        service,
        slots: service ? await freeSlots(service, entry.day) : [],
      };
    }),
  );
  const ready = rows.filter((row) => row.slots.length > 0).length;

  return (
    <details className="surface mb-6 rounded-2xl p-5" open={ready > 0}>
      <summary className="cursor-pointer font-bold">
        Lista de espera ({entries.length})
      </summary>
      {ready > 0 && (
        <p className="mt-3 rounded-xl border border-amber-300/25 bg-amber-300/[0.08] p-3 text-sm text-amber-100">
          Há horário livre para quem está esperando.
        </p>
      )}
      <ul className="mt-4 space-y-4 text-sm">
        {rows.map(({ entry, service, slots }) => (
          <li key={entry.id} className="border-b border-white/[0.05] pb-4">
            <div className="flex items-start justify-between gap-3">
              <span>
                {entry.day.slice(8)}/{entry.day.slice(5, 7)} · {entry.user.name}
                <span className="block text-xs text-neutral-500">
                  {service?.name} · {entry.user.email}
                </span>
              </span>
              <form
                action={removeFromWaitlist.bind(null, barbershopId, entry.id)}
              >
                <button className="text-xs text-neutral-400 underline hover:text-white">
                  Remover
                </button>
              </form>
            </div>
            {slots.length > 0 ? (
              <form
                action={offerSlot.bind(null, barbershopId, entry.id)}
                className="mt-2 flex gap-2"
              >
                <select
                  name="slot"
                  aria-label="Horário livre"
                  className={`${inputClass} min-w-0 flex-1`}
                >
                  {slots.map((slot) => (
                    <option
                      key={`${slot.professionalId}|${slot.time}`}
                      value={`${slot.professionalId}|${slot.time}`}
                    >
                      {slot.time} · {slot.professionalName}
                    </option>
                  ))}
                </select>
                <button className="accent-button rounded-xl px-3 text-sm font-bold">
                  Oferecer
                </button>
              </form>
            ) : (
              <p className="mt-1 text-xs text-neutral-500">
                Sem horário livre neste dia.
              </p>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
