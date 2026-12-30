import { SheetWait } from "@/lib/sheetRate";
import { readBody, type BodySettings } from "@/lib/bodySettings";
import { SheetBlocked } from "@/lib/sheetRecovery";
import type { OpenAIQuality } from "@/lib/openaiQuality";
import { supabase } from "@/lib/supabase";
import type { ImageModel } from "@/lib/imageModels";
import { generateWithFal, openAIHeaders } from "./ImageEngine";

export type Profile = {
  body?: BodySettings;
  scene?: string;
  pose?: string;
  images?: string[];
  visualDna?: {
    face?: string;
    hairEyes?: string;
    physique?: string;
    distinctiveFeatures?: string;
    identityLock?: string;
  };
  sheetBatch?: {
    body?: BodySettings;
    engine: ImageModel;
    quality?: OpenAIQuality;
    drafts: Record<string, string>;
    rejected: string[];
    revision: string;
    references?: string[];
    blockedStep?: string;
    coveredViews?: string[];
    cooldown?: {until:number; suggested:boolean};
    paced?: boolean;
    paused?: boolean;
    replacement?: {
      drafts: Record<string,string>;
      rejected: string[];
      body?: BodySettings;
      accepted: Record<string,string>;
    };
  };
  visualSheet?: Record<string, string>;
};

export type Identity = {
  id: string;
  name: string;
  profile_json: Profile;
  created_at: string;
};

export const sheetViews = [
  { id: "face-front", label: "1. Rostro frontal" },
  { id: "face-left-three-quarter", label: "2. Rostro tres cuartos izquierdo" },
  { id: "face-right-three-quarter", label: "3. Rostro tres cuartos derecho" },
  { id: "face-left-profile", label: "4. Perfil izquierdo" },
  { id: "face-right-profile", label: "5. Perfil derecho" },
  { id: "body-front", label: "6. Cuerpo frontal" },
  { id: "body-side", label: "7. Cuerpo lateral" },
  { id: "body-back", label: "8. Cuerpo posterior" },
  ];

async function signReferences(paths: string[]) {
    const client = supabase;
    if (!client) throw new Error("No se pudo conectar con el almacenamiento.");
    const bucket = client.storage.from("identity-references");
    const referenceImages = await Promise.all(
      paths.map(async (path, index) => {
        const { data, error } = await bucket.createSignedUrl(path, 3600);
        if (error || !data?.signedUrl) {
          throw new Error(`No se pudo acceder a la referencia ${index + 1}. Revisa tu sesión y la fotografía guardada.`);
        }
        return data.signedUrl;
      })
    );

    return referenceImages;
}

export async function extractDna(paths: string[]) {
    const referenceImages = await signReferences(paths);
    const response = await fetch("/api/analyze-identity", {
      method: "POST",
      headers: await openAIHeaders(),
      body: JSON.stringify({ referenceImages }),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
      if (data?.category === "content") throw new SheetBlocked("Análisis de referencias");
      throw new Error(data?.error || (response.status === 504
        ? "El análisis tardó demasiado. Inténtalo de nuevo."
        : `El análisis no devolvió una respuesta válida (HTTP ${response.status}).`));
    }

    const visualDna = data.visualDna;

    if (
      !visualDna ||
      typeof visualDna.face !== "string" ||
      typeof visualDna.hairEyes !== "string" ||
      typeof visualDna.physique !== "string" ||
      typeof visualDna.distinctiveFeatures !== "string" ||
      typeof visualDna.identityLock !== "string"
    ) {
      throw new Error("La respuesta de la IA no contiene todos los campos esperados.");
    }

    if (!Object.values(visualDna).some((value) => typeof value === "string" && value.trim())) {
      throw new Error("No se detectaron rasgos visibles. Revisa las referencias.");
    }
    return visualDna as Required<NonNullable<Profile["visualDna"]>>;
}

export async function renderView(identity: Identity, view: typeof sheetViews[number], engine: ImageModel, quality?: OpenAIQuality) {
    const paths = identity.profile_json.images?.slice(0, 4) ?? [];
    if (!paths.length) throw new Error("Faltan las fotos de referencia.");
    const batch = identity.profile_json.sheetBatch;
    const body = readBody(batch?.body ?? identity.profile_json.body);
    if (batch?.coveredViews?.includes(view.id)) body.outfit = "covered";
    const spec = { kind: "sheet" as const, viewId: view.id,
      body: view.id.startsWith("body-") ? body : undefined,
      visualDna: identity.profile_json.visualDna };
    if (engine !== "openai") {
      return generateWithFal(engine, spec, identity.id, paths);
    }

    const response = await fetch("/api/generate-image", {
      method: "POST",
      headers: await openAIHeaders(),
      body: JSON.stringify({
        spec, quality,
        referenceImages: await signReferences(paths),
      }),
    });

    const data = await response.json().catch(() => null);
    if (!data) throw new Error("No se confirmó la toma. Revisa el consumo antes de repetirla.");

    if (!response.ok) {
      if (data.category === "content") throw new SheetBlocked(view.label);
      if (response.status === 429 && data.category === "rate" && Number.isSafeInteger(data.seconds) && data.seconds>0)
        throw new SheetWait(data.seconds, data.suggested === true);
      throw new Error(data.error || "No se pudo generar la toma.");
    }

    if (typeof data.image !== "string" || !data.image.startsWith("data:image/")) {
      throw new Error("La respuesta no contiene una imagen válida.");
    }

    return data.image as string;
}
