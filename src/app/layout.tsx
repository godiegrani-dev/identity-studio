
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Identity Studio",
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
      <body>{children}</body>
    </html>
  );
}
