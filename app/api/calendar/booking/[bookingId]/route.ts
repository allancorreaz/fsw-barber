import { getCurrentUser } from "@/app/_lib/auth";
import { calendarEvents } from "@/app/_lib/calendar";
import { icsResponse, toIcs } from "@/app/_lib/ics";

type Context = { params: Promise<{ bookingId: string }> };

/** Um horário só: para o próprio cliente ou a equipe daquela barbearia. */
export async function GET(_: Request, context: Context) {
  const { bookingId } = await context.params;
  const user = await getCurrentUser();
  if (!user) return new Response("Entre na sua conta.", { status: 401 });
  const frontDesk = user.memberships
    .filter((m) => m.role !== "BARBER")
    .map((m) => m.barbershopId);
  const events = await calendarEvents(
    {
      id: bookingId,
      OR: [
        { userId: user.id },
        { professional: { userId: user.id } },
        { barbershopId: { in: frontDesk } },
      ],
    },
    false,
  );
  if (!events.length) return new Response("Não encontrado.", { status: 404 });
  return icsResponse("horario", toIcs("Horário", events));
}
