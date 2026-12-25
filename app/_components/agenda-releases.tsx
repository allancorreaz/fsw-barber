import {
  closeAgenda,
  openAgenda,
} from "@/app/dashboard/[barbershopId]/agenda/actions";
import { inputClass } from "@/app/_components/dashboard-shell";
import { localDateKey } from "@/app/_lib/format";
import { db } from "@/app/_lib/prisma";

const short = (day: string) => `${day.slice(8)}/${day.slice(5, 7)}`;

/** Abrir e fechar os horários que os clientes podem marcar. */
export async function AgendaReleases({
  barbershopId,
  professionals,
}: {
  barbershopId: string;
  professionals: Array<{ id: string; name: string }>;
}) {
  if (professionals.length === 0) return null;
  const releases = await db.agendaRelease.findMany({
    where: {
      professionalId: { in: professionals.map((item) => item.id) },
      day: { gte: localDateKey() },
    },
    include: { professional: { select: { name: true } } },
    orderBy: [{ day: "asc" }, { startTime: "asc" }],
    take: 120,
  });

  return (
    <details className="surface mb-6 rounded-2xl p-5" open={!releases.length}>
      <summary className="cursor-pointer font-bold">
        Abrir agenda para clientes
      </summary>
      <p className="mt-2 text-sm text-neutral-400">
        Os clientes só veem o que você abrir aqui. Deixe início e fim em branco
        para usar a jornada de cada dia.
      </p>
      <form
        action={openAgenda.bind(null, barbershopId)}
        className="mt-4 grid grid-cols-2 gap-3"
      >
        <label className="col-span-2 text-sm">
          Profissional
          <select name="professionalId" className={`${inputClass} mt-1`}>
            {professionals.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        {[
          ["from", "Do dia", "date", true],
          ["to", "Até o dia", "date", false],
          ["start", "Início", "time", false],
          ["end", "Fim", "time", false],
        ].map(([name, label, type, required]) => (
          <label key={String(name)} className="text-sm">
            {label}
            <input
              name={String(name)}
              type={String(type)}
              required={Boolean(required)}
              min={type === "date" ? localDateKey() : undefined}
              className={`${inputClass} mt-1`}
            />
          </label>
        ))}
        <button className="accent-button col-span-2 rounded-xl px-4 py-2.5 text-sm font-bold">
          Abrir agenda
        </button>
      </form>
      {releases.length > 0 && (
        <ul className="mt-5 space-y-2 text-sm">
          {releases.map((release) => (
            <li
              key={release.id}
              className="flex items-center justify-between gap-3 border-b border-white/[0.05] pb-2"
            >
              <span>
                {short(release.day)} · {release.startTime}–{release.endTime}
                <span className="text-neutral-500">
                  {" "}
                  · {release.professional.name}
                </span>
              </span>
              <form action={closeAgenda.bind(null, barbershopId, release.id)}>
                <button className="text-xs text-neutral-400 underline hover:text-white">
                  Fechar
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
