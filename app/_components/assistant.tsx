"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { answerById, findAnswers, type Answer } from "@/app/_lib/assistant";

type Message =
  | { from: "user"; text: string }
  | { from: "bot"; answer?: Answer; related: Answer[] };

/** Sugestões iniciais conforme a tela aberta. */
function suggestions(pathname: string) {
  const [, area, shop, tab] = pathname.split("/");
  if (area !== "dashboard" || !shop)
    return ["preco", "primeiros-passos", "cliente", "suporte"];
  const current: Record<string, string> = { subscribers: "subscribers" };
  return [
    ...new Set([
      current[tab] ?? tab ?? "overview",
      "primeiros-passos",
      "cash",
      "agenda",
      "suporte",
    ]),
  ].slice(0, 4);
}

export function Assistant() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const end = useRef<HTMLParagraphElement>(null);
  const [, area, shop] = pathname.split("/");
  const panel = area === "dashboard" && shop ? `/dashboard/${shop}` : "";

  useEffect(() => {
    // Mostra a resposta desde o começo, a partir da pergunta.
    end.current?.scrollIntoView({ block: "start" });
  }, [messages, open]);

  function reply(text: string, found: Answer[]) {
    setMessages((list) => [
      ...list,
      { from: "user", text },
      { from: "bot", answer: found[0], related: found.slice(1) },
    ]);
  }

  const chip =
    "min-h-9 rounded-full border border-white/15 px-3 text-xs font-semibold hover:bg-white/5";
  const chips = (ids: string[]) => (
    <div className="flex flex-wrap gap-2">
      {ids.map((id) => {
        const item = answerById(id);
        return item ? (
          <button
            key={id}
            type="button"
            className={chip}
            onClick={() => reply(item.title, [item])}
          >
            {item.title}
          </button>
        ) : null;
      })}
    </div>
  );

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Abrir assistente"
        className="fixed right-4 bottom-4 z-40 grid size-14 place-items-center rounded-full bg-[#d4d4d8] text-black shadow-xl print:hidden"
      >
        <MessageCircle size={24} />
      </button>
    );

  return (
    <section
      role="dialog"
      aria-label="Assistente"
      onKeyDown={(event) => event.key === "Escape" && setOpen(false)}
      className="fixed inset-x-3 bottom-3 z-40 flex max-h-[75vh] flex-col rounded-2xl border border-white/15 bg-[#1b1b1b] text-sm shadow-2xl sm:left-auto sm:w-96"
    >
      <header className="flex items-center justify-between gap-3 border-b border-white/10 p-3 pl-4">
        <div>
          <h2 className="font-bold">Assistente Barber</h2>
          <p className="text-xs text-neutral-400">
            Respostas automáticas sobre o sistema
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Fechar assistente"
          className="grid size-11 place-items-center rounded-full hover:bg-white/5"
        >
          <X size={18} />
        </button>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        <p className="text-neutral-300">
          Como posso ajudar? Escolha um assunto ou escreva sua pergunta.
        </p>
        {chips(suggestions(pathname))}
        {messages.map((message, index) =>
          message.from === "user" ? (
            <p
              key={index}
              ref={index === messages.length - 2 ? end : undefined}
              className="ml-auto w-fit max-w-[85%] rounded-2xl bg-[#d4d4d8] px-3 py-2 text-black"
            >
              {message.text}
            </p>
          ) : (
            <div
              key={index}
              className="space-y-2 rounded-2xl bg-white/5 p-3 leading-6"
            >
              {message.answer ? (
                <>
                  <p className="font-bold">{message.answer.title}</p>
                  <p className="text-neutral-300">{message.answer.text}</p>
                  {message.answer.steps && (
                    <ol className="list-decimal space-y-1 pl-5 text-neutral-300">
                      {message.answer.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  )}
                  <div className="flex flex-wrap gap-3 pt-1 text-xs font-bold">
                    {panel && message.answer.tab !== undefined && (
                      <Link
                        href={`${panel}/${message.answer.tab}`}
                        onClick={() => setOpen(false)}
                        className="underline"
                      >
                        Ir para a tela
                      </Link>
                    )}
                    {message.answer.link && (
                      <Link
                        href={message.answer.link.href}
                        onClick={() => setOpen(false)}
                        className="underline"
                      >
                        {message.answer.link.label}
                      </Link>
                    )}
                  </div>
                  {message.related.length > 0 && (
                    <div className="space-y-1 pt-1">
                      <p className="text-xs text-neutral-500">Veja também</p>
                      {chips(message.related.map((item) => item.id))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <p>
                    Não encontrei essa resposta. Tente com outras palavras, como
                    “caixa”, “folga” ou “estoque”.
                  </p>
                  {chips(["primeiros-passos", "suporte"])}
                </>
              )}
            </div>
          ),
        )}
      </div>
      <form
        className="flex gap-2 border-t border-white/10 p-3"
        onSubmit={(event) => {
          event.preventDefault();
          const text = question.trim();
          if (!text) return;
          reply(text, findAnswers(text));
          setQuestion("");
        }}
      >
        <input
          autoFocus
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          maxLength={200}
          aria-label="Sua pergunta"
          placeholder="Ex.: como fecho o caixa?"
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/15 bg-transparent px-3 text-base"
        />
        <button
          type="submit"
          aria-label="Enviar"
          className="accent-button grid size-11 place-items-center rounded-xl"
        >
          <Send size={18} />
        </button>
      </form>
    </section>
  );
}
