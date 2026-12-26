"use server";

import { runAction, text } from "@/app/_lib/actions";
import { getCurrentUser } from "@/app/_lib/auth";
import { newCalendarToken } from "@/app/_lib/calendar";
import { db } from "@/app/_lib/prisma";

/** Cria ou troca o link secreto. Trocar faz o link antigo parar de funcionar. */
export async function createCalendarLink(
  kind: "user" | "professional",
  id: string,
  returnTo: string,
  form: FormData,
) {
  const path = text(form, "path", 1) ? "/account" : returnTo;
  await runAction(
    /^\/(account|dashboard\/[\w-]+\/[\w/-]+)$/.test(path) ? path : "/account",
    async () => {
      const user = await getCurrentUser();
      if (!user) throw new Error("Sua sessão expirou. Entre novamente.");
      const calendarToken = newCalendarToken();
      if (kind === "user") {
        await db.user.update({
          where: { id: user.id },
          data: { calendarToken },
        });
      } else {
        const managed = user.memberships
          .filter((m) => m.role === "OWNER" || m.role === "MANAGER")
          .map((m) => m.barbershopId);
        const changed = await db.professional.updateMany({
          where: {
            id,
            OR: [{ userId: user.id }, { barbershopId: { in: managed } }],
          },
          data: { calendarToken },
        });
        if (!changed.count) throw new Error("Você não pode criar esse link.");
      }
      return "Link do calendário criado.";
    },
  );
}
