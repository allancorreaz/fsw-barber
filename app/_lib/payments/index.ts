import "server-only";
import { asaasProvider } from "@/app/_lib/payments/asaas";
import { mercadoPagoProvider } from "@/app/_lib/payments/mercadopago";
import type { PaymentProvider } from "@/app/_lib/payments/types";

/**
 * Provedor de pagamento ativo, escolhido por PAYMENT_PROVIDER ("asaas" ou "mercadopago").
 * Para adicionar outro (ex.: Celcoin): crie um arquivo que implemente `PaymentProvider`
 * e registre-o aqui.
 */
export function getPaymentProvider(): PaymentProvider {
  switch (process.env.PAYMENT_PROVIDER ?? "asaas") {
    case "asaas":
      return asaasProvider;
    case "mercadopago":
      return mercadoPagoProvider;
    default:
      throw new Error(
        `Provedor de pagamento desconhecido: ${process.env.PAYMENT_PROVIDER}`,
      );
  }
}

export * from "@/app/_lib/payments/types";

/** A barbearia recebe online pelo provedor ativo? (recebe os relacionamentos já carregados) */
export function hasOnlinePayments(shop: {
  paymentAccount?: { id: string } | null;
  mercadoPagoAccount?: { id: string } | null;
}) {
  return getPaymentProvider().connectMode === "api_key"
    ? Boolean(shop.paymentAccount)
    : Boolean(shop.mercadoPagoAccount);
}
