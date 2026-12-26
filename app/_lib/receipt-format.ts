// Montagem do e-mail do comprovante, sem banco nem rede, para poder testar.

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function receiptHtml(receipt: {
  shop: string;
  address: string;
  client: string;
  message?: string | null;
  lines: Array<[string, string]>;
}) {
  const e = escapeHtml;
  const rows = receipt.lines
    .map(
      ([label, value]) =>
        `<tr><td style="padding:6px 0;color:#666">${e(label)}</td><td style="padding:6px 0;text-align:right"><b>${e(value)}</b></td></tr>`,
    )
    .join("");
  const message = receipt.message
    ? `<p>${e(receipt.message).replaceAll("\n", "<br>")}</p>`
    : "";
  return `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#111"><h2 style="margin-bottom:4px">${e(receipt.shop)}</h2><p style="margin-top:0;color:#666">${e(receipt.address)}</p><p>Olá, ${e(receipt.client)}. Aqui está o seu comprovante.</p><table style="width:100%;border-collapse:collapse;border-top:1px solid #ddd;border-bottom:1px solid #ddd">${rows}</table>${message}<p style="font-size:12px;color:#999">Comprovante de atendimento. Este documento não tem valor fiscal.</p></div>`;
}
