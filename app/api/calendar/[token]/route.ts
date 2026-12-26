import { calendarEvents } from "@/app/_lib/calendar";
import { icsResponse, toIcs } from "@/app/_lib/ics";
import { db } from "@/app/_lib/prisma";

type Context = { params: Promise<{ token: string }> };

/**
 * Assinatura de calendário. O celular não faz login, então o segredo é o próprio
 * link: aleatório, longo e trocável a qualquer momento.
 */
export async function GET(_: Request, context: Context) {
  const token = (await context.params).token.replace(/\.ics$/, "");
  if (!/^[\w-]{32}$/.test(token))
    return new Response("Não encontrado.", { status: 404 });
  const professional = await db.professional.findUnique({
    where: { calendarToken: token },
    select: { id: true, name: true },
  });
  if (professional)
    return icsResponse(
      "agenda",
      toIcs(
        `Agenda de ${professional.name}`,
        await calendarEvents({ professionalId: professional.id }, true),
      ),
    );
  const user = await db.user.findUnique({
    where: { calendarToken: token },
    select: { id: true },
  });
  if (!user) return new Response("Não encontrado.", { status: 404 });
  return icsResponse(
    "meus-horarios",
    toIcs("Meus horários", await calendarEvents({ userId: user.id }, false)),
  );
}
