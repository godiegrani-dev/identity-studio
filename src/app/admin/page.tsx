"use client";

import {useCallback,useEffect,useRef,useState} from "react";
import {supabase} from "@/lib/supabase";
import {sceneCosts,totals,type Report,type Provider} from "@/lib/costReport";
import "./costs.css";
import {reasons as sharedReasons} from "@/lib/grokDiagnostics";
import {additionalReasons} from "@/lib/providerDiagnostics";
const reasons={...sharedReasons,...additionalReasons};
type Reason=keyof typeof reasons;

const usd = (n:number) => n.toLocaleString("es-MX", {style:"currency", currency:"USD", maximumFractionDigits:4});
const providers = {openai:"OpenAI",fal:"fal.ai",xai:"Grok · xAI"};
const names: Record<string,string> = {
  "grok-imagine-image":"Grok Imagine","grok-imagine-image-2.0":"Grok Imagine 2.0",
  "fal-ai/kling-image/o1":"Kling", "fal-ai/nano-banana-2/edit":"Nano Banana 2",
  "fal-ai/bytedance/seedream/v5/lite/edit":"Seedream","gpt-image-2.5-sunburst":"OpenAI",
};
const quality:Record<string,string> = {"1K medium":"1K media",low:"Baja",medium:"Media",high:"Alta"};
const operations:Record<string,string> = {scene:"Escenas",sheet:"Láminas",analysis:"Análisis",
  preview:"Vistas previas",preview_text:"Edición de texto",preview_edit:"Edición de imagen"};
const low = 1;
const date = (day:string) => new Date(day+"T12:00:00").toLocaleDateString("es-MX",{day:"numeric",month:"short"});

export default function Costs() {
  const [report,setReport]=useState<Report|null>(null);
  const [month,setMonth]=useState(0);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState("");
  const version=useRef(0);
  const load=useCallback(async(month:number, source?:Provider, balance?:number)=>{
    const id=++version.current;
    setBusy(true);
    setError("");
    try {
      const session=await supabase?.auth.getSession();
      const token=session?.data.session?.access_token;
      if (!token) {location.replace("/login");return;}
      const response=await fetch("/api/admin-costs",{method:"POST",cache:"no-store",
        headers:{"Content-Type":"application/json", Authorization:"Bearer "+token},
        body:JSON.stringify({month,source,balance})});
      if (id!==version.current) return;
      if ([401,403].includes(response.status)) {setReport(null);location.replace("/");return;}
      if (!response.ok) throw Error();
      const data=await response.json();
      if (id===version.current) {setReport(data);setMonth(month);}
    } catch {
      if (id===version.current) setError("No se pudo confirmar la actualización. Vuelve a consultar los datos.");
    } finally {if (id===version.current) setBusy(false);}
  },[]);
  useEffect(()=>{
    void load(0);
    const listener=supabase?.auth.onAuthStateChange((event)=>{
      if (event==="SIGNED_OUT" || event==="SIGNED_IN") {
        version.current++; setReport(null);
        if(event==="SIGNED_OUT") location.replace("/login");
        else setTimeout(()=>void load(0),0);
      }
    });
    const restore=(event:PageTransitionEvent)=>{if(event.persisted){setReport(null);void load(0);}};
    window.addEventListener("pageshow",restore);
    return ()=>{version.current++;listener?.data.subscription.unsubscribe();window.removeEventListener("pageshow",restore);};
  },[load]);
  const rows=report?.rows??[];
  const total=totals(rows);
  const days=[...new Set(rows.map(r=>r.day))];
  const monthName=report && new Date(report.start+"T12:00:00").toLocaleDateString("es-MX",{month:"long",year:"numeric"});
  return <main className="costs">
    <header><a href="/#inicio">← Inicio</a><span>IDENTITY STUDIO</span>
      <button disabled={busy} onClick={()=>load(month)}>{busy?"Consultando…":"Actualizar"}</button></header>
    {error && <p role="alert">{error}</p>}
    {report && <>
      <div className="cost-title"><h1>Panel de costos</h1><div>
        <button aria-label="Mes anterior" disabled={busy||month===24} onClick={()=>load(month+1)}>‹</button>
        <strong>{monthName}</strong>
        <button aria-label="Mes siguiente" disabled={busy||!month} onClick={()=>load(month-1)}>›</button>
      </div></div>
      <p>USD · Hora de Ciudad de México · Todos los entornos</p>
      <section className="cost-stats">
        <div>Gasto estimado<strong>{usd(total.cost)}</strong></div>
        <div>Imágenes generadas<strong>{total.images}</strong></div>
        <div>Fallidas<strong>{total.failed}</strong></div>
        <div>Sin confirmar<strong>{total.uncertain}</strong></div>
      </section>
      {!!total.pending && <p role="alert">Hay {total.pending} operaciones sin costo confirmado. El total solo incluye los importes conocidos.</p>}
      <h2>Saldos actuales</h2>
      <section className="cost-grid">
      {(["openai","fal","xai"] as const).map(p=>{
        const fund=report.funds[p];
        const scenes=sceneCosts(rows,p,fund?.pending ? undefined : fund?.balance);
        const sum=totals(rows.filter(r=>r.provider===p));
        return <article key={p}>
          <div className="cost-line"><h3>{providers[p]}</h3>
            <a target="_blank" rel="noreferrer" href={p==="xai"?"https://console.x.ai":p==="fal"?"https://fal.ai/dashboard/billing":"https://platform.openai.com/settings/organization/billing/overview"}>Ver cuenta ↗</a>
          </div>
          <strong className="cost-amount">{fund ? usd(fund.balance) : "Sin saldo registrado"}</strong>
          {fund && fund.balance<=low && <p role="alert">Saldo bajo · Queda $1 USD o menos</p>}
          <p>{fund ? (fund.live?"Consultado en fal.ai":"Estimado desde tu registro del")+" "+
            new Date(fund.at).toLocaleString("es-MX",{timeZone:"America/Mexico_City",dateStyle:"short",timeStyle:"short"})
            :p==="fal"?"Sin lectura automática. Puedes registrar el saldo de tu cuenta.":"Registra el saldo de la API para ver la proyección."}</p>
          {!!fund?.pending && <p role="alert">Hay costos pendientes desde el último saldo. Proyección en pausa.</p>}
          {!fund?.live && <details key={fund?.at??"empty"}><summary>{fund?"Corregir saldo":"Registrar saldo"}</summary>
            <form onSubmit={e=>{e.preventDefault();void load(month,p,Number(new FormData(e.currentTarget).get("amount")));}}>
              <label>Saldo actual en USD<input name="amount" required type="number" min="0" max="1000000" step="0.0001" inputMode="decimal"/></label>
              <button disabled={busy}>Guardar</button>
            </form>
            <p>Se descontará el consumo estimado que registre el estudio a partir de ahora. Actualiza el saldo tras cada recarga.</p>
          </details>}
          <div className="cost-line cost-rule"><span>Gasto del mes</span><b>{usd(sum.cost)}</b></div>
          {scenes.map(s=><div key={s.model+s.quality+s.people} className="cost-rule">
            <div className="cost-line"><b>{names[s.model]??s.model} · {quality[s.quality??""]??s.quality}</b>
            <span>{s.mean!==null?usd(s.mean)+" / foto":s.images?"Costo pendiente":"Sin fotos"}</span></div>
            <p>{s.people===2?"Dos personas":"Una persona"} · {s.images} de {s.calls} intentos con foto{ s.remaining!==null && <> · <b>≈ {s.remaining} más</b></>}</p>
            <p>{usd(s.cost)} conocidos · {s.failed} fallos · {s.uncertain} sin confirmar · {s.pending} costos pendientes</p>
          </div>)}
        </article>;
      })}
      </section>
      <p>El costo por foto de escena divide el gasto de todos los intentos, incluidos los fallidos, entre las fotos generadas. Se calcula cuando se conocen todos los costos del grupo.</p>
      {(["openai","fal","xai"] as const).map(provider=>{
        const attempts=report.attempts?.[provider];
        return <article key={provider}>
        <details>
          <summary>Diagnóstico de {providers[provider]} · {attempts?.length ?? "—"} intentos recientes</summary>
          {!attempts ? <p role="alert">No se pudo consultar el diagnóstico.</p> :
          !attempts.length ? <p>No hay intentos en el mes seleccionado.</p> : <>
            <p>Últimos 50 intentos de tu cuenta en el mes seleccionado · Hora de CDMX. Un cargo pendiente puede ser cero o tener costo. Confírmalo con el proveedor.</p>
            {attempts.map(row=>{
              const reason=row.outcome==="ok" ? reasons.ok : row.category && Object.hasOwn(reasons,row.category) ? reasons[row.category as Reason] :
                row.outcome==="failed" ? "Fallo sin causa registrada" : "Resultado desconocido";
              const charge=provider==="xai" && row.ticks!=null ? usd(row.ticks/1e10)+" reportado por xAI" :
                row.cost!=null ? usd(row.cost)+" estimado" : "Cargo pendiente";
              return <div key={row.id} className="cost-rule">
                <div className="cost-line">
                  <b>{operations[row.operation]} · {names[row.model]??row.model}{row.quality && " · "+(quality[row.quality]??row.quality)}</b>
                  <time dateTime={row.at}>{new Date(row.at).toLocaleString("es-MX",{timeZone:"America/Mexico_City",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false})}</time>
                </div>
                <div className="cost-line"><strong>{reason}</strong><span>{charge}</span></div>
                <p>{row.status!=null ? "HTTP "+row.status : row.ms==null ? "Sin código registrado" : "Sin respuesta HTTP"} · {row.ms==null?"Sin tiempo registrado":(row.ms/1000).toFixed(2)+" s"} · {row.refs} ref.{row.operation==="scene" && (row.people===2?" · Dos personas":" · Una persona")}</p>
              </div>;
            })}
          </>}
        </details>
      </article>;})}
      <p>Cada proyección supone que usas todo el saldo en esa modalidad, al costo promedio del mes elegido. Los saldos manuales no reflejan gastos externos.</p>
      <div className="cost-grid">
        <article><h2>Consumo diario</h2>
          {!days.length && <p>Sin actividad registrada este mes.</p>}
          {days.map(day=>{
            const t=totals(rows.filter(r=>r.day===day));
            return <div className="cost-line cost-rule" key={day}><span>{day===report.today?"Hoy":date(day)}</span>
              <span>{t.images} fotos</span><b>{usd(t.cost)}</b></div>;
          })}
        </article>
        <article><h2>Por actividad</h2>
          {Object.entries(operations).map(([op,label])=>{
            const t=totals(rows.filter(r=>r.operation===op));
            return <div className="cost-line cost-rule" key={op}><span>{label} · {t.calls}</span><b>{usd(t.cost)}</b></div>;
          })}
        </article>
      </div>
      <p>Los conteos de imágenes incluyen escenas, tomas de lámina y vistas previas. Miden resultados del servidor. El registro de fallos comenzó con este panel.</p>
      <p>Estimaciones para uso interno. {total.unverified>0 && <>{total.unverified} de {total.calls} registros proceden de sesiones sin verificación adicional del servidor. </>}Confirma los cargos en cada proveedor.</p>
    </>}
  </main>;
}
