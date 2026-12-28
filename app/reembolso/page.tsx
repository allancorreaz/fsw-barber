import type { Metadata } from "next";
import { LegalPage } from "@/app/_components/legal-page";

export const metadata: Metadata = {
  title: "Reembolso e desistência",
  description: "Perguntas frequentes sobre desistência em 7 dias e reembolso.",
};

const sections: [string, string][] = [
  [
    "Posso desistir de uma assinatura?",
    `Sim. Em contratações feitas pela internet, o consumidor pode desistir em até 7 dias da assinatura ou do recebimento do serviço (Código de Defesa do Consumidor, art. 49).`,
  ],
  [
    "Recebo o valor de volta?",
    `Sim. Os valores pagos são devolvidos, atualizados, como manda o parágrafo único do art. 49.`,
  ],
  [
    "Como peço?",
    `Pelo contato abaixo, informando o e-mail da conta e a data do pagamento. Para plano de uma barbearia, você também pode falar com ela.`,
  ],
  [
    "E depois dos 7 dias?",
    `Você pode cancelar a renovação quando quiser. O período já pago continua disponível até o fim. Falhas no serviço seguem os demais direitos do Código de Defesa do Consumidor.`,
  ],
];

export default function Page() {
  return <LegalPage title="Reembolso e desistência" sections={sections} />;
}
