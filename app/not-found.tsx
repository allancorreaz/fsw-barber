import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center px-5 text-center">
      <div>
        <h1 className="text-2xl font-black">Página não encontrada</h1>
        <Link
          href="/"
          className="mt-6 inline-block text-sm font-bold text-[#c8f169]"
        >
          Voltar ao início
        </Link>
      </div>
    </main>
  );
}
