import { createHash } from "node:crypto";

/** Cookie que prova que a mensagem da URL foi criada por este servidor. */
export const FLASH_COOKIE = "fsw_flash";
export const FLASH_OPTIONS = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60,
} as const;

export const flashHash = (message: string) =>
  createHash("sha256").update(message).digest("hex");
