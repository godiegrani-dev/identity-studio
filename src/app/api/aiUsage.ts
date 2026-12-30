import "server-only";
import {classifyError} from "@/lib/providerDiagnostics";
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

export type Event = {
  outcome?: "ok" | "failed" | "uncertain";
  free?: boolean;
  model: string;
  operation: "scene" | "sheet" | "analysis" | "preview" | "preview_edit" | "preview_text";
  category?: string;
  providerStatus?: number;
  elapsedMs?: number;
  costTicks?: number;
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
  const textOnly=["analysis","preview_text"].includes(event.operation);
  const outcome=event.outcome ?? (event.images || textOnly ? "ok" : "failed");
  const category=event.model.startsWith("gpt-image-") && outcome==="failed" && event.providerStatus===200
    ? (event.images ? "decode" : "response") : event.category;
  const row = {
    provider: event.model.startsWith("fal-ai/") ? "fal" : event.model.startsWith("grok-imagine-") ? "xai" : "openai",
    model: event.model, operation: event.operation, category,
    quality: event.quality, people: event.people ?? 0, reference_count: event.references,
    images: event.images, group_id: event.groupId,
    request_id: event.requestId || result?._request_id || result?.id || crypto.randomUUID(),
    environment: process.env.VERCEL_ENV || process.env.NEXT_PUBLIC_VERCEL_ENV || "development",
    input_tokens: usage?.input_tokens, output_tokens: usage?.output_tokens,
    image_input_tokens: usage?.input_tokens_details?.image_tokens,
    image_output_tokens: usage?.output_tokens_details?.image_tokens,
    cached_tokens: usage?.input_tokens_details?.cached_tokens,
    outcome,
    provider_status:event.providerStatus, elapsed_ms:event.elapsedMs, cost_ticks:event.costTicks,
    estimated_usd: event.costTicks!==undefined ? event.costTicks/1e10 : event.free ? 0 : estimateUSD(event.model, usage, event.images, event.quality, event.references),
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

// Start only at the provider boundary. Local validation and access probes are free.
export async function providerCall<T>(actor: Actor, event: Omit<Event,"images">, run: () => PromiseLike<T>) {
  const started=performance.now();
  const elapsed=()=>Math.round(performance.now()-started);
  try {
    const pending=run() as PromiseLike<T> & {withResponse?:()=>Promise<{data:T;response:Response}>};
    if(typeof pending.withResponse==="function") {
      const {data,response}=await pending.withResponse();
      event.providerStatus=response.status;
      event.elapsedMs=elapsed();
      return data;
    }
    const value=await pending;
    if(value instanceof Response) event.providerStatus=value.status;
    event.elapsedMs=elapsed();
    return value;
  } catch (error) {
    const e = error as {status?:number; requestID?:string} | null;
    const status = e?.status;
    await recordUsage(actor, {...event, images:0, requestId:e?.requestID,
      category:classifyError(e),providerStatus:status,elapsedMs:elapsed(),
      outcome: !status || status === 408 || status === 504 ? "uncertain" : "failed",
      free: event.model.startsWith("fal-ai/") && !!status && status >= 500});
    throw error;
  }
}
