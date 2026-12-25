import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/app/_lib/prisma";

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;

/** Chave por e-mail + IP: quem ataca não consegue travar o dono da conta em outro lugar. */
export function loginKey(email: string, request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "";
  return createHash("sha256").update(`${email}|${ip}`).digest("hex");
}

export async function isBlocked(key: string) {
  const row = await db.loginThrottle.findUnique({ where: { key } });
  return Boolean(
    row && row.resetAt > new Date() && row.failures >= MAX_FAILURES,
  );
}

export async function recordFailure(key: string) {
  const now = new Date();
  const resetAt = new Date(now.getTime() + WINDOW_MS);
  await db.loginThrottle.deleteMany({ where: { key, resetAt: { lte: now } } });
  await db.loginThrottle.upsert({
    where: { key },
    create: { key, failures: 1, resetAt },
    update: { failures: { increment: 1 } },
  });
}

export async function clearFailures(key: string) {
  await db.loginThrottle.deleteMany({ where: { key } });
}

const MAX_SIGNUPS = 10;
const SIGNUP_WINDOW_MS = 60 * 60 * 1000;

/** Conta um cadastro para este IP. Devolve false depois de 10 na mesma hora. */
export async function allowSignup(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "";
  const key = createHash("sha256").update(`cadastro|${ip}`).digest("hex");
  const now = new Date();
  await db.loginThrottle.deleteMany({ where: { key, resetAt: { lte: now } } });
  const row = await db.loginThrottle.upsert({
    where: { key },
    create: {
      key,
      failures: 1,
      resetAt: new Date(now.getTime() + SIGNUP_WINDOW_MS),
    },
    update: { failures: { increment: 1 } },
  });
  return row.failures <= MAX_SIGNUPS;
}
