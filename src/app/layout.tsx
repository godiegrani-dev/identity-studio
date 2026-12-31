
import type { Metadata, Viewport } from "next";
import "./globals.css";
import { MobileApp } from "./MobileApp";

export const viewport: Viewport = { themeColor: "#f4f1eb", viewportFit: "cover" };

export const metadata: Metadata = {
  title: "Identity Studio",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/is-192.png", apple: "/is-180.png" },
  appleWebApp: { capable: true, title: "Identity Studio", statusBarStyle: "default" },
  description:
    "Tu estudio creativo para gestionar identidades y construir nuevas escenas visuales.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body><MobileApp />{children}</body>
    </html>
  );
}

