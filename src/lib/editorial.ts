type Outfit = { name: string; description?: string | null };

export function editorialDirection(...outfits: (Outfit | undefined)[]) {
  const text = outfits.map(o => [o?.name, o?.description].join(" ")).join(" ")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const swim = /\b(?:biquinis?|bikinis?|tankinis?|trikinis?|monokinis?|banador(?:es)?|(?:trajes?|ropa|conjuntos?|moda) de (?:bano|playa)|mallas? de natacion|swimwear|swimsuits?|bathing suits?)\b/.test(text);
  const lingerie = /\b(?:lenceria|lingerie|ropa (?:interior|intima)|sosten(?:es)?|sujetador(?:es)?|brasier(?:es)?|brassieres?|bralettes?|panties|bragas?|ligueros?|bodies? de encaje|body de encaje|underwear)\b/.test(text);
  if (!swim && !lingerie) return "";
  const genre = swim && lingerie ? "Fashion" : swim ? "Swimwear" : "Lingerie";
  return genre + " catalog for adults only. Show garment cut, fabric and seams. Eye-level view, relaxed balanced posture, secure coverage with opaque lining where needed.";
}

export function openAIProblem(code: unknown, status: number | undefined, analyzing = false) {
  if (["content_policy_violation", "moderation_blocked", "content_filter", "safety_violation"].includes(String(code)))
    return { status: 422, error: analyzing
      ? "El filtro de contenido rechazó la referencia. Prueba otra foto o describe lo que quieres guardar."
      : "El filtro de contenido rechazó la escena. Prueba una pose de pie con los brazos relajados o un vestuario con mayor cobertura." };
  if (code === "insufficient_quota" || code === "billing_hard_limit_reached")
    return { status: 402, error: "OpenAI indicó que se alcanzó un límite de uso o facturación." };
  if (status === 429)
    return { status: 429, error: "Hay demasiadas solicitudes. Espera un momento antes de volver a intentarlo." };
  if (status && status >= 500)
    return { status: 503, error: "OpenAI tiene un problema temporal. Inténtalo más tarde." };
  return { status: 502, error: analyzing ? "No se pudo analizar la referencia. Revisa el archivo."
    : "No se pudo generar la imagen. Revisa la escena y las referencias." };
}
