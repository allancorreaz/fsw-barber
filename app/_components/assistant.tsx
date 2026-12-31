"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Expand, Minimize2, Send, X } from "lucide-react";
import { answerById, findAnswers, type Answer } from "@/app/_lib/assistant";
import { parseAssistantIntent } from "@/app/_lib/assistant-intents";
import {
  avancarFluxo,
  chipsContextuais,
  comandoDoFluxo,
  corrigirFluxo,
  novoFluxoAgendar,
  perguntaDoPasso,
  recuperacao,
  resumoCancelamento,
  type FluxoAgendar,
} from "@/app/_lib/assistant-chips";
import type {
  AssistantReply,
  PendingAction,
  UndoAction,
} from "@/app/_lib/assistant-data";
import {
  avancarDescoberta,
  avancarEmail,
  iniciarDescoberta,
  iniciarEmail,
  interpretarComandoTela,
  legalResposta,
  menuConsultivo,
  recomendacaoDescoberta,
  resumoDescoberta,
  type Descoberta,
  type EmailGuiado,
  type RespostaConsultiva,
} from "@/app/_lib/assistant-consultivo";
import { normalizeText } from "@/app/_lib/assistant-intents";

type Message =
  | { from: "user"; text: string }
  | { from: "bot"; answer?: Answer; related: Answer[] }
  | { from: "bot"; reply: AssistantReply };

const CAMPOS_FLUXO: Array<[keyof FluxoAgendar["escolhas"], string]> = [
  ["cliente", "Cliente"],
  ["servico", "Serviço"],
  ["barbeiro", "Barbeiro"],
  ["dia", "Dia"],
  ["hora", "Hora"],
];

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
  const [assunto, setAssunto] = useState<string | undefined>(undefined);
  const [cliente, setCliente] = useState<string | undefined>(undefined);
  const [respondidos, setRespondidos] = useState<string[]>([]);
  const [fluxo, setFluxo] = useState<FluxoAgendar | null>(null);
  const [corrigindoCampo, setCorrigindoCampo] = useState(false);
  const [menuCorrigir, setMenuCorrigir] = useState(false);
  const [corrigirPending, setCorrigirPending] = useState<
    null | "menu" | "dia" | "hora"
  >(null);
  const [undo, setUndo] = useState<UndoAction | null>(null);
  const [descoberta, setDescoberta] = useState<Descoberta | null>(null);
  const [emailGuiado, setEmailGuiado] = useState<EmailGuiado | null>(null);
  const [chipsConsultivo, setChipsConsultivo] = useState<string[] | null>(null);
  const [resumoDesc, setResumoDesc] = useState<string | undefined>(undefined);
  const [formulario, setFormulario] = useState<{
    campos: Array<{ rotulo: string; tipo: string }>; indice: number; valores: string[];
  } | null>(null);
  const [cliquePendente, setCliquePendente] = useState<string | null>(null);
  const stopRef = useRef(false);
  const panelRef = useRef<HTMLElement>(null);
  const end = useRef<HTMLParagraphElement>(null);
  const [, area, shop, tab] = pathname.split("/");
  const panel = area === "dashboard" && shop ? `/dashboard/${shop}` : "";
  const busy = typing || acting || !!pending || !!fluxo || !!descoberta || !!emailGuiado || !!formulario || !!cliquePendente;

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
    if (descoberta) {
      const r = avancarDescoberta(descoberta, "cancelar");
      setDescoberta(null); setChipsConsultivo(null);
      pushReply({ title: r.titulo, lines: r.linhas });
      return true;
    }
    if (emailGuiado) {
      const r = avancarEmail(emailGuiado, "cancelar");
      setEmailGuiado(null); setChipsConsultivo(null);
      pushReply({ title: r.titulo, lines: r.linhas });
      return true;
    }
    if (formulario) {
      const feitos = formulario.campos.slice(0, formulario.indice).map((c) => c.rotulo);
      setFormulario(null); setChipsConsultivo(null);
      pushReply({ title: "Parei o preenchimento", lines: [
        `Já feito: ${feitos.length ? feitos.join(", ") : "nenhum campo"}. Não foi feito: enviar o formulário. Os campos preenchidos continuam na tela.`] });
      return true;
    }
    if (cliquePendente) {
      setCliquePendente(null); setChipsConsultivo(null);
      pushReply({ title: "Parei", lines: ["Não cliquei em nada. A conversa continua aberta."] });
      return true;
    }
    if (fluxo) {
      const atual = fluxo;
      setFluxo(null);
      setCorrigindoCampo(false);
      setMenuCorrigir(false);
      pushReply({ title: "Cancelei o fluxo", lines: [resumoCancelamento(atual)] });
      return true;
    }
    if (pending) {
      setCorrigirPending(null);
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

  function contextoChips() {
    return {
      panel: panel !== "",
      tab,
      assunto,
      cliente,
      pending: !!pending,
      fluxo,
      respondidos,
    };
  }

  function startFlow(prefill: FluxoAgendar["escolhas"] = {}) {
    const novo = novoFluxoAgendar(prefill);
    setFluxo(novo);
    setMenuCorrigir(false);
    setCorrigindoCampo(false);
    pushReply({ title: "Agendar guiado", lines: [perguntaDoPasso(novo)] });
  }

  async function answerFlow(text: string) {
    if (!fluxo) return;
    setMessages((list) => [...list, { from: "user", text }]);
    const intent = parseAssistantIntent(text, new Date().toISOString().slice(0, 10));
    if (intent.kind === "naosei") {
      pushReply({
        title: "Sem problema",
        lines: [
          fluxo.passo === "resumo"
            ? "Você está no resumo: Confirmar confere no servidor e pede a confirmação final, Corrigir ajusta um campo sem recomeçar e Cancelar não agenda nada."
            : "Você está neste passo do agendamento guiado; responda só o que ele pede ou toque em Cancelar/PARAR para sair sem agendar nada.",
          perguntaDoPasso(fluxo),
        ],
      });
      return;
    }
    if (menuCorrigir) {
      const campo = CAMPOS_FLUXO.find(
        ([, rotulo]) => rotulo.toLowerCase() === text.trim().toLowerCase(),
      )?.[0];
      if (!campo) {
        pushReply({ title: "Corrigir", lines: ["Toque no campo que quer corrigir: Cliente, Serviço, Barbeiro, Dia ou Hora. O resto fica guardado."] });
        return;
      }
      setMenuCorrigir(false);
      setCorrigindoCampo(true);
      const volta = corrigirFluxo(fluxo, campo);
      setFluxo(volta);
      pushReply({ title: "Corrigir sem recomeçar", lines: [perguntaDoPasso(volta)] });
      return;
    }
    if (fluxo.passo === "resumo") {
      if (intent.kind === "corrigir") {
        setMenuCorrigir(true);
        pushReply({ title: "Corrigir um campo", lines: ["Qual campo quer corrigir? O resto do agendamento fica guardado."] });
        return;
      }
      if (intent.kind === "confirmar") {
        const comando = comandoDoFluxo(fluxo);
        setFluxo(null);
        pushReply({ title: "Conferindo no servidor", lines: ["Vou conferir cadastro, preço e horário livre. Nada é agendado antes da sua confirmação final."] });
        await askAssistant(comando, true);
        return;
      }
      pushReply({ title: "Resumo", lines: ["Neste passo é só Confirmar, Corrigir ou Cancelar.", perguntaDoPasso(fluxo)] });
      return;
    }
    const valor = text.trim();
    if (fluxo.passo === "dia" && !/^(hoje|amanhã|amanha|\d{1,2}\/\d{1,2}(\/\d{4})?)$/i.test(valor)) {
      pushReply({ title: "Dia", lines: ["Escolha Hoje, Amanhã ou escreva a data (ex.: 05/01). Nada foi agendado ainda."] });
      return;
    }
    if (fluxo.passo === "hora" && !/^([01]?\d|2[0-3])[:h]([0-5]\d)?$/.test(valor)) {
      pushReply({ title: "Hora", lines: ["Escreva a hora assim: 14:00 ou 14h30. Nada foi agendado ainda."] });
      return;
    }
    const escolha =
      fluxo.passo === "hora"
        ? valor.replace("h", ":").padEnd(5, "0")
        : valor;
    const proximo = corrigindoCampo
      ? { ...fluxo, passo: "resumo" as const, escolhas: { ...fluxo.escolhas, [fluxo.passo]: escolha } }
      : avancarFluxo(fluxo, { [fluxo.passo]: escolha });
    setCorrigindoCampo(false);
    setFluxo(proximo);
    if (proximo.escolhas.cliente) setCliente(proximo.escolhas.cliente);
    pushReply({ title: "Agendar guiado", lines: [perguntaDoPasso(proximo)] });
  }

  function startCorrectPending() {
    if (!pending) return;
    if (pending.type === "create-booking") {
      setCorrigirPending("menu");
      pushReply({
        title: "Corrigir sem recomeçar",
        lines: ["O que quer corrigir neste agendamento? Cliente, serviço e barbeiro ficam como estão; dia e hora eu ajusto aqui e o servidor reconfere o horário na confirmação."],
      });
      return;
    }
    setPending(null);
    pushReply({ title: "Corrigir", lines: ["Cancelei essa conclusão. Veja a agenda de hoje e diga o nome do cliente certo."] });
    void askAssistant("Agenda de hoje", true);
  }

  function correctPendingField(campo: "dia" | "hora", valor: string) {
    if (!pending || pending.type !== "create-booking") return;
    const data = new Date(pending.dateISO);
    if (campo === "dia") {
      const base = new Date();
      if (valor === "Amanhã") base.setDate(base.getDate() + 1);
      data.setFullYear(base.getFullYear(), base.getMonth(), base.getDate());
    } else {
      const [h, m] = valor.split(":").map(Number);
      data.setHours(h, m, 0, 0);
    }
    setPending({ ...pending, dateISO: data.toISOString(), summary: `${pending.summary} (corrigido: ${campo} para ${valor})` });
    setCorrigirPending(null);
    pushReply({
      title: "Corrigido",
      lines: [`Ajustei ${campo} para ${valor}, sem recomeçar. Confira o resumo e toque em Confirmar (o servidor reconfere se o horário está livre) ou Cancelar.`],
    });
  }


  function pushConsultiva(r: RespostaConsultiva) {
    if (r.descoberta !== undefined) setDescoberta(r.descoberta);
    if (r.email !== undefined) setEmailGuiado(r.email);
    setChipsConsultivo(r.chips.length ? r.chips : null);
    if (r.linhas.length)
      pushReply({ title: r.titulo, lines: r.linhas, link: r.link });
  }

  function destacarTela(el: Element | null) {
    if (!(el instanceof HTMLElement)) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    const antes = el.style.outline;
    el.style.outline = "3px solid #d4d4d8";
    el.style.outlineOffset = "4px";
    setTimeout(() => { el.style.outline = antes; }, 2400);
  }

  function alvosClicaveis(): HTMLElement[] {
    return [...document.querySelectorAll<HTMLElement>("a[href], button, [role='button']")].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && !el.closest("[aria-label^='ALDO']");
    });
  }
  const rotuloEl = (el: HTMLElement) =>
    normalizeText(el.getAttribute("aria-label") || el.textContent || "");
  function acharClicavel(termo: string): HTMLElement | null {
    const alvo = normalizeText(termo);
    const lista = alvosClicaveis();
    return lista.find((el) => rotuloEl(el) === alvo) ||
      lista.find((el) => rotuloEl(el).includes(alvo)) || null;
  }

  function camposFormulario() {
    const forms = [...document.querySelectorAll<HTMLFormElement>("main form, form")].filter(
      (f) => f.getBoundingClientRect().height > 0 && !f.closest("[aria-label^='ALDO']"));
    for (const form of forms) {
      const campos: Array<{ rotulo: string; tipo: string; el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement }> = [];
      form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea")
        .forEach((el) => {
          const tipo = (el as HTMLInputElement).type || el.tagName.toLowerCase();
          if (["hidden", "submit", "button", "file", "checkbox", "radio"].includes(tipo)) return;
          if (el.getBoundingClientRect().height === 0 || (el as HTMLInputElement).disabled) return;
          const label = el.id ? form.querySelector(`label[for='${CSS.escape(el.id)}']`) : el.closest("label");
          campos.push({ tipo, el, rotulo: (label?.textContent || el.getAttribute("aria-label") ||
            (el as HTMLInputElement).placeholder || el.name || "campo").replace(/\s+/g, " ").trim() });
        });
      if (campos.length) return { form, campos };
    }
    return null;
  }

  function perguntarCampo(f: { campos: Array<{ rotulo: string; tipo: string }>; indice: number; valores: string[] }) {
    const achado = camposFormulario();
    const campo = f.campos[f.indice];
    if (achado) destacarTela(achado.campos[f.indice]?.el ?? null);
    if (campo.tipo === "password") {
      pushReply({ title: "Formulário guiado", lines: [
        `Campo ${f.indice + 1} de ${f.campos.length} — ${campo.rotulo}: por segurança, senha quem digita é você, direto no campo destacado. Depois me diga “pronto”.`] });
      setChipsConsultivo(["Cancelar"]);
      return;
    }
    const el = achado?.campos[f.indice]?.el;
    if (el instanceof HTMLSelectElement) {
      pushReply({ title: "Formulário guiado", lines: [
        `Campo ${f.indice + 1} de ${f.campos.length} — ${campo.rotulo}. Toque numa opção ou escreva igual.`] });
      setChipsConsultivo([...el.options].map((o) => o.textContent?.trim() || "").filter(Boolean).slice(0, 6));
      return;
    }
    pushReply({ title: "Formulário guiado", lines: [
      `Campo ${f.indice + 1} de ${f.campos.length} — ${campo.rotulo}. Escreva o valor que eu preencho na tela, um campo por vez. Cancelar/PARAR sai sem enviar.`] });
    setChipsConsultivo(["Cancelar"]);
  }

  function resumoFormulario(f: { campos: Array<{ rotulo: string; tipo: string }>; valores: string[] }) {
    pushReply({ title: "Resumo do formulário", lines: [
      ...f.campos.map((c, i) => `• ${c.rotulo}: ${c.tipo === "password" ? "(senha digitada por você)" : f.valores[i] || "(vazio)"}`),
      "É isso mesmo? Confirmar envia o formulário; Corrigir ajusta um campo sem recomeçar; Cancelar não envia nada."] });
    setChipsConsultivo(["Confirmar", "Corrigir", "Cancelar"]);
  }

  /** Fluxo de formulário guiado / clique destrutivo pendente. true = consumiu. */
  function responderFormulario(text: string): boolean {
    const t = normalizeText(text);
    if (cliquePendente) {
      if (/^(confirmar|sim|pode|isso)$/.test(t)) {
        const alvo = acharClicavel(cliquePendente);
        setCliquePendente(null);
        setChipsConsultivo(null);
        if (alvo) { destacarTela(alvo); pushReply({ title: "Confirmado", lines: [`Clicando em “${rotuloEl(alvo)}” agora.`] }); setTimeout(() => alvo.click(), 600); }
        else pushReply({ title: "Não cliquei", lines: ["O botão não está mais visível, então não cliquei em nada."] });
        return true;
      }
      if (/^(nao|nao pode)$/.test(t)) {
        setCliquePendente(null); setChipsConsultivo(null);
        pushReply({ title: "Cancelado", lines: ["Não cliquei em nada. A conversa continua aqui."] });
        return true;
      }
    }
    if (!formulario) return false;
    const f = formulario;
    if (f.indice >= f.campos.length) {
      if (/^(confirmar|sim|pode|enviar)$/.test(t)) {
        const achado = camposFormulario();
        setFormulario(null); setChipsConsultivo(null);
        const submit = achado?.form.querySelector<HTMLElement>("button[type='submit'], button:not([type])");
        if (submit) { destacarTela(submit); pushReply({ title: "Confirmado", lines: ["Enviando o formulário pela tela…"] }); setTimeout(() => submit.click(), 600); }
        else pushReply({ title: "Não enviei", lines: ["Não achei o botão de enviar; confira a tela e toque em Salvar."] });
        return true;
      }
      if (t === "corrigir") {
        pushReply({ title: "Corrigir um campo", lines: ["Corrigir só um campo, sem recomeçar. Qual? " +
          f.campos.map((c) => `“corrigir ${normalizeText(c.rotulo)}”`).join(", ") + "."] });
        setChipsConsultivo(f.campos.slice(0, 5).map((c) => `Corrigir ${c.rotulo}`));
        return true;
      }
      const corrigir = t.match(/^corrigir (.+)$/);
      if (corrigir) {
        const i = f.campos.findIndex((c) => normalizeText(c.rotulo).includes(corrigir[1]));
        if (i >= 0) { const novo = { ...f, indice: i }; setFormulario(novo); perguntarCampo(novo); return true; }
      }
      pushReply({ title: "Resumo do formulário", lines: ["No resumo é só Confirmar, Corrigir ou Cancelar."] });
      setChipsConsultivo(["Confirmar", "Corrigir", "Cancelar"]);
      return true;
    }
    const campo = f.campos[f.indice];
    const valor = text.trim();
    const achado = camposFormulario();
    const el = achado?.campos[f.indice]?.el;
    if (campo.tipo === "password") {
      if (!/^(pronto|digitei|feito)$/.test(t)) {
        pushReply({ title: "Senha", lines: ["Senha não vai pelo chat. Digite direto no campo destacado e me diga “pronto”."] });
        return true;
      }
    } else if (campo.tipo === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(valor)) {
      pushReply({ title: "E-mail inválido", lines: ["Esse e-mail não parece válido (ex.: nome@empresa.com.br). Escreva de novo; nada foi enviado."] });
      return true;
    } else if (el instanceof HTMLSelectElement) {
      const opcao = [...el.options].find((o) => normalizeText(o.textContent || "") === t || normalizeText(o.value) === t);
      if (!opcao) { pushReply({ title: "Opção não encontrada", lines: ["Toque numa das opções ou escreva igual ao texto da lista."] }); perguntarCampo(f); return true; }
      destacarTela(el); el.focus({ preventScroll: true });
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set?.call(el, opcao.value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    } else if (el) {
      destacarTela(el); el.focus({ preventScroll: true });
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, valor);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
    const valores = [...f.valores];
    const corrigindo = Boolean(f.valores[f.indice]) && f.valores.filter(Boolean).length >= f.campos.length - 1;
    valores[f.indice] = campo.tipo === "password" ? "(senha)" : valor;
    const proximo = { campos: f.campos, indice: corrigindo ? f.campos.length : f.indice + 1, valores };
    setFormulario(proximo);
    if (proximo.indice >= f.campos.length) resumoFormulario(proximo);
    else perguntarCampo(proximo);
    return true;
  }

  async function executarTela(text: string): Promise<boolean> {
    const cmd = interpretarComandoTela(text, panel !== "");
    if (!cmd) return false;
    switch (cmd.tipo) {
      case "topo":
        window.scrollTo({ top: 0, behavior: "smooth" });
        pushReply({ title: "Topo da página", lines: ["Voltei ao topo para você ver."] });
        return true;
      case "tela-cheia":
        if (cmd.entrar !== full) await toggleFull();
        pushReply({ title: "Tela cheia", lines: [cmd.entrar ? "Tela cheia aberta. Esc ou “sair da tela cheia” voltam ao normal." : "Saí da tela cheia. A conversa continua aqui."] });
        return true;
      case "minimizar":
        pushReply({ title: "Minimizado", lines: ["A conversa fica guardada aqui. Toque no ALDO para voltar."] });
        setTimeout(() => setOpen(false), 500);
        return true;
      case "cookies":
        try { localStorage.removeItem("cookie-consent"); } catch { /* sem armazenamento */ }
        window.dispatchEvent(new Event("cookie-consent-change"));
        pushReply({ title: "Preferências de cookies", lines: ["Reabri o aviso de cookies: essenciais sempre ligados, medição só se você aceitar. Recusar é respeitado."] });
        return true;
      case "tema":
        pushReply({ title: "Tema", lines: ["Este sistema não tem troca de tema claro/escuro na interface, então não vou fingir que mudei. O visual atual é o padrão."] });
        return true;
      case "voltar":
        pushReply({ title: "Voltando", lines: ["Voltando para a página anterior…"] });
        setTimeout(() => window.history.back(), 400);
        return true;
      case "imprimir":
        pushReply({ title: "Imprimir", lines: ["Abrindo a impressão do navegador — quem confirma é você."] });
        setTimeout(() => window.print(), 400);
        return true;
      case "menu": {
        const botao = acharClicavel("menu");
        if (botao) { destacarTela(botao); setTimeout(() => botao.click(), 400);
          pushReply({ title: "Menu", lines: [cmd.abrir ? "Menu aberto na tela." : "Menu fechado."] }); }
        else pushReply({ title: "Menu", lines: ["Não achei um botão de menu visível nesta tela."] });
        return true;
      }
      case "navegar": {
        pushReply({ title: `Abrindo ${cmd.rotulo}`, lines: [`Abrindo ${cmd.rotulo} para você ver…`] });
        await wait(500);
        if (cmd.href.startsWith("__painel__/")) {
          const tab = cmd.href.replace("__painel__/", "");
          router.push(tab ? `${panel}/${tab}` : panel);
        } else if (cmd.href.startsWith("#")) {
          const alvo = document.querySelector(cmd.href);
          if (alvo) destacarTela(alvo); else router.push("/" + cmd.href);
        } else router.push(cmd.href);
        return true;
      }
      case "exportar": {
        const link = acharClicavel(cmd.termo) || acharClicavel("exportar") || acharClicavel("baixar");
        if (link && (link as HTMLAnchorElement).href) {
          destacarTela(link);
          pushReply({ title: "Baixando", lines: [`Achei “${rotuloEl(link)}” na tela e vou baixar para você.`] });
          setTimeout(() => link.click(), 600);
        } else if (panel) {
          pushReply({ title: "Importar e exportar", lines: ["Abrindo a tela Dados, onde ficam os downloads. Lá eu clico no arquivo que você pedir."] });
          await wait(500);
          router.push(`${panel}/import`);
        } else {
          pushReply({ title: "Download", lines: ["Na apresentação não há download. Os dados se exportam dentro do painel, na tela Dados, depois de entrar."] });
        }
        return true;
      }
      case "clicar": {
        const alvo = acharClicavel(cmd.termo);
        if (!alvo) {
          pushReply({ title: "Não achei esse botão", lines: [`Não há botão ou link visível chamado “${cmd.termo}” nesta tela, e não vou inventar. Me diga a tela (ex.: “abrir caixa”) ou o nome exato do botão.`] });
          return true;
        }
        destacarTela(alvo);
        if (cmd.destrutivo) {
          setCliquePendente(cmd.termo);
          pushReply({ title: "Confirmar antes", lines: [`Destaquei “${rotuloEl(alvo)}” na tela. Isso altera dado, então confirmo antes: posso clicar? Nada foi feito ainda.`] });
          setChipsConsultivo(["Confirmar", "Cancelar"]);
          return true;
        }
        pushReply({ title: "Clicando", lines: [`Clicando em “${rotuloEl(alvo)}” para você ver…`] });
        setTimeout(() => alvo.click(), 700);
        return true;
      }
      case "preencher-formulario": {
        const achado = camposFormulario();
        if (!achado) {
          pushReply({ title: "Sem formulário visível", lines: ["Não há formulário visível nesta tela. Abra a tela do cadastro e peça de novo que eu preencho campo a campo."] });
          return true;
        }
        const f = { campos: achado.campos.map(({ rotulo, tipo }) => ({ rotulo, tipo })), indice: 0, valores: achado.campos.map(() => "") };
        setFormulario(f);
        pushReply({ title: "Formulário guiado", lines: [`Achei o formulário com ${achado.campos.length} campo(s). Pergunto um por vez e preencho na tela; só envio depois do resumo e da sua confirmação.`] });
        perguntarCampo(f);
        return true;
      }
      case "impossivel":
        pushReply({ title: "Isso eu não consigo pelo navegador", lines: ["Não vou fingir que fiz. O que dá: preparo a mensagem pronta no WhatsApp/e-mail para você enviar, ou abro a tela certa do sistema."] });
        return true;
    }
  }

  async function askAssistant(text: string, internal = false) {
    const intent = parseAssistantIntent(
      text,
      new Date().toISOString().slice(0, 10),
    );
    if (intent.kind === "parar") return stop("command");
    if (fluxo) return answerFlow(text);
    if (descoberta || emailGuiado || formulario || cliquePendente) {
      if (!internal) setMessages((list) => [...list, { from: "user", text }]);
      if (descoberta) {
        const r = avancarDescoberta(descoberta, text);
        if (r.confirmarDescoberta) {
          setDescoberta(null);
          setResumoDesc(resumoDescoberta(r.confirmarDescoberta));
          setTyping(true);
          try {
            const reply = await callApi({ question: "Quais são os planos?" });
            pushConsultiva(recomendacaoDescoberta(r.confirmarDescoberta, reply.plans ?? [], 14));
          } catch {
            pushConsultiva(recomendacaoDescoberta(r.confirmarDescoberta, [], 14));
          } finally { setTyping(false); }
          return;
        }
        pushConsultiva(r);
        return;
      }
      if (emailGuiado) { pushConsultiva(avancarEmail(emailGuiado, text)); return; }
      if (responderFormulario(text)) return;
    }
    if (!pending) {
      const tNorm = normalizeText(text);
      if (/enviar e-?mail guiado|montar e-?mail|falar com o allan por e-?mail/.test(tNorm)) {
        if (!internal) setMessages((list) => [...list, { from: "user", text }]);
        pushConsultiva(iniciarEmail(resumoDesc));
        return;
      }
      const descobertaNova = !panel ? iniciarDescoberta(text) : null;
      if (descobertaNova) {
        if (!internal) setMessages((list) => [...list, { from: "user", text }]);
        pushConsultiva(descobertaNova);
        return;
      }
      const legal = legalResposta(text, panel !== "");
      if (legal) {
        if (!internal) setMessages((list) => [...list, { from: "user", text }]);
        pushConsultiva(legal);
        return;
      }
      const menu = menuConsultivo(text, panel !== "");
      if (menu) {
        if (!internal) setMessages((list) => [...list, { from: "user", text }]);
        pushConsultiva(menu);
        return;
      }
      if (await executarTela(text)) {
        if (!internal) setMessages((list) => [...list, { from: "user", text }]);
        return;
      }
      setChipsConsultivo(null);
    }
    if (intent.kind === "confirmar")
      return pending ? confirmPending() : undefined;
    if (intent.kind === "corrigir")
      return pending ? startCorrectPending() : undefined;
    if (intent.kind === "negar") return stop("command");
    if (intent.kind === "desfazer") return undoLast();
    if (intent.kind === "naosei") {
      if (!internal) setMessages((list) => [...list, { from: "user", text }]);
      const rec = recuperacao(contextoChips());
      pushReply({ title: "Sem problema", lines: [rec.texto] });
      return;
    }
    if (intent.kind === "agendar" && panel && !intent.time) {
      if (!internal) setMessages((list) => [...list, { from: "user", text }]);
      setAssunto("agenda");
      startFlow(cliente ? { cliente } : {});
      return;
    }
    if (intent.kind !== "desconhecido") {
      setAssunto(intent.kind);
      if ((intent.kind === "buscar-cliente" || intent.kind === "concluir") && intent.term)
        setCliente(intent.term);
      setRespondidos((lista) => [...lista, text].slice(-3));
    }
    const wantsData =
      intent.kind !== "desconhecido" &&
      (panel !== "" || intent.kind === "planos" || intent.kind === "sistema");
    if (!wantsData) {
      const found = findAnswers(text);
      setMessages((list) => [
        ...list,
        ...(internal ? [] : [{ from: "user" as const, text }]),
        { from: "bot" as const, answer: found[0], related: found.slice(1) },
      ]);
      return;
    }
    if (!internal) setMessages((list) => [...list, { from: "user", text }]);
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


  if (!open)
    return (
      <>
      <a
        href="https://wa.me/5521974867618?text=Ol%C3%A1%2C%20Allan!%20Vim%20pela%20p%C3%A1gina%20do%20FSW%20Barber%20e%20quero%20tirar%20uma%20d%C3%BAvida."
        target="_blank" rel="noopener noreferrer"
        aria-label="Falar com o Allan no WhatsApp"
        style={{
          bottom: "calc(1rem + env(safe-area-inset-bottom))",
          right: "calc(1rem + env(safe-area-inset-right))",
        }}
        className="fixed z-[60] grid size-14 place-items-center rounded-full bg-[#22c55e] text-black shadow-xl print:hidden"
      >
        <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.2 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.4-.7-2.9-1.2-4.7-4.1-4.9-4.3-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.4.6-.4.5c-.1.1-.3.3-.1.6.2.3.8 1.4 1.8 2.2 1.2 1.1 2.3 1.5 2.6 1.6.3.1.5.1.7-.1l1-1.2c.2-.3.4-.2.7-.1l2.1 1c.3.2.5.3.6.4 0 .1 0 .7-.2 1.3Z"/></svg>
      </a>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Abrir o ALDO, assistente do FSW Barber"
        style={{
          bottom: "calc(5.25rem + env(safe-area-inset-bottom))",
          right: "calc(1rem + env(safe-area-inset-right))",
        }}
        className="fixed z-[60] grid size-14 place-items-center overflow-hidden rounded-full bg-[#d4d4d8] p-0 text-black shadow-xl print:hidden"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/aldo-112.webp" srcSet="/aldo-112.webp 1x, /aldo-224.webp 2x" alt="ALDO, assistente do Allan" width={56} height={56} className="size-14 rounded-full object-cover" />
      </button>
      </>
    );

  return (
    <section
      ref={panelRef}
      role="dialog"
      aria-label="ALDO, assistente do FSW Barber"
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
        <div className="flex min-w-0 items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/aldo-112.webp" srcSet="/aldo-112.webp 1x, /aldo-224.webp 2x" alt="ALDO, assistente do Allan" width={38} height={38} className="size-[38px] shrink-0 rounded-full object-cover" />
          <div className="min-w-0">
          <h2 className="font-bold">ALDO, assistente do FSW Barber</h2>
          <p className="text-xs text-neutral-400">
            Por regras, com os dados deste sistema
          </p>
          </div>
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
            aria-label="Minimizar o ALDO"
            className="grid size-11 place-items-center rounded-full hover:bg-white/5"
          >
            <X size={18} />
          </button>
        </div>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        <p className="text-neutral-300">
          {panel
            ? "Me diga o que quer fazer que eu conduzo passo a passo: agenda, caixa, estoque, agendar guiado, abrir telas, preencher formulário. Para parar: botão PARAR, escrever para/cancela ou Esc."
            : "Me conta o que você busca que eu conduzo a descoberta e indico o plano pelos preços reais (14 dias grátis). Também explico o sistema, termos, privacidade e cookies. Dados da barbearia só dentro do painel, com login."}
        </p>
        {!pending && (
          <div className="flex flex-wrap gap-2">
            {(chipsConsultivo ?? chipsContextuais(contextoChips())).map((label) => (
              <button
                key={label}
                type="button"
                className={chip}
                onClick={() => void askAssistant(label)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {!fluxo && !pending && !chipsConsultivo && faqChips(suggestions(pathname))}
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
              <p className="flex items-center gap-2 text-xs font-bold">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/aldo-112.webp" alt="ALDO, assistente do Allan" width={26} height={26} className="size-[26px] rounded-full object-cover" />
                ALDO
              </p>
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
              <p className="flex items-center gap-2 text-xs font-bold">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/aldo-112.webp" alt="ALDO, assistente do Allan" width={26} height={26} className="size-[26px] rounded-full object-cover" />
                ALDO
              </p>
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
            aria-label="ALDO digitando"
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
      {pending && corrigirPending === "menu" && (
        <div className="flex flex-wrap gap-2 border-t border-white/10 p-3">
          <button type="button" onClick={() => setCorrigirPending("dia")} className="min-h-11 flex-1 rounded-xl border border-white/15 px-4 font-semibold">
            Corrigir dia
          </button>
          <button type="button" onClick={() => setCorrigirPending("hora")} className="min-h-11 flex-1 rounded-xl border border-white/15 px-4 font-semibold">
            Corrigir hora
          </button>
          <button type="button" onClick={() => setCorrigirPending(null)} className="min-h-11 flex-1 rounded-xl border border-white/15 px-4 font-semibold">
            Voltar
          </button>
        </div>
      )}
      {pending && corrigirPending === "dia" && (
        <div className="flex flex-wrap gap-2 border-t border-white/10 p-3">
          {["Hoje", "Amanhã"].map((dia) => (
            <button key={dia} type="button" onClick={() => correctPendingField("dia", dia)} className="min-h-11 flex-1 rounded-xl border border-white/15 px-4 font-semibold">
              {dia}
            </button>
          ))}
        </div>
      )}
      {pending && corrigirPending === "hora" && (
        <div className="flex flex-wrap gap-2 border-t border-white/10 p-3">
          {["09:00", "10:00", "14:00", "15:00"].map((hora) => (
            <button key={hora} type="button" onClick={() => correctPendingField("hora", hora)} className="min-h-11 flex-1 rounded-xl border border-white/15 px-4 font-semibold">
              {hora}
            </button>
          ))}
        </div>
      )}
      {pending && !corrigirPending && (
        <div className="flex gap-2 border-t border-white/10 p-3">
          <button
            type="button"
            onClick={confirmPending}
            className="accent-button min-h-11 flex-1 rounded-xl px-4 font-bold"
          >
            Confirmar
          </button>
          <button
            type="button"
            onClick={startCorrectPending}
            className="min-h-11 flex-1 rounded-xl border border-white/15 px-4 font-semibold"
          >
            Corrigir
          </button>
          <button
            type="button"
            onClick={() => stop("button")}
            className="min-h-11 flex-1 rounded-xl border border-white/15 px-4 font-semibold"
          >
            Cancelar
          </button>
        </div>
      )}
      {fluxo && menuCorrigir && (
        <div className="flex flex-wrap gap-2 border-t border-white/10 p-3">
          {CAMPOS_FLUXO.map(([, rotulo]) => (
            <button
              key={rotulo}
              type="button"
              onClick={() => void askAssistant(rotulo)}
              className="min-h-11 rounded-full border border-white/15 px-4 text-xs font-semibold hover:bg-white/5"
            >
              {rotulo}
            </button>
          ))}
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
            aria-label="Parar a ação do ALDO"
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
          void askAssistant(text);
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
