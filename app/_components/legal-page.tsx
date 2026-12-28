import Link from "next/link";
import { LEGAL } from "@/app/_lib/legal";

export function LegalPage({
  title,
  sections,
}: {
  title: string;
  sections: [string, string][];
}) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-10">
      <Link href="/" className="text-xl font-black">
        barber<span className="accent-text">.</span>
      </Link>
      <h1 className="mt-8 text-3xl font-black">{title}</h1>
      <p className="mt-2 text-sm text-neutral-400">Versão de {LEGAL.version}</p>
      {sections.map(([heading, body]) => (
        <section key={heading} className="mt-7">
          <h2 className="text-lg font-bold">{heading}</h2>
          <p className="mt-2 leading-7 whitespace-pre-line text-neutral-300">
            {body}
          </p>
        </section>
      ))}
      <section className="mt-7">
        <h2 className="text-lg font-bold">Quem responde e contato</h2>
        <p className="mt-2 leading-7 text-neutral-300">
          {LEGAL.name}
          {LEGAL.document && ` — CNPJ/CPF ${LEGAL.document}`}
          {LEGAL.address && ` — ${LEGAL.address}`}
          <br />
          {LEGAL.email ? (
            <a href={`mailto:${LEGAL.email}`} className="underline">
              {LEGAL.email}
            </a>
          ) : (
            <a href={LEGAL.site} className="underline">
              {LEGAL.site}
            </a>
          )}
        </p>
      </section>
    </main>
  );
}
