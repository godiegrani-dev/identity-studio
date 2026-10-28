
import OpenAI from "openai";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const openai = new OpenAI({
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

    const result = await openai.responses.create({
      model: "gpt-4.1-mini",
      instructions:
        "Eres un analista de vestuario para producción fotográfica editorial. " +
        "Describe únicamente lo que sea visible. No inventes marcas, composición " +
        "textil, materiales exactos ni características ocultas. Distingue entre " +
        "material aparente y material confirmado. Ignora la identidad de la persona " +
        "y céntrate en prendas, silueta, corte, longitud, colores, patrones, " +
        "texturas aparentes, cierres visibles, capas, calzado y accesorios. " +
        "Si algo no se distingue, indícalo con cautela. Responde en español.",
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
                "texturas aparentes, calzado y accesorios visibles. No describas " +
                "el rostro, la identidad, la pose ni el entorno, salvo cuando " +
                "un detalle sea necesario para describir cómo se lleva una prenda.",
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
    });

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
    console.error("Error analizando vestuario:", error);

    if (error instanceof OpenAI.APIError) {
      return NextResponse.json(
        { error: "La IA no pudo completar el análisis." },
        { status: 502 }
      );
    }

    return NextResponse.json(
      { error: "No se pudo analizar el vestuario. Inténtalo de nuevo." },
      { status: 500 }
    );
  }
}
