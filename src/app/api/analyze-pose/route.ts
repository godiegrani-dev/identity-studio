import { analysisActor, recordUsage, providerCall } from "../aiUsage";
import { analysisModel } from "@/lib/aiCost";
import { openAIProblem } from "@/lib/editorial";

import OpenAI from "openai";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const openai = new OpenAI({
  maxRetries: 0,
  apiKey: process.env.OPENAI_API_KEY,
});

const poseSchema = {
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

    const event = { model: analysisModel, operation: "analysis", category: "pose",
      references: 1 } as const;
    const result = await providerCall(actor, event, () => openai.responses.create({
      model: analysisModel,
      instructions:
        "Eres un analista de pose y dirección corporal para fotografía editorial. " +
        "Describe únicamente elementos visibles en la imagen. Responde en español. " +
        "No inventes articulaciones ocultas ni detalles que no puedan distinguirse. " +
        "Prioriza la orientación del torso y la cabeza, distribución del peso, " +
        "posición de brazos, manos, piernas y pies, postura de la espalda, " +
        "dirección de la mirada, expresión facial visible y acción. " +
        "Usa términos de movimiento y apoyo en el nombre y la descripción. Evita atribuir intenciones o atractivo. " +
        "Distingue entre observación visible e interpretación. No identifiques " +
        "a la persona ni deduzcas su personalidad, salud o estado psicológico.",
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text:
                "Analiza la pose de esta fotografía. Devuelve un nombre breve " +
                "y una descripción reutilizable en un prompt fotográfico. " +
                "Describe la posición del cuerpo, orientación respecto a la cámara, " +
                "cabeza y mirada, hombros, brazos, manos, cadera, piernas, pies, " +
                "expresión facial visible y acción. Indica qué lado del cuerpo se ve " +
                "cuando pueda distinguirse. No inventes posiciones ocultas. " +
                "Usa un nombre y una descripción independientes de la identidad. " +
                "Empieza por la postura principal, los apoyos y, cuando se vean, la expresión y la mirada. Describe el gesto visible de ojos, cejas y boca sin inferir emociones. Si no se distingue, omítelo sin asumir un gesto neutro. Distingue " +
                "qué pierna cruza sobre la otra y qué mano realiza cada acción si se ve. " +
                "Omite rasgos faciales, cabello, piel, edad, complexión, proporciones, " +
                "vestuario y fondo. Menciona solo objetos necesarios para la acción.",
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
          name: "pose_analysis",
          strict: true,
          schema: poseSchema,
        },
      },
    }));
    await recordUsage(actor, {...event, images:0, outcome:result.output_text ? "ok" : "failed"}, result);

    if (result.incomplete_details?.reason === "content_filter" ||
        result.output.some(item => item.type === "message" && item.content.some(part => part.type === "refusal"))) {
      return NextResponse.json({ error: "La IA rechazó el análisis. Prueba otra referencia o escribe la descripción manualmente." }, { status: 422 });
    }
    if (!result.output_text) {
      return NextResponse.json(
        { error: "El análisis no devolvió una descripción." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      pose: JSON.parse(result.output_text),
    });
  } catch (error: unknown) {
    if (error instanceof OpenAI.APIError) {
      const problem = openAIProblem(error.code, error.status, true);
      console.warn("OpenAI", { status: error.status, requestId: error.requestID });
      return NextResponse.json({ error: problem.error, requestId: error.requestID }, { status: problem.status });
    }

    return NextResponse.json(
      { error: "No se pudo analizar la pose. Inténtalo de nuevo." },
      { status: 500 }
    );
  }
}

