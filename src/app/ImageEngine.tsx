import { SheetBlocked } from "@/lib/sheetRecovery";
import { sceneError } from "@/lib/sceneError";
import type { OpenAIQuality } from "@/lib/openaiQuality";
import type { GenerationSpec } from "./api/generationText";
import { useEffect, useState } from "react";
import { sceneModels as imageModels, isFalModel, isGrok, type SceneModel, referenceLimit, type ImageModel, type FalModel } from "@/lib/imageModels";
import { supabase } from "@/lib/supabase";

export function useImageEngines(isAdmin:boolean) {
  const [ready, setReady] = useState<boolean | null | "unreachable">(null);
  const [sceneQuality, setSceneQuality] = useState<OpenAIQuality>("medium");
  const [sheetQuality, setSheetQuality] = useState<OpenAIQuality>("low");
  const [scene, setScene] = useState<SceneModel>("openai");
  const [sheet, setSheet] = useState<ImageModel>("openai");
  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    openAIHeaders().then(headers=>fetch("/api/fal-image", { headers, cache: "no-store", signal: AbortSignal.timeout?.(12000) }))
      .then(async response => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (typeof data?.configured !== "boolean") throw new Error();
        return data;
      }).then(data => {
      if (!active) return;
      setReady(!!data.configured);
    }).catch(() => { if (active) setReady("unreachable"); });
    return () => { active = false; };
  }, [isAdmin]);
  return { sceneQuality, setSceneQuality, sheetQuality, setSheetQuality, ready:isAdmin ? ready : false,
    scene:isAdmin ? scene : "openai" as const, setScene, sheet:isAdmin ? sheet : "openai" as const, setSheet };
}

export function EnginePicker<T extends SceneModel>({ experiment, value, change, busy, ready, paired, quality, onQuality }: {
  quality: OpenAIQuality;
  onQuality: (quality: OpenAIQuality) => void;
  paired?: boolean;
  experiment?: {compare:boolean; setCompare:(value:boolean)=>void};
  value: T;
  change: (model: T) => void;
  busy: boolean;
  ready: boolean | null | "unreachable";
}) {
  const preview = process.env.NEXT_PUBLIC_VERCEL_ENV === "preview" || process.env.NODE_ENV === "development";
  const [notice,setNotice] = useState<string|null>(null);
  const [attempt,retry] = useState(0);
  const admin = !!experiment;
  useEffect(()=>{
    if (!admin) return;
    let active=true;
    const controller = new AbortController();
    const timer=setTimeout(()=>controller.abort(),12000);
    setNotice(null);
    async function check() {
      const headers=await openAIHeaders().catch(()=>null);
      if (!headers) return "Vuelve a iniciar sesión en el estudio.";
      const response=await fetch("/api/grok-image", {
        method:"POST", headers, body:JSON.stringify({action:"check-grok"}),
        cache:"no-store", signal:controller.signal,
      });
      if (response.redirected || response.headers.get("content-type")?.includes("text/html"))
        return "La vista previa pidió acceso. Vuelve a abrir el estudio desde Vercel.";
      const data=await response.json().catch(()=>null);
      if (!response.ok) return data?.error || "No se pudo verificar Grok ("+response.status+").";
      if (data?.configured===true) return "";
      if (data?.configured!==false) return "Respuesta inesperada. Recarga el estudio.";
      return data.deployment==="Production"
        ? "Esta es la versión de producción. Abre la versión Preview donde configuraste Grok."
        : "Este despliegue ("+data.deployment+") no detecta XAI_API_KEY. Revisa la variable y la rama en Vercel y vuelve a desplegar.";
    }
    check().catch(()=>"No se pudo conectar con el estudio para verificar Grok.")
      .then(message=>{if (active) setNotice(message);})
      .finally(()=>clearTimeout(timer));
    return ()=>{active=false;clearTimeout(timer);controller.abort();};
  },[admin,attempt]);
  const labels = { low: "Baja", medium: "Media", high: "Alta" };
  return <div className="scene-field">
    <details className="engine-options">
      <summary>
        Opciones avanzadas · <strong>{ready === null ? "Cargando…" : imageModels[value]}</strong>
        {preview && value === "openai" && ready !== null && ` · Calidad ${labels[quality].toLowerCase()}`}
      </summary>
      <label>Motor de imagen
        <select value={value} disabled={busy || ready === null}
          onChange={e => change(e.target.value as T)}>
          {(Object.keys(imageModels) as SceneModel[]).filter(key=>!isGrok(key) || admin).map(key =>
            <option key={key} value={key} disabled={isFalModel(key) && (ready !== true || (paired && key !== "kling"))}>
              {imageModels[key]}{isFalModel(key) ? " · fal.ai" : isGrok(key) ? " · Prueba" : ""}
            </option>)}
        </select>
      </label>
      {preview && value === "openai" && <label>Calidad de OpenAI
        <select value={quality} disabled={busy || ready === null}
          onChange={e => onQuality(e.target.value as OpenAIQuality)}>
          <option value="low">Baja · Prueba rápida</option>
          <option value="medium">Media · Básico</option>
          <option value="high">Alta · Premium</option>
        </select>
      </label>}
      {admin && notice===null && <p role="status" className="description">Comprobando Grok…</p>}
      {admin && notice && <div role="status" className="description">
        {notice} <button type="button" disabled={busy} onClick={()=>retry(n=>n+1)}>Volver a comprobar</button>
      </div>}
      {isGrok(value) && notice==="" && <p role="status" className="description">Clave de Grok detectada en el servidor.</p>}
      {experiment && notice==="" && value==="openai" && <label>
        <input type="checkbox" checked={experiment.compare} disabled={busy}
          onChange={e=>experiment.setCompare(e.target.checked)} /> Usar las mismas referencias y expresión que en la prueba de Grok
      </label>}
      {isGrok(value) && <p className="description">Prueba privada · 1K · Hasta 4 fotos de identidad y 1 de ambiente. {value==="grok2"?"Hasta US$0.11 en calidad media.":"Hasta US$0.030."} Costo estimado por imagen.</p>}
    </details>
    {ready === false && <p className="description">Falta configurar la clave de fal.ai en el servidor. Puedes usar OpenAI.</p>}
    {ready === "unreachable" && <p role="alert" className="description">
      No se pudo verificar fal.ai. Puedes usar OpenAI o recargar la página para volver a comprobarlo.
    </p>}
    {ready !== null && <p className="description">
      Al generar, se enviarán la descripción y las fotos de referencia a {isGrok(value) ? "xAI (Grok)" : value === "openai" ? "OpenAI" : "fal.ai"} y se usará tu saldo.
    </p>}
  </div>;
}

export async function generateWithFal(model: FalModel, spec: GenerationSpec, identityId: string,
  paths: string[], environmentId?: string,
  kling?: { resolution: "1K" | "2K"; secondPaths?: string[] }): Promise<string> {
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
    if (spec.kind === "sheet" && data?.category === "content") throw new SheetBlocked("Toma de la ficha");
    const message = data?.error || "Revisa el historial de fal.ai antes de repetir la solicitud.";
    throw new Error(sceneError(message, response.status, spec.kind === "scene"));
  }
  return data.image;
}

export async function openAIHeaders() {
  const session = await supabase?.auth.getSession();
  const token = session?.data.session?.access_token;
  if (!token) throw new Error("Inicia sesión para generar imágenes.");
  const headers:Record<string,string> = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
  if (new URLSearchParams(window.location.search).get("vista")==="basica") headers["X-Studio-View"]="basic";
  return headers;
}
