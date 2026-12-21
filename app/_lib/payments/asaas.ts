import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { safeEqualHex } from "@/app/_lib/crypto";
import {
  PaymentProviderError,
  type MerchantCredentials,
  type OneTimeStatus,
  type Payer,
  type PaymentInfo,
  type PaymentProvider,
  type RecurringInfo,
  type WebhookEvent,
} from "@/app/_lib/payments/types";

/**
 * Asaas: cada barbearia usa a PRÓPRIA conta Asaas e cola a chave de API no painel.
 * O dinheiro cai direto na conta dela. O cliente digita o cartão na fatura do Asaas.
 *
 * O webhook do Asaas não é assinado: ele manda de volta, no cabeçalho `asaas-access-token`,
 * o token que escolhemos ao criá-lo. Cada barbearia tem um token próprio; guardamos só o hash.
 */

const PROD = "https://api.asaas.com/v3";
const SANDBOX = "https://api-sandbox.asaas.com/v3";

/** Chaves de sandbox do Asaas contêm "_hmlg_". ASAAS_ENV força um ambiente, se preciso. */
export function asaasBaseUrl(apiKey: string) {
  if (process.env.ASAAS_ENV === "sandbox") return SANDBOX;
  if (process.env.ASAAS_ENV === "production") return PROD;
  return apiKey.includes("_hmlg_") ? SANDBOX : PROD;
}

async function asaasFetch<T>(
  apiKey: string,
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const response = await fetch(`${asaasBaseUrl(apiKey)}${path}`, {
    method: init.method ?? "GET",
    headers: {
      access_token: apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "FSWBarber/1.0",
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  const text = await response.text();
  const data = text ? (JSON.parse(text) as unknown) : null;
  if (!response.ok) {
    const errors = (data as { errors?: Array<{ description?: string }> } | null)
      ?.errors;
    const message =
      errors
        ?.map((error) => error.description)
        .filter(Boolean)
        .join(" ") || `HTTP ${response.status}`;
    throw new PaymentProviderError(`Asaas: ${message}`, response.status, data);
  }
  return data as T;
}

export const hashWebhookToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

/** Confere a chave e devolve os dados da conta. Lança erro se a chave for inválida. */
export async function verifyAsaasApiKey(apiKey: string) {
  const account = await asaasFetch<{
    name?: string;
    companyName?: string;
    walletId?: string;
  }>(apiKey, "/myAccount");
  return {
    name: account.companyName || account.name || "Conta Asaas",
    walletId: account.walletId ?? null,
    liveMode: asaasBaseUrl(apiKey) === PROD,
  };
}

const WEBHOOK_EVENTS = [
  "PAYMENT_CONFIRMED",
  "PAYMENT_RECEIVED",
  "PAYMENT_OVERDUE",
  "PAYMENT_REFUNDED",
  "PAYMENT_DELETED",
  "PAYMENT_CHARGEBACK_REQUESTED",
  "SUBSCRIPTION_DELETED",
  "SUBSCRIPTION_INACTIVATED",
];

/** Cria na conta da barbearia o webhook que avisa a plataforma sobre pagamentos. */
export async function registerAsaasWebhook(
  apiKey: string,
  url: string,
  email: string,
) {
  const token = randomBytes(36).toString("base64url");
  const webhook = await asaasFetch<{ id: string }>(apiKey, "/webhooks", {
    method: "POST",
    body: {
      name: "Plataforma de barbearias",
      url,
      email,
      enabled: true,
      interrupted: false,
      apiVersion: 3,
      authToken: token,
      sendType: "SEQUENTIALLY",
      events: WEBHOOK_EVENTS,
    },
  });
  return { webhookId: webhook.id, tokenHash: hashWebhookToken(token) };
}

export async function deleteAsaasWebhook(apiKey: string, webhookId: string) {
  await asaasFetch(apiKey, `/webhooks/${encodeURIComponent(webhookId)}`, {
    method: "DELETE",
  }).catch(() => undefined);
}

/** Reaproveita o cliente pelo CPF/CNPJ (ou e-mail) para não duplicar cadastros na conta da barbearia. */
async function ensureCustomer(apiKey: string, payer: Payer) {
  const document = payer.document?.replace(/\D/g, "");
  if (!document)
    throw new PaymentProviderError("Informe o CPF para gerar a cobrança.");
  const found = await asaasFetch<{ data?: Array<{ id: string }> }>(
    apiKey,
    `/customers?cpfCnpj=${document}&limit=1`,
  );
  if (found.data?.[0]) return found.data[0].id;
  const created = await asaasFetch<{ id: string }>(apiKey, "/customers", {
    method: "POST",
    body: {
      name: payer.name,
      email: payer.email,
      cpfCnpj: document,
      notificationDisabled: false,
    },
  });
  return created.id;
}

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(
    new Date(),
  );
const toDateKey = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(
    date,
  );

type AsaasPayment = {
  id: string;
  status?: string;
  value?: number;
  netValue?: number;
  billingType?: string;
  externalReference?: string | null;
  subscription?: string | null;
  dueDate?: string;
  confirmedDate?: string | null;
  paymentDate?: string | null;
  clientPaymentDate?: string | null;
  invoiceUrl?: string;
  deleted?: boolean;
};

const PAID = ["CONFIRMED", "RECEIVED", "RECEIVED_IN_CASH"];

function mapPaymentStatus(payment: AsaasPayment): OneTimeStatus {
  const status = payment.status ?? "";
  if (payment.deleted) return "cancelled";
  if (PAID.includes(status)) return "approved";
  if (
    [
      "REFUNDED",
      "REFUND_REQUESTED",
      "CHARGEBACK_REQUESTED",
      "CHARGEBACK_DISPUTE",
      "AWAITING_CHARGEBACK_REVERSAL",
    ].includes(status)
  )
    return "refunded";
  return "pending"; // PENDING, OVERDUE, AWAITING_RISK_ANALYSIS…
}

/** Datas do Asaas vêm como "AAAA-MM-DD" (horário de Brasília). */
const parseDate = (value?: string | null) =>
  value ? new Date(`${value.slice(0, 10)}T12:00:00-03:00`) : null;

function toPaymentInfo(payment: AsaasPayment): PaymentInfo {
  const method =
    payment.billingType === "PIX"
      ? "pix"
      : payment.billingType === "CREDIT_CARD"
        ? "credit_card"
        : (payment.billingType?.toLowerCase() ?? null);
  return {
    id: payment.id,
    status: mapPaymentStatus(payment),
    amount: Number(payment.value ?? 0),
    externalReference: payment.externalReference ?? null,
    method,
    paidAt: parseDate(
      payment.confirmedDate ?? payment.clientPaymentDate ?? payment.paymentDate,
    ),
    recurringId: payment.subscription ?? null,
  };
}

function addMonths(date: Date, months: number) {
  const result = new Date(date);
  const day = result.getDate();
  result.setMonth(result.getMonth() + months);
  if (result.getDate() < day) result.setDate(0);
  return result;
}

export const asaasProvider: PaymentProvider = {
  id: "asaas",
  displayName: "Asaas",
  connectMode: "api_key",
  requiresPayerDocument: true,

  async createRecurringCheckout(merchant: MerchantCredentials, input) {
    const customer = await ensureCustomer(merchant.accessToken, input.payer);
    const subscription = await asaasFetch<{ id: string }>(
      merchant.accessToken,
      "/subscriptions",
      {
        method: "POST",
        body: {
          customer,
          billingType: "CREDIT_CARD",
          cycle: "MONTHLY",
          value: Number(input.amount.toFixed(2)),
          nextDueDate:
            input.startDate && input.startDate > new Date()
              ? toDateKey(input.startDate)
              : today(),
          description: input.reason.slice(0, 500),
          externalReference: input.externalReference,
        },
      },
    );
    // A 1ª fatura traz a página onde o cliente digita o cartão; o Asaas guarda o cartão para os próximos meses.
    const payments = await asaasFetch<{ data?: AsaasPayment[] }>(
      merchant.accessToken,
      `/subscriptions/${encodeURIComponent(subscription.id)}/payments?limit=1`,
    );
    const invoiceUrl = payments.data?.[0]?.invoiceUrl;
    if (!invoiceUrl)
      throw new PaymentProviderError(
        "O Asaas não retornou a fatura da assinatura.",
      );
    return { id: subscription.id, checkoutUrl: invoiceUrl };
  },

  /**
   * O Asaas não diz "pago até quando" na assinatura. Calculamos pelas faturas:
   * ativa só depois da 1ª fatura paga, e o período vai até 1 mês após o vencimento da última paga.
   */
  async getRecurring(merchant, id): Promise<RecurringInfo> {
    const subscription = await asaasFetch<{
      id: string;
      status?: string;
      deleted?: boolean;
      externalReference?: string | null;
      value?: number;
    }>(merchant.accessToken, `/subscriptions/${encodeURIComponent(id)}`);
    const base = {
      id: subscription.id,
      externalReference: subscription.externalReference ?? null,
      amount: subscription.value ?? null,
    };
    if (
      subscription.deleted ||
      subscription.status === "INACTIVE" ||
      subscription.status === "EXPIRED"
    ) {
      return { ...base, status: "cancelled", nextPaymentDate: null };
    }
    const payments = await asaasFetch<{ data?: AsaasPayment[] }>(
      merchant.accessToken,
      `/subscriptions/${encodeURIComponent(id)}/payments?limit=24`,
    );
    const paid = (payments.data ?? [])
      .filter((payment) => PAID.includes(payment.status ?? ""))
      .map((payment) => parseDate(payment.dueDate))
      .filter((date): date is Date => date !== null)
      .sort((a, b) => b.getTime() - a.getTime());
    if (paid.length === 0)
      return { ...base, status: "pending", nextPaymentDate: null };
    return {
      ...base,
      status: "active",
      nextPaymentDate: addMonths(paid[0], 1),
    };
  },

  async cancelRecurring(merchant, id) {
    await asaasFetch(
      merchant.accessToken,
      `/subscriptions/${encodeURIComponent(id)}`,
      { method: "DELETE" },
    );
  },

  async getRecurringPayment(merchant, id) {
    return toPaymentInfo(
      await asaasFetch<AsaasPayment>(
        merchant.accessToken,
        `/payments/${encodeURIComponent(id)}`,
      ),
    );
  },

  async createOneTimeCheckout(merchant, input) {
    const customer = await ensureCustomer(merchant.accessToken, input.payer);
    const payment = await asaasFetch<AsaasPayment>(
      merchant.accessToken,
      "/payments",
      {
        method: "POST",
        body: {
          customer,
          billingType: "UNDEFINED", // o cliente escolhe Pix, cartão ou boleto na fatura
          value: Number(input.amount.toFixed(2)),
          dueDate: today(),
          description: input.title.slice(0, 500),
          externalReference: input.externalReference,
          callback: { successUrl: input.backUrl, autoRedirect: true },
        },
      },
    );
    if (!payment.invoiceUrl)
      throw new PaymentProviderError("O Asaas não retornou a fatura.");
    return { id: payment.id, checkoutUrl: payment.invoiceUrl };
  },

  async getPayment(merchant, id) {
    return toPaymentInfo(
      await asaasFetch<AsaasPayment>(
        merchant.accessToken,
        `/payments/${encodeURIComponent(id)}`,
      ),
    );
  },

  async parseWebhook(request, rawBody): Promise<WebhookEvent | null> {
    const token = request.headers.get("asaas-access-token");
    if (!token || token.length < 32) return null;
    let body: {
      id?: string;
      event?: string;
      payment?: { id?: string };
      subscription?: { id?: string };
    } = {};
    try {
      body = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      return null;
    }
    const event = body.event ?? "";
    const tokenHash = hashWebhookToken(token);
    // A conferência do token contra a conta acontece em merchantForWebhook (pelo hash).
    if (event.startsWith("PAYMENT_") && body.payment?.id) {
      return {
        eventId: body.id ?? `${event}:${body.payment.id}`,
        kind: "payment",
        resourceId: body.payment.id,
        merchantUserId: `asaas:${tokenHash}`,
        raw: body,
      };
    }
    if (event.startsWith("SUBSCRIPTION_") && body.subscription?.id) {
      return {
        eventId: body.id ?? `${event}:${body.subscription.id}`,
        kind: "recurring",
        resourceId: body.subscription.id,
        merchantUserId: `asaas:${tokenHash}`,
        raw: body,
      };
    }
    return {
      eventId: body.id ?? `${event}:${Date.now()}`,
      kind: "unknown",
      resourceId: "",
      merchantUserId: `asaas:${tokenHash}`,
      raw: body,
    };
  },
};

/** Token da plataforma (mensalidade das barbearias), quando a plataforma tiver conta Asaas própria. */
export function matchesPlatformWebhookToken(tokenHash: string) {
  const token = process.env.ASAAS_PLATFORM_WEBHOOK_TOKEN;
  return (
    Boolean(token) && safeEqualHex(hashWebhookToken(token as string), tokenHash)
  );
}
