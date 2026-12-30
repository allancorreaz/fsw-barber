/** Lê um objeto JSON, sem o caractere nulo (o banco não aceita). Lança erro se não for objeto. */
const MAX_BODY_BYTES = 128 * 1024;

export async function readJson(
  request: Request,
): Promise<Record<string, unknown>> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) throw new Error("Corpo muito grande.");
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new Error("Corpo muito grande.");
  const body: unknown = JSON.parse(text, (_, value) =>
    typeof value === "string" ? value.replaceAll("\u0000", "") : value,
  );
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new Error("Corpo inválido.");
  return body as Record<string, unknown>;
}
