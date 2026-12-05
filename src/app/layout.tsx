import type { Metadata, Viewport } from "next";
import { Montserrat, Playfair_Display } from "next/font/google";
import { TemaScript } from "@/components/layout/tema";
import "./globals.css";

const montserrat = Montserrat({ variable: "--fonte-montserrat", subsets: ["latin"], display: "swap" });
const playfair = Playfair_Display({ variable: "--fonte-playfair", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "DG Gestão", template: "%s · DG Gestão" },
  description: "Sistema privado de gestão da Dany Gontijo Concept.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#3e2016" },
    { media: "(prefers-color-scheme: dark)", color: "#160e0b" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${montserrat.variable} ${playfair.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <TemaScript />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
