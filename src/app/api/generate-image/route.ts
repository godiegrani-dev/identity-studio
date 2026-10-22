
import OpenAI from "openai";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function POST(request: Request) {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { error: "Falta configurar OPENAI_API_KEY en el servidor." },
        { status: 500 }
      );
    }

    const body = await request.json();
    const prompt =
      typeof body.prompt === "string" ? body.prompt.trim() : "";

    if (!prompt) {
      return NextResponse.json(
        { error: "Escribe un prompt para generar la imagen." },
        { status: 400 }
      );
    }

    if (prompt.length > 12000) {
      return NextResponse.json(
        { error: "El prompt no puede superar 12000 caracteres." },
        { status: 400 }
      );
    }

    const result = await openai.images.generate({
      model: "gpt-image-2.5-sunburst",
      prompt,
      size: "1024x1536",
      quality: "low",
      n: 1,
      output_format: "jpeg",
      output_compression: 75,
    });

    const image = result.data?.[0]?.b64_json;

    if (!image) {
      return NextResponse.json(
        { error: "La API no devolvió ninguna imagen." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      image: `data:image/jpeg;base64,${image}`,
    });

  } catch (error: unknown) {
    console.error("Error generando imagen:", error);

    if (error instanceof OpenAI.APIError) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
          requestId: error.request_id,
        },
        { status: 502 }
      );
    }

    return NextResponse.json(
      { error: "No se pudo generar la imagen. Revisa los logs de Vercel." },
      { status: 500 }
    );
  }
}

