import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Dra. Angélica Gnecco", template: "%s · Dra. Angélica Gnecco" },
  description: "Gestión del centro de medicina estética, dermatología y láser: agenda, pacientes, historias clínicas y caja.",
  icons: { icon: "/monograma.png" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full font-sans" suppressHydrationWarning>{children}</body>
    </html>
  );
}
