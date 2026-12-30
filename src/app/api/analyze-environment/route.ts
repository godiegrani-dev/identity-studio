import { analysisActor, recordUsage, providerCall } from "../aiUsage";
import { analysisModel } from "@/lib/aiCost";
import OpenAI from "openai";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const openai = new OpenAI({
  maxRetries: 0,
  apiKey: process.env.OPENAI_API_KEY,
});

const environmentSchema = {
  type: "object",
  properties: {
    name: { type: "string" },
    description: { type: "string" },
  },
  required: ["name", "description"],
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
    const imageDataUrl: unknown = body.image;

    if (
      typeof imageDataUrl !== "string" ||
      !/^data:image\/(jpeg|png|webp);base64,/i.test(imageDataUrl)
    ) {
      return NextResponse.json(
        { error: "Envía una imagen JPG, PNG o WebP válida." },
        { status: 400 }
      );
    }

    const base64 = imageDataUrl.split(",")[1];

    if (!base64 || base64.length > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: "La imagen es demasiado grande." },
        { status: 413 }
      );
    }

    const event = { model: analysisModel, operation: "analysis", category: "environment",
      references: 1 } as const;
    const result = await providerCall(actor, event, () => openai.responses.create({
      model: analysisModel,
      instructions:
        "Eres un analista de locaciones y dirección de arte para fotografía editorial. " +
        "Describe solo lo visible y no inventes detalles. Responde en español. " +
        "Identifica arquitectura, tipo de espacio, materiales aparentes, mobiliario, " +
        "decoración, objetos, paleta cromática, iluminación, sombras, profundidad " +
        "y atmósfera. Distingue los hechos visibles de las impresiones subjetivas. " +
        "No centres el análisis en las personas, su ropa ni su identidad.",
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text:
                "Analiza el entorno de esta imagen y crea un nombre breve para la locación " +
                "y una descripción reutilizable en prompts de fotografía. Incluye el tipo " +
                "de espacio, arquitectura, materiales y decoración visibles, colores, " +
                "fuentes de luz, calidad de iluminación, sombras, perspectiva, profundidad " +
                "y atmósfera. No afirmes que un material, lugar o época es exacto si no " +
                "puede confirmarse visualmente.",
            },
            {
              type: "input_image",
              image_url: imageDataUrl,
              detail: "high",
            },
          ],
        },
      ],
      text: {
        format: {
          type: "json_schema",
          name: "environment_analysis",
          strict: true,
          schema: environmentSchema,
        },
      },
    }));
    await recordUsage(actor, {...event, images:0, outcome:result.output_text ? "ok" : "failed"}, result);

    if (!result.output_text) {
      return NextResponse.json(
        { error: "El análisis no devolvió una descripción." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      environment: JSON.parse(result.output_text),
    });
  } catch (error: unknown) {
    console.error("Error analizando entorno:", error);

    if (error instanceof OpenAI.APIError) {
      return NextResponse.json(
        { error: "La IA no pudo completar el análisis." },
        { status: 502 }
      );
    }

    return NextResponse.json(
      { error: "No se pudo analizar el entorno. Inténtalo de nuevo." },
      { status: 500 }
    );
  }
}

