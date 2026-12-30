import { createClient } from "@supabase/supabase-js";
import { isFalModel, isGrok } from "@/lib/imageModels";
import { buildText } from "../generationText";

export async function POST(request: Request) {
  const auth = request.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return new Response(null, {status: 401});
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: auth } },
    });
  const { data: { user } } = await client.auth.getUser(auth.slice(7));
  if (!user) return new Response(null, {status: 401});
  const { engine, path, identityId, spec } = await request.json().catch(() => null) ?? {};
  const prefix = user.id + "/generations/" + engine + "_";
  if ((engine !== "openai" && !isFalModel(engine) && !isGrok(engine)) || typeof path !== "string" ||
      !path.startsWith(prefix) || !/^[a-f0-9-]{36}\.(jpg|webp|png)$/i.test(path.slice(prefix.length)) ||
      typeof identityId !== "string" || !/^[a-f0-9-]{36}$/i.test(identityId) || spec?.kind !== "scene")
    return new Response(null, {status: 400});

  if (isGrok(engine) && (await client.rpc("studio_is_admin")).data !== true)
    return new Response(null,{status:403});
  const prompt = buildText(spec, isGrok(engine) ? "openai" : engine);
  if (!prompt) return new Response(null, {status: 400});
  const ids = spec.pair ? [identityId, spec.pair.secondId] : [identityId];
  if (spec.pair) {
    if (spec.pair.firstId !== identityId) return new Response(null, {status: 400});
    const {data: owned, error} = await client.from("identities").select("id")
      .eq("owner_id", user.id).in("id", ids);
    if (error || owned?.length !== 2) return new Response(null, {status: 403});
  }
  // One atomic insert, one shared object. Return only the primary gallery entry.
  const { data, error } = await client.from("generations").insert(ids.map(id => ({
    owner_id: user.id, identity_id: id, image_path: path, prompt,
  }))).select("id, identity_id, created_at");
  const first = data?.find(row => row.identity_id === identityId);
  if (error || !first) return new Response(null, {status: 502});
  return Response.json({id: first.id, created_at: first.created_at});
}
