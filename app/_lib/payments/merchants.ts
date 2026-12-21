import "server-only";
import { mercadoPagoConfig } from "@/app/_lib/config";
import { decrypt, encrypt } from "@/app/_lib/crypto";
import { matchesPlatformWebhookToken } from "@/app/_lib/payments/asaas";
import { db } from "@/app/_lib/prisma";
import {
  getPaymentProvider,
  PaymentProviderError,
  type MerchantCredentials,
  type OAuthTokens,
} from "@/app/_lib/payments";

/** Renova o token quando faltar menos que isso para expirar. */
const REFRESH_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** Credencial da conta da plataforma (recebe a mensalidade das barbearias), conforme o provedor ativo. */
function platformToken() {
  return getPaymentProvider().id === "asaas"
    ? (process.env.ASAAS_PLATFORM_API_KEY ?? "")
    : mercadoPagoConfig().platformAccessToken;
}

/** Conta da plataforma: recebe a mensalidade das barbearias. */
export function platformMerchant(): MerchantCredentials {
  const token = platformToken();
  if (!token)
    throw new PaymentProviderError(
      "Cobrança automática da plataforma não configurada.",
    );
  return { accessToken: token };
}

export function isPlatformBillingConfigured() {
  return Boolean(platformToken());
}

export async function saveBarbershopConnection(
  barbershopId: string,
  tokens: OAuthTokens,
) {
  const data = {
    mpUserId: tokens.merchantUserId,
    accessTokenEnc: encrypt(tokens.accessToken),
    refreshTokenEnc: tokens.refreshToken ? encrypt(tokens.refreshToken) : null,
    publicKey: tokens.publicKey,
    liveMode: tokens.liveMode,
    expiresAt: tokens.expiresAt,
  };
  await db.mercadoPagoAccount.upsert({
    where: { barbershopId },
    create: { barbershopId, ...data },
    update: data,
  });
}

/** A barbearia já conectou a conta do provedor ativo? */
export async function isBarbershopConnected(barbershopId: string) {
  if (getPaymentProvider().connectMode === "api_key") {
    return Boolean(
      await db.paymentAccount.findFirst({
        where: { barbershopId, provider: getPaymentProvider().id },
        select: { id: true },
      }),
    );
  }
  return Boolean(
    await db.mercadoPagoAccount.findUnique({
      where: { barbershopId },
      select: { id: true },
    }),
  );
}

/** Credencial da barbearia conectada (no Mercado Pago, renova o token automaticamente quando perto de vencer). */
export async function barbershopMerchant(
  barbershopId: string,
): Promise<MerchantCredentials | null> {
  const provider = getPaymentProvider();
  if (provider.connectMode === "api_key") {
    const account = await db.paymentAccount.findFirst({
      where: { barbershopId, provider: provider.id },
    });
    return account ? { accessToken: decrypt(account.apiKeyEnc) } : null;
  }
  const account = await db.mercadoPagoAccount.findUnique({
    where: { barbershopId },
  });
  if (!account) return null;

  const nearExpiry =
    account.expiresAt &&
    account.expiresAt.getTime() - Date.now() < REFRESH_WINDOW_MS;
  if (nearExpiry && account.refreshTokenEnc && provider.refreshConnection) {
    try {
      const tokens = await provider.refreshConnection(
        decrypt(account.refreshTokenEnc),
      );
      await saveBarbershopConnection(barbershopId, tokens);
      return { accessToken: tokens.accessToken };
    } catch (error) {
      console.error(
        "Falha ao renovar token do Mercado Pago",
        barbershopId,
        error,
      );
      if (account.expiresAt && account.expiresAt < new Date()) return null;
    }
  }
  return { accessToken: decrypt(account.accessTokenEnc) };
}

/** Descobre de quem é um evento de webhook: de uma barbearia conectada ou da plataforma. */
export async function merchantForWebhook(merchantUserId: string | null) {
  // Asaas: o evento é identificado pelo hash do token que cada conta recebeu ao criar o webhook.
  if (merchantUserId?.startsWith("asaas:")) {
    const tokenHash = merchantUserId.slice("asaas:".length);
    const account = await db.paymentAccount.findUnique({
      where: { webhookTokenHash: tokenHash },
      select: { barbershopId: true },
    });
    if (account) {
      const credentials = await barbershopMerchant(account.barbershopId);
      return credentials
        ? { credentials, barbershopId: account.barbershopId as string | null }
        : null;
    }
    if (
      matchesPlatformWebhookToken(tokenHash) &&
      isPlatformBillingConfigured()
    ) {
      return { credentials: platformMerchant(), barbershopId: null };
    }
    return null; // token desconhecido: evento recusado
  }
  if (merchantUserId) {
    const account = await db.mercadoPagoAccount.findFirst({
      where: { mpUserId: merchantUserId },
      select: { barbershopId: true },
    });
    if (account) {
      const credentials = await barbershopMerchant(account.barbershopId);
      if (credentials)
        return {
          credentials,
          barbershopId: account.barbershopId as string | null,
        };
    }
  }
  if (!isPlatformBillingConfigured()) return null;
  return { credentials: platformMerchant(), barbershopId: null };
}
