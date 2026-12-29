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
