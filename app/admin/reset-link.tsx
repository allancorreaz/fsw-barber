"use client";

import { useActionState } from "react";
import { generateResetLink } from "./reset-actions";

export function ResetLinkForm() {
  const [result, action, pending] = useActionState(generateResetLink, "");
  return (
    <form action={action} className="surface mt-8 space-y-3 rounded-2xl p-5">
      <h2 className="font-bold">Link para redefinir senha</h2>
      <p className="text-xs text-neutral-500">
        Confirme que é a própria pessoa e envie o link só para ela. Vale 1 hora.
      </p>
      <input
        type="email"
        name="email"
        required
        placeholder="E-mail da conta"
        aria-label="E-mail da conta"
        className="w-full rounded-xl border border-white/10 bg-[#141d25] px-3 py-2.5 text-sm"
      />
      <button
        disabled={pending}
        className="accent-button rounded-lg px-4 py-2 text-xs font-bold"
      >
        Gerar link
      </button>
      {result && <p className="text-sm break-all select-all">{result}</p>}
    </form>
  );
}
