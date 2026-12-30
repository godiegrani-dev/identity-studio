export const additionalReasons = {
  funds:"Saldo insuficiente", limit:"Límite de gasto", locked:"Cuenta bloqueada",
  likeness:"Restricción de figura pública", reference:"Referencia no válida",
  parameter:"Parámetro no válido", permission:"Permisos insuficientes",
  unknown:"Causa no especificada", quota:"Cuota o facturación",
  refusal:"Solicitud rechazada", failed:"Fallo sin causa registrada",
} as const;

// Keep only normalized categories, never messages, provider payloads or input URLs.
export function classifyError(e?:{status?:number;code?:string|null;type?:string;name?:string}|null) {
  const status=e?.status;
  const code=String(e?.code || e?.type || "");
  if (["content_policy_violation","moderation_blocked","content_filter","safety_violation"].includes(code)) return "content";
  if (code==="credit_balance_exhausted") return "funds";
  if (code==="billing_hard_limit_reached" || code.endsWith("_spend_limit_exceeded")) return "limit";
  if (code==="insufficient_quota" || e?.type==="insufficient_quota") return "quota";
  if (code==="billing_not_active" || status===402) return "billing";
  if (status===408 || status===504 || ["TimeoutError","APIConnectionTimeoutError"].includes(e?.name??"")) return "timeout";
  if (status===401) return "auth";
  if (status===403) return "access";
  if (status===404) return "model";
  if (status===429) return "rate";
  if (status===413 || code==="image_too_large") return "size";
  if (["invalid_image","invalid_image_format","invalid_image_url","image_parse_error"].includes(code)) return "reference";
  if (status===400 || status===422) return "input";
  if (!status) return "network";
  return status>=500?"provider":"other";
}
