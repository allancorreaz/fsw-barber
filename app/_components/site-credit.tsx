import Link from "next/link";
import { LEGAL } from "@/app/_lib/legal";
import { CookiePreferences } from "./cookie-banner";

const linkClass =
  "rounded transition hover:text-[#d4d4d8] focus-visible:outline-2 focus-visible:outline-[#d4d4d8]";

export function SiteCredit() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-3 border-t border-white/10 bg-[#171717] px-4 pt-5 pb-28 text-sm text-neutral-400 sm:pb-24">
      <span className="rounded-full border border-white/20 px-2.5 py-1 text-xs font-semibold">
        Em desenvolvimento
      </span>
      <span>
        Desenvolvido por{" "}
        <a
          href="https://contatoallancorrea.com.br"
          target="_blank"
          rel="noopener noreferrer"
          className={`${linkClass} font-semibold text-neutral-200`}
        >
          Allan Correa
        </a>
      </span>
      <Link
        href="/ajuda"
        className={`${linkClass} underline underline-offset-4`}
      >
        Central de ajuda
      </Link>
      <Link
        href="/sobre"
        className={`${linkClass} underline underline-offset-4`}
      >
        Sobre o projeto
      </Link>
      {[
        ["/termos", "Termos"],
        ["/privacidade", "Privacidade"],
        ["/cookies", "Cookies"],
        ["/reembolso", "Reembolso"],
      ].map(([href, label]) => (
        <Link key={href} href={href} className={linkClass}>
          {label}
        </Link>
      ))}
      <CookiePreferences className={linkClass} />
      <a
        href="https://contatoallancorrea.com.br"
        target="_blank"
        rel="noopener noreferrer"
        className={linkClass}
      >
        Projetos
      </a>
      <p className="w-full text-center text-xs leading-5">
        © 2026 {LEGAL.name} · CNPJ {LEGAL.document}
        <br />
        {LEGAL.address} ·{" "}
        <a href={`mailto:${LEGAL.email}`} className={linkClass}>
          {LEGAL.email}
        </a>
      </p>
    </div>
  );
}
