"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center px-5 text-center">
      <div>
        <h1 className="text-2xl font-black">Algo deu errado</h1>
        <p className="mt-3 text-sm text-neutral-400">
          Tente novamente em alguns instantes.
        </p>
        <button
          onClick={reset}
          className="accent-button mt-6 rounded-xl px-5 py-3 text-sm font-bold"
        >
          Tentar novamente
        </button>
      </div>
    </main>
  );
}
