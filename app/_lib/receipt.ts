import "server-only";
import { decrypt } from "@/app/_lib/crypto";
import { brl, formatDateTime } from "@/app/_lib/format";
import { db } from "@/app/_lib/prisma";
import { receiptHtml } from "@/app/_lib/receipt-format";

const BREVO = "https://api.brevo.com/v3";

async function brevo(apiKey: string, path: string, body?: unknown) {
  const response = await fetch(`${BREVO}${path}`, {
    method: body ? "POST" : "GET",
    headers: { "api-key": apiKey, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8_000),
    cache: "no-store",
  }).catch(() => {
    throw new Error("A Brevo não respondeu. Tente de novo.");
  });
  if (response.ok) return;
  const error = (await response.json().catch(() => ({}))) as {
    message?: string;
  };
  throw new Error(
    `A Brevo recusou (${response.status}): ${(error.message ?? "confira a chave e o remetente").slice(0, 160)}`,
  );
}

export const verifyBrevoKey = (apiKey: string) => brevo(apiKey, "/account");

type Sender = {
  brevoKeyEnc: string | null;
  receiptSenderName: string | null;
  receiptSenderEmail: string | null;
};

export async function sendMail(
  shop: Sender,
  to: { email: string; name: string },
  subject: string,
  htmlContent: string,
) {
  if (!shop.brevoKeyEnc || !shop.receiptSenderEmail)
    throw new Error("Configure o e-mail em Configurações.");
  await brevo(decrypt(shop.brevoKeyEnc), "/smtp/email", {
    sender: {
      email: shop.receiptSenderEmail,
      name: shop.receiptSenderName || shop.receiptSenderEmail,
    },
    to: [to],
    subject,
    htmlContent,
  });
}

const METHOD: Record<string, string> = {
  pix: "Pix",
  cartao: "Cartão",
  dinheiro: "Dinheiro",
};

/** Envia o comprovante de um atendimento concluído desta barbearia. */
export async function sendReceipt(barbershopId: string, bookingId: string) {
  const booking = await db.booking.findFirst({
    where: { id: bookingId, barbershopId, status: "COMPLETED" },
    include: {
      user: { select: { name: true, email: true } },
      service: { select: { name: true } },
      professional: { select: { name: true } },
      payments: { where: { status: "CONFIRMED" } },
      barbershop: true,
    },
  });
  if (!booking)
    throw new Error("Só dá para enviar de um atendimento concluído.");
  const shop = booking.barbershop;
  if (shop.demoExpiresAt || booking.user.email.endsWith(".invalid"))
    throw new Error("A demonstração não envia e-mails.");
  const paid = booking.payments[0];
  const value = booking.coveredByPlan
    ? "Incluso no plano"
    : brl(booking.priceAtBooking);
  const lines: Array<[string, string]> = [
    ["Serviço", booking.service.name],
    ["Data", formatDateTime(booking.date)],
    ["Profissional", booking.professional?.name ?? "—"],
    ["Valor", value],
  ];
  if (!booking.coveredByPlan)
    lines.push([
      "Pagamento",
      paid ? (METHOD[paid.method ?? ""] ?? "Confirmado") : "Pendente",
    ]);

  // Marca antes de enviar: dois cliques não mandam dois e-mails.
  const claimed = await db.booking.updateMany({
    where: {
      id: booking.id,
      OR: [
        { receiptSentAt: null },
        { receiptSentAt: { lt: new Date(Date.now() - 60_000) } },
      ],
    },
    data: { receiptSentAt: new Date() },
  });
  if (!claimed.count)
    throw new Error("Comprovante enviado há pouco. Aguarde um minuto.");
  try {
    await sendMail(
      shop,
      { email: booking.user.email, name: booking.user.name },
      `Seu comprovante · ${shop.name}`,
      receiptHtml({
        shop: shop.name,
        address: shop.address,
        client: booking.user.name,
        message: shop.receiptMessage,
        lines,
      }),
    );
  } catch (error) {
    await db.booking.update({
      where: { id: booking.id },
      data: { receiptSentAt: booking.receiptSentAt },
    });
    throw error;
  }
}
