import { NextResponse } from "next/server";
import { ALL_STAFF, assertBarbershopRole } from "@/app/_lib/access";
import {
  assistantAnswer,
  assistantExecute,
  assistantUndo,
  plansReply,
  systemReply,
  type PendingAction,
  type UndoAction,
} from "@/app/_lib/assistant-data";
import { parseAssistantIntent } from "@/app/_lib/assistant-intents";
import { getCurrentUser } from "@/app/_lib/auth";
import { readJson } from "@/app/_lib/body";
import { localDateKey } from "@/app/_lib/format";

const fail = (status: number, error: string) =>
  NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

const text = (value: unknown, max: number) =>
  typeof value === "string" && value.length <= max ? value : "";

function parsePending(value: unknown): PendingAction | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (item.type === "complete-booking" && text(item.bookingId, 60))
    return {
      type: "complete-booking",
      bookingId: text(item.bookingId, 60),
      summary: text(item.summary, 300),
    };
  if (
    item.type === "create-booking" &&
    text(item.clientId, 60) &&
    text(item.serviceId, 60) &&
    text(item.professionalId, 60) &&
    /^\d{4}-\d{2}-\d{2}T/.test(text(item.dateISO, 40))
  )
    return {
      type: "create-booking",
      summary: text(item.summary, 300),
      clientId: text(item.clientId, 60),
      serviceId: text(item.serviceId, 60),
      professionalId: text(item.professionalId, 60),
      dateISO: text(item.dateISO, 40),
    };
  return null;
}

function parseUndo(value: unknown): UndoAction | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (item.type === "cancel-booking" && text(item.bookingId, 60))
    return { type: "cancel-booking", bookingId: text(item.bookingId, 60) };
  if (
    item.type === "revert-booking" &&
    text(item.bookingId, 60) &&
    text(item.previousStatus, 20)
  )
    return {
      type: "revert-booking",
      bookingId: text(item.bookingId, 60),
      previousStatus: text(item.previousStatus, 20),
    };
  return null;
}

/**
 * Assistente por regras. Público só explica o sistema e os planos (valores
 * reais do banco). Dado da barbearia e qualquer alteração exigem login,
 * vínculo ativo com a barbearia e o perfil certo, revalidados aqui.
 */
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await readJson(request);
  } catch {
    return fail(400, "Corpo da solicitação inválido.");
  }
  const question = text(body.question, 500).trim();
  const barbershopId = text(body.barbershopId, 60);
  const pending = parsePending(body.pending);
  const undo = parseUndo(body.undo);

  try {
    if (!barbershopId && !pending && !undo) {
      const intent = parseAssistantIntent(question, localDateKey());
      if (intent.kind === "planos")
        return NextResponse.json(await plansReply(), {
          headers: { "Cache-Control": "no-store" },
        });
      if (intent.kind === "sistema")
        return NextResponse.json(systemReply(), {
          headers: { "Cache-Control": "no-store" },
        });
      return fail(
        401,
        "Para ver dados da barbearia, entre no painel. Aqui fora eu explico o sistema e os planos.",
      );
    }
    if (!barbershopId) return fail(400, "Barbearia não informada.");
    const user = await getCurrentUser();
    if (!user) return fail(401, "Sua sessão expirou. Entre novamente.");
    const { membership } = await assertBarbershopRole(barbershopId, ALL_STAFF);
    const roles = user.memberships
      .filter((item) => item.barbershopId === barbershopId)
      .map((item) => item.role);
    const ctx = { barbershopId, userId: user.id, roles };
    void membership;
    const reply = pending
      ? await assistantExecute(ctx, pending)
      : undo
        ? await assistantUndo(ctx, undo)
        : question
          ? await assistantAnswer(ctx, question)
          : null;
    if (!reply) return fail(422, "Não entendi esse pedido.");
    return NextResponse.json(reply, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return fail(
      400,
      error instanceof Error ? error.message : "Não consegui concluir.",
    );
  }
}
