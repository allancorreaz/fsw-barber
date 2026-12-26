import { inputClass } from "@/app/_components/dashboard-shell";
import { saveReceiptSettings } from "@/app/dashboard/[barbershopId]/settings/actions";

type Props = {
  barbershopId: string;
  shop: {
    name: string;
    brevoKeyEnc: string | null;
    receiptEnabled: boolean;
    receiptSenderName: string | null;
    receiptSenderEmail: string | null;
    receiptMessage: string | null;
  };
};

const STEPS = [
  "Crie uma conta grátis em brevo.com com o e-mail da barbearia (300 e-mails por dia no plano grátis).",
  "Na Brevo, abra seu nome no topo, depois Senders, Domains & IPs, aba Senders, e toque em Add a sender. Confirme o código que chega no e-mail.",
  "Ainda no menu do seu nome, abra SMTP & API, aba API Keys, e toque em Generate a new API key. Copie a chave (começa com xkeysib-).",
  "Em Security, Authorized IPs, desative o bloqueio de IPs desconhecidos para as chaves de API. Sem isso os envios podem parar depois.",
  "Volte aqui, cole a chave, informe o mesmo e-mail remetente, marque o envio automático e toque em Salvar e enviar teste.",
];

export function ReceiptSettings({ barbershopId, shop }: Props) {
  const connected = Boolean(shop.brevoKeyEnc);
  return (
    <section id="comprovante" className="surface mb-6 rounded-2xl p-6">
      <h2 className="text-lg font-bold">Comprovante por e-mail</h2>
      <p className="mt-1 text-sm text-neutral-400">
        Enviado ao cliente quando o atendimento é concluído, pela conta Brevo da
        barbearia. Não é documento fiscal.{" "}
        {connected ? "Conta conectada." : "Ainda não conectado."}
      </p>
      <details className="mt-4 text-sm" open={!connected}>
        <summary className="cursor-pointer font-semibold">Como fazer</summary>
        <ol className="mt-2 list-decimal space-y-2 pl-5 text-neutral-300">
          {STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </details>
      <form
        action={saveReceiptSettings.bind(null, barbershopId)}
        className="mt-5 grid gap-3 sm:grid-cols-2"
      >
        <label className="text-sm sm:col-span-2">
          Chave de API da Brevo
          <input
            name="brevoKey"
            type="password"
            autoComplete="off"
            maxLength={200}
            placeholder={connected ? "Salva. Preencha só para trocar." : ""}
            className={`${inputClass} mt-1`}
          />
        </label>
        <label className="text-sm">
          E-mail remetente
          <input
            name="senderEmail"
            type="email"
            required
            defaultValue={shop.receiptSenderEmail ?? ""}
            className={`${inputClass} mt-1`}
          />
        </label>
        <label className="text-sm">
          Nome que aparece
          <input
            name="senderName"
            maxLength={80}
            defaultValue={shop.receiptSenderName ?? shop.name}
            className={`${inputClass} mt-1`}
          />
        </label>
        <label className="text-sm sm:col-span-2">
          Mensagem no rodapé (opcional)
          <textarea
            name="message"
            rows={3}
            maxLength={500}
            defaultValue={shop.receiptMessage ?? ""}
            placeholder="Obrigado pela preferência! Volte sempre."
            className={`${inputClass} mt-1`}
          />
        </label>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            name="enabled"
            defaultChecked={shop.receiptEnabled || !connected}
          />
          Enviar automaticamente ao concluir o atendimento
        </label>
        <div className="flex flex-wrap gap-3 sm:col-span-2">
          <button className="accent-button rounded-xl px-4 py-2.5 text-sm font-bold">
            Salvar
          </button>
          <button
            name="intent"
            value="test"
            className="rounded-xl border border-white/10 px-4 py-2.5 text-sm font-semibold"
          >
            Salvar e enviar teste
          </button>
          {connected && (
            <button
              name="intent"
              value="disconnect"
              formNoValidate
              className="text-sm text-red-300"
            >
              Desconectar
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
