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
    text: "Preencha nome, preço e duração e toque em Salvar. Muitos serviços? Use a aba Importar.",
    path: "/services",
  },
  {
    title: "2. Profissionais",
    text: "Cadastre o barbeiro, marque os serviços e toque em Salvar. Depois toque em Configurar jornada e folgas e em Salvar jornada.",
    path: "/professionals",
  },
  {
    title: "3. Planos",
    text: "Toque em + Novo plano, informe valor e visitas, marque os serviços e toque em Criar plano.",
    path: "/plans",
  },
  {
    title: "4. Recebimento",
    text: "Toque em Salvar e localizar pelo endereço. Depois cole a chave da sua conta e toque em Conectar Asaas.",
    path: "/settings",
  },
  {
    title: "5. No dia a dia",
    text: "Abra Abrir agenda para clientes e toque em Abrir agenda. Em cada atendimento: Confirmar, Iniciar e Concluir. Na aba Caixa, abra e feche o dia.",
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
