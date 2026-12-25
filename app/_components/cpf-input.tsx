/** Campo de CPF exigido por alguns provedores (ex.: Asaas) para emitir a cobrança. Não é guardado na plataforma. */
export function CpfInput({ className = "" }: { className?: string }) {
  return (
    <label className={`block text-xs text-neutral-400 ${className}`}>
      CPF do pagador
      <input
        name="document"
        required
        inputMode="numeric"
        autoComplete="off"
        placeholder="000.000.000-00"
        pattern="[0-9.\-/ ]{11,18}"
        maxLength={18}
        className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-sm text-white outline-none focus:border-[#00d6ca]/60"
      />
    </label>
  );
}
