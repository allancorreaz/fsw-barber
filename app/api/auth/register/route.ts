import { readJson } from "@/app/_lib/body";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { isStrongPassword, PASSWORD_HINT } from "@/app/_lib/password";
import { db } from "@/app/_lib/prisma";
import { CONSENT_ERROR } from "@/app/_lib/consent";
import { LEGAL } from "@/app/_lib/legal";
import { allowSignup } from "@/app/_lib/throttle";
import { createUserSession, hashPassword } from "@/app/_lib/auth";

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
  const data = payload as {
    name?: unknown;
    email?: unknown;
    password?: unknown;
    accept?: unknown;
  };
  const name = typeof data.name === "string" ? data.name.trim() : "";
  const email =
    typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
  const password = typeof data.password === "string" ? data.password : "";

  if (
    name.length < 2 ||
    name.length > 100 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 254
  ) {
    return NextResponse.json(
      { error: "Informe nome e e-mail válidos." },
      { status: 400 },
    );
  }
  if (data.accept !== "on") {
    return NextResponse.json({ error: CONSENT_ERROR }, { status: 400 });
  }
  if (!isStrongPassword(password)) {
    return NextResponse.json({ error: PASSWORD_HINT }, { status: 400 });
  }

  try {
    if (!(await allowSignup(request)))
      return NextResponse.json(
        { error: "Muitos cadastros deste acesso. Tente de novo em 1 hora." },
        { status: 429 },
      );
    const existing = await db.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing)
      return NextResponse.json(
        { error: "Este e-mail já possui cadastro. Entre na sua conta." },
        { status: 409 },
      );
    const user = await db.user.create({
      data: {
        name,
        email,
        passwordHash: await hashPassword(password),
        acceptedTermsAt: new Date(),
        acceptedTermsVersion: LEGAL.version,
      },
      select: { id: true, name: true, email: true },
    });
    await createUserSession(user.id);
    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Este e-mail já possui cadastro." },
        { status: 409 },
      );
    }
    console.error("Registration failed:", error);
    return NextResponse.json(
      { error: "Não foi possível criar sua conta agora." },
      { status: 500 },
    );
  }
}
