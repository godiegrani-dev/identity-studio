export type OpenAIQuality = "low" | "medium" | "high";

export function resolveQuality(
  preview: boolean, requested: unknown, kind: "sheet" | "scene",
  premiumUntil: unknown, now = Date.now()
): OpenAIQuality {
  if (preview) {
    if (requested === "low" || requested === "medium" || requested === "high") return requested;
    return kind === "sheet" ? "low" : "medium";
  }

  // Only the trusted billing backend sets app_metadata.premium_until (ISO 8601).
  return typeof premiumUntil === "string" && Date.parse(premiumUntil) > now ? "high" : "medium";
}

// A preview can only reduce privileges. Never derive roles from the URL.
export function studioAccess(admin:boolean, premiumUntil:unknown, search:string, now=Date.now()) {
  const testing=admin && new URLSearchParams(search).get("vista")==="basica";
  return {
    testing,
    isAdmin:admin && !testing,
    canDownload:!testing && (admin || resolveQuality(false,undefined,"scene",premiumUntil,now)==="high"),
  };
}

export function studioPath(path:"/"|"/login", search:string) {
  return path+(new URLSearchParams(search).get("vista")==="basica"?"?vista=basica":"");
}
