import { sheetLimit } from "@/lib/sheetRate";
import { imageModel } from "@/lib/aiCost";
import { recordUsage, providerCall } from "../aiUsage";
import { generateLibraryPreview } from "../generateLibraryPreview";
import { openAIProblem } from "@/lib/editorial";
import { portraitOrder } from "@/lib/pairScene";
import { createClient } from "@supabase/supabase-js";
import { resolveQuality } from "@/lib/openaiQuality";
import { buildText } from "../generationText";

import OpenAI, { toFile } from "openai";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 180;

const openai = new OpenAI({
  maxRetries: 0,
  apiKey: process.env.OPENAI_API_KEY,
});

export async function POST(request: Request) {
  let sheet = false;
  try {
    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { error: "Falta configurar OPENAI_API_KEY en el servidor." },
        { status: 500 }
      );
    }

    const auth = request.headers.get("authorization");
    if (!auth?.startsWith("Bearer ") || !auth.slice(7).trim())
      return NextResponse.json({ error: "Inicia sesión para generar imágenes." }, { status: 401 });
    const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
        global: { headers: { Authorization: auth } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
    const { data: { user }, error } = await client.auth.getUser(auth.slice(7));
    if (error || !user)
      return NextResponse.json({ error: "Tu sesión caducó. Vuelve a iniciar sesión." }, { status: 401 });

    const body = await request.json();
    // The access probe performs authentication only, never an OpenAI call.
    if (body?.action === "check-library")
      return NextResponse.json({ libraryReady: true }, {headers:{"Cache-Control":"private, no-store"}});
    if (body?.action === "render-library") return generateLibraryPreview(body.item, {auth, userId:user.id});
    sheet = body?.spec?.kind === "sheet";
    const preview = process.env.VERCEL_ENV === "preview" || process.env.NODE_ENV === "development";
    const requestedBasic=request.headers.get("x-studio-view")==="basic";
    const admin=(preview || requestedBasic) && (await client.rpc("studio_is_admin")).data===true;
    const allowOverride=preview && admin && !requestedBasic;
    const quality = resolveQuality(allowOverride, body?.quality, body?.spec?.kind, admin && requestedBasic ? undefined : user.app_metadata?.premium_until);
    const prompt = buildText(body?.spec, "openai");
    if (!prompt) return NextResponse.json({error: "Revisa los datos de la imagen."}, {status: 400});

    const referenceImages: unknown = body.referenceImages;

if (
  referenceImages !== undefined &&
  (!Array.isArray(referenceImages) ||
    referenceImages.length > 12 ||
    !referenceImages.every((url) => typeof url === "string"))
) {
  return NextResponse.json(
    { error: "Las referencias deben ser una lista de hasta 12 imágenes." },
    { status: 400 }
  );
}

    if (prompt.length > 12000) {
      return NextResponse.json(
        { error: "La descripción no puede superar 12000 caracteres." },
        { status: 400 }
      );
    }


    const referenceUrls = Array.isArray(referenceImages)
      ? (referenceImages as string[])
      : [];

    const pair = body.spec.kind === "scene" && body.spec.pair;
    if (pair && referenceUrls.length !== pair.firstCount + pair.secondCount + Number(!!body.spec.hasLocation))
      return NextResponse.json({error: "Faltan referencias para la escena de dos personas."}, {status: 400});

    const actor = {auth,userId:user.id};
    const event = { model:imageModel, operation:body.spec.kind === "sheet" ? "sheet" : "scene",
      quality, people:pair ? 2 : 1, references:referenceUrls.length } as const;
    let result: Awaited<ReturnType<typeof openai.images.generate>>;

    if (referenceUrls.length > 0) {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

      if (!supabaseUrl) {
        return NextResponse.json(
          { error: "Falta configurar la URL de Supabase." },
          { status: 500 }
        );
      }

      const supabaseOrigin = new URL(supabaseUrl).origin;
      const validatedUrls: URL[] = [];

      for (const referenceUrl of referenceUrls) {
        let parsedUrl: URL;

        try {
          parsedUrl = new URL(referenceUrl);
        } catch {
          return NextResponse.json(
            { error: "Una URL de referencia no es válida." },
            { status: 400 }
          );
        }

        if (
          parsedUrl.protocol !== "https:" ||
          parsedUrl.origin !== supabaseOrigin ||
          !parsedUrl.pathname.startsWith(
            `/storage/v1/object/sign/identity-references/${user.id}/`
          )
        ) {
          return NextResponse.json(
            { error: "Una referencia no pertenece al almacenamiento permitido." },
            { status: 400 }
          );
        }

        if (pair) {
          const i = validatedUrls.length;
          const expected = i < pair.firstCount ? pair.firstId :
            i < pair.firstCount + pair.secondCount ? pair.secondId : "library/environments";
          const prefix = "/storage/v1/object/sign/identity-references/";
          const owner = (validatedUrls[0] ?? parsedUrl).pathname.slice(prefix.length).split("/")[0];
          if (!parsedUrl.pathname.startsWith(prefix + owner + "/" + expected + "/"))
            return NextResponse.json({error: "La referencia no corresponde a la identidad seleccionada."}, {status: 400});
        }
        validatedUrls.push(parsedUrl);
      }

      const orderedUrls = pair ? [
        ...portraitOrder(pair.firstCount, pair.secondCount).order.map(i => validatedUrls[i]),
        ...validatedUrls.slice(pair.firstCount + pair.secondCount),
      ] : validatedUrls;
      const referenceFiles = await Promise.all(
        orderedUrls.map(async (url, index) => {
          const response = await fetch(url, { cache: "no-store" });

          if (!response.ok) {
            throw new Error("No se pudo descargar una imagen de referencia.");
          }

          const contentType = response.headers
            .get("content-type")
            ?.split(";")[0]
            .trim()
            .toLowerCase();

          const extensions: Record<string, string> = {
            "image/jpeg": "jpg",
            "image/png": "png",
            "image/webp": "webp",
          };

          if (!contentType || !extensions[contentType]) {
            throw new Error("Una referencia no tiene un formato de imagen compatible.");
          }

          const contentLength = Number(response.headers.get("content-length"));

          if (
          Number.isFinite(contentLength) &&
          contentLength > 10 * 1024 * 1024
          ) {
          throw new Error("Cada imagen de referencia debe pesar como máximo 10 MB.");
          }

          const buffer = await response.arrayBuffer();

          if (buffer.byteLength > 10 * 1024 * 1024) {
          throw new Error("Cada imagen de referencia debe pesar como máximo 10 MB.");
          }

          return toFile(
            new Uint8Array(buffer),
            `reference-${index + 1}.${extensions[contentType]}`,
            { type: contentType }
          );
        })
      );

      result = await providerCall(actor, event, () => openai.images.edit({
        model: imageModel,
        image: referenceFiles,
        prompt,
        size: "1024x1536",
        quality,
        n: 1,
        output_format: "jpeg",
        output_compression: 75,
      }));
    } else {
      result = await providerCall(actor, event, () => openai.images.generate({
        model: imageModel,
        prompt,
        size: "1024x1536",
        quality,
        n: 1,
        output_format: "jpeg",
        output_compression: 75,
      }));
    }

    await recordUsage(actor, {...event, images:Number(!!result.data?.[0]?.b64_json)}, result);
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
    if (error instanceof OpenAI.APIError) {
      const problem = openAIProblem(error.code, error.status, false);
      console.warn("OpenAI", { status: error.status, requestId: error.requestID });
      if (sheet && problem.status === 422) {
        return NextResponse.json({category:"content",error:"El filtro de contenido detuvo esta toma de la ficha. Revisa las fotos de referencia."}, {status:422});
      }
      if (sheet && error.status === 429) {
        const limit = sheetLimit(error);
        console.warn("sheet limit", {category:limit.category,requestId:error.requestID});
        return NextResponse.json(limit,{status:limit.category==="billing" ? 402 : 429});
      }
      return NextResponse.json({ error: problem.error, requestId: error.requestID }, { status: problem.status });
    }

    return NextResponse.json(
      { error: "No se pudo completar la generación. Comprueba tu conexión e inténtalo más tarde." },
      { status: 500 }
    );
  }
}


