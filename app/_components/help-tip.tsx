import Link from "next/link";
import { useId } from "react";
import type { HelpTopicId } from "@/app/_lib/help-topics";

/** "?" que abre uma explicação curta. Usa o popover do navegador: sem JavaScript próprio. */
export function HelpTip({
  title,
  text,
  topic,
}: {
  title: string;
  text: string;
  topic: HelpTopicId;
}) {
  const id = useId();
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-label={`O que é ${title}?`}
        className="inline-grid size-7 shrink-0 place-items-center rounded-full border border-white/20 text-sm font-bold text-neutral-400 hover:border-white/50 hover:text-white"
      >
        ?
      </button>
      <div
        id={id}
        popover="auto"
        className="m-auto w-[min(22rem,calc(100%-2rem))] rounded-2xl border border-white/15 bg-[#222222] p-5 text-left text-white shadow-2xl backdrop:bg-black/60"
      >
        <p className="text-base font-bold">{title}</p>
        <p className="mt-2 text-sm leading-6 font-normal tracking-normal text-neutral-300">
          {text}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            popoverTarget={id}
            popoverTargetAction="hide"
            className="accent-button rounded-lg px-4 py-2 text-sm font-bold"
          >
            Entendi
          </button>
          <Link
            href={`/ajuda#${topic}`}
            className="text-sm font-semibold text-neutral-200 underline underline-offset-4"
          >
            Ver passo a passo
          </Link>
        </div>
      </div>
    </>
  );
}
