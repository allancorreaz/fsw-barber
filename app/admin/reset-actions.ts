"use server";

import { requirePlatformAdmin } from "@/app/_lib/access";
import { createResetLink } from "@/app/_lib/password-reset";

export async function generateResetLink(_: string, form: FormData) {
  await requirePlatformAdmin();
  const email = String(form.get("email") ?? "")
    .trim()
    .toLowerCase();
  return (await createResetLink(email)) ?? "Nenhuma conta com esse e-mail.";
}
