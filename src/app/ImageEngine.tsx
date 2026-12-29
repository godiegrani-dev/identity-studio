import type { GenerationSpec } from "./api/generationText";
import { useEffect, useState } from "react";
import { imageModels, referenceLimit, type ImageModel, type FalModel } from "@/lib/imageModels";
import { supabase } from "@/lib/supabase";

export function useImageEngines() {
  const [ready, setReady] = useState<boolean | null | "unreachable">(null);
  const [scene, setScene] = useState<ImageModel>("openai");
  const [sheet, setSheet] = useState<ImageModel>("openai");
  useEffect(() => {
    let active = true;
    fetch("/api/fal-image", { cache: "no-store", signal: AbortSignal.timeout?.(12000) })
      .then(async response => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (typeof data?.configured !== "boolean") throw new Error();
        return data;
      }).then(data => {
      if (!active) return;
      setReady(!!data.configured);
      if (data.configured) {
        setScene("kling");
        setSheet("kling");
      }
    }).catch(() => { if (active) setReady("unreachable"); });
    return () => { active = false; };
  }, []);
  return { ready, scene, setScene, sheet, setSheet };
}

export function EnginePicker({ value, change, busy, ready }: {
  value: ImageModel;
  change: (model: ImageModel) => void;
  busy: boolean;
  ready: boolean | null | "unreachable";
}) {
  return <div className="scene-field">
    <details className="engine-options">
      <summary>
        Opciones avanzadas · <strong>{ready === null ? "Cargando…" : imageModels[value]}</strong>
      </summary>
      <label>Motor de imagen
        <select value={value} disabled={busy || ready === null}
          onChange={e => change(e.target.value as ImageModel)}>
          {(Object.keys(imageModels) as ImageModel[]).map(key =>
            <option key={key} value={key} disabled={key !== "openai" && ready !== true}>
              {imageModels[key]}{key !== "openai" ? " · fal.ai" : ""}
            </option>)}
        </select>
      </label>
    </details>
    {ready === false && <p className="description">Falta configurar la clave de fal.ai en el servidor. El motor disponible es OpenAI.</p>}
    {ready === "unreachable" && <p role="alert" className="description">
      No se pudo verificar fal.ai. Puedes usar OpenAI o recargar la página para volver a comprobarlo.
    </p>}
    {ready !== null && <p className="description">
      Al generar, se enviarán la descripción y las fotos de referencia a {value === "openai" ? "OpenAI" : "fal.ai"} y se usará tu saldo.
    </p>}
  </div>;
}

export async function generateWithFal(model: FalModel, spec: GenerationSpec, identityId: string,
  paths: string[], environmentId?: string,
  kling?: { resolution: "1K" | "2K" }): Promise<string> {
  const session = await supabase?.auth.getSession();
  const token = session?.data.session?.access_token;
  if (!token) throw new Error("Inicia sesión para generar imágenes.");
  const response = await fetch("/api/fal-image", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ model, spec, identityId, environmentId, ...kling,
      paths: paths.slice(0, referenceLimit(model, !!environmentId)) }),
  });
  if (response.ok && response.headers.get("content-type") === "image/jpeg") {
    const blob = await response.blob();
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("No se pudo leer la imagen de Kling."));
      reader.readAsDataURL(blob);
    });
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.image?.startsWith("data:image/jpeg;base64,")) {
    throw new Error(data?.error || "Revisa el historial de fal.ai antes de repetir la solicitud.");
  }
  return data.image;
}
