import type { Metadata } from "next";
import { LegalPage } from "@/app/_components/legal-page";

export const metadata: Metadata = {
  title: "Política de Cookies",
  description: "Quais cookies o site usa e como mudar sua escolha.",
};

const sections: [string, string][] = [
  [
    "Essenciais",
    `Mantêm você conectado, protegem o login e mostram avisos após uma ação. Sem eles o site não funciona, por isso não dependem de aceite.`,
  ],
  [
    "Medição de visitas (opcional)",
    `Vercel Web Analytics, que conta visitas sem usar cookies. Só é carregado se você tocar em Aceitar ou ligar a opção em Personalizar.`,
  ],
  ["O que não usamos", `Não há pixel da Meta, Google Analytics nem anúncios.`],
  ["Mudar sua escolha", `Use o link "Preferências de cookies" no rodapé.`],
];

export default function Page() {
  return <LegalPage title="Política de Cookies" sections={sections} />;
}
