/** Lê um objeto JSON, sem o caractere nulo (o banco não aceita). Lança erro se não for objeto. */
export async function readJson(
  request: Request,
): Promise<Record<string, unknown>> {
  const body: unknown = JSON.parse(await request.text(), (_, value) =>
    typeof value === "string" ? value.replaceAll("\u0000", "") : value,
  );
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new Error("Corpo inválido.");
  return body as Record<string, unknown>;
}
