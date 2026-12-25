import "server-only";
import { db } from "@/app/_lib/prisma";

// O Google dá 1.000 buscas grátis por mês nesta faixa; paramos antes, com folga.
export const GOOGLE_MONTHLY_LIMIT = 900;

/** O mês de cobrança do Google vira à meia-noite do horário do Pacífico. */
function usageKey(date = new Date()) {
  const month = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
  }).format(date);
  return `google-places:${month}`;
}

/**
 * Reserva uma busca ANTES de chamar o Google. Um único comando no banco, então duas
 * buscas simultâneas não passam do limite. Devolve false quando o mês já esgotou.
 */
export async function reserveGoogleSearch() {
  const rows = await db.$queryRaw<Array<{ count: number }>>`
    INSERT INTO "ApiUsage" ("key", "count") VALUES (${usageKey()}, 1)
    ON CONFLICT ("key") DO UPDATE SET "count" = "ApiUsage"."count" + 1
    WHERE "ApiUsage"."count" < ${GOOGLE_MONTHLY_LIMIT}
    RETURNING "count"`;
  return rows.length > 0;
}
