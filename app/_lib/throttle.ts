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
