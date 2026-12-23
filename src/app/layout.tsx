import type { Metadata, Viewport } from "next";
import { Commissioner } from "next/font/google";
import "./globals.css";

const commissioner = Commissioner({
  variable: "--font-commissioner",
  subsets: ["latin"],
  axes: ["FLAR", "VOLM"],
});

export const metadata: Metadata = {
  title: { default: "Dra. Angélica Gnecco", template: "%s · Dra. Angélica Gnecco" },
  description: "Gestión del centro de medicina estética, dermatología y láser: agenda, pacientes, historias clínicas y caja.",
  icons: { icon: "/monograma.png", apple: "/app-apple.png" },
  appleWebApp: { capable: true, title: "Dra. Gnecco", statusBarStyle: "default" },
  formatDetection: { telephone: false }, // iPhone no convierte cédulas en enlaces de llamada
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#ffffff" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${commissioner.variable} h-full antialiased`}>
      <body className="min-h-full font-sans" suppressHydrationWarning>{children}</body>
    </html>
  );
}
