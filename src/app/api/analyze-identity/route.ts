import { analysisActor, recordUsage, providerCall } from "../aiUsage";
import { analysisModel } from "@/lib/aiCost";
import sharp from "sharp";
import OpenAI from "openai";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const openai = new OpenAI({
  maxRetries: 0,
  apiKey: process.env.OPENAI_API_KEY,
});

class ReferenceErrorResponse extends Error {}

function describeBadRequest(error: InstanceType<typeof OpenAI.APIError>) {
  const code = error.code || error.type || "";
  const param = error.param ?? "";
  const index = param.match(/^input(?:\[0\]|\.0)\.content(?:\[(\d+)\]|\.(\d+))/);
  const n = Number(index?.[1] ?? index?.[2]);
  const target = n >= 1 && n <= 12 ? `la referencia ${n}` : "una de las referencias";
  let reason = "OpenAI rechazó la solicitud de análisis.";
  if (/policy|safety|moderation/.test(code)) {
    reason = "OpenAI no permitió el análisis por sus políticas de contenido.";
  } else if (param.startsWith("text.format") || /schema/.test(code)) {
    reason = "OpenAI rechazó el formato solicitado para los rasgos.";
  } else if (param === "model" || /model/.test(code)) {
    reason = "El modelo de análisis no está disponible para esta solicitud.";
  } else if (/image/.test(code) || index) {
    reason = `OpenAI no pudo procesar ${target}.`;
  }
  // Never expose raw provider messages, signed URLs or input data.
  const fields = [code, param].filter((value) => /^[a-zA-Z0-9_.[\]-]{1,80}$/.test(value));
  const id = error.requestID;
  if (id && /^[a-zA-Z0-9_-]{1,96}$/.test(id)) fields.push(id);
  return [reason, ["HTTP 400", ...fields].join(" · ")].join(" ");
}

const fieldsSchema = {
  type: "object",
  properties: {
    face: { type: "string" },
    hairEyes: { type: "string" },
    physique: { type: "string" },
    distinctiveFeatures: { type: "string" },
    identityLock: { type: "string" },
  },
  required: [
    "face",
    "hairEyes",
    "physique",
    "distinctiveFeatures",
    "identityLock",
  ],
  additionalProperties: false,
};

export async function POST(request: Request) {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { error: "Falta configurar OPENAI_API_KEY." },
        { status: 500 }
      );
    }

    const actor = await analysisActor(request);
    if (!actor) return NextResponse.json({error:"Inicia sesión para analizar imágenes."}, {status:401});
    const body = await request.json();
    const urls: unknown = body.referenceImages;

    if (
      !Array.isArray(urls) ||
      urls.length < 1 ||
      urls.length > 12 ||
      !urls.every((url) => typeof url === "string")
    ) {
      return NextResponse.json(
        { error: "Envía entre 1 y 12 imágenes de referencia." },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

    if (!supabaseUrl) {
      return NextResponse.json(
        { error: "Falta configurar la URL de Supabase." },
        { status: 500 }
      );
    }

    const allowedOrigin = new URL(supabaseUrl).origin;
    const extensions: Record<string, string> = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    };

    // Bound concurrent downloads and decodes even with twelve full-size photos.
    const images: { dataUrl: string }[] = [];
    for (let start = 0; start < urls.length; start += 3) {
      const group = await Promise.all((urls as string[]).slice(start, start + 3).map(async (value, offset) => {
        const index = start + offset;
        let url: URL;

        try {
          url = new URL(value);
        } catch {
          throw new ReferenceErrorResponse("Una URL de referencia no es válida.");
        }

        if (
          url.protocol !== "https:" ||
          url.origin !== allowedOrigin ||
          !url.pathname.startsWith(
            "/storage/v1/object/sign/identity-references/"
          )
        ) {
          throw new ReferenceErrorResponse("Una referencia no pertenece al almacenamiento permitido.");
        }

        const response = await fetch(url, { cache: "no-store", redirect: "error" }).catch(() => null);

        if (!response?.ok) {
          throw new ReferenceErrorResponse(`No se pudo descargar la referencia ${index + 1} desde Supabase. Comprueba que la foto se abra en el perfil.`);
        }

        const contentType = response.headers
          .get("content-type")
          ?.split(";")[0]
          .trim()
          .toLowerCase();

        if (!contentType || !extensions[contentType]) {
          throw new ReferenceErrorResponse(`La referencia ${index + 1} debe ser JPEG, PNG o WebP.`);
        }

        const contentLength = Number(
          response.headers.get("content-length")
        );

        if (
          Number.isFinite(contentLength) &&
          contentLength > 10 * 1024 * 1024
        ) {
          throw new ReferenceErrorResponse(`La referencia ${index + 1} supera los 10 MB.`);
        }

        const buffer = await response.arrayBuffer();

        if (buffer.byteLength > 10 * 1024 * 1024) {
          throw new ReferenceErrorResponse(`La referencia ${index + 1} supera los 10 MB.`);
        }

        // Decode the actual pixels. Only the temporary analysis copy is converted.
        try {
          const source = sharp(Buffer.from(buffer), { limitInputPixels: 64000000 });
          const meta = await source.metadata();
          if (!["jpeg", "png", "webp"].includes(meta.format) || (meta.pages ?? 1) > 1) {
            throw new Error("unsupported_reference");
          }
          const jpeg = await source
            .autoOrient()
            .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
            .flatten({ background: "#fff" })
            .jpeg({ quality: 92 })
            .toBuffer();
          return { dataUrl: `data:image/jpeg;base64,${jpeg.toString("base64")}` };
        } catch {
          throw new ReferenceErrorResponse(
            `No se pudo leer la referencia ${index + 1}. Usa una foto fija JPEG, PNG o WebP de hasta 64 megapíxeles.`
          );
        }
      }));
      images.push(...group);
    }

    const event = { model: analysisModel, operation: "analysis", category: "identity",
      references: images.length } as const;
    const result = await providerCall(actor, event, () => openai.responses.create({
      model: analysisModel,
      instructions:
        "Analiza las fotografías como referencias visuales de una misma persona adulta. Devuelve una ficha en español basada solo en rasgos visibles. Describe con precisión y neutralidad. No inventes detalles que no se distingan. Si hay diferencias de iluminación, ángulo o peinado, prioriza los rasgos consistentes. En todos los campos, incluido identityLock, conserva únicamente rasgos estables. Excluye sonrisas, gestos, expresión, dirección de la mirada, apertura momentánea de ojos y labios e inclinación de cabeza, aunque se repitan. No afirmes que puedes verificar una identidad biométrica.",
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text:
                "Genera la ficha visual reutilizable con estos campos: " +
                "face (forma y estructura facial), " +
                "hairEyes (cabello, ojos y cejas), " +
                "physique (solo proporciones visibles, sin inferir medidas), " +
                "distinctiveFeatures (rasgos distintivos claramente visibles), " +
                "identityLock (instrucciones breves para conservar los rasgos al cambiar la escena).",
            },
            ...images.map((image) => ({
            type: "input_image" as const,
            image_url: image.dataUrl,
            detail: "high" as const,
            })),
          ],
        },
      ],
      text: {
        format: {
          type: "json_schema",
          name: "visual_identity",
          strict: true,
          schema: fieldsSchema,
        },
      },
    }));
    await recordUsage(actor, {...event, images:0, outcome:result.output_text ? "ok" : "failed"}, result);

    if (result.incomplete_details?.reason === "content_filter" ||
        result.output.some(item => item.type === "message" && item.content.some(part => part.type === "refusal")))
      return NextResponse.json({category:"content",error:"La IA rechazó el análisis de las referencias."},{status:422});
    const output = result.output_text;

    if (!output) {
      return NextResponse.json(
        { error: "El análisis no devolvió una ficha." },
        { status: 502 }
      );
    }
    
    return NextResponse.json({ visualDna: JSON.parse(output) });
    
  } catch (error: unknown) {
    if (error instanceof ReferenceErrorResponse) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (error instanceof OpenAI.APIError) {
      console.error("Error de análisis", error.status, error.code, error.requestID);
      if (["content_policy_violation","moderation_blocked","content_filter","safety_violation"].includes(error.code ?? ""))
        return NextResponse.json({category:"content",error:"El filtro de contenido detuvo el análisis de las referencias."},{status:422});
      const messages: Record<number, string> = {
        400: describeBadRequest(error),
        401: "OpenAI no aceptó la clave configurada para este despliegue.",
        403: "El proyecto de OpenAI no tiene permiso para realizar este análisis.",
        404: "El modelo de análisis no está disponible para este proyecto.",
        429: error.code === "insufficient_quota"
          ? "La cuenta de OpenAI no tiene cuota disponible para el análisis."
          : "Se alcanzó el límite de solicitudes de análisis. Inténtalo más tarde.",
      };
      return NextResponse.json(
        {
          error: messages[error.status ?? 0] ?? "La IA no pudo completar el análisis.",
          requestId: error.requestID,
        },
        { status: 502 }
      );
    }

    return NextResponse.json(
      { error: "No se pudo analizar la identidad. Revisa las referencias e inténtalo de nuevo." },
      { status: 500 }
    );
  }
}

