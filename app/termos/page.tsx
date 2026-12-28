import type { Metadata } from "next";
import { LegalPage } from "@/app/_components/legal-page";

export const metadata: Metadata = {
  title: "Termos de Uso",
  description: "Regras de uso do site, assinaturas, cobrança e cancelamento.",
};

const sections: [string, string][] = [
  [
    "O serviço",
    `Plataforma para encontrar barbearias, agendar horários e assinar planos, e para a barbearia organizar sua operação. Os serviços de barbearia são prestados pela própria barbearia.`,
  ],
  [
    "Sua conta",
    `Informe dados verdadeiros e guarde sua senha. Contas usadas para fraude ou abuso podem ser suspensas.`,
  ],
  [
    "Agendamentos",
    `Cada barbearia define horários e regras. Cancelamentos e remarcações on-line seguem o prazo mostrado no sistema.`,
  ],
  [
    "Cobrança recorrente",
    `A assinatura no cartão é cobrada automaticamente todo mês, pelo valor mostrado antes da confirmação, até o cancelamento. O pagamento por Pix é avulso: um mês por vez.`,
  ],
  [
    "Como cancelar",
    `Plano de cliente: na página Minha conta, toque em Cancelar renovação; o acesso vai até o fim do período pago.
Mensalidade da barbearia: peça o cancelamento pelo contato abaixo.`,
  ],
  [
    "Atraso",
    `Sem pagamento, o acesso ao plano ou ao painel pode ser suspenso depois do prazo de tolerância.`,
  ],
  ["Desistência e reembolso", `Veja a página de reembolso.`],
];

export default function Page() {
  return <LegalPage title="Termos de Uso" sections={sections} />;
}
