import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Sobre o projeto",
  description:
    "O que a plataforma faz para barbearias e clientes, e quem a desenvolveu.",
};

const sections: Array<{ title: string; items: string[] }> = [
  {
    title: "Para o cliente",
    items: [
      "Encontra barbearias perto de onde está.",
      "Assina um plano mensal da barbearia escolhida.",
      "Vê somente os dias e horários que o barbeiro abriu.",
      "Mantém um agendamento em aberto por vez.",
      "Acompanha os agendamentos e pode cancelar online até 2 horas antes.",
    ],
  },
  {
    title: "Agenda e equipe",
    items: [
      "Pedidos de horário que a barbearia confirma, inicia e conclui.",
      "Jornada e folgas de cada profissional.",
      "Acessos separados para dono, gerente, recepção e barbeiro.",
    ],
  },
  {
    title: "Planos e pagamentos",
    items: [
      "Planos com serviços incluídos e limite de visitas.",
      "Serviço fora do plano é cobrado à parte.",
      "Cobrança recorrente no cartão e Pix, direto na conta da barbearia.",
    ],
  },
  {
    title: "Estoque, vendas e financeiro",
    items: [
      "Controle de produtos à venda e de insumos usados no atendimento.",
      "Venda no balcão com baixa automática no estoque.",
      "Receita por período, forma de pagamento, cliente e profissional.",
    ],
  },
  {
    title: "Tecnologia",
    items: [
      "Next.js, React e TypeScript.",
      "PostgreSQL com Prisma.",
      "Publicado na Vercel.",
    ],
  },
];

const links = [
  ["Portfólio", "https://contatoallancorrea.com.br"],
  ["GitHub", "https://github.com/allancorreaz"],
  ["LinkedIn", "https://www.linkedin.com/in/allandemelo"],
  ["Instagram", "https://www.instagram.com/allancorreaz"],
];

export default function AboutPage() {
  return (
    <main className="container-shell max-w-3xl py-10 sm:py-14">
      <Link href="/" className="text-sm text-neutral-400 hover:text-white">
        ← Voltar ao início
      </Link>
      <h1 className="mt-5 text-3xl font-black tracking-tight sm:text-4xl">
        Sobre o projeto
      </h1>
      <p className="mt-4 leading-7 text-neutral-300">
        Uma plataforma para barbearias venderem planos por assinatura e
        organizarem agenda, equipe, estoque, vendas e financeiro em um só lugar.
        Funciona direto no navegador, no celular ou no computador. O projeto está em desenvolvimento e em validação: ainda não está aberto ao público nem cobrando clientes reais.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {sections.map((section) => (
          <section key={section.title} className="surface rounded-2xl p-5">
            <h2 className="font-bold">{section.title}</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-neutral-400">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <section
        aria-label="Autoria"
        className="surface mt-10 flex flex-col items-center gap-5 rounded-2xl p-6 text-center sm:flex-row sm:items-start sm:text-left"
      >
        <Image
          src="/autoria-allan-correa.webp"
          alt="Foto de Allan Correa"
          width={150}
          height={200}
          className="h-[200px] w-[150px] shrink-0 rounded-2xl object-cover"
        />
        <div>
          <p className="text-xs font-bold tracking-[0.2em] text-neutral-400 uppercase">
            Idealizado e desenvolvido por
          </p>
          <h2 className="mt-2 text-2xl font-black">Allan Correa</h2>
          <p className="mt-1 text-sm text-neutral-300">
            Analista de Sistemas &amp; Gestor de Projetos · Itaguaí, RJ
          </p>
          <p className="mt-3 text-sm leading-6 text-neutral-400">
            Desenvolvedor web e de software. Gosto de entender como o negócio
            funciona e transformar processos do dia a dia em sistemas simples de
            usar.
          </p>
          <ul className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm font-semibold sm:justify-start">
            {links.map(([label, url]) => (
              <li key={url}>
                <a
                  href={url}
                  target="_blank"
                  rel="noopener"
                  className="underline underline-offset-4 hover:text-white"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}
