import { supabase } from "@/lib/supabase";
import { promptLimit, type ImageModel } from "@/lib/imageModels";
import { generateWithFal } from "./ImageEngine";

export type Profile = {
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
    engine: ImageModel;
    drafts: Record<string, string>;
    rejected: string[];
    revision: string;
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
  { id: "face-front", label: "1. Rostro frontal", prompt: "close-up frontal del rostro, mirada directa y expresión neutra" },
  { id: "face-left-three-quarter", label: "2. Rostro tres cuartos izquierdo", prompt: "primer plano del rostro en ángulo tres cuartos hacia la izquierda" },
  { id: "face-right-three-quarter", label: "3. Rostro tres cuartos derecho", prompt: "primer plano del rostro en ángulo tres cuartos hacia la derecha" },
  { id: "face-left-profile", label: "4. Perfil izquierdo", prompt: "perfil izquierdo del rostro, nariz y mandíbula claramente visibles" },
  { id: "face-right-profile", label: "5. Perfil derecho", prompt: "perfil derecho del rostro, nariz y mandíbula claramente visibles" },
  { id: "body-front", label: "6. Cuerpo frontal", prompt: "vista frontal de cuerpo entero, postura neutral y brazos ligeramente separados" },
  { id: "body-side", label: "7. Cuerpo lateral", prompt: "vista lateral de cuerpo entero, postura natural y neutral" },
  { id: "body-back", label: "8. Cuerpo posterior", prompt: "vista posterior de cuerpo entero, postura neutral" },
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
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ referenceImages }),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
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

export async function renderView(identity: Identity, view: typeof sheetViews[number], engine: ImageModel) {
    const paths = identity.profile_json.images?.slice(0, 4) ?? [];
    if (!paths.length) throw new Error("Faltan las fotos de referencia.");
    const visualDna = identity.profile_json?.visualDna;

    const traits = [
      visualDna?.face && `Rostro: ${visualDna.face}`,
      visualDna?.hairEyes && `Cabello y ojos: ${visualDna.hairEyes}`,
      visualDna?.physique && `Constitución: ${visualDna.physique}`,
      visualDna?.distinctiveFeatures &&
        `Rasgos distintivos: ${visualDna.distinctiveFeatures}`,
      visualDna?.identityLock &&
        `Conservación de identidad: ${visualDna.identityLock}`,
    ]
      .filter((value): value is string => !!value);
    const budget = Math.floor((promptLimit(engine) - 850) / Math.max(traits.length, 1));
    const identityDescription = traits.map(value => value.length > budget
      ? value.slice(0, budget - 1).trimEnd() + "…" : value).join("\n");

    const prompt = [
      "Create one photorealistic character identity reference photograph.",
      "Use the supplied original reference photos as the primary visual source.",
      "Preserve the same adult person's recognizable facial features, hair, eye color, skin tone and visible body proportions.",
      "Do not invent a different person or combine multiple identities.",
      "Neutral studio lighting, plain light gray background, realistic anatomy, no text, no collage, no watermark.",
      `Requested view: ${view.prompt}.`,
      identityDescription
        ? `Additional visual identity description:\n${identityDescription}`
        : "",
      view.id.startsWith("body-")
        ? "Full body visible from head to feet, wearing simple opaque fitted neutral clothing."
        : "Head and face clearly visible, shoulders included, no extreme perspective.",
    ]
      .filter(Boolean)
      .join("\n\n");

    if (engine !== "openai") {
      return generateWithFal(engine, prompt, identity.id, paths);
    }

    const response = await fetch("/api/generate-image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt,
        referenceImages: await signReferences(paths),
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "No se pudo generar la toma.");
    }

    if (typeof data.image !== "string" || !data.image.startsWith("data:image/")) {
      throw new Error("La respuesta no contiene una imagen válida.");
    }

    return data.image as string;
}
