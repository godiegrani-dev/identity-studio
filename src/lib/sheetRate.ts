type ApiFailure = {code?:string|null; type?:string; headers?:Headers; message?:string};

export function sheetLimit(error:ApiFailure, now=Date.now()) {
  const code = error.code || error.type;
  if (code === "credit_balance_exhausted")
    return {category:"billing",error:"OpenAI indicó que se agotó el saldo de la API. Revisa la facturación antes de continuar."};
  if (code === "billing_not_active" || code === "billing_hard_limit_reached" ||
      code === "insufficient_quota" || code?.endsWith("_spend_limit_exceeded") || error.type === "insufficient_quota")
    return {category:"billing",error:"OpenAI indicó un límite de gasto o de cuota. Revisa el saldo y los límites del proyecto antes de continuar."};
  if (code !== "rate_limit_exceeded" && code !== "slow_down")
    return {category:"unknown",error:"OpenAI rechazó la solicitud (429) sin precisar el límite. Revisa el consumo y los límites antes de continuar."};
  if (/request too large|exceeds the (?:full |maximum )?limit/i.test(error.message ?? ""))
    return {category:"size",error:"La toma excede el límite de una solicitud. Selecciona menos fotos en Revisar referencias."};
  const ms = error.headers?.get("retry-after-ms")?.trim();
  const after = error.headers?.get("retry-after")?.trim();
  const numeric = /^\d+(?:\.\d+)?$/;
  let wait = ms && numeric.test(ms) ? Number(ms) : 0;
  if (!(wait>0) && after)
    wait = numeric.test(after) ? Number(after)*1000 : /GMT$/i.test(after) ? Date.parse(after)-now : 0;
  const suggested = !Number.isFinite(wait) || wait<=0;
  const seconds = suggested ? 60 : Math.ceil(wait/1000);
  if(seconds>604800) return {category:"long_wait",error:"OpenAI indicó una espera prolongada. Revisa los límites antes de continuar."};
  return {category:"rate",seconds,suggested,
    error:"OpenAI limitó temporalmente las solicitudes. Espera "+seconds+" s antes de continuar."};
}

export class SheetWait extends Error {
  readonly delay: number;
  readonly suggested: boolean;
  constructor(seconds:number,suggested:boolean) {
    super("OpenAI limitó temporalmente las solicitudes. Espera "+seconds+" s antes de continuar.");
    this.delay = seconds*1000;
    this.suggested = suggested;
  }
}

export function remainingSeconds(until:number, now=Date.now()) {
  return Math.max(0, Math.ceil((until-now)/1000));
}
