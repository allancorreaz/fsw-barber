"use server";

import { OWNER_ONLY, assertBarbershopRole } from "@/app/_lib/access";
import { runAction, text } from "@/app/_lib/actions";
import { appUrl } from "@/app/_lib/config";
import { decrypt, encrypt } from "@/app/_lib/crypto";
import { getPaymentProvider } from "@/app/_lib/payments";
import {
  deleteAsaasWebhook,
  registerAsaasWebhook,
  verifyAsaasApiKey,
} from "@/app/_lib/payments/asaas";
import { db } from "@/app/_lib/prisma";
import { sendMail, verifyBrevoKey } from "@/app/_lib/receipt";
import { receiptHtml } from "@/app/_lib/receipt-format";

function coordinate(value: string, min: number, max: number) {
  if (!value) return null;
  const number = Number(value.replace(",", "."));
  if (!Number.isFinite(number) || number < min || number > max)
    throw new Error("Coordenadas inválidas.");
  return number;
}

/** Converte endereço em coordenadas usando o Nominatim (OpenStreetMap). */
async function geocode(address: string) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", address);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "1");
  url.searchParams.set("countrycodes", "br");
  const response = await fetch(url, {
    headers: {
      "User-Agent": "BarberPlatform/1.0 (cadastro de barbearias)",
      "Accept-Language": "pt-BR",
    },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (!response.ok)
    throw new Error(
      "O serviço de mapas não respondeu. Tente usar a localização do celular.",
    );
  const [first] = (await response.json()) as Array<{
    lat: string;
    lon: string;
  }>;
  if (!first)
    throw new Error(
      "Endereço não encontrado no mapa. Confira o endereço ou use a localização do celular estando na barbearia.",
    );
  return { latitude: Number(first.lat), longitude: Number(first.lon) };
}

export async function updateBarbershopSettings(
  barbershopId: string,
  form: FormData,
) {
  await runAction(`/dashboard/${barbershopId}/settings`, async () => {
    await assertBarbershopRole(barbershopId, OWNER_ONLY, {
      allowSuspended: true,
    });
    const name = text(form, "name", 120);
    const address = text(form, "address", 240);
    if (name.length < 2) throw new Error("Informe o nome da barbearia.");
    if (address.length < 5) throw new Error("Informe o endereço completo.");
    const phones = text(form, "phones", 200)
      .split(/[,;\n]/)
      .map((phone) => phone.trim())
      .filter(Boolean)
      .slice(0, 3);
    const imageUrl = text(form, "imageUrl", 500);
    if (imageUrl && !/^https:\/\//.test(imageUrl))
      throw new Error("A imagem precisa ser um link https://.");

    let latitude = coordinate(text(form, "latitude", 30), -90, 90);
    let longitude = coordinate(text(form, "longitude", 30), -180, 180);
    if (form.get("intent") === "geocode")
      ({ latitude, longitude } = await geocode(address));

    await db.barbershop.update({
      where: { id: barbershopId },
      data: {
        name,
        address,
        phones,
        description: text(form, "description", 1000),
        imageUrl,
        latitude,
        longitude,
      },
    });
    return form.get("intent") === "geocode"
      ? "Localização encontrada pelo endereço e salva."
      : "Dados da barbearia salvos.";
  });
}

export async function disconnectMercadoPago(barbershopId: string) {
  await runAction(`/dashboard/${barbershopId}/settings`, async () => {
    await assertBarbershopRole(barbershopId, OWNER_ONLY, {
      allowSuspended: true,
    });
    await db.mercadoPagoAccount.deleteMany({ where: { barbershopId } });
    return "Mercado Pago desconectado. Novas assinaturas e pagamentos online ficam indisponíveis até conectar de novo.";
  });
}

/**
 * Asaas: a barbearia cola a chave de API da PRÓPRIA conta.
 * Conferimos a chave, criamos o webhook na conta dela e guardamos a chave cifrada.
 */
export async function connectAsaas(barbershopId: string, form: FormData) {
  await runAction(`/dashboard/${barbershopId}/settings`, async () => {
    const ctx = await assertBarbershopRole(barbershopId, OWNER_ONLY, {
      allowSuspended: true,
    });
    const apiKey = text(form, "apiKey", 400).replace(/\s+/g, "");
    if (!apiKey.startsWith("$aact_"))
      throw new Error(
        "Chave inválida. No Asaas, a chave de API começa com $aact_.",
      );
    let account;
    try {
      account = await verifyAsaasApiKey(apiKey);
    } catch {
      throw new Error(
        "O Asaas recusou essa chave. Confira se copiou a chave inteira.",
      );
    }
    const previous = await db.paymentAccount.findUnique({
      where: { barbershopId },
    });
    if (previous?.webhookId)
      await deleteAsaasWebhook(decrypt(previous.apiKeyEnc), previous.webhookId);
    const webhook = await registerAsaasWebhook(
      apiKey,
      `${appUrl()}/api/webhooks/payments`,
      ctx.user.email,
    );
    const data = {
      provider: "asaas",
      apiKeyEnc: encrypt(apiKey),
      accountName: account.name,
      walletId: account.walletId,
      webhookId: webhook.webhookId,
      webhookTokenHash: webhook.tokenHash,
      liveMode: account.liveMode,
    };
    await db.paymentAccount.upsert({
      where: { barbershopId },
      create: { barbershopId, ...data },
      update: data,
    });
    return account.liveMode
      ? `Asaas conectado (${account.name}). Os clientes já podem assinar os planos.`
      : `Asaas de TESTE conectado (${account.name}). Nenhuma cobrança real será feita.`;
  });
}

export async function disconnectPaymentAccount(barbershopId: string) {
  await runAction(`/dashboard/${barbershopId}/settings`, async () => {
    await assertBarbershopRole(barbershopId, OWNER_ONLY, {
      allowSuspended: true,
    });
    const account = await db.paymentAccount.findUnique({
      where: { barbershopId },
    });
    if (account?.webhookId)
      await deleteAsaasWebhook(decrypt(account.apiKeyEnc), account.webhookId);
    await db.paymentAccount.deleteMany({ where: { barbershopId } });
    return `${getPaymentProvider().displayName} desconectado. Novas assinaturas e pagamentos online ficam indisponíveis até conectar de novo.`;
  });
}

export async function saveBookingRules(barbershopId: string, form: FormData) {
  await runAction(`/dashboard/${barbershopId}/settings`, async () => {
    await assertBarbershopRole(barbershopId, OWNER_ONLY);
    const number = (name: string, max: number) => {
      const value = Number(text(form, name, 6));
      if (!Number.isInteger(value) || value < 0 || value > max)
        throw new Error("Informe números válidos nas regras.");
      return value;
    };
    await db.barbershop.update({
      where: { id: barbershopId },
      data: {
        minNoticeMinutes: number("minNoticeMinutes", 1440),
        noShowLimit: number("noShowLimit", 20),
        requestExpiryHours: number("requestExpiryHours", 168),
      },
    });
    return "Regras salvas.";
  });
}

export async function saveReceiptSettings(
  barbershopId: string,
  form: FormData,
) {
  await runAction(`/dashboard/${barbershopId}/settings`, async () => {
    const { user } = await assertBarbershopRole(barbershopId, OWNER_ONLY, {
      allowSuspended: true,
    });
    const shop = await db.barbershop.findUniqueOrThrow({
      where: { id: barbershopId },
    });
    if (form.get("intent") === "disconnect") {
      await db.barbershop.update({
        where: { id: barbershopId },
        data: { brevoKeyEnc: null, receiptEnabled: false },
      });
      return "E-mail desconectado.";
    }
    const apiKey = text(form, "brevoKey", 200);
    const receiptSenderEmail = text(form, "senderEmail", 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(receiptSenderEmail))
      throw new Error("Informe o e-mail remetente verificado na Brevo.");
    if (apiKey) await verifyBrevoKey(apiKey);
    else if (!shop.brevoKeyEnc)
      throw new Error("Cole a chave de API da Brevo.");
    const data = {
      receiptSenderEmail,
      receiptSenderName: text(form, "senderName", 80) || shop.name,
      receiptMessage: text(form, "message", 500) || null,
      receiptEnabled: form.get("enabled") === "on",
      brevoKeyEnc: apiKey ? encrypt(apiKey) : shop.brevoKeyEnc,
    };
    await db.barbershop.update({ where: { id: barbershopId }, data });
    if (form.get("intent") !== "test") return "Comprovante configurado.";
    // O teste só vai para o e-mail de quem está configurando.
    await sendMail(
      data,
      { email: user.email, name: user.name },
      `Teste · ${shop.name}`,
      receiptHtml({
        shop: shop.name,
        address: shop.address,
        client: user.name,
        message: data.receiptMessage,
        lines: [
          ["Serviço", "Corte de teste"],
          ["Valor", "R$ 40,00"],
        ],
      }),
    );
    return `E-mail de teste enviado para ${user.email}. Confira também o spam.`;
  });
}
