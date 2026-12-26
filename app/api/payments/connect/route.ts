import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { requireBarbershopRole } from "@/app/_lib/auth";
import { appUrl, isMercadoPagoConfigured } from "@/app/_lib/config";
import { signPayload } from "@/app/_lib/crypto";
import { FLASH_COOKIE, FLASH_OPTIONS, flashHash } from "@/app/_lib/flash-hash";
import { getPaymentProvider } from "@/app/_lib/payments";

/** Inicia a conexão da conta Mercado Pago da barbearia (OAuth). Somente o proprietário. */
export async function GET(request: Request) {
  const barbershopId =
    new URL(request.url).searchParams.get("barbershopId") ?? "";
  const { user, membership } = await requireBarbershopRole(barbershopId, [
    "OWNER",
  ]);
  if (!user)
    return NextResponse.redirect(
      new URL(`/login?next=/dashboard/${barbershopId}/settings`, appUrl()),
    );
  if (!membership)
    return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
  if (!isMercadoPagoConfigured()) {
    const message = "Integração não configurada.";
    const response = NextResponse.redirect(
      new URL(
        `/dashboard/${barbershopId}/settings?error=${encodeURIComponent(message)}`,
        appUrl(),
      ),
    );
    response.cookies.set(FLASH_COOKIE, flashHash(message), FLASH_OPTIONS);
    return response;
  }
  const provider = getPaymentProvider();
  if (!provider.getConnectUrl) {
    return NextResponse.redirect(
      new URL(`/dashboard/${barbershopId}/settings`, appUrl()),
    );
  }
  const state = signPayload(
    { b: barbershopId, u: user.id, n: randomBytes(8).toString("hex") },
    15 * 60,
  );
  return NextResponse.redirect(
    provider.getConnectUrl(state, `${appUrl()}/api/payments/callback`),
  );
}
