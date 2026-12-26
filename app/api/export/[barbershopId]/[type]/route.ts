import { MANAGEMENT, assertBarbershopRole } from "@/app/_lib/access";
import { csvResponse, toCsv } from "@/app/_lib/csv";
import { exportData } from "@/app/_lib/export";
import { localDateKey } from "@/app/_lib/format";

type Context = { params: Promise<{ barbershopId: string; type: string }> };

/** Só proprietário e gerente. Vale mesmo com a mensalidade atrasada: os dados são deles. */
export async function GET(_: Request, context: Context) {
  const { barbershopId, type } = await context.params;
  try {
    await assertBarbershopRole(barbershopId, MANAGEMENT, {
      allowSuspended: true,
    });
  } catch {
    return new Response("Sem permissão.", { status: 403 });
  }
  const data = await exportData(type, barbershopId);
  if (!data) return new Response("Não encontrado.", { status: 404 });
  return csvResponse(
    `${type}-${localDateKey()}`,
    toCsv(data.columns, data.rows),
  );
}
