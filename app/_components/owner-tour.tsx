"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const STEPS = [
  {
    title: "Bem-vindo ao seu painel",
    text: "Em poucos passos você deixa a barbearia pronta para receber agendamentos. Dá para pular e rever depois.",
    path: null,
  },
  {
    title: "1. Serviços",
    text: "Cadastre o que você vende, com preço e duração. A duração define os horários livres da agenda.",
    path: "/services",
  },
  {
    title: "2. Profissionais",
    text: "Cadastre cada barbeiro, os serviços que ele faz e os dias e horários de trabalho.",
    path: "/professionals",
  },
  {
    title: "3. Planos",
    text: "Monte a assinatura mensal: preço, serviços incluídos e quantas visitas. O cliente precisa de um plano para agendar.",
    path: "/plans",
  },
  {
    title: "4. Recebimento",
    text: "Em Configurações, conecte sua conta de pagamento para o dinheiro dos clientes cair direto nela. Marque também a localização.",
    path: "/settings",
  },
  {
    title: "5. No dia a dia",
    text: "Na Agenda você abre os horários para os clientes, confirma e conclui. Estoque e Vendas controlam insumos e produtos. O Financeiro mostra quanto entrou.",
    path: "/agenda",
  },
];

/** Tour do primeiro acesso do dono. A marca de "já visto" fica neste navegador. */
export function OwnerTour({ barbershopId }: { barbershopId: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  const key = `tour-visto:${barbershopId}`;

  useEffect(() => {
    try {
      if (!localStorage.getItem(key)) dialog.current?.showModal();
    } catch {
      // Navegador sem armazenamento: o tour só abre pelo botão.
    }
  }, [key]);

  function remember() {
    try {
      localStorage.setItem(key, "1");
    } catch {}
  }
  const close = () => dialog.current?.close();
  const current = STEPS[step];
  const last = step === STEPS.length - 1;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setStep(0);
          dialog.current?.showModal();
        }}
        className="mb-5 text-sm font-semibold text-neutral-300 underline underline-offset-4 hover:text-white"
      >
        Ver o tour do painel
      </button>
      <dialog
        ref={dialog}
        onClose={remember}
        aria-labelledby="tour-titulo"
        className="m-auto w-[min(24rem,calc(100%-2rem))] rounded-2xl border border-white/15 bg-[#222222] p-6 text-white backdrop:bg-black/70"
      >
        <p className="text-xs text-neutral-500">
          {step + 1} de {STEPS.length}
        </p>
        <h2 id="tour-titulo" className="mt-2 text-xl font-bold">
          {current.title}
        </h2>
        <p className="mt-3 text-sm leading-6 text-neutral-300">
          {current.text}
        </p>
        {current.path !== null && (
          <Link
            href={`/dashboard/${barbershopId}${current.path}`}
            onClick={close}
            className="mt-3 inline-block text-sm font-bold underline underline-offset-4"
          >
            Ir para essa tela
          </Link>
        )}
        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={close}
            className="text-sm text-neutral-400"
          >
            Pular
          </button>
          <div className="flex gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="rounded-lg border border-white/15 px-4 py-2 text-sm"
              >
                Voltar
              </button>
            )}
            <button
              type="button"
              onClick={() => (last ? close() : setStep(step + 1))}
              className="accent-button rounded-lg px-4 py-2 text-sm font-bold"
            >
              {last ? "Concluir" : "Próximo"}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
