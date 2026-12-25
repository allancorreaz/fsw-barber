import Image from "next/image";

const linkClass =
  "rounded transition hover:text-[#d4d4d8] focus-visible:outline-2 focus-visible:outline-[#d4d4d8]";

export function SiteCredit() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-3 border-t border-white/10 bg-[#171717] px-4 py-5 text-sm text-neutral-400">
      <span>Desenvolvido por</span>
      <a
        href="https://contatoallancorrea.com.br"
        target="_blank"
        rel="noopener"
        className={`${linkClass} font-semibold text-neutral-200`}
      >
        Allan Correa
      </a>
      <span aria-hidden="true">-</span>
      <a
        href="https://ctrl3.com.br"
        target="_blank"
        rel="noopener"
        className={linkClass}
      >
        <Image
          src="/ctrl3-logo.png"
          alt="CTRL+3"
          width={104}
          height={24}
          unoptimized
        />
      </a>
    </div>
  );
}
