"use server";

import { OWNER_ONLY, assertBarbershopRole } from "@/app/_lib/access";
import { runAction, text } from "@/app/_lib/actions";
import { assertAccepted, recordConsent } from "@/app/_lib/consent";
import {
  changeSaasPlan,
  startSaasPixCheckout,
  startSaasRecurringCheckout,
  syncSaasSubscription,
} from "@/app/_lib/checkout";

const path = (id: string) => `/dashboard/${id}/billing`;

export async function subscribeSaasWithCard(
  barbershopId: string,
  form: FormData,
) {
  await runAction(path(barbershopId), async () => {
    const { user } = await assertBarbershopRole(barbershopId, OWNER_ONLY, {
      allowSuspended: true,
    });
    assertAccepted(form);
    await recordConsent(user.id);
    return {
      redirectTo: await startSaasRecurringCheckout(
        barbershopId,
        { email: user.email, name: user.name },
        text(form, "document", 20),
      ),
    };
  });
}

export async function paySaasWithPix(barbershopId: string, form: FormData) {
  await runAction(path(barbershopId), async () => {
    const { user } = await assertBarbershopRole(barbershopId, OWNER_ONLY, {
      allowSuspended: true,
    });
    assertAccepted(form);
    await recordConsent(user.id);
    return {
      redirectTo: await startSaasPixCheckout(
        barbershopId,
        { email: user.email, name: user.name },
        text(form, "document", 20),
      ),
    };
  });
}

export async function refreshSaasStatus(barbershopId: string) {
  await runAction(path(barbershopId), async () => {
    await assertBarbershopRole(barbershopId, OWNER_ONLY, {
      allowSuspended: true,
    });
    await syncSaasSubscription(barbershopId);
    return "Status atualizado.";
  });
}

export async function choosePlan(barbershopId: string, form: FormData) {
  await runAction(path(barbershopId), async () => {
    await assertBarbershopRole(barbershopId, OWNER_ONLY, {
      allowSuspended: true,
    });
    const name = await changeSaasPlan(barbershopId, text(form, "planId", 60));
    return `Plano alterado para ${name}.`;
  });
}
