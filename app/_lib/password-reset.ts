import "server-only";
import { randomBytes } from "node:crypto";
import { hashPassword, hashSessionToken } from "@/app/_lib/auth";
import { appUrl } from "@/app/_lib/config";
import { db } from "@/app/_lib/prisma";

const TTL_MS = 60 * 60 * 1000;
const PREFIX = "reset:";

/** Link de uso único, válido por 1 hora. No banco fica só o hash do token. */
export async function createResetLink(email: string) {
  const user = await db.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (!user) return null;
  const identifier = PREFIX + user.id;
  const token = randomBytes(32).toString("base64url");
  await db.verificationToken.deleteMany({ where: { identifier } });
  await db.verificationToken.create({
    data: {
      identifier,
      token: hashSessionToken(token),
      expires: new Date(Date.now() + TTL_MS),
    },
  });
  return `${appUrl()}/reset-password?token=${token}`;
}

export async function resetPassword(token: string, password: string) {
  const hashed = hashSessionToken(token);
  const passwordHash = await hashPassword(password);
  return db.$transaction(async (tx) => {
    const row = await tx.verificationToken.findUnique({
      where: { token: hashed },
    });
    if (!row || !row.identifier.startsWith(PREFIX) || row.expires <= new Date())
      return false;
    const { count } = await tx.verificationToken.deleteMany({
      where: { token: hashed },
    });
    if (!count) return false; // outro pedido usou o link primeiro
    const userId = row.identifier.slice(PREFIX.length);
    await tx.user.update({ where: { id: userId }, data: { passwordHash } });
    await tx.session.deleteMany({ where: { userId } });
    return true;
  });
}
