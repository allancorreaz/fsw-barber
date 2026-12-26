"use client";

import { useState } from "react";

export function WaitlistJoin({ serviceId }: { serviceId: string }) {
  const [day, setDay] = useState("");
  const [note, setNote] = useState("");

  async function join() {
    const response = await fetch("/api/waitlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ serviceId, day }),
    });
    const result = (await response.json()) as {
      message?: string;
      error?: string;
    };
    setNote(result.message ?? result.error ?? "");
  }

  return (
    <details className="rounded-xl border border-white/10 p-3 text-sm">
      <summary className="cursor-pointer text-neutral-300">
        Sem vaga no dia que você quer? Entre na lista de espera
      </summary>
      <div className="mt-3 flex gap-2">
        <input
          type="date"
          aria-label="Dia desejado"
          value={day}
          onChange={(event) => setDay(event.target.value)}
          className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#222222] px-3 py-2 text-white"
        />
        <button
          type="button"
          onClick={join}
          disabled={!day}
          className="rounded-xl border border-white/10 px-3 py-2 font-semibold disabled:opacity-50"
        >
          Entrar
        </button>
      </div>
      {note && <p className="mt-2 text-neutral-400">{note}</p>}
    </details>
  );
}
