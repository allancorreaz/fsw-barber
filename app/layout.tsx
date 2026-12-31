import type { Metadata } from "next";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/jetbrains-mono";
import { Assistant } from "./_components/assistant";
import { CookieBanner } from "./_components/cookie-banner";
import { SiteCredit } from "./_components/site-credit";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Barber — Sistema para barbearias",
    template: "%s | Barber",
  },
  description:
    "Agenda, atendimento sem horário marcado, caixa, estoque e planos de assinatura para barbearias. 14 dias grátis.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="dark">
      <body>
        {children}
        <SiteCredit />
        <Assistant />
        <CookieBanner />
      </body>
    </html>
  );
}
