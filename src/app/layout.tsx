import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import "./globals.css";
import { themeInitScript } from "@/lib/theme";

const montserrat = Montserrat({
  subsets: ["latin"],
  variable: "--font-montserrat",
  display: "swap",
});

// Glacial Indifference (títulos, según el manual de marca) todavía no está en el repo.
// Mientras tanto los títulos usan Montserrat (ver --font-glacial en globals.css).
// Para activarla: subir los .otf a src/app/fonts/ y cargarlos con next/font/local
// usando variable: "--font-glacial".

export const metadata: Metadata = {
  title: { default: "KEI Management Studio", template: "%s · KEI Studio" },
  description: "Gestión interna de proyectos, clientes y pagos de KEI Software",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: el script de abajo pone data-theme en <html> antes de hidratar.
    <html lang="es" className={`${montserrat.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
