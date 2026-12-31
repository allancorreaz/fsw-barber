import Link from "next/link";
import { getCurrentUser } from "@/app/_lib/auth";
import { SAAS } from "@/app/_lib/config";
import { brl } from "@/app/_lib/format";
import { db } from "@/app/_lib/prisma";
import {
  Banknote,
  CalendarDays,
  Check,
  Package,
  Repeat,
  Users,
  Zap,
} from "lucide-react";

export const dynamic = "force-dynamic";

const features = [
  {
    icon: CalendarDays,
    title: "Agenda do seu jeito",
    text: "Você libera dias e horários. O cliente marca pelo link da sua barbearia e recebe o horário no calendário.",
  },
  {
    icon: Zap,
    title: "Sem horário marcado",
    text: "Chegou e sentou? Registre serviço, barbeiro e pagamento em poucos toques.",
  },
  {
    icon: Repeat,
    title: "Planos de assinatura",
    text: "Venda pacotes mensais e saiba quem está em dia. Cobrança on-line pela sua conta Asaas.",
  },
  {
    icon: Banknote,
    title: "Caixa e financeiro",
    text: "Abertura, entradas, saídas e quanto entrou por forma de pagamento e por barbeiro.",
  },
  {
    icon: Package,
    title: "Vendas e estoque",
    text: "Bebidas, produtos e insumos, com baixa automática pelo serviço feito.",
  },
  {
    icon: Users,
    title: "Equipe com acessos",
    text: "Jornada, folgas e permissões: cada pessoa vê só o que precisa.",
  },
];

const extras = [
  "Lista de espera com aviso por e-mail",
  "Comprovante por e-mail (sem valor fiscal)",
  "Importação e exportação dos seus dados",
  "Central de ajuda com passo a passo",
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

      <section className="container-shell py-16 text-center md:py-24">
        <h1 className="mx-auto max-w-3xl text-4xl leading-[1.06] font-black tracking-[-0.055em] sm:text-6xl">
          Sua barbearia organizada,{" "}
          <span className="accent-text">do horário ao caixa.</span>
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-base leading-7 text-neutral-400 sm:text-lg">
          Um sistema feito para o celular, para quem trabalha com hora marcada
          ou por ordem de chegada.
        </p>
        <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            href={start}
            className="accent-button inline-flex min-h-12 w-full items-center justify-center rounded-full px-7 text-sm font-bold sm:w-auto"
          >
            {cta}
          </Link>
          <a
            href="#planos"
            className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-white/15 px-7 text-sm font-semibold sm:w-auto"
          >
            Ver planos
          </a>
        </div>
      </section>

      <section
        id="funcionalidades"
        className="border-y border-white/[0.07] bg-white/[0.015] py-16"
      >
        <div className="container-shell">
          <h2 className="text-3xl font-black tracking-[-0.05em]">
            Tudo o que você controla
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ icon: Icon, title, text }) => (
              <article key={title} className="surface rounded-2xl p-6">
                <Icon size={22} className="accent-text" />
                <h3 className="mt-4 text-lg font-bold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-neutral-400">
                  {text}
                </p>
              </article>
            ))}
          </div>
          <ul className="mt-6 grid gap-2 text-sm text-neutral-300 sm:grid-cols-2">
            {extras.map((item) => (
              <li key={item} className="flex items-center gap-2">
                <Check size={16} className="accent-text shrink-0" /> {item}
              </li>
            ))}
          </ul>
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
              Todos com as mesmas funcionalidades. Muda o tamanho da equipe.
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
