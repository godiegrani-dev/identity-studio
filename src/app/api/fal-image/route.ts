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

export function GET() {
  return Response.json({ configured: !!process.env.FAL_KEY?.trim() }, {
    headers: { "Cache-Control": "no-store" },
  });
}

function fail(error: string, status: number) {
  return Response.json({ error }, { status });
}

function buildInput(model: FalModel, text: string, refs: string[], master?: string, pose?: string, resolution = "1K") {
  const common = { num_images: 1, sync_mode: true, output_format: "jpeg" };
  const image_urls = master ? [master, ...refs] : refs;
  if (model === "kling") {
    const [base, ...angles] = image_urls;
    const first = pose ? "@Image1" : "@Image";
    const subject = angles.length ? "@Element1" : `the person in ${first}`;
    const direction = master
      ? `Use ${first} for setting and light only. Ignore its pose.`
      : `Use ${first} for identity only.`;
    const motion = pose
      ? "Match @Image2 body pose, hands, legs and gaze only. Ignore its face, outfit and setting."
      : "Follow the requested pose instead of reference poses.";
    return {
      ...common, image_urls: pose ? [base, pose] : [base], resolution, aspect_ratio: "2:3",
      enable_safety_checker: true,
      ...(angles.length ? { elements: [{
        frontal_image_url: angles[0],
        ...(angles.length > 1 ? { reference_image_urls: angles.slice(1) } : {}),
      }] } : {}),
      prompt: `${subject}. ${motion} ${direction}\n${text}`,
    };
  }

  const prompt = master
    ? `Use Image 1 as the scene master. Preserve furniture, lighting and layout unless directed otherwise. Use the remaining images for the subject's identity.\n${text}`
    : text;
  return model === "banana"
    ? { ...common, prompt, image_urls, resolution: "1K", aspect_ratio: "2:3", limit_generations: true }
    : { ...common, prompt, image_urls, image_size: { width: 1600, height: 2400 },
        max_images: 1, sequential_image_generation: "disabled", enable_safety_checker: true };
}

export async function POST(request: Request) {
  const key = process.env.FAL_KEY?.trim();
  if (!key) return fail("Falta configurar FAL_KEY en Vercel. Puedes usar OpenAI.", 503);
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

    const body = await request.json().catch(() => null);
    const { model, paths, identityId, masterId } = body ?? {};
    const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
    if (!isFalModel(model) || prompt.length < 3 || prompt.length > promptLimit(model))
      return fail("Revisa el motor y la longitud del prompt.", 400);

    const validId = (value: unknown) => typeof value === "string" && /^[a-f0-9-]{36}$/i.test(value);
    if (!validId(identityId) || !Array.isArray(paths) || !paths.length ||
        paths.length > referenceLimit(model, !!masterId) ||
        !paths.every(p => typeof p === "string" && p.startsWith(`${user.id}/${identityId}/`) &&
          /^[a-zA-Z0-9._/-]+$/.test(p) && !p.split("/").includes("..")))
      return fail("Revisa las referencias de la identidad.", 400);

    let masterPath: string | undefined;
    if (masterId) {
      if (!validId(masterId)) return fail("Foto base inválida.", 400);
      const { data } = await client.from("generations").select("image_path")
        .eq("owner_id", user.id).eq("identity_id", identityId).eq("id", masterId).maybeSingle();
      if (!data?.image_path?.startsWith(`${user.id}/generations/`))
        return fail("La foto base ya no está disponible para esta identidad.", 404);
      masterPath = data.image_path;
    }
    const bucket = client.storage.from("identity-references");
    const urls = await Promise.all([...paths, ...(masterPath ? [masterPath] : [])].map(async path => {
      const { data } = await bucket.createSignedUrl(path, 600);
      return data?.signedUrl;
    }));
    if (!urls.every((u): u is string => !!u)) return fail("No se pudieron preparar las referencias.", 422);
    const master = masterPath ? urls.pop() : undefined;
    let poseUrl: string | undefined;
    if (model === "kling" && body.poseId) {
      if (!validId(body.poseId)) return fail("La pose seleccionada no es válida.", 400);
      const { data } = await bucket.createSignedUrl(`${user.id}/library/poses/${body.poseId}.jpg`, 600);
      if (!data?.signedUrl) return fail("No se pudo cargar la foto de pose. Vuelve a seleccionarla.", 422);
      poseUrl = data.signedUrl;
    }
    const input = buildInput(model, prompt, urls, master, poseUrl, body.resolution === "2K" ? "2K" : "1K");
    if (model === "kling" && input.prompt.length > 2500)
      return fail("La descripción supera el límite de Kling.", 400);
    const result = await fetch(`https://fal.run/${endpoints[model]}`, {
      method: "POST", cache: "no-store", redirect: "error",
      headers: { Authorization: `Key ${key}`, "Content-Type": "application/json", "X-Fal-Store-IO": "0" },
      body: JSON.stringify(input), signal: AbortSignal.timeout(160000),
    });
    const output = await result.json().catch(() => null);
    if (!result.ok) {
      const detail = JSON.stringify(output?.detail ?? "").toLowerCase();
      if (/content_policy|content checker|safety|moderation/.test(detail))
        return fail("El filtro de contenido rechazó esta solicitud. Revisa el prompt y las referencias.", 422);
      if (result.status === 402 || /balance|credits/.test(detail)) return fail("Revisa tu saldo en fal.ai.", 402);
      if ([401, 403].includes(result.status)) return fail("Revisa la clave y los permisos de fal.ai en Vercel.", 502);
      if (result.status === 429) return fail("fal.ai está ocupado. Espera antes de volver a generar.", 429);
      return fail(`fal.ai rechazó la solicitud (${result.status}). Revisa el prompt y las referencias.`, 502);
    }
    const url = output?.images?.[0]?.url;
    if (typeof url !== "string" || !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(url))
      return fail("fal.ai no devolvió una imagen válida. Revisa el historial antes de repetir.", 502);

    // Keep the JSON response below the serverless payload limit and match sheet storage.
    const image = Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
    // Stream larger Kling JPEGs unchanged rather than reducing resolution to fit JSON.
    if (model === "kling" && image[0] === 255 && image[1] === 216 && image.length > 3000000) {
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
    return Response.json({ image: `data:image/jpeg;base64,${jpeg.toString("base64")}` });
  } catch {
    return fail("No se pudo confirmar el resultado. Revisa tu historial de fal.ai antes de repetir el intento.", 502);
  }
}
