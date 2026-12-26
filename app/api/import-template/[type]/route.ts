import { isImportType, templateCsv } from "@/app/_lib/import-format";

type Context = { params: Promise<{ type: string }> };

/** Modelo de importação: só cabeçalho e exemplos fictícios, sem dados de ninguém. */
export async function GET(_: Request, context: Context) {
  const { type } = await context.params;
  if (!isImportType(type))
    return new Response("Modelo não encontrado.", { status: 404 });
  return new Response(templateCsv(type), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="modelo-${type}.csv"`,
    },
  });
}
