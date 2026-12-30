import "server-only";
import { createClient } from "@supabase/supabase-js";
import { estimateUSD, priceVersion, type Usage } from "@/lib/aiCost";

type Actor = { auth: string; userId: string };
export async function analysisActor(request: Request): Promise<Actor | null> {
  const auth = request.headers.get("authorization");
  if (!auth?.startsWith("Bearer ") || !auth.slice(7).trim()) return null;
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user }, error } = await client.auth.getUser(auth.slice(7));
  return !error && user ? { auth, userId: user.id } : null;
}

type Event = {
  model: string;
  operation: "scene" | "sheet" | "analysis" | "preview" | "preview_edit" | "preview_text";
  category?: string;
  quality?: string;
  people?: number;
  references: number;
  images: number;
  groupId?: string;
  requestId?: string | null;
};
type ProviderResult = { usage?: Usage | null; _request_id?: string | null; id?: string };

// Count provider results, never gallery writes. Only allowlisted metadata leaves this function.
export async function recordUsage(actor: Actor, event: Event, result?: ProviderResult) {
  const usage = result?.usage;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const row = {
    provider: event.model.startsWith("fal-ai/") ? "fal" : "openai",
    model: event.model, operation: event.operation, category: event.category,
    quality: event.quality, people: event.people ?? 0, reference_count: event.references,
    images: event.images, group_id: event.groupId,
    request_id: event.requestId || result?._request_id || result?.id || crypto.randomUUID(),
    environment: process.env.VERCEL_ENV || process.env.NEXT_PUBLIC_VERCEL_ENV || "development",
    input_tokens: usage?.input_tokens, output_tokens: usage?.output_tokens,
    image_input_tokens: usage?.input_tokens_details?.image_tokens,
    image_output_tokens: usage?.output_tokens_details?.image_tokens,
    cached_tokens: usage?.input_tokens_details?.cached_tokens,
    estimated_usd: estimateUSD(event.model, usage, event.images, event.quality),
    price_version: priceVersion,
  };
  try {
    const response = await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL + "/rest/v1/ai_usage_events", {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(2500),
      headers: { apikey: key || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        Authorization: key ? "Bearer " + key : actor.auth,
        "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(key ? {...row, owner_id: actor.userId, verified: true} : row),
    });
    if (!response.ok && response.status !== 409) console.warn("ai_usage_unsaved", response.status, row);
  } catch {
    console.warn("ai_usage_unsaved", row);
  }
}
