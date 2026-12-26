import { DashboardShell } from "@/app/_components/dashboard-shell";
import { Flash } from "@/app/_components/flash";
import { MANAGEMENT, requireDashboard } from "@/app/_lib/access";
import { DEMO_HOURS } from "@/app/_lib/demo";
import { EXPORTS } from "@/app/_lib/export";
import { IMPORT_TYPES, TEMPLATES } from "@/app/_lib/import-format";
import { importData, startDemo } from "./actions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
type Props = {
  params: Promise<{ barbershopId: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
};

export default async function Page({ params, searchParams }: Props) {
  const { barbershopId } = await params;
  const flash = await searchParams;
  const ctx = await requireDashboard(barbershopId, MANAGEMENT);
  return (
    <DashboardShell
      barbershop={ctx.barbershop}
      roles={ctx.roles}
      userName={ctx.user.name}
      access={ctx.access}
      active="import"
      title="Importar e exportar"
      description="Planilhas CSV, que abrem no Excel."
    >
      <Flash ok={flash.ok} error={flash.error} />

      {ctx.role === "OWNER" && !ctx.barbershop.demoExpiresAt && (
        <form
          action={startDemo.bind(null, barbershopId)}
          className="surface mb-8 rounded-2xl p-6"
        >
          <h2 className="text-lg font-bold">Testar com dados fictícios</h2>
          <p className="mt-2 text-sm text-neutral-400">
            Cria uma barbearia separada, já preenchida, que não aparece na
            busca. Ela é apagada sozinha em {DEMO_HOURS} horas. Seus dados reais
            não mudam.
          </p>
          <button className="mt-4 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black">
            Abrir demonstração
          </button>
        </form>
      )}

      <section className="surface mb-8 rounded-2xl p-6">
        <h2 className="text-lg font-bold">Exportar</h2>
        <p className="mt-1 text-sm text-neutral-400">
          Baixe uma cópia dos seus dados. Guarde com cuidado: há nomes e e-mails
          de clientes.
        </p>
        <ul className="mt-4 flex flex-wrap gap-2">
          {EXPORTS.map((item) => (
            <li key={item.type}>
              <a
                href={`/api/export/${barbershopId}/${item.type}`}
                download
                className="inline-block rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold"
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </section>

      <h2 className="mb-2 text-lg font-bold">Importar</h2>
      <p className="mb-4 text-sm text-neutral-400">
        Baixe o modelo, preencha no Excel, salve como CSV e envie. Importe nesta
        ordem. Nomes já cadastrados são ignorados, e se uma linha tiver erro
        nada é gravado.
      </p>
      <ol className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {IMPORT_TYPES.map((type, index) => (
          <li key={type} className="surface min-w-0 rounded-2xl p-6">
            <h3 className="font-bold">
              {index + 1}. {TEMPLATES[type].label}
            </h3>
            <p className="mt-1 text-sm text-neutral-400">
              {TEMPLATES[type].hint}
            </p>
            <a
              href={`/api/import-template/${type}`}
              download
              className="mt-3 inline-block text-sm text-white underline"
            >
              Baixar modelo
            </a>
            <form
              action={importData.bind(null, barbershopId)}
              className="mt-4 flex flex-wrap items-center gap-3"
            >
              <input type="hidden" name="type" value={type} />
              <input
                type="file"
                name="file"
                accept=".csv,text/csv"
                required
                aria-label={`Arquivo CSV de ${TEMPLATES[type].label}`}
                className="w-full min-w-0 text-sm text-neutral-300"
              />
              <button className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-black">
                Importar
              </button>
            </form>
          </li>
        ))}
      </ol>
    </DashboardShell>
  );
}
