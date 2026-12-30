import { readJson } from "@/app/_lib/body";
import { NextResponse } from "next/server";
import {
  clearFailures,
  isBlocked,
  loginKey,
  recordFailure,
} from "@/app/_lib/throttle";
import { db } from "@/app/_lib/prisma";
import { createUserSession, verifyPassword } from "@/app/_lib/auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await readJson(request);
  } catch {
    return NextResponse.json(
      { error: "Corpo da solicitação inválido." },
      { status: 400 },
    );
  }
  const data = payload as { email?: unknown; password?: unknown };
  const email =
    typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
  const password = typeof data.password === "string" ? data.password : "";
  if (!email || !password || email.length > 254 || password.length > 128) {
    return NextResponse.json(
      { error: "Informe e-mail e senha." },
      { status: 400 },
    );
  }

  try {
    const key = loginKey(email, request);
    if (await isBlocked(key)) {
      return NextResponse.json(
        { error: "Muitas tentativas. Aguarde 15 minutos." },
        { status: 429 },
      );
    }
    const user = await db.user.findUnique({
      where: { email },
      select: { id: true, name: true, email: true, passwordHash: true },
    });
    // Sem conta, confere contra um hash fictício: o tempo de resposta não
    // revela se o e-mail está cadastrado.
    const DUMMY_HASH =
      "scrypt:00000000000000000000000000000000:" +
      "00".repeat(64);
    const passwordOk = await verifyPassword(
      password,
      user?.passwordHash ?? DUMMY_HASH,
    );
    if (!user?.passwordHash || !passwordOk) {
      await recordFailure(key);
      return NextResponse.json(
        { error: "E-mail ou senha incorretos." },
        { status: 401 },
      );
    }
    await clearFailures(key);
    await createUserSession(user.id);
    return NextResponse.json({
      user: { id: user.id, name: user.name, email: user.email },
    });
  } catch (error) {
    console.error("Login failed:", error);
    return NextResponse.json(
      { error: "Não foi possível entrar agora." },
      { status: 500 },
    );
  }
}
