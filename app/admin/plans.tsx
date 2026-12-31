import { savePlan } from "./actions";

type Plan = {
  id: string;
  name: string;
  description: string | null;
  price: { toString(): string };
  maxProfessionals: number | null;
  active: boolean;
};

const input =
  "min-h-11 w-full rounded-lg border border-white/10 bg-[#222222] px-3 text-sm";

function PlanForm({ plan }: { plan?: Plan }) {
  return (
    <form action={savePlan} className="surface grid gap-2 rounded-2xl p-4">
      <input type="hidden" name="planId" value={plan?.id ?? ""} />
      <label className="text-xs text-neutral-400">
        Nome
        <input
          name="name"
          required
          defaultValue={plan?.name}
          className={input}
        />
      </label>
      <label className="text-xs text-neutral-400">
        Preço por mês (R$)
        <input
          name="price"
          required
          inputMode="decimal"
          defaultValue={plan?.price.toString()}
          className={input}
        />
      </label>
      <label className="text-xs text-neutral-400">
        Máximo de profissionais (vazio = sem limite)
        <input
          name="maxProfessionals"
          type="number"
          min={1}
          defaultValue={plan?.maxProfessionals ?? ""}
          className={input}
        />
      </label>
      <label className="text-xs text-neutral-400">
        Descrição
        <input
          name="description"
          defaultValue={plan?.description ?? ""}
          className={input}
        />
      </label>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={plan?.active} /> À
        venda
      </label>
      <button className="accent-button min-h-11 rounded-xl text-sm font-bold">
        {plan ? "Salvar plano" : "Criar plano"}
      </button>
    </form>
  );
}

export function Plans({ plans }: { plans: Plan[] }) {
  return (
    <section className="my-8">
      <h2 className="text-xl font-bold">Planos da plataforma</h2>
      <p className="mt-1 text-sm text-neutral-400">
        Preço novo vale para quem está no teste; quem já paga mantém o valor.
      </p>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        {plans.map((plan) => (
          <PlanForm key={plan.id} plan={plan} />
        ))}
        <PlanForm />
      </div>
    </section>
  );
}
