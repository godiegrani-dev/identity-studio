export const reasons = {
  ok:"Imagen generada", content:"Filtro de contenido", billing:"Saldo o límite de gasto",
  auth:"Clave no válida", access:"Permiso denegado", rate:"Límite de solicitudes",
  input:"Solicitud no válida", size:"Archivo demasiado grande", model:"Recurso o modelo no encontrado",
  timeout:"Tiempo agotado", network:"Conexión interrumpida", provider:"Error del proveedor",
  response:"Respuesta sin imagen utilizable", decode:"No se pudo convertir la imagen", other:"Error sin clasificar",
} as const;
export type Reason=keyof typeof reasons;
export function reportedTicks(value:unknown) {
  if(typeof value==="string" && /^\d+$/.test(value)) value=Number(value);
  return typeof value==="number" && Number.isSafeInteger(value) && value>=0 && value<=1e12 ? value : undefined;
}

// Match only provider indications. Never persist raw messages or returned prompts.
export function diagnose(status:number,data:unknown):Reason {
  const payload=data as {data?:{respect_moderation?:boolean;b64_json?:string}[];
    code?:string;message?:string;error?:string|{code?:string;message?:string;type?:string}}|null;
  const result=payload?.data?.[0];
  const error=payload?.error;
  const message=[payload?.code,payload?.message,typeof error==="string"?error:
    [error?.code,error?.type,error?.message].join(" ")].join(" ").toLowerCase().replace(/[_-]/g," ");
  if(result?.respect_moderation===false) return "content";
  if(status>=200 && status<300 && typeof result?.b64_json==="string" && result.b64_json.length) return "ok";
  if(status===401) return "auth";
  if(status===402 || /insufficient (funds|credits|balance)|out of credits|no (remaining )?credits|spending (limit|cap)|billing limit|credit balance/.test(message)) return "billing";
  if(status===408 || status===504) return "timeout";
  if(status>=500) return "provider";
  if(/content (policy|moderation|filter|blocked)|moderation (failed|blocked|rejection)|moderated|safety (filter|policy)|unsafe content|nsfw/.test(message)) return "content";
  if(status===429 || /rate limit|too many requests|slow down/.test(message)) return "rate";
  if(status===403) return "access";
  if(status===404) return "model";
  if(status===413) return "size";
  if([400,415,422].includes(status)) return "input";
  return status<300?"response":"other";
}
export function outcomeFor(reason:Reason) {
  if(reason==="ok") return "ok";
  return ["network","timeout","provider","response"].includes(reason)?"uncertain":"failed";
}
