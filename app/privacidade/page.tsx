import type { Metadata } from "next";
import { LegalPage } from "@/app/_components/legal-page";

export const metadata: Metadata = {
  title: "Política de Privacidade",
  description: "Quais dados o site usa, para quê e como pedir exclusão.",
};

const sections: [string, string][] = [
  [
    "Dados que usamos",
    `Conta: nome, e-mail e senha (guardada apenas de forma cifrada).
Agendamentos e planos: barbearia, serviço, profissional, data, pagamentos e avaliações.
Barbearias: nome, endereço, telefones, serviços, equipe, estoque, vendas e caixa.
CPF ou CNPJ: pedido só na hora de pagar, quando o meio de pagamento exige.
Localização: somente se você usar a busca por perto e permitir no navegador.`,
  ],
  [
    "Para que usamos",
    `Criar e proteger sua conta, marcar horários, cobrar planos, enviar comprovantes e cumprir obrigações legais (LGPD, art. 7º: execução de contrato, obrigação legal e legítimo interesse). A medição de visitas só funciona com o seu consentimento.`,
  ],
  [
    "Quem recebe os dados",
    `A barbearia escolhida (seus dados de agendamento e plano).
Vercel: hospedagem do site e, se você aceitar, a medição de visitas.
Neon: banco de dados.
Asaas: pagamentos.
Google Places: busca de barbearias próximas.
Brevo: envio do comprovante por e-mail, quando a barbearia ativa esse recurso.
Alguns desses serviços ficam fora do Brasil. Não vendemos dados.`,
  ],
  [
    "Por quanto tempo",
    `Enquanto a conta existir. Registros de pagamento podem ser mantidos pelo prazo que a lei exigir.`,
  ],
  [
    "Seus direitos",
    `Você pode pedir acesso, correção, cópia ou exclusão dos seus dados e retirar consentimentos pelo contato abaixo.`,
  ],
];

export default function Page() {
  return <LegalPage title="Política de Privacidade" sections={sections} />;
}
