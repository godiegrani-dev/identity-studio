"use client";

import { useEffect, useState } from "react";

export function MobileApp() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })
        .catch(() => console.warn("No se pudo activar el aviso sin conexión."));
    }
  }, []);
  return null;
}

export function InstallGuide() {
  const [device, setDevice] = useState<"ios" | "android" | null>(null);
  useEffect(() => {
    if (matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone) return;
    if (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) setDevice("ios");
    else if (/Android/.test(navigator.userAgent)) setDevice("android");
  }, []);
  if (!device) return null;
  return <details className="install-guide">
    <summary>Instalar Identity Studio</summary>
    <p>{device === "ios"
      ? "En Safari, toca Compartir y luego Agregar a inicio. Activa Abrir como app web si aparece y toca Agregar."
      : "En Chrome, abre el menú ⋮ y elige Agregar a la pantalla principal. Toca Instalar y confirma."}</p>
    <p>Ábrela desde el icono IS. Si te pide acceso, usa tu cuenta habitual. Necesitas conexión a internet.</p>
  </details>;
}
