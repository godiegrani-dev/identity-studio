import { useEffect, useState } from "react";
import { imageModels, referenceLimit, type ImageModel, type FalModel } from "@/lib/imageModels";
import { supabase } from "@/lib/supabase";

export function useImageEngines() {
  const [ready, setReady] = useState<boolean | null>(null);
  const [scene, setScene] = useState<ImageModel>("openai");
  const [sheet, setSheet] = useState<ImageModel>("openai");
  useEffect(() => {
    let active = true;
    fetch("/api/fal-image", { cache: "no-store" }).then(r => r.json()).then(data => {
      if (!active) return;
      setReady(!!data.configured);
      if (data.configured) setScene("kling");
    }).catch(() => { if (active) setReady(false); });
    return () => { active = false; };
  }, []);
  return { ready, scene, setScene, sheet, setSheet };
}

export function EnginePicker({ value, change, busy, ready }: {
  value: ImageModel;
  change: (model: ImageModel) => void;
  busy: boolean;
  ready: boolean | null;
}) {
  return <div className="scene-field">
    <label>Motor de imagen
      <select value={value} disabled={busy || ready === null}
        onChange={e => change(e.target.value as ImageModel)}>
        {(Object.keys(imageModels) as ImageModel[]).map(key =>
          <option key={key} value={key} disabled={key !== "openai" && !ready}>
            {imageModels[key]}{key !== "openai" ? " · fal.ai" : ""}
          </option>)}
      </select>
    </label>
    {ready === false && <p className="description">Para activar los otros motores, configura FAL_KEY en Vercel y vuelve a desplegar.</p>}
    {value !== "openai" && <p className="description">
      Al generar, se enviarán el prompt y las fotos de referencia a fal.ai. Se usará tu saldo para una imagen vertical.
    </p>}
  </div>;
}

export async function generateWithFal(model: FalModel, prompt: string, identityId: string,
  paths: string[], masterId?: string): Promise<string> {
  const session = await supabase?.auth.getSession();
  const token = session?.data.session?.access_token;
  if (!token) throw new Error("Inicia sesión para generar imágenes.");
  const response = await fetch("/api/fal-image", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ model, prompt, identityId, masterId,
      paths: paths.slice(0, referenceLimit(model, !!masterId)) }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.image?.startsWith("data:image/jpeg;base64,")) {
    throw new Error(data?.error || "Revisa el historial de fal.ai antes de repetir la solicitud.");
  }
  return data.image;
}
