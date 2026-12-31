import {createClient} from "@supabase/supabase-js";
import sharp from "sharp";
import {isGrok} from "@/lib/imageModels";
import {portraitOrder} from "@/lib/pairScene";
import {buildText} from "../generationText";
import {diagnose,outcomeFor,reportedTicks,type Reason} from "@/lib/grokDiagnostics";
import {recordUsage} from "../aiUsage";

export const maxDuration = 180;
const fail = (error:string,status:number)=>Response.json({error},{status});
const id = (s:unknown)=>typeof s==="string" && /^[a-f0-9-]{36}$/i.test(s);
async function access(request:Request) {
  const auth=request.headers.get("authorization");
  if (!auth?.startsWith("Bearer ") || !auth.slice(7).trim()) return fail("Inicia sesión.",401);
  const client=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{
    global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false},
  });
  const {data:{user},error}=await client.auth.getUser(auth.slice(7));
  if (error || !user) return fail("Vuelve a iniciar sesión.",401);
  const admin=await client.rpc("studio_is_admin");
  if (admin.error) return fail("No se pudieron verificar los permisos. Vuelve a comprobar.",503);
  if (admin.data!==true) return fail("Prueba exclusiva de administración.",403);
  return {client,actor:{auth,userId:user.id},key:process.env.XAI_API_KEY?.trim()};
}

export async function GET(request:Request) {
  const ctx=await access(request);
  if (ctx instanceof Response) return ctx;
  return Response.json({configured:!!ctx.key},{headers:{"Cache-Control":"private, no-store",Vary:"Authorization"}});
}

export async function POST(request:Request) {
  const ctx=await access(request);
  if (ctx instanceof Response) return ctx;
  const {actor,key,client}=ctx;
  const body=await request.json().catch(()=>null);
  const deployment=process.env.VERCEL_ENV==="preview" ? "Preview" :
    process.env.VERCEL_ENV==="production" ? "Production" : "local";
  // Same authenticated route as generation. Stop before storage, billing and xAI.
  if (body?.action==="check-grok") return Response.json({configured:!!key,deployment},
    {headers:{"Cache-Control":"private, no-store",Vary:"Authorization"}});
  if (!key) return fail("Este despliegue ("+deployment+") no detecta XAI_API_KEY. Revisa el entorno y vuelve a desplegar.",503);
  const {spec,model,identityId,paths,secondPaths}=body ?? {};
  if (!isGrok(model) || spec?.kind!=="scene" || !id(identityId))
    return fail("Revisa el motor y la identidad.",400);
  const pair=spec.pair;
  const valid=(list:unknown,owner:string,max:number)=>Array.isArray(list) && list.length>=1 &&
    list.length<=max && list.every(p=>typeof p==="string" && p.startsWith(actor.userId+"/"+owner+"/") &&
      /^[a-zA-Z0-9._/-]+$/.test(p) && !p.split("/").some(part=>!part || part==="." || part===".."));
  if (!valid(paths,identityId,pair?2:4) || !Array.isArray(secondPaths) ||
      (pair ? pair.firstId!==identityId || !id(pair.secondId) || !valid(secondPaths,pair.secondId,2) ||
        pair.firstCount!==paths.length || pair.secondCount!==secondPaths.length : secondPaths.length!==0) ||
      (spec.hasLocation && !id(spec.environment?.id))) return fail("Revisa las referencias de la escena.",400);
  let prompt:string;
  try { prompt=buildText(spec,model); } catch { prompt=""; }
  if (!prompt || prompt.length>12000) return fail("Revisa la descripción de la escena.",400);
  const people:string[]=[...paths,...secondPaths];
  const ordered=pair?portraitOrder(paths.length,secondPaths.length).order.map(i=>people[i]):people;
  if (spec.hasLocation) ordered.push(actor.userId+"/library/environments/"+spec.environment.id+".jpg");
  const images:{type:string;url:string}[]=[];
  try {
    const bucket=client.storage.from("identity-references");
    for (const path of ordered) {
      const {data,error}=await bucket.download(path);
      if (error || !data || data.size>10*1024*1024) throw new Error();
      // Send image bytes only, without private URLs or EXIF.
      const bytes=await sharp(Buffer.from(await data.arrayBuffer()),{limitInputPixels:50000000})
        .rotate().resize(2048,2048,{fit:"inside",withoutEnlargement:true}).jpeg({quality:95}).toBuffer();
      images.push({type:"image_url",url:"data:image/jpeg;base64,"+bytes.toString("base64")});
    }
  } catch { return fail("No se pudieron preparar las referencias. Revisa tus fotos.",400); }
  const v2=model==="grok2";
  const event={model:v2?"grok-imagine-image-2.0":"grok-imagine-image",quality:v2?"1K medium":"1K",
    operation:"scene",people:pair?2:1,references:images.length} as const;
  const started=performance.now();
  let response:Response|undefined;
  let data;
  const signal=AbortSignal.timeout(125000);
  const elapsed=()=>Math.round(performance.now()-started);
  try {
    response=await fetch("https://api.grok.com/v1/images/edits",{
      method:"POST",cache:"no-store",redirect:"error",signal,
      headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
      body:JSON.stringify({model:event.model,prompt,aspect_ratio:"2:3",resolution:"1k",response_format:"b64_json",
        ...(v2?{quality:"medium"}:{}),...(images.length===1?{image:images[0]}:{images})}),
    });
    data=await response.json();
  } catch (error) {
    const category=signal.aborted?"timeout":response && error instanceof SyntaxError?
      diagnose(response.status,null):"network";
    await recordUsage(actor,{...event,images:0,category,elapsedMs:elapsed(),
      providerStatus:response?.status,requestId:response?.headers.get("x-request-id"),outcome:outcomeFor(category)});
    return fail("No se confirmó la imagen. Revisa el diagnóstico de Grok antes de repetir.",502);
  }
  const elapsedMs=elapsed();
  let category:Reason=diagnose(response.status,data);
  let jpeg:Buffer|undefined;
  if(category==="ok") {
    try {
      jpeg=await sharp(Buffer.from(data.data[0].b64_json,"base64")).jpeg({quality:94}).toBuffer();
    } catch { category="decode"; }
  }
  await recordUsage(actor,{...event,category,elapsedMs,providerStatus:response.status,
    requestId:response.headers.get("x-request-id"),costTicks:reportedTicks(data?.usage?.cost_in_usd_ticks),
    images:jpeg?1:0,outcome:outcomeFor(category)});
  if(jpeg) return Response.json({image:"data:image/jpeg;base64,"+jpeg.toString("base64")},{headers:{"Cache-Control":"no-store"}});
  if(category==="content") return fail("Grok rechazó el contenido. Revisa las referencias y la escena.",422);
  if(category==="auth" || category==="access") return fail("Verifica la clave y los permisos del modelo en xAI.",503);
  if(category==="billing") return fail("Revisa el saldo y el límite de gasto de xAI.",402);
  if(category==="rate") return fail("Grok alcanzó un límite de uso. Espera antes de reintentar.",429);
  if(category==="input" || category==="size") return fail("Grok no aceptó la solicitud. Revisa los parámetros y las referencias.",400);
  return fail("No se obtuvo una imagen utilizable. Revisa el diagnóstico de Grok antes de repetir.",502);
}
