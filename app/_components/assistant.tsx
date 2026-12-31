"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Expand, MessageCircle, Minimize2, Send, X } from "lucide-react";
import { answerById, findAnswers, type Answer } from "@/app/_lib/assistant";
import { parseAssistantIntent } from "@/app/_lib/assistant-intents";
import type {
  AssistantReply,
  PendingAction,
  UndoAction,
} from "@/app/_lib/assistant-data";

type Message =
  | { from: "user"; text: string }
  | { from: "bot"; answer?: Answer; related: Answer[] }
  | { from: "bot"; reply: AssistantReply };

const DATA_CHIPS = [
  "Agenda de hoje",
  "Como está o caixa?",
  "Estoque baixo",
  "Clientes sumidos",
  "Quanto entrou este mês?",
  "Quais são os planos?",
];
const PUBLIC_CHIPS = ["Quais são os planos?", "O que o sistema faz?"];

function suggestions(pathname: string) {
  const [, area, shop, tab] = pathname.split("/");
  if (area !== "dashboard" || !shop)
    return ["primeiros-passos", "cliente", "suporte"];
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

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

export function Assistant() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [typing, setTyping] = useState(false);
  const [acting, setActing] = useState(false);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [undo, setUndo] = useState<UndoAction | null>(null);
  const stopRef = useRef(false);
  const panelRef = useRef<HTMLElement>(null);
  const end = useRef<HTMLParagraphElement>(null);
  const [, area, shop] = pathname.split("/");
  const panel = area === "dashboard" && shop ? `/dashboard/${shop}` : "";
  const busy = typing || acting || !!pending;

  useEffect(() => {
    end.current?.scrollIntoView({ block: "start" });
  }, [messages, open, typing]);

  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setFull(false);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  async function toggleFull() {
    if (full) {
      setFull(false);
      if (document.fullscreenElement)
        await document.exitFullscreen().catch(() => undefined);
      return;
    }
    setFull(true);
    await panelRef.current?.requestFullscreen?.().catch(() => undefined);
  }

  function pushReply(reply: AssistantReply) {
    setMessages((list) => [...list, { from: "bot", reply }]);
  }

  function stop(source: "button" | "command" | "esc") {
    if (pending) {
      setPending(null);
      pushReply({
        title: "Cancelei",
        lines: [
          "Nada foi alterado: a ação aguardando confirmação foi cancelada. A conversa continua aberta.",
        ],
      });
      return true;
    }
    if (typing || acting) {
      stopRef.current = true;
      setTyping(false);
      return true;
    }
    if (source === "command")
      pushReply({
        title: "Nada para parar",
        lines: ["Não há ação em andamento. A conversa continua aberta."],
      });
    return false;
  }

  async function showOnScreen(reply: AssistantReply) {
    if (!reply.tab || !panel) return;
    const steps: Array<[string, () => Promise<void>]> = [
      [
        "Abrindo a tela…",
        async () => {
          router.push(reply.tab ? `${panel}/${reply.tab}` : panel);
          await wait(650);
        },
      ],
      [
        "Destacando o conteúdo para você ver.",
        async () => {
          const target =
            document.querySelector("main h1") ??
            document.querySelector("main");
          target?.scrollIntoView({ block: "center", behavior: "smooth" });
          if (target instanceof HTMLElement) {
            const before = target.style.outline;
            target.style.outline = "3px solid #d4d4d8";
            target.style.outlineOffset = "4px";
            setTimeout(() => {
              target.style.outline = before;
            }, 2400);
          }
          await wait(500);
        },
      ],
      ["Pronto. É só olhar a tela; eu continuo aqui.", async () => undefined],
    ];
    setActing(true);
    stopRef.current = false;
    const done: string[] = [];
    const notDone: string[] = [];
    for (const [narration, run] of steps) {
      if (stopRef.current) {
        notDone.push(narration);
        continue;
      }
      pushReply({ title: "Assistente agindo", lines: [narration] });
      try {
        await run();
        done.push(narration);
      } catch {
        notDone.push(narration);
      }
      await wait(350);
    }
    setActing(false);
    if (notDone.length)
      pushReply({
        title: "Parei por aqui",
        lines: [
          `Feito: ${done.length ? done.join(" ") : "nada ainda"}`,
          `Não feito: ${notDone.join(" ")}`,
          "Nenhum dado foi alterado nesta navegação e a conversa continua aberta.",
        ],
      });
  }

  async function callApi(body: Record<string, unknown>) {
    const response = await fetch("/api/assistant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json().catch(() => ({}))) as
      | AssistantReply
      | { error?: string };
    if (!response.ok)
      throw new Error(
        "error" in data && data.error
          ? data.error
          : "Não consegui responder agora.",
      );
    return data as AssistantReply;
  }

  async function ask(text: string) {
    const intent = parseAssistantIntent(
      text,
      new Date().toISOString().slice(0, 10),
    );
    if (intent.kind === "parar") return stop("command");
    if (intent.kind === "confirmar")
      return pending ? confirmPending() : undefined;
    if (intent.kind === "negar") return stop("command");
    if (intent.kind === "desfazer") return undoLast();
    const wantsData =
      intent.kind !== "desconhecido" &&
      (panel !== "" || intent.kind === "planos" || intent.kind === "sistema");
    if (!wantsData) {
      const found = findAnswers(text);
      setMessages((list) => [
        ...list,
        { from: "user", text },
        { from: "bot", answer: found[0], related: found.slice(1) },
      ]);
      return;
    }
    setMessages((list) => [...list, { from: "user", text }]);
    setTyping(true);
    stopRef.current = false;
    try {
      const [reply] = await Promise.all([
        callApi({ barbershopId: shop || undefined, question: text }),
        wait(450),
      ]);
      if (stopRef.current) {
        pushReply({
          title: "Parei",
          lines: ["Parei antes de responder: nada foi alterado."],
        });
        return;
      }
      pushReply(reply);
      if (reply.pending) setPending(reply.pending);
      else if (reply.tab) await showOnScreen(reply);
    } catch (error) {
      pushReply({
        title: "Não consegui",
        lines: [
          error instanceof Error
            ? error.message
            : "Não consegui responder agora.",
        ],
      });
    } finally {
      setTyping(false);
    }
  }

  async function confirmPending() {
    if (!pending || !shop) return;
    const action = pending;
    setPending(null);
    setTyping(true);
    stopRef.current = false;
    try {
      const reply = await callApi({ barbershopId: shop, pending: action });
      pushReply(reply);
      if (reply.undo) setUndo(reply.undo);
      if (reply.tab) await showOnScreen(reply);
    } catch (error) {
      pushReply({
        title: "Não foi feito",
        lines: [
          error instanceof Error
            ? error.message
            : "Não consegui executar. Nada foi alterado.",
        ],
      });
    } finally {
      setTyping(false);
    }
  }

  async function undoLast() {
    if (!undo || !shop) {
      pushReply({
        title: "Desfazer",
        lines: ["Não há ação minha para desfazer agora."],
      });
      return;
    }
    const action = undo;
    setUndo(null);
    setTyping(true);
    try {
      const reply = await callApi({ barbershopId: shop, undo: action });
      pushReply(reply);
      if (reply.tab) await showOnScreen(reply);
    } catch (error) {
      pushReply({
        title: "Não consegui desfazer",
        lines: [
          error instanceof Error ? error.message : "Tente pela tela da agenda.",
        ],
      });
    } finally {
      setTyping(false);
    }
  }

  const chip =
    "min-h-11 rounded-full border border-white/15 px-3 text-xs font-semibold hover:bg-white/5";
  const faqChips = (ids: string[]) => (
    <div className="flex flex-wrap gap-2">
      {ids.map((id) => {
        const item = answerById(id);
        return item ? (
          <button
            key={id}
            type="button"
            className={chip}
            onClick={() =>
              setMessages((list) => [
                ...list,
                { from: "user", text: item.title },
                { from: "bot", answer: item, related: [] },
              ])
            }
          >
            {item.title}
          </button>
        ) : null;
      })}
    </div>
  );
  const dataChips = (labels: string[]) => (
    <div className="flex flex-wrap gap-2">
      {labels.map((label) => (
        <button
          key={label}
          type="button"
          className={chip}
          onClick={() => ask(label)}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Abrir assistente"
        style={{
          bottom: "calc(1rem + env(safe-area-inset-bottom))",
          right: "calc(1rem + env(safe-area-inset-right))",
        }}
        className="fixed z-[60] grid size-14 place-items-center rounded-full bg-[#d4d4d8] text-black shadow-xl print:hidden"
      >
        <MessageCircle size={24} />
      </button>
    );

  return (
    <section
      ref={panelRef}
      role="dialog"
      aria-label="Assistente"
      aria-modal={full || undefined}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        if (stop("esc")) return;
        if (full) void toggleFull();
        else setOpen(false);
      }}
      style={
        full ? undefined : { bottom: "calc(0.75rem + env(safe-area-inset-bottom))" }
      }
      className={
        full
          ? "fixed inset-0 z-[70] flex h-dvh w-screen flex-col bg-[#1b1b1b] text-sm"
          : `fixed inset-x-3 z-[60] flex flex-col rounded-2xl border border-white/15 bg-[#1b1b1b] text-sm shadow-2xl sm:left-auto sm:w-96 ${
              acting ? "max-h-[42dvh]" : "max-h-[78dvh]"
            }`
      }
    >
      <header className="flex items-center justify-between gap-2 border-b border-white/10 p-3 pl-4">
        <div className="min-w-0">
          <h2 className="font-bold">Assistente Barber</h2>
          <p className="text-xs text-neutral-400">
            Por regras, com os dados deste sistema
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={toggleFull}
            aria-label={full ? "Sair da tela cheia" : "Abrir em tela cheia"}
            aria-pressed={full}
            className="grid size-11 place-items-center rounded-full hover:bg-white/5"
          >
            {full ? <Minimize2 size={18} /> : <Expand size={18} />}
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Minimizar assistente"
            className="grid size-11 place-items-center rounded-full hover:bg-white/5"
          >
            <X size={18} />
          </button>
        </div>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        <p className="text-neutral-300">
          {panel
            ? "Pergunte pelos números da barbearia, peça uma ação ou escolha um assunto. Para parar qualquer ação: botão PARAR, escrever para/cancela ou apertar Esc."
            : "Posso explicar o sistema, comparar os planos com os valores reais e responder dúvidas. Dados da barbearia só dentro do painel, com login."}
        </p>
        {dataChips(panel ? DATA_CHIPS : PUBLIC_CHIPS)}
        {faqChips(suggestions(pathname))}
        {messages.map((message, index) =>
          message.from === "user" ? (
            <p
              key={index}
              ref={index === messages.length - 2 ? end : undefined}
              className="ml-auto w-fit max-w-[85%] rounded-2xl bg-[#d4d4d8] px-3 py-2 text-black"
            >
              {message.text}
            </p>
          ) : "reply" in message ? (
            <div
              key={index}
              className="space-y-2 rounded-2xl bg-white/5 p-3 leading-6"
            >
              <p className="font-bold">{message.reply.title}</p>
              {message.reply.lines.map((line) => (
                <p key={line} className="whitespace-pre-wrap text-neutral-300">
                  {line}
                </p>
              ))}
              <div className="flex flex-wrap gap-3 pt-1 text-xs font-bold">
                {panel && message.reply.tab !== undefined && (
                  <Link
                    href={
                      message.reply.tab
                        ? `${panel}/${message.reply.tab}`
                        : panel
                    }
                    className="inline-flex min-h-11 items-center underline"
                  >
                    Ir para a tela
                  </Link>
                )}
                {message.reply.link && (
                  <Link
                    href={message.reply.link.href}
                    className="inline-flex min-h-11 items-center underline"
                  >
                    {message.reply.link.label}
                  </Link>
                )}
              </div>
            </div>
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
                        className="inline-flex min-h-11 items-center underline"
                      >
                        Ir para a tela
                      </Link>
                    )}
                    {message.answer.link && (
                      <Link
                        href={message.answer.link.href}
                        className="inline-flex min-h-11 items-center underline"
                      >
                        {message.answer.link.label}
                      </Link>
                    )}
                  </div>
                  {message.related.length > 0 && (
                    <div className="space-y-1 pt-1">
                      <p className="text-xs text-neutral-500">Veja também</p>
                      {faqChips(message.related.map((item) => item.id))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <p>
                    Não encontrei essa resposta. Tente com outras palavras, como
                    “caixa”, “folga” ou “estoque”.
                  </p>
                  {faqChips(["primeiros-passos", "suporte"])}
                </>
              )}
            </div>
          ),
        )}
        {typing && (
          <div
            className="flex w-fit gap-1.5 rounded-2xl bg-white/5 px-3 py-3"
            aria-label="Assistente digitando"
          >
            {[0, 1, 2].map((dot) => (
              <span
                key={dot}
                className="size-2 animate-bounce rounded-full bg-neutral-400"
                style={{ animationDelay: `${dot * 150}ms` }}
              />
            ))}
          </div>
        )}
      </div>
      {pending && (
        <div className="flex gap-2 border-t border-white/10 p-3">
          <button
            type="button"
            onClick={confirmPending}
            className="accent-button min-h-11 flex-1 rounded-xl px-4 font-bold"
          >
            Sim, pode fazer
          </button>
          <button
            type="button"
            onClick={() => stop("button")}
            className="min-h-11 flex-1 rounded-xl border border-white/15 px-4 font-semibold"
          >
            Não
          </button>
        </div>
      )}
      {undo && !busy && (
        <div className="border-t border-white/10 p-3">
          <button
            type="button"
            onClick={undoLast}
            className="min-h-11 w-full rounded-xl border border-white/15 px-4 font-semibold"
          >
            Desfazer o que acabei de fazer
          </button>
        </div>
      )}
      {busy && (
        <div className="border-t border-white/10 p-3">
          <button
            type="button"
            onClick={() => stop("button")}
            aria-label="Parar a ação do assistente"
            className="min-h-11 w-full rounded-xl bg-red-300 px-4 font-black tracking-wide text-black"
          >
            PARAR
          </button>
        </div>
      )}
      <form
        className="flex gap-2 border-t border-white/10 p-3"
        style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
        onSubmit={(event) => {
          event.preventDefault();
          const text = question.trim();
          if (!text) return;
          setQuestion("");
          void ask(text);
        }}
      >
        <input
          autoFocus
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          maxLength={500}
          aria-label="Sua pergunta ou comando"
          placeholder={panel ? "Ex.: agenda de hoje" : "Ex.: quais são os planos?"}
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
