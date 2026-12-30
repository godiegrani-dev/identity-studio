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

const wardrobeSchema = {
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
        { error: "La imagen es demasiado grande. Usa una imagen de menor tamaño." },
        { status: 413 }
      );
    }

    const event = { model: analysisModel, operation: "analysis", category: "wardrobe",
      references: 1 } as const;
    const result = await providerCall(actor, event, () => openai.responses.create({
      model: analysisModel,
      instructions:
        "Eres un analista de vestuario para producción fotográfica editorial. " +
        "Describe únicamente lo que sea visible. No inventes marcas, composición " +
        "textil, materiales exactos ni características ocultas. Distingue entre " +
        "material aparente y material confirmado. Ignora la identidad de la persona " +
        "y céntrate en prendas, silueta, corte, longitud, colores, patrones, " +
        "texturas aparentes, cierres visibles, capas, calzado y accesorios. " +
        "Si algo no se distingue, indícalo con cautela. Responde en español. " +
        "Identifica primero el tipo de prendas a partir de su diseño. Si hay " +
        "lencería, un bikini u otra prenda de baño, redacta tanto el nombre " +
        "como la descripción en tono neutro de catálogo de moda. Conserva la " +
        "categoría real y el diseño visible. Si no puedes distinguir entre " +
        "lencería y traje de baño, describe las piezas sin atribuirles un uso. " +
        "Resume las piezas, colores principales y corte en la primera frase. " +
        "Usa el nombre habitual de la prenda en el título cuando sea identificable. " +
        "Distingue la tela base de los adornos y detalla los " +
        "tirantes, las costuras, los ribetes, el encaje, los estampados y los " +
        "cierres que se vean. Describe la cobertura y la transparencia como " +
        "propiedades de la prenda, solo cuando sean evidentes. No inventes " +
        "forro, opacidad ni piezas adicionales. Omite referencias a la anatomía, " +
        "la piel expuesta, la actitud o el atractivo de la persona. Evita " +
        "adjetivos sugerentes. No agregues instrucciones de escena ni comentarios " +
        "sobre este análisis.",
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text:
                "Analiza el vestuario de esta imagen. Devuelve un nombre breve " +
                "para el conjunto y una descripción reutilizable para prompts de " +
                "fotografía. Incluye prendas principales, corte y silueta, colores, " +
                "texturas aparentes, calzado y accesorios visibles. Limita la " +
                "descripción al vestuario. Omite el rostro, la identidad, la pose y el entorno.",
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
          name: "wardrobe_analysis",
          strict: true,
          schema: wardrobeSchema,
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
      wardrobe: JSON.parse(result.output_text),
    });
  } catch (error: unknown) {
    if (error instanceof OpenAI.APIError) {
      const problem = openAIProblem(error.code, error.status, true);
      console.warn("OpenAI", { status: error.status, requestId: error.requestID });
      return NextResponse.json({ error: problem.error, requestId: error.requestID }, { status: problem.status });
    }

    return NextResponse.json(
      { error: "No se pudo analizar el vestuario. Inténtalo de nuevo." },
      { status: 500 }
    );
  }
}

