import type { FalModel } from "./imageModels";

type Guides = { pose: boolean; environment: boolean };

const settings = {
  resolution: "la resolución", aspect_ratio: "la proporción de la imagen",
  prompt: "la descripción de la escena", image_size: "el tamaño de salida",
  num_images: "la cantidad de imágenes", output_format: "el formato de salida",
  safety_tolerance: "el ajuste de seguridad", enable_safety_checker: "el ajuste de seguridad",
};

// Never echo provider text, inputs, signed URLs or arbitrary field names.
export async function falFailure(response: Response, model: FalModel, guides: Guides) {
  const raw = await response.text();
  let error;
  try { error = JSON.parse(raw); } catch { error = raw; }
  const diagnostics: string[] = [];
  const fields: string[] = [];
  const collect = (value: unknown, depth = 0) => {
    if (depth > 5) return;
    if (typeof value === "string") {
      diagnostics.push(value.toLowerCase().replace(/[_-]/g, " "));
    } else if (Array.isArray(value)) {
      value.forEach(item => collect(item, depth + 1));
    } else if (value && typeof value === "object") {
      const item = value as Record<string, unknown>;
      for (const key of ["error_type", "type", "code", "detail", "error", "msg", "message", "errors"])
        collect(item[key], depth + 1);
      if (Array.isArray(item.loc)) fields.push(item.loc.filter(v =>
        typeof v === "string" || typeof v === "number").join("."));
    }
  };
  collect(response.headers.get("x-fal-error-type"));
  collect(error);
  const info = diagnostics.join("\n");
  const id = response.headers.get("x-fal-request-id") || error?.request_id;
  const requestId = typeof id === "string" && /^[a-zA-Z0-9_-]{6,80}$/.test(id) ? id : "";
  const status = response.status;
  const report = (category: string, message: string, code = 502) => {
    console.warn("fal.ai", { model, status, category, requestId });
    const suffix = requestId ? " ID " + requestId : "";
    return Response.json({ category, requestId, error: `${message} (fal.ai ${status} · ${model})${suffix}` },
      { status: code });
  };

  if (status === 401) return report("auth", "fal.ai no aceptó la clave configurada en Vercel.");
  if (/spend(ing)? (cap|limit)|budget (limit|exceeded)|cost limit|monthly limit/.test(info))
    return report("limit", "Se alcanzó un límite de gasto. Revisa los límites del equipo en fal.ai.", 402);
  if (/insufficient (funds|credits?|balance)|(?:balance|credits?) (?:is |are )?(?:exhausted|insufficient|too low|depleted)|out of credits|exhausted (?:your |the )?(?:balance|credits)|no (?:remaining )?credits (?:left|available)/.test(info))
    return report("funds", "fal.ai indica saldo insuficiente para esta clave. Comprueba que la clave y el saldo sean del mismo equipo.", 402);
  if (/account (is )?locked|user (is )?locked|team (is )?locked|account (is )?suspended/.test(info))
    return report("locked", "fal.ai bloqueó la cuenta asociada a la clave. Revisa el estado y la facturación de ese equipo.", 403);
  if (status === 429) return report("rate", "Hay demasiadas solicitudes. Espera antes de generar otra imagen.", 429);
  if (/public figure|celebrity|celebrities|famous person|public person/.test(info))
    return report("likeness", "fal.ai indicó una restricción relacionada con figuras públicas. Revisa la identidad y las referencias.", 422);
  if (/content (policy|checker|filter|moderation|violation|blocked)|moderation (blocked|error)|nsfw|safety (violation|filter|checker|policy)|sensitive content|inappropriate content|prohibited content|flagged by a content checker|unsafe content/.test(info))
    return report("content", "El filtro de contenido rechazó la solicitud. Revisa la descripción y las imágenes de referencia.", 422);
  if (status === 403) return report("access", "fal.ai denegó el acceso. Revisa la clave, el equipo y los permisos del modelo.", 403);
  if (status === 402) return report("billing", "fal.ai rechazó la solicitud por facturación. Verifica el equipo y sus límites antes de recargar.", 402);
  if (status === 400 || status === 422) {
    const refs = fields.filter(field => /(?:^|[.])(elements|image_urls|frontal_image_url|reference_image_urls)(?:[.]|$)/.test(field));
    if (refs.length || /(?:image|file) (?:load|download|fetch|decode|format|too|resolution|dimensions|url)|invalid (?:input |reference )?image|(?:download|fetch|decode|load|read|open) (?:the |input |an )?(?:image|file)|unsupported image|reference image/.test(info)) {
      const field = refs.length === 1 ? refs[0] : "";
      const index = field.match(/(?:^|[.])image_urls[.]([0-9]+)(?:[.]|$)/)?.[1];
      const source = index === "0" && guides.environment ? "la foto del ambiente"
        : index === "1" && model === "kling" && guides.pose ? "la foto de la pose"
        : index !== undefined || /elements|frontal_image_url|reference_image_urls/.test(field)
          ? "las fotos de la identidad" : "las imágenes de referencia";
      return report("reference", `fal.ai no pudo usar ${source}. Comprueba el formato y el tamaño de los archivos o vuelve a subirlos.`, 422);
    }
    for (const [key, label] of Object.entries(settings)) {
      if (fields.some(path => path.split(".").includes(key)) ||
          diagnostics.some(msg => msg.includes(key.replace(/_/g, " ")) && /invalid|unsupported|too long|must be|required|not allowed/.test(msg)))
        return report("parameter", `fal.ai rechazó ${label}. Revisa ese ajuste antes de volver a generar.`, 422);
    }
    if (fields.some(path => path !== "body") || /invalid (parameter|argument)|field required/.test(info))
      return report("parameter", "fal.ai indicó un error de validación en los datos enviados. Revisa los ajustes de la escena.", 422);
    return report("unknown", "fal.ai rechazó la solicitud sin indicar una causa reconocible. Consulta el detalle en fal.ai antes de repetirla.", 422);
  }
  if (/not authorized|permission denied|requires? authorization|access denied|forbidden/.test(info))
    return report("permission", "fal.ai no autorizó el modelo o uno de sus ajustes. Revisa los permisos de la cuenta.", 403);
  return report("provider", "No se pudo completar la solicitud. Consulta el historial de fal.ai antes de repetirla.");
}
