import "server-only";
import { db } from "./prisma";
import { LEGAL } from "./legal";

export const CONSENT_ERROR =
  "Marque a caixa de aceite dos Termos de Uso e da Política de Privacidade.";

export function assertAccepted(form: FormData) {
  if (form.get("accept") !== "on") throw new Error(CONSENT_ERROR);
}

export async function recordConsent(userId: string) {
  await db.user.update({
    where: { id: userId },
    data: { acceptedTermsAt: new Date(), acceptedTermsVersion: LEGAL.version },
  });
}
