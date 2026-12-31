import { createClient } from "@supabase/supabase-js";
import { generateLibraryPreview } from "../generateLibraryPreview";
export const runtime = "nodejs";
export const maxDuration = 180;

const fail = (error: string, status = 400) => Response.json({error}, {status});

export async function POST(request: Request) {
  if (request.headers.get("accept") !== "application/x-ndjson") return generate(request);
  // A blank line keeps long requests active while the provider renders.
  // The last line is the only JSON value. Never resubmit a paid request.
  const encoder = new TextEncoder();
  const pulse = encoder.encode("\n");
  let timer: ReturnType<typeof setInterval> | undefined;
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(pulse);
      timer = setInterval(() => controller.enqueue(pulse), 8000);
      void generate(request).then(async result => {
        const data = await result.json();
        if (!cancelled) controller.enqueue(encoder.encode(JSON.stringify({...data, status: result.status}) + "\n"));
      }).catch(() => {
        if (!cancelled) controller.enqueue(encoder.encode('{"error":"Se interrumpió la vista previa.","status":502}\n'));
      }).finally(() => {
        clearInterval(timer);
        if (!cancelled) controller.close();
      });
    },
    cancel() { cancelled = true; clearInterval(timer); },
  });
  return new Response(stream, {headers:{"Content-Type":"application/x-ndjson","Cache-Control":"private, no-store, no-transform"}});
}

async function generate(request: Request) {
  try {
    const auth = request.headers.get("authorization");
    if (!auth?.startsWith("Bearer ")) return fail("Inicia sesión para generar la vista previa.", 401);
    const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {auth:{persistSession:false,autoRefreshToken:false}});
    const {data:{user},error} = await client.auth.getUser(auth.slice(7));
    if (!user || error) return fail("Vuelve a iniciar sesión.", 401);
    const body = await request.json().catch(() => null);
    return generateLibraryPreview(body, {auth, userId:user.id});
  } catch {
    return fail("No se pudo verificar el acceso al estudio.",502);
  }
}
