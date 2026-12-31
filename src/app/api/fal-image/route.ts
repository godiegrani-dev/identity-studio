import { recordUsage, providerCall, type Event } from "../aiUsage";
import { klingPairImages } from "@/lib/klingPair";
import { buildText } from "../generationText";
import { falFailure } from "@/lib/falFailure";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { isFalModel, promptLimit, referenceLimit, type FalModel } from "@/lib/imageModels";

export const runtime = "nodejs";
export const maxDuration = 180;

const endpoints = {
  kling: "fal-ai/kling-image/o1",
  banana: "fal-ai/nano-banana-2/edit",
  seedream: "fal-ai/bytedance/seedream/v5/lite/edit",
};

async function falAccess(request:Request) {
  const auth = request.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return fail("Inicia sesión para generar imágenes.", 401);

  try {
    const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: auth } },
      });
    const { data: { user }, error } = await client.auth.getUser(auth.slice(7));
    if (error || !user) return fail("Tu sesión caducó. Vuelve a iniciar sesión.", 401);

    const admin = await client.rpc("studio_is_admin");
    if (admin.error || admin.data !== true) return fail("Acceso exclusivo para administración.",403);
    return {client,user,auth};
  } catch { return fail("No se pudo verificar el acceso.",503); }
}

export async function GET(request:Request) {
  const access=await falAccess(request);
  if (access instanceof Response) return access;
  return Response.json({configured:!!process.env.FAL_KEY?.trim()}, {
    headers:{"Cache-Control":"private, no-store",Vary:"Authorization"},
  });
}

function fail(error: string, status: number) {
  return Response.json({ error }, { status });
}

function buildInput(model: FalModel, text: string, refs: string[], location?: string, resolution = "1K", second?: string[]) {
  // fal enforces account permissions. These preferences cannot be overridden by the client.
  const common = { num_images: 1, sync_mode: true, output_format: "jpeg" };
  const image_urls = location ? [location, ...refs] : refs;
  if (model === "kling") {
    if (second) {
      return {
        ...common, ...klingPairImages(refs, second, location), resolution, aspect_ratio: "2:3",
        enable_safety_checker: true, prompt: text,
      };
    }
    const [base, ...angles] = image_urls;
    const first = "@Image";
    const subject = angles.length ? "@Element1" : `the person in ${first}`;
    const direction = location
      ? `Match ${first} setting and light only. Ignore its people.`
      : `Use ${first} for identity only. Ignore its background.`;
    const motion = "Follow the written pose over reference poses. Keep the subject's face and proportions.";
    return {
      ...common, image_urls: [base], resolution, aspect_ratio: "2:3",
      enable_safety_checker: true,
      ...(angles.length ? { elements: [{
        frontal_image_url: angles[0],
        ...(angles.length > 1 ? { reference_image_urls: angles.slice(1) } : {}),
      }] } : {}),
      prompt: `${subject}. ${motion} ${direction}\n${text}`,
    };
  }

  const prompt = location
    ? `Recreate the setting, layout and lighting of Image 1. Ignore any people in Image 1. Use the remaining images for identity only and discard their backgrounds.\n${text}`
    : text;
  return model === "banana"
    ? { ...common, prompt, image_urls, resolution: "1K", aspect_ratio: "2:3", limit_generations: true, safety_tolerance: "6" }
    : { ...common, prompt, image_urls, image_size: { width: 1600, height: 2400 },
        max_images: 1, sequential_image_generation: "disabled", enable_safety_checker: true };
}

export async function POST(request: Request) {
  const access=await falAccess(request);
  if (access instanceof Response) return access;
  const {client,user,auth}=access;
  const key = process.env.FAL_KEY?.trim();
  if (!key) return fail("Falta configurar FAL_KEY en Vercel. Puedes usar OpenAI.", 503);
  try {
    const body = await request.json().catch(() => null);
    const { model, paths, identityId, environmentId } = body ?? {};
    const prompt = isFalModel(model) ? buildText(body.spec, model) : "";
    if (!isFalModel(model) || prompt.length < 3 || prompt.length > promptLimit(model))
      return fail("Revisa el motor y la descripción de la escena.", 400);

    const validId = (value: unknown) => typeof value === "string" && /^[a-f0-9-]{36}$/i.test(value);
    if (!validId(identityId) || !Array.isArray(paths) || !paths.length ||
        paths.length > referenceLimit(model, !!environmentId) ||
        !paths.every(p => typeof p === "string" && p.startsWith(`${user.id}/${identityId}/`) &&
          /^[a-zA-Z0-9._/-]+$/.test(p) && !p.split("/").includes("..")))
      return fail("Revisa las referencias de la identidad.", 400);

    const pair = body.spec?.kind === "scene" && body.spec.pair;
    const second = pair ? body.secondPaths : [];
    if (pair && (model !== "kling" || pair.firstId !== identityId ||
        pair.firstCount !== paths.length || !!environmentId !== !!body.spec.hasLocation ||
        !Array.isArray(second) || pair.secondCount !== second.length ||
        !second.every(p => typeof p === "string" && p.startsWith(`${user.id}/${pair.secondId}/`) &&
          /^[a-zA-Z0-9._/-]+$/.test(p) && !p.split("/").includes(".."))))
      return fail("Revisa las referencias de las dos identidades.", 400);

    if (environmentId !== undefined && !validId(environmentId))
      return fail("El ambiente seleccionado no es válido.", 400);
    const locationPath = environmentId
      ? `${user.id}/library/environments/${environmentId}.jpg` : undefined;
    const bucket = client.storage.from("identity-references");
    const urls = await Promise.all([...paths, ...second, ...(locationPath ? [locationPath] : [])].map(async path => {
      const { data } = await bucket.createSignedUrl(path, 600);
      return data?.signedUrl;
    }));
    if (!urls.every((u): u is string => !!u)) return fail("No se pudieron preparar las referencias.", 422);
    const location = locationPath ? urls.pop() : undefined;
    const secondUrls = pair ? urls.splice(paths.length) : undefined;
    const input = buildInput(model, prompt, urls, location, body.resolution === "2K" ? "2K" : "1K", secondUrls);
    if (model === "kling" && input.prompt.length > 2500)
      return fail("La descripción supera el límite de Kling.", 400);
    const actor = {auth, userId:user.id};
    const event: Event = {
      model: endpoints[model], operation: body.spec.kind === "sheet" ? "sheet" : "scene",
      quality: "resolution" in input ? input.resolution : "1600x2400",
      people: pair ? 2 : 1, references: paths.length + second.length + Number(!!location),
      images:0, outcome:"failed",
    };
    const started=performance.now();
    const result = await providerCall(actor, event, () => fetch(`https://fal.run/${endpoints[model]}`, {
      method: "POST", cache: "no-store", redirect: "error",
      headers: { Authorization: `Key ${key}`, "Content-Type": "application/json", "X-Fal-Store-IO": "0" },
      body: JSON.stringify(input), signal: AbortSignal.timeout(160000),
    }));
    event.requestId = result.headers.get("x-fal-request-id");
    event.category="response";
    try {
      if (!result.ok) {
        event.free = result.status >= 500;
        return await falFailure(result, model, { environment: !!location },category=>{
          event.category=category;
          event.elapsedMs=Math.round(performance.now()-started);
        });
      }
      const output = await result.json().catch(() => null);
      event.elapsedMs=Math.round(performance.now()-started);
      const url = output?.images?.[0]?.url;
      event.images = Number(!!url);
      if (typeof url !== "string" || !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(url))
        return fail("fal.ai no devolvió una imagen válida. Revisa el historial antes de repetir.", 502);

      // Keep the JSON response below the serverless payload limit and match sheet storage.
      event.category="decode";
      const image = Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
      // Stream larger Kling JPEGs unchanged rather than reducing resolution to fit JSON.
      if (model === "kling" && image[0] === 255 && image[1] === 216 && image.length > 3000000) {
        event.outcome = "ok";
        return new Response(new Blob([new Uint8Array(image)]).stream(), {
          headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" },
        });
      }
      let jpeg = image;
      if (image.length > 3000000 || image[0] !== 255 || image[1] !== 216) {
        jpeg = await sharp(image).rotate().resize(1600, 2400, { fit: "inside", withoutEnlargement: true })
          .jpeg({ quality: 85 }).toBuffer();
        if (jpeg.length > 3000000) jpeg = await sharp(jpeg).resize(1024).jpeg({ quality: 78 }).toBuffer();
      }
      event.outcome = "ok";
      return Response.json({ image: `data:image/jpeg;base64,${jpeg.toString("base64")}` });
    } finally {
      if(event.outcome==="ok") event.category="ok";
      await recordUsage(actor,event);
    }
  } catch {
    return fail("No se pudo confirmar el resultado. Revisa tu historial de fal.ai antes de repetir el intento.", 502);
  }
}
