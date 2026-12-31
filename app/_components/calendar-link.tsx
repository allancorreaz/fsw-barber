import { createCalendarLink } from "@/app/_components/calendar-actions";
import { inputClass } from "@/app/_components/dashboard-shell";
import { appUrl } from "@/app/_lib/config";
import { db } from "@/app/_lib/prisma";

type Props = {
  kind: "user" | "professional";
  id: string;
  returnTo: string;
  title: string;
};

/** Quem mostra este componente já conferiu que a pessoa pode ver o link. */
export async function CalendarLink({ kind, id, returnTo, title }: Props) {
  const where = { where: { id }, select: { calendarToken: true } } as const;
  const row =
    kind === "user"
      ? await db.user.findUnique(where)
      : await db.professional.findUnique(where);
  const token = row?.calendarToken;
  const url = token ? `${appUrl()}/api/calendar/${token}.ics` : "";
  const webcal = url.replace(/^https?:/, "webcal:");
  const link =
    "rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold";

  return (
    <section className="surface rounded-2xl p-5 text-sm">
      <h2 className="font-bold">{title}</h2>
      <p className="mt-1 text-neutral-400">
        Os horários aparecem no calendário do celular e se atualizam sozinhos.
        No Google Agenda a atualização pode levar algumas horas.
      </p>
      {token && (
        <>
          <div className="mt-3 flex flex-wrap gap-2">
            <a href={webcal} className={link}>
              Adicionar no iPhone
            </a>
            <a
              href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={link}
            >
              Adicionar no Google Agenda
            </a>
          </div>
          <label className="mt-3 block text-xs text-neutral-500">
            Ou copie este link (não compartilhe com outras pessoas)
            <input readOnly value={url} className={`${inputClass} mt-1`} />
          </label>
        </>
      )}
      <form
        action={createCalendarLink.bind(null, kind, id, returnTo)}
        className="mt-3"
      >
        <button className={token ? "text-xs underline" : link}>
          {token ? "Gerar um link novo" : "Criar link do calendário"}
        </button>
      </form>
    </section>
  );
}
