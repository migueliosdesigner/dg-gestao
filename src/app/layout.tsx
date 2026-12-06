import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Montserrat } from "next/font/google";
import { TemaScript } from "@/components/layout/tema";
import "./globals.css";

const montserrat = Montserrat({ variable: "--fonte-montserrat", subsets: ["latin"], display: "swap" });
const cormorant = Cormorant_Garamond({
  variable: "--fonte-titulos",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "DG Gestão", template: "%s · DG Gestão" },
  description: "Sistema privado de gestão da Dany Gontijo Concept.",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "DG Concept", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#3e2016" },
    { media: "(prefers-color-scheme: dark)", color: "#160e0b" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${montserrat.variable} ${cormorant.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <TemaScript />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
