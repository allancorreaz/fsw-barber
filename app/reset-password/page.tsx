import Link from "next/link";
import { inputClass } from "@/app/_components/dashboard-shell";
import { PASSWORD_HINT } from "@/app/_lib/password";
import { submitReset } from "./actions";

export const metadata = { title: "Redefinir senha", referrer: "no-referrer" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const { token, error } = await searchParams;
  return (
    <main className="grid min-h-screen place-items-center px-5 py-10">
      <section className="surface w-full max-w-md rounded-3xl p-6 sm:p-8">
        <h1 className="text-2xl font-black">Redefinir senha</h1>
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-300">
            {error === "link"
              ? "Link inválido ou expirado. Peça um novo ao suporte."
              : PASSWORD_HINT}
          </p>
        )}
        {token ? (
          <form action={submitReset} className="mt-5 space-y-3">
            <input type="hidden" name="token" value={token} />
            <input
              type="password"
              name="password"
              required
              minLength={10}
              maxLength={128}
              placeholder="Nova senha"
              aria-label="Nova senha"
              autoComplete="new-password"
              className={inputClass}
            />
            <button className="accent-button w-full rounded-xl p-3 font-bold">
              Salvar senha
            </button>
          </form>
        ) : (
          <p className="mt-3 text-sm text-neutral-400">
            Peça um link de redefinição ao suporte da plataforma.
          </p>
        )}
        <Link
          href="/login"
          className="mt-5 inline-block text-sm text-[#00d6ca]"
        >
          Voltar ao login
        </Link>
      </section>
    </main>
  );
}
