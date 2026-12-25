import { cookies } from "next/headers";
import { Notice } from "@/app/_components/dashboard-shell";
import { FLASH_COOKIE, flashHash } from "@/app/_lib/flash-hash";

/** Mostra a mensagem de ?ok= ou ?error=, somente se foi o próprio sistema que a criou. */
export async function Flash({ ok, error }: { ok?: string; error?: string }) {
  const message = error || ok;
  if (!message) return null;
  const proof = (await cookies()).get(FLASH_COOKIE)?.value;
  if (proof !== flashHash(message)) return null;
  return (
    <div className="mb-6">
      <Notice tone={error ? "error" : "success"}>{message}</Notice>
    </div>
  );
}
