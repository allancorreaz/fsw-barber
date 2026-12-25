import { removeFromWaitlist } from "@/app/dashboard/[barbershopId]/agenda/actions";
import { localDateKey } from "@/app/_lib/format";
import { db } from "@/app/_lib/prisma";

/** Quem quer vaga em um dia sem horário. A barbearia avisa o cliente. */
export async function Waitlist({ barbershopId }: { barbershopId: string }) {
  const entries = await db.waitlistEntry.findMany({
    where: { barbershopId, day: { gte: localDateKey() } },
    include: { user: { select: { name: true, email: true } } },
    orderBy: [{ day: "asc" }, { createdAt: "asc" }],
    take: 50,
  });
  if (entries.length === 0) return null;

  return (
    <details className="surface mb-6 rounded-2xl p-5">
      <summary className="cursor-pointer font-bold">
        Lista de espera ({entries.length})
      </summary>
      <ul className="mt-4 space-y-2 text-sm">
        {entries.map((entry) => (
          <li
            key={entry.id}
            className="flex items-center justify-between gap-3 border-b border-white/[0.05] pb-2"
          >
            <span>
              {entry.day.slice(8)}/{entry.day.slice(5, 7)} · {entry.user.name}
              <span className="block text-xs text-neutral-500">
                {entry.user.email}
              </span>
            </span>
            <form
              action={removeFromWaitlist.bind(null, barbershopId, entry.id)}
            >
              <button className="text-xs text-neutral-400 underline hover:text-white">
                Remover
              </button>
            </form>
          </li>
        ))}
      </ul>
    </details>
  );
}
