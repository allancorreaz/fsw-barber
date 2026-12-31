import Link from "next/link";

export function ConsentCheckbox({ recurring }: { recurring?: string }) {
  return (
    <label className="mb-3 flex items-start gap-3 text-left text-sm text-neutral-300">
      <input
        type="checkbox"
        name="accept"
        required
        className="mt-0.5 size-5 shrink-0"
      />
      <span>
        {recurring && <strong className="block">{recurring}</strong>}
        Li e aceito os{" "}
        <Link href="/termos" target="_blank" rel="noopener noreferrer" className="underline">
          Termos de Uso
        </Link>{" "}
        e a{" "}
        <Link href="/privacidade" target="_blank" rel="noopener noreferrer" className="underline">
          Política de Privacidade
        </Link>
        .
      </span>
    </label>
  );
}
