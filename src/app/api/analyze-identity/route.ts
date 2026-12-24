
import OpenAI from "openai";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

class ReferenceErrorResponse extends Error {}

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

    const body = await request.json();
    const urls: unknown = body.referenceImages;

    if (
      !Array.isArray(urls) ||
      urls.length < 1 ||
      urls.length > 3 ||
      !urls.every((url) => typeof url === "string")
    ) {
      return NextResponse.json(
        { error: "Envía entre 1 y 3 imágenes de referencia." },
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

    const images = await Promise.all(
      (urls as string[]).map(async (value, index) => {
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

        return {
        dataUrl: `data:${contentType};base64,${Buffer.from(buffer).toString("base64")}`,
        };
      })
    );

    const result = await openai.responses.create({
      model: "gpt-4.1-mini",
      instructions:
        "Analiza las fotografías como referencias visuales de una misma persona adulta. Devuelve una ficha en español basada solo en rasgos visibles. Describe con precisión y neutralidad. No inventes detalles que no se distingan. Si hay diferencias de iluminación, ángulo o peinado, prioriza los rasgos consistentes. No afirmes que puedes verificar una identidad biométrica.",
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
    });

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
      const messages: Record<number, string> = {
        400: "OpenAI rechazó la solicitud de análisis. Revisa las fotos y el formato.",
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
