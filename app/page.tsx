import Image from "next/image";
import Link from "next/link";
import { getCurrentUser } from "@/app/_lib/auth";
import { SAAS } from "@/app/_lib/config";
import { brl } from "@/app/_lib/format";
import { db } from "@/app/_lib/prisma";
import {
  Banknote,
  CalendarDays,
  Check,
  LifeBuoy,
  Package,
  Repeat,
  Users,
} from "lucide-react";

export const dynamic = "force-dynamic";

const modules = [
  {
    icon: CalendarDays,
    title: "Agenda e atendimento",
    items: [
      "Você libera os dias e horários de cada barbeiro",
      "Cliente marca pelo link da sua barbearia",
      "Confirmar, iniciar, concluir e marcar falta",
      "Atendimento sem horário marcado",
      "Lista de espera com aviso por e-mail",
      "Regras de antecedência, faltas e prazo",
      "Horários no calendário do iPhone ou Google",
    ],
  },
  {
    icon: Repeat,
    title: "Assinaturas de clientes",
    items: [
      "Planos mensais com serviços inclusos",
      "Atendimentos limitados ou ilimitados",
      "Cobrança no cartão pela sua conta Asaas",
      "Registro de assinatura paga no balcão",
      "Quem está ativo, atrasado ou cancelado",
    ],
  },
  {
    icon: Banknote,
    title: "Caixa e financeiro",
    items: [
      "Abertura, entradas, saídas e fechamento",
      "Diferença entre o contado e o esperado",
      "Receita por dia e por forma de pagamento",
      "Planos, avulsos e produtos separados",
      "Ranking de clientes",
      "Comprovante por e-mail (sem valor fiscal)",
    ],
  },
  {
    icon: Package,
    title: "Vendas e estoque",
    items: [
      "Venda de bebidas e produtos no balcão",
      "Estoque mínimo com aviso para repor",
      "Compra, ajuste e cancelamento de venda",
      "Insumos baixados a cada serviço concluído",
    ],
  },
  {
    icon: Users,
    title: "Equipe e acessos",
    items: [
      "Jornada, intervalo e folgas",
      "Perfis de gerente, recepção e barbeiro",
      "Cada pessoa vê só o que precisa",
      "Agenda do barbeiro no celular dele",
    ],
  },
  {
    icon: LifeBuoy,
    title: "Dados e suporte",
    items: [
      "Importação por planilha com modelos prontos",
      "Exportação dos seus dados",
      "Demonstração com dados fictícios",
      "Assistente, central de ajuda e tour do painel",
    ],
  },
];

const screens = [
  ["visao", "Resumo do dia", "Atendimentos, pendências e assinantes."],
  ["agenda", "Agenda", "Cada horário com cliente, serviço e pagamento."],
  ["financeiro", "Financeiro", "Quanto entrou e de onde veio."],
  ["estoque", "Estoque", "O que repor e o que foi vendido."],
  ["cliente", "Página do cliente", "O link que você manda para os clientes."],
];

const steps = [
  "Crie sua conta e cadastre a barbearia.",
  "Cadastre serviços e barbeiros, um a um ou por arquivo.",
  "Mande o link aos clientes ou registre quem chegar na hora.",
];

const faq = [
  [
    "Preciso trabalhar com agendamento?",
    "Não. Dá para usar só com atendimento por ordem de chegada.",
  ],
  [
    "Como é o teste grátis?",
    `São ${SAAS.trialDays} dias com tudo liberado, sem cobrança no período.`,
  ],
  [
    "Como pago depois?",
    "A mensalidade aparece na aba Mensalidade do painel. Se atrasar, há um prazo de tolerância antes da suspensão, e nenhum dado é apagado.",
  ],
  [
    "Emite nota fiscal ou manda WhatsApp automático?",
    "Ainda não. O comprovante enviado por e-mail não tem valor fiscal.",
  ],
];

export default async function Home() {
  const [user, plans] = await Promise.all([
    getCurrentUser(),
    db.saasPlan.findMany({
      where: { active: true },
      orderBy: { price: "asc" },
    }),
  ]);
  const start = user ? "/account" : "/register";
  const cta = `Testar ${SAAS.trialDays} dias grátis`;

  return (
    <main className="min-h-screen overflow-hidden">
      <header className="border-b border-white/[0.07]">
        <div className="container-shell flex min-h-[72px] flex-wrap items-center justify-between gap-3 py-3">
          <Link href="/" className="text-xl font-black tracking-[-0.06em]">
            barber<span className="accent-text">.</span>
          </Link>
          <nav className="hidden gap-8 text-sm text-neutral-400 md:flex">
            <a href="#telas" className="hover:text-white">
              Telas
            </a>
            <a href="#funcionalidades" className="hover:text-white">
              Funcionalidades
            </a>
            <a href="#planos" className="hover:text-white">
              Planos
            </a>
            <a href="#duvidas" className="hover:text-white">
              Dúvidas
            </a>
          </nav>
          <Link
            href={user ? "/account" : "/login"}
            className="inline-flex min-h-11 items-center rounded-full border border-white/15 px-5 text-sm font-semibold"
          >
            {user ? "Minha conta" : "Entrar"}
          </Link>
        </div>
      </header>

      <section className="container-shell py-14 text-center md:py-20">
        <p className="eyebrow text-xs font-bold tracking-[0.2em] text-neutral-400 uppercase">
          Sistema para barbearias
        </p>
        <h1 className="mx-auto mt-4 max-w-3xl text-4xl leading-[1.06] font-black tracking-[-0.055em] sm:text-6xl">
          Sua barbearia organizada,{" "}
          <span className="accent-text">do horário ao caixa.</span>
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-base leading-7 text-neutral-400 sm:text-lg">
          Agenda, assinaturas, caixa, estoque e equipe em um só lugar. Funciona
          no celular e no computador, com hora marcada ou por ordem de chegada.
        </p>
        <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            href={start}
            className="accent-button inline-flex min-h-12 w-full items-center justify-center rounded-full px-7 text-sm font-bold sm:w-auto"
          >
            {cta}
          </Link>
          <a
            href="#telas"
            className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-white/15 px-7 text-sm font-semibold sm:w-auto"
          >
            Ver o sistema por dentro
          </a>
        </div>
        <div className="relative mx-auto mt-12 max-w-4xl pb-6 sm:pr-10">
          <div className="overflow-hidden rounded-xl border border-white/15 shadow-2xl">
            <Image
              src="/telas/visao-pc.jpg"
              alt="Painel da barbearia no computador, com dados fictícios"
              width={1280}
              height={800}
              priority
              className="h-auto w-full"
            />
          </div>
          <div className="absolute right-0 bottom-0 w-1/4 overflow-hidden rounded-2xl border-4 border-neutral-700 shadow-2xl">
            <Image
              src="/telas/visao-cel.jpg"
              alt="O mesmo painel no celular"
              width={780}
              height={1560}
              sizes="25vw"
              className="h-auto w-full"
            />
          </div>
        </div>
      </section>

      <section
        id="telas"
        className="border-t border-white/[0.07] bg-white/[0.015] py-16"
      >
        <div className="container-shell">
          <h2 className="text-3xl font-black tracking-[-0.05em]">
            Veja por dentro
          </h2>
          <p className="mt-2 text-sm text-neutral-400">
            Telas reais do sistema, no computador e no celular, com dados
            fictícios.
          </p>
          <div className="mt-10 space-y-14">
            {screens.map(([id, title, text]) => (
              <figure key={id}>
                <figcaption className="mb-4">
                  <h3 className="text-lg font-bold">{title}</h3>
                  <p className="text-sm text-neutral-400">{text}</p>
                </figcaption>
                <div className="flex items-start gap-3 sm:gap-6">
                  <div className="min-w-0 flex-1 overflow-hidden rounded-xl border border-white/15">
                    <Image
                      src={`/telas/${id}-pc.jpg`}
                      alt={`${title} no computador`}
                      width={1280}
                      height={800}
                      sizes="(min-width: 768px) 75vw, 70vw"
                      className="h-auto w-full"
                    />
                  </div>
                  <div className="w-[27%] max-w-52 shrink-0 overflow-hidden rounded-2xl border-4 border-neutral-700">
                    <Image
                      src={`/telas/${id}-cel.jpg`}
                      alt={`${title} no celular`}
                      width={780}
                      height={1560}
                      sizes="(min-width: 768px) 208px, 27vw"
                      className="h-auto w-full"
                    />
                  </div>
                </div>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section
        id="funcionalidades"
        className="border-y border-white/[0.07] py-16"
      >
        <div className="container-shell">
          <h2 className="text-3xl font-black tracking-[-0.05em]">
            Todas as funcionalidades
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {modules.map(({ icon: Icon, title, items }) => (
              <article key={title} className="surface rounded-2xl p-6">
                <Icon size={22} className="accent-text" />
                <h3 className="mt-4 text-lg font-bold">{title}</h3>
                <ul className="mt-3 space-y-2 text-sm leading-6 text-neutral-400">
                  {items.map((item) => (
                    <li key={item} className="flex gap-2">
                      <Check size={15} className="accent-text mt-1 shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="container-shell py-16">
        <h2 className="text-3xl font-black tracking-[-0.05em]">
          Comece em três passos
        </h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step} className="surface rounded-2xl p-6">
              <span className="grid size-10 place-items-center rounded-full bg-[#d4d4d8] text-sm font-black text-black">
                {index + 1}
              </span>
              <p className="mt-4 text-sm font-semibold">{step}</p>
            </li>
          ))}
        </ol>
      </section>

      {plans.length > 0 && (
        <section
          id="planos"
          className="border-y border-white/[0.07] bg-white/[0.015] py-16"
        >
          <div className="container-shell">
            <h2 className="text-3xl font-black tracking-[-0.05em]">Planos</h2>
            <p className="mt-2 text-sm text-neutral-400">
              Os três incluem tudo o que está listado acima. Muda o tamanho da
              equipe. {SAAS.trialDays} dias grátis.
            </p>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {plans.map((plan) => (
                <article key={plan.id} className="surface rounded-2xl p-6">
                  <h3 className="text-lg font-bold">{plan.name}</h3>
                  <p className="mt-3 text-4xl font-black">
                    {brl(plan.price)}
                    <span className="text-sm font-normal text-neutral-400">
                      {" "}
                      /mês
                    </span>
                  </p>
                  <p className="mt-2 text-sm text-neutral-400">
                    {plan.description}
                  </p>
                  <ul className="mt-4 space-y-2 border-t border-white/10 pt-4 text-sm text-neutral-300">
                    {[
                      plan.maxProfessionals === null
                        ? "Profissionais sem limite"
                        : plan.maxProfessionals === 1
                          ? "1 profissional"
                          : `Até ${plan.maxProfessionals} profissionais`,
                      ...modules.map((module) => module.title),
                    ].map((item) => (
                      <li key={item} className="flex gap-2">
                        <Check
                          size={15}
                          className="accent-text mt-0.5 shrink-0"
                        />
                        {item}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={start}
                    className="accent-button mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-xl text-sm font-bold"
                  >
                    {cta}
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      <section id="duvidas" className="container-shell max-w-3xl py-16">
        <h2 className="text-3xl font-black tracking-[-0.05em]">Dúvidas</h2>
        <div className="mt-6 space-y-3">
          {faq.map(([question, answer]) => (
            <details key={question} className="surface rounded-2xl p-5">
              <summary className="cursor-pointer font-semibold">
                {question}
              </summary>
              <p className="mt-3 text-sm leading-6 text-neutral-400">
                {answer}
              </p>
            </details>
          ))}
        </div>
        <p className="mt-10 text-center text-sm text-neutral-400">
          É cliente de uma barbearia?{" "}
          <Link href="/barbershops" className="underline">
            Encontre pelo nome
          </Link>
          .
        </p>
      </section>
    </main>
  );
}
