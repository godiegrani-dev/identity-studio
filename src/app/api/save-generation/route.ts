import { createClient } from "@supabase/supabase-js";
import { isFalModel } from "@/lib/imageModels";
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
  if ((engine !== "openai" && !isFalModel(engine)) || typeof path !== "string" ||
      !path.startsWith(prefix) || !/^[a-f0-9-]{36}\.(jpg|webp|png)$/i.test(path.slice(prefix.length)) ||
      typeof identityId !== "string" || !/^[a-f0-9-]{36}$/i.test(identityId) || spec?.kind !== "scene")
    return new Response(null, {status: 400});

  const prompt = buildText(spec, engine);
  if (!prompt) return new Response(null, {status: 400});
  const { data, error } = await client.from("generations").insert({
    owner_id: user.id, identity_id: identityId, image_path: path, prompt,
  }).select("id, created_at").single();
  if (error || !data) return new Response(null, {status: 502});
  return Response.json({id: data.id, created_at: data.created_at});
}
