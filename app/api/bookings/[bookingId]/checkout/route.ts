import { readJson } from "@/app/_lib/body";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/app/_lib/auth";
import { startServiceCheckout } from "@/app/_lib/checkout";

type Context = { params: Promise<{ bookingId: string }> };

/** Gera o link de pagamento (Pix ou cartão) de um serviço avulso. */
export async function POST(request: Request, context: Context) {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json({ error: "Entre na sua conta." }, { status: 401 });
  const { bookingId } = await context.params;
  try {
    const body = (await readJson(request).catch(() => ({}))) as {
      document?: unknown;
    };
    const document =
      typeof body.document === "string"
        ? body.document.slice(0, 20)
        : undefined;
    const url = await startServiceCheckout(user.id, bookingId, document);
    return NextResponse.json({ url });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Não foi possível gerar o pagamento.",
      },
      { status: 400 },
    );
  }
}
