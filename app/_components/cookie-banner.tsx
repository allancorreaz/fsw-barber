"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Analytics } from "@vercel/analytics/next";

const KEY = "cookie-consent";
const EVENT = "cookie-consent-change";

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
  if (choice === "all") return <Analytics />;
  if (choice !== "") return null;
  const button =
    "min-h-11 flex-1 rounded-xl border border-white/20 px-4 py-3 text-sm font-bold";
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
      <div className="mt-3 flex gap-3">
        <button type="button" className={button} onClick={() => save("none")}>
          Rejeitar
        </button>
        <button type="button" className={button} onClick={() => save("all")}>
          Aceitar
        </button>
      </div>
    </div>
  );
}
