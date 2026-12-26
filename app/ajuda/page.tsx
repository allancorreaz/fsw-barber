import type { Metadata } from "next";
import Link from "next/link";
import { HELP_TOPICS } from "@/app/_lib/help-topics";

export const metadata: Metadata = {
  title: "Central de ajuda",
  description: "Como usar cada tela da plataforma.",
};

export default function HelpCenterPage() {
  return (
    <main className="container-shell max-w-3xl py-10 sm:py-14">
      <Link href="/" className="text-sm text-neutral-400 hover:text-white">
        ← Voltar ao início
      </Link>
      <h1 className="mt-5 text-3xl font-black tracking-tight sm:text-4xl">
        Central de ajuda
      </h1>
      <p className="mt-3 leading-7 text-neutral-300">
        Escolha um assunto para ver o passo a passo.
      </p>

      <nav aria-label="Assuntos" className="mt-6 flex flex-wrap gap-2">
        {HELP_TOPICS.map((topic) => (
          <a
            key={topic.id}
            href={`#${topic.id}`}
            className="rounded-full border border-white/15 px-3 py-1.5 text-sm text-neutral-300 hover:text-white"
          >
            {topic.title}
          </a>
        ))}
      </nav>

      <div className="mt-8 space-y-4">
        {HELP_TOPICS.map((topic) => (
          <section
            key={topic.id}
            id={topic.id}
            className="surface scroll-mt-6 rounded-2xl p-5 target:border-white/50"
          >
            <h2 className="text-lg font-bold">{topic.title}</h2>
            <p className="mt-1 text-xs text-neutral-500">
              Quem usa: {topic.who}
            </p>
            <p className="mt-3 text-sm leading-6 text-neutral-300">
              {topic.summary}
            </p>
            <p className="mt-4 text-sm font-bold">Como fazer</p>
            <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-6 text-neutral-400">
              {topic.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </main>
  );
}
