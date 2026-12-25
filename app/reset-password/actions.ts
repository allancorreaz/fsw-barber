"use server";

import { redirect } from "next/navigation";
import { text } from "@/app/_lib/actions";
import { isStrongPassword } from "@/app/_lib/password";
import { resetPassword } from "@/app/_lib/password-reset";

export async function submitReset(form: FormData) {
  const token = text(form, "token", 100);
  const password = String(form.get("password") ?? "");
  const back = `/reset-password?token=${encodeURIComponent(token)}`;
  if (!isStrongPassword(password)) redirect(`${back}&error=senha`);
  if (!(await resetPassword(token, password))) redirect(`${back}&error=link`);
  redirect("/login");
}
