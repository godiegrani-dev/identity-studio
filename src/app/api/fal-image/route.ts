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

// Inspect only provider diagnostics. Validation payloads can also contain prompts and signed URLs.
async function falFailure(response: Response, model: FalModel) {
  const raw = await response.text();
  let error;
  try { error = JSON.parse(raw); } catch { error = { detail: raw }; }
  const detail = Array.isArray(error?.detail) ? error.detail[0] : error?.detail;
  const type = response.headers.get("x-fal-error-type") || error?.error_type ||
    error?.type || detail?.type || error?.code;
  const id = response.headers.get("x-fal-request-id") || error?.request_id;
  const requestId = typeof id === "string" && /^[a-zA-Z0-9_-]{6,80}$/.test(id) ? id : "";
  const info = [type, detail?.type, detail, detail?.msg, detail?.message, error?.message, error?.error?.message, error?.error, error]
    .filter(value => typeof value === "string").join(" ").toLowerCase().replace(/[_-]/g, " ");
  const status = response.status;
  const report = (category: string, message: string, code = 502) => {
    console.warn("fal.ai", { model, status, category, requestId });
    return fail(`${message} (fal.ai ${status} · ${model})${requestId ? " ID " + requestId : ""}`, code);
  };

  if (status === 401) return report("auth", "fal.ai no aceptó la clave configurada en Vercel.");
  if (/spend(ing)? (cap|limit)|budget (limit|exceeded)|cost limit|monthly limit/.test(info))
    return report("limit", "Se alcanzó un límite de gasto. Revisa los límites del equipo en fal.ai.", 402);
  if (/insufficient (funds|credits?|balance)|(?:balance|credits?) (?:is |are )?(?:exhausted|insufficient|too low|depleted)|out of credits|exhausted (?:your |the )?(?:balance|credits)|no (?:remaining )?credits (?:left|available)/.test(info))
    return report("funds", "fal.ai indica saldo insuficiente para esta clave. Comprueba que la clave y el saldo sean del mismo equipo.", 402);
  if (/account (is )?locked|user (is )?locked|team (is )?locked|account (is )?suspended/.test(info))
    return report("locked", "fal.ai bloqueó la cuenta asociada a la clave. Revisa el estado y la facturación de ese equipo.", 403);
  if (/not authorized|not allowed|permission denied|requires? authorization|access denied|forbidden/.test(info))
    return report("permission", "fal.ai no autorizó el modelo o uno de sus ajustes. Revisa los permisos de la cuenta.", 403);
  if (/content policy|content checker|moderation blocked|nsfw|safety violation/.test(info))
    return report("content", "El filtro de contenido rechazó la solicitud. Revisa el prompt y las referencias.", 422);
  if (status === 403) return report("access", "fal.ai denegó el acceso. Revisa la clave, el equipo y los permisos del modelo.", 403);
  if (status === 402) return report("billing", "fal.ai rechazó la solicitud por facturación. Verifica el equipo y sus límites antes de recargar.", 402);
  if (status === 429) return report("rate", "Hay demasiadas solicitudes. Espera antes de generar otra imagen.", 429);
  if (status === 422 || status === 400)
    return report("input", "fal.ai no aceptó los parámetros o las imágenes de referencia.", 422);
  return report("provider", "No se pudo completar la solicitud. Consulta el historial de fal.ai antes de repetirla.");
}

function buildInput(model: FalModel, text: string, refs: string[], location?: string, pose?: string, resolution = "1K") {
  // fal enforces account permissions. These preferences cannot be overridden by the client.
  const common = { num_images: 1, sync_mode: true, output_format: "jpeg" };
  const image_urls = location ? [location, ...refs] : refs;
  if (model === "kling") {
    const [base, ...angles] = image_urls;
    const first = pose ? "@Image1" : "@Image";
    const subject = angles.length ? "@Element1" : `the person in ${first}`;
    const direction = location
      ? `Match ${first} setting and light only. Ignore its people.`
      : `Use ${first} for identity only. Ignore its background.`;
    const motion = pose
      ? "Match @Image2 body pose, hands, legs and gaze only. Ignore its face, outfit and setting."
      : "Follow the requested pose instead of reference poses.";
    return {
      ...common, image_urls: pose ? [base, pose] : [base], resolution, aspect_ratio: "2:3",
      enable_safety_checker: false,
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
        max_images: 1, sequential_image_generation: "disabled", enable_safety_checker: false };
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
    const { model, paths, identityId, environmentId } = body ?? {};
    const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
    if (!isFalModel(model) || prompt.length < 3 || prompt.length > promptLimit(model))
      return fail("Revisa el motor y la longitud del prompt.", 400);

    const validId = (value: unknown) => typeof value === "string" && /^[a-f0-9-]{36}$/i.test(value);
    if (!validId(identityId) || !Array.isArray(paths) || !paths.length ||
        paths.length > referenceLimit(model, !!environmentId) ||
        !paths.every(p => typeof p === "string" && p.startsWith(`${user.id}/${identityId}/`) &&
          /^[a-zA-Z0-9._/-]+$/.test(p) && !p.split("/").includes("..")))
      return fail("Revisa las referencias de la identidad.", 400);

    if (environmentId !== undefined && !validId(environmentId))
      return fail("El ambiente seleccionado no es válido.", 400);
    const locationPath = environmentId
      ? `${user.id}/library/environments/${environmentId}.jpg` : undefined;
    const bucket = client.storage.from("identity-references");
    const urls = await Promise.all([...paths, ...(locationPath ? [locationPath] : [])].map(async path => {
      const { data } = await bucket.createSignedUrl(path, 600);
      return data?.signedUrl;
    }));
    if (!urls.every((u): u is string => !!u)) return fail("No se pudieron preparar las referencias.", 422);
    const location = locationPath ? urls.pop() : undefined;
    let poseUrl: string | undefined;
    if (model === "kling" && body.poseId) {
      if (!validId(body.poseId)) return fail("La pose seleccionada no es válida.", 400);
      const { data } = await bucket.createSignedUrl(`${user.id}/library/poses/${body.poseId}.jpg`, 600);
      if (!data?.signedUrl) return fail("No se pudo cargar la foto de pose. Vuelve a seleccionarla.", 422);
      poseUrl = data.signedUrl;
    }
    const input = buildInput(model, prompt, urls, location, poseUrl, body.resolution === "2K" ? "2K" : "1K");
    if (model === "kling" && input.prompt.length > 2500)
      return fail("La descripción supera el límite de Kling.", 400);
    const result = await fetch(`https://fal.run/${endpoints[model]}`, {
      method: "POST", cache: "no-store", redirect: "error",
      headers: { Authorization: `Key ${key}`, "Content-Type": "application/json", "X-Fal-Store-IO": "0" },
      body: JSON.stringify(input), signal: AbortSignal.timeout(160000),
    });
    if (!result.ok) return falFailure(result, model);
    const output = await result.json().catch(() => null);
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
