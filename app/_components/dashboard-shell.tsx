import Link from "next/link";
import type { MemberRole } from "@prisma/client";
import type { ReactNode } from "react";
import { HelpTip } from "@/app/_components/help-tip";
import { removeDemo } from "@/app/dashboard/[barbershopId]/import/actions";
import { DEMO_HOURS } from "@/app/_lib/demo";
import { ROLE_LABEL } from "@/app/_lib/access";
import type { PlatformState } from "@/app/_lib/billing";
import { formatDate } from "@/app/_lib/format";

type NavKey =
  | "overview"
  | "agenda"
  | "services"
  | "professionals"
  | "team"
  | "plans"
  | "subscribers"
  | "sales"
  | "products"
  | "finance"
  | "import"
  | "cash"
  | "settings"
  | "billing";

const NAV: Array<{
  key: NavKey;
  label: string;
  path: string;
  roles: MemberRole[];
}> = [
  {
    key: "overview",
    label: "Visão geral",
    path: "",
    roles: ["OWNER", "MANAGER", "RECEPTIONIST", "BARBER"],
  },
  {
    key: "agenda",
    label: "Agenda",
    path: "/agenda",
    roles: ["OWNER", "MANAGER", "RECEPTIONIST", "BARBER"],
  },
  {
    key: "subscribers",
    label: "Assinantes",
    path: "/subscribers",
    roles: ["OWNER", "MANAGER", "RECEPTIONIST"],
  },
  {
    key: "plans",
    label: "Planos",
    path: "/plans",
    roles: ["OWNER", "MANAGER"],
  },
  {
    key: "services",
    label: "Serviços",
    path: "/services",
    roles: ["OWNER", "MANAGER"],
  },
  {
    key: "professionals",
    label: "Profissionais",
    path: "/professionals",
    roles: ["OWNER", "MANAGER"],
  },
  {
    key: "sales",
    label: "Vendas",
    path: "/sales",
    roles: ["OWNER", "MANAGER", "RECEPTIONIST"],
  },
  {
    key: "cash",
    label: "Caixa",
    path: "/cash",
    roles: ["OWNER", "MANAGER", "RECEPTIONIST"],
  },
  {
    key: "products",
    label: "Estoque",
    path: "/products",
    roles: ["OWNER", "MANAGER"],
  },
  { key: "team", label: "Acessos", path: "/team", roles: ["OWNER", "MANAGER"] },
  {
    key: "finance",
    label: "Financeiro",
    path: "/finance",
    roles: ["OWNER", "MANAGER"],
  },
  {
    key: "import",
    label: "Dados",
    path: "/import",
    roles: ["OWNER", "MANAGER"],
  },
  {
    key: "settings",
    label: "Configurações",
    path: "/settings",
    roles: ["OWNER"],
  },
  { key: "billing", label: "Mensalidade", path: "/billing", roles: ["OWNER"] },
];

const HELP: Record<NavKey, string> = {
  overview:
    "O resumo do dia: atendimentos, pedidos esperando confirmação, assinantes ativos e o que ainda falta configurar.",
  agenda:
    "Abra os horários para os clientes e acompanhe os atendimentos. Confirme o pedido do cliente, inicie e conclua, ou marque que ele não veio. Ao concluir, os insumos do serviço saem do estoque.",
  subscribers:
    "Quem tem plano na sua barbearia e a situação de cada um. Use também para registrar quem pagou no balcão.",
  plans:
    "As assinaturas mensais que o cliente compra: preço, serviços incluídos e limite de visitas.",
  services:
    "O que a barbearia oferece, com preço e duração. A duração define os horários livres da agenda.",
  professionals:
    "Sua equipe de atendimento: quais serviços cada um faz, a jornada e as folgas.",
  sales:
    "Registre o que foi vendido no balcão, como bebidas e pomadas. O estoque baixa sozinho.",
  products:
    "Produtos à venda e insumos usados no atendimento: saldo, entradas e aviso de reposição.",
  team: "Quem entra no painel e o que cada pessoa pode ver: gerente, recepção ou barbeiro.",
  finance:
    "Quanto entrou no período, por forma de pagamento, por dia e por cliente.",
  import:
    "Importe e exporte os dados em planilha, ou abra uma demonstração já preenchida.",
  cash: "O dinheiro da gaveta: abertura com troco, entradas, saídas e conferência no fechamento.",
  settings:
    "Dados e localização da barbearia e a conta que recebe os pagamentos dos clientes.",
  billing:
    "O que a barbearia paga para usar a plataforma e o histórico dos pagamentos.",
};

type Props = {
  barbershop: { id: string; name: string; demoExpiresAt?: Date | null };
  roles: MemberRole[];
  userName: string;
  active: NavKey;
  access: {
    state: PlatformState;
    subscription: { currentPeriodEnd: Date | null };
    graceEndsAt: Date | null;
  };
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
};

export function DashboardShell({
  barbershop,
  roles,
  userName,
  active,
  access,
  title,
  description,
  actions,
  children,
}: Props) {
  const base = `/dashboard/${barbershop.id}`;
  const items = NAV.filter((item) =>
    item.roles.some((role) => roles.includes(role)),
  );
  const isOwner = roles.includes("OWNER");
  const mainRole =
    (["OWNER", "MANAGER", "RECEPTIONIST", "BARBER"] as MemberRole[]).find(
      (role) => roles.includes(role),
    ) ?? "BARBER";

  return (
    <main className="min-h-screen">
      <header className="border-b border-white/[0.07]">
        <div className="container-shell flex h-[68px] items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/" className="text-xl font-black tracking-[-0.06em]">
              barber<span className="accent-text">.</span>
            </Link>
            <span className="hidden truncate text-sm text-neutral-500 sm:inline">
              / {barbershop.name}
            </span>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <Link
              href="/account"
              className="hidden text-neutral-400 hover:text-white sm:inline"
            >
              {userName}
            </Link>
            <form action="/api/auth/logout" method="post">
              <button className="text-neutral-400 transition hover:text-white">
                Sair
              </button>
            </form>
          </div>
        </div>
        <nav
          aria-label="Seções do painel"
          className="container-shell -mb-px flex gap-1 overflow-x-auto pb-0"
        >
          {items.map((item) => (
            <Link
              key={item.key}
              href={`${base}${item.path}`}
              aria-current={item.key === active ? "page" : undefined}
              className={`shrink-0 border-b-2 px-3 py-3 text-sm font-semibold transition ${
                item.key === active
                  ? "border-[#d4d4d8] text-white"
                  : "border-transparent text-neutral-500 hover:text-neutral-200"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>

      {barbershop.demoExpiresAt && (
        <div className="border-b border-sky-300/20 bg-sky-300/[0.08]">
          <div className="container-shell flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs text-sky-100">
            <p>
              Demonstração com dados fictícios. Apagada automaticamente em até{" "}
              {DEMO_HOURS} horas depois de criada.
            </p>
            {isOwner && (
              <form action={removeDemo.bind(null, barbershop.id)}>
                <button className="font-bold underline">Apagar agora</button>
              </form>
            )}
          </div>
        </div>
      )}
      {access.state === "trial" && isOwner && !barbershop.demoExpiresAt && (
        <div className="border-b border-[#d4d4d8]/15 bg-[#d4d4d8]/[0.06]">
          <p className="container-shell py-2.5 text-xs text-[#ededed]">
            Período de teste grátis até{" "}
            {formatDate(access.subscription.currentPeriodEnd)}.{" "}
            <Link href={`${base}/billing`} className="font-bold underline">
              Ativar mensalidade
            </Link>
          </p>
        </div>
      )}
      {access.state === "grace" && (
        <div
          role="alert"
          className="border-b border-amber-300/20 bg-amber-300/[0.08]"
        >
          <p className="container-shell py-2.5 text-xs text-amber-100">
            A mensalidade da plataforma está em atraso. A conta será suspensa em{" "}
            {formatDate(access.graceEndsAt)}.{" "}
            {isOwner ? (
              <Link href={`${base}/billing`} className="font-bold underline">
                Regularizar agora
              </Link>
            ) : (
              "Avise o proprietário."
            )}
          </p>
        </div>
      )}

      <section className="container-shell py-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold tracking-[0.2em] text-[#d4d4d8] uppercase">
              {ROLE_LABEL[mainRole]}
            </p>
            <div className="mt-2 flex items-center gap-3">
              <h1 className="text-3xl font-black tracking-tight">{title}</h1>
              <HelpTip
                topic={active}
                title={NAV.find((item) => item.key === active)!.label}
                text={HELP[active]}
              />
            </div>
            {description && (
              <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-400">
                {description}
              </p>
            )}
          </div>
          {actions}
        </div>
        <div className="mt-8">{children}</div>
      </section>
    </main>
  );
}

export function Notice({
  tone = "info",
  children,
}: {
  tone?: "info" | "success" | "error" | "warning";
  children: ReactNode;
}) {
  const styles = {
    info: "border-white/10 bg-white/[0.03] text-neutral-300",
    success: "border-[#d4d4d8]/25 bg-[#d4d4d8]/[0.08] text-[#ededed]",
    error: "border-red-400/25 bg-red-400/[0.08] text-red-200",
    warning: "border-amber-300/25 bg-amber-300/[0.08] text-amber-100",
  }[tone];
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-xl border p-3 text-sm leading-6 ${styles}`}
    >
      {children}
    </p>
  );
}

export const inputClass =
  "w-full rounded-xl border border-white/10 bg-[#222222] px-3 py-2.5 text-sm text-white outline-none focus:border-[#d4d4d8]";
