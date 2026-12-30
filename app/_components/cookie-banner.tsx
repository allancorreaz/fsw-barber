"use client";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Analytics } from "@vercel/analytics/next";

const KEY = "cookie-consent";
const EVENT = "cookie-consent-change";

/** Escolha guardada: "all" (aceitar), "none" (recusar) ou JSON personalizado. */
function read() {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

function save(value: string) {
  try {
    if (value) localStorage.setItem(KEY, value);
    else localStorage.removeItem(KEY);
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

/** Medição de visitas só com aceite total ou personalizado com a opção ligada. */
function analyticsAllowed(choice: string) {
  if (choice === "all") return true;
  try {
    return JSON.parse(choice)?.analytics === true;
  } catch {
    return false;
  }
}

export function CookiePreferences({ className }: { className: string }) {
  return (
    <button type="button" className={className} onClick={() => save("")}>
      Preferências de cookies
    </button>
  );
}

export function CookieBanner() {
  // No servidor o valor é null, para o aviso não piscar antes de ler a escolha.
  const choice = useSyncExternalStore<string | null>(
    subscribe,
    read,
    () => null,
  );
  const [customizing, setCustomizing] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  if (choice === null) return null;
  if (choice !== "")
    return analyticsAllowed(choice) ? <Analytics /> : null;
  const button =
    "min-h-11 flex-1 rounded-xl border border-white/20 px-3 py-3 text-sm font-bold";
  return (
    <div
      role="region"
      aria-label="Aviso de cookies"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-lg rounded-2xl border border-white/15 bg-[#1f1f1f] p-4 text-sm text-neutral-200 shadow-xl"
    >
      <p>
        Usamos cookies essenciais para o login. Com o seu aceite, também medimos
        visitas.{" "}
        <Link href="/cookies" className="underline">
          Saiba mais
        </Link>
      </p>
      {customizing ? (
        <div className="mt-3 space-y-3">
          <label className="flex items-start gap-3">
            <input type="checkbox" checked disabled className="mt-0.5 size-5" />
            <span>
              <strong className="block">Essenciais</strong>
              Mantêm você conectado e protegem o login. Sempre ativos.
            </span>
          </label>
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={analytics}
              onChange={(event) => setAnalytics(event.target.checked)}
              className="mt-0.5 size-5"
            />
            <span>
              <strong className="block">Medição de visitas</strong>
              Conta visitas de forma agregada (Vercel Web Analytics).
            </span>
          </label>
          <div className="flex gap-3">
            <button
              type="button"
              className={button}
              onClick={() => setCustomizing(false)}
            >
              Voltar
            </button>
            <button
              type="button"
              className={button}
              onClick={() => save(JSON.stringify({ analytics }))}
            >
              Salvar escolhas
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-3">
          <button type="button" className={button} onClick={() => save("none")}>
            Recusar
          </button>
          <button
            type="button"
            className={button}
            onClick={() => setCustomizing(true)}
          >
            Personalizar
          </button>
          <button type="button" className={button} onClick={() => save("all")}>
            Aceitar
          </button>
        </div>
      )}
    </div>
  );
}
