"use client";

import { useEffect, useRef, useState } from "react";
import BodyPicker from "./BodyPicker";
import {readBody} from "@/lib/bodySettings";
import { supabase } from "@/lib/supabase";
import { SheetWait,remainingSeconds } from "@/lib/sheetRate";
import { SheetBlocked, canContinue, selectedRefs } from "@/lib/sheetRecovery";
import { imageModels } from "@/lib/imageModels";
import { extractDna, renderView, sheetViews, type Identity, type Profile } from "./sheet";
import "./sheet.css";

type Props = {
  identity: Identity;
  userId: string;
  autoStart: boolean;
  saved: (identity: Identity) => void;
  busyChanged: (busy: boolean) => void;
};

export default function SheetReview({ identity, userId, autoStart, saved, busyChanged }: Props) {
  const profile = identity.profile_json;
  const batch = profile.sheetBatch!;
  const approved = profile.visualSheet ?? {};
  const paths = { ...approved, ...batch.drafts };
  const [body,setBody] = useState(()=>readBody(batch.body ?? profile.body));
  const hasBody = Object.keys(paths).some(id=>id.startsWith("body-"));
  const remaining = sheetViews.filter(v => !paths[v.id]);
  const count = Object.keys(approved).length;
  const originals = profile.images ?? [];
  const currentRefs = selectedRefs(originals,batch.references);
  const [choice,setChoice] = useState(currentRefs);
  const [cooldown,setCooldown] = useState(batch.cooldown);
  const until = cooldown?.until ?? 0;
  const [seconds,setSeconds] = useState(()=>remainingSeconds(until));
  useEffect(()=>{
    setSeconds(remainingSeconds(until));
    if (!remainingSeconds(until)) return;
    const timer = window.setInterval(()=>{
      const left = remainingSeconds(until);
      setSeconds(left);
      if (!left) window.clearInterval(timer);
    },500);
    return ()=>window.clearInterval(timer);
  },[until]);
  const [blocked,setBlocked] = useState(batch.blockedStep);
  const [adjust,setAdjust] = useState(!!batch.blockedStep);
  const [file,setFile] = useState<File>();
  const [photos,setPhotos] = useState<Record<string,string>>({});
  const sourceKey = JSON.stringify(originals);
  const canRun = !!file || canContinue(currentRefs,choice,!!blocked);
  useEffect(()=>{
    if (!adjust || !supabase) return;
    let active = true;
    const bucket = supabase.storage.from("identity-references");
    const refs:string[] = JSON.parse(sourceKey);
    void Promise.all(refs.map(async path=>{
      const {data}=await bucket.createSignedUrl(path,3600);
      return [path,data?.signedUrl ?? ""];
    })).then(entries=>{if(active) setPhotos(Object.fromEntries(entries));})
      .catch(()=>{if(active) setError("No se pudieron cargar las referencias.");});
    return ()=>{active=false;};
  },[adjust,sourceKey]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState("");
  const [refresh, setRefresh] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const busy = useRef(false);
  const pause = useRef(false);
  const version = useRef(profile);
  const busyLabel = status !== "";
  const pathKey = JSON.stringify(sheetViews.map(v => paths[v.id] || ""));
  const view = sheetViews.find(v => v.id === open);

  useEffect(() => {
    if (remaining.length || !supabase) return;
    const bucket = supabase.storage.from("identity-references");
    let active = true;
    const paths: string[] = JSON.parse(pathKey);
    void Promise.all(paths.map(async path => {
      const {data} = await bucket.createSignedUrl(path, 3600);
      return [path, data?.signedUrl ?? ""] as const;
    })).then(entries => {
      if (active) setUrls(Object.fromEntries(entries));
    }).catch(() => { if (active) setError("No se pudieron cargar las miniaturas."); });
    return () => { active = false; };
  }, [pathKey, remaining.length, refresh]);

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  // Compare revisions so another tab cannot overwrite a newer approval.
  async function commit(next: Profile) {
    const revision = version.current.sheetBatch!.revision;
    const updated = next.sheetBatch
      ? { ...next, sheetBatch: { ...next.sheetBatch, revision: crypto.randomUUID() } }
      : next;
    const { data, error } = await supabase!.from("identities")
      .update({ profile_json: updated }).eq("id", identity.id)
      .eq("profile_json->sheetBatch->>revision", revision)
      .select("id").single();
    if (error || !data) throw new Error("No se pudo confirmar el guardado. Recarga la ficha antes de continuar.");
    version.current = updated;
    saved({ ...identity, profile_json: updated });
  }

  async function run(action?: { id: string; accept: boolean } | "manual") {
    if (busy.current || !supabase || !version.current.sheetBatch) return;
    if (!action && (!canRun || remainingSeconds(until)>0)) return;
    busy.current = true;
    pause.current = false;
    busyChanged(true);
    setError("");
    setStatus("Guardando…");
    const bucket = supabase.storage.from("identity-references");
    try {
      let current = version.current;
      const state = current.sheetBatch!;
      if (action === "manual") {
        if (!window.confirm("¿Salir del proceso automático? Se conservarán los originales y las tomas aprobadas. Se eliminarán las pendientes.")) return;
        await commit({ ...current, body:Object.keys(current.visualSheet ?? {}).some(id=>id.startsWith("body-"))
          ? state.body ?? current.body : current.body, sheetBatch: undefined });
        if (Object.keys(state.drafts).length) await bucket.remove(Object.values(state.drafts));
        return;
      }
      if (action) {
        const { id, accept } = action;
        const path = state.drafts[id];
        if (!path || state.rejected.includes(id)) return;
        const drafts = { ...state.drafts };
        const visualSheet = { ...current.visualSheet };
        const rejected = [...state.rejected];
        if (accept) {
          visualSheet[id] = path;
          delete drafts[id];
        } else rejected.push(id);
        const pending = Object.keys(drafts).filter(key => !rejected.includes(key));
        const done = !pending.length && !rejected.length;
        await commit({ ...current, visualSheet, body:done ? state.body ?? current.body : current.body,
          sheetBatch: done ? undefined : { ...state, drafts, rejected } });
        setOpen("");
        if (done || pending.length) return;
        current = version.current;
      }

      const round = current.sheetBatch!;
      const rejected = round.rejected;
      const missing = sheetViews.filter(v => !current.visualSheet?.[v.id] && !round.drafts[v.id]);
      if (!missing.length && Object.keys(round.drafts).some(id => !rejected.includes(id))) return;
      // Claim the round before making any paid calls, including after a reload.
      const drafts = { ...round.drafts };
      const obsolete = rejected.map(id => drafts[id]).filter(Boolean);
      for (const id of rejected) delete drafts[id];
      let refs = action ? selectedRefs(current.images ?? [],round.references) : choice;
      let images = current.images ?? [];
      if (!action && file) {
        if (images.length >= 12 || !["image/jpeg","image/png","image/webp"].includes(file.type) || !file.size || file.size>10*1024*1024)
          throw new Error("Usa una foto JPG, PNG o WebP de hasta 10 MB. Máximo 12 originales.");
        const path = userId+"/"+identity.id+"/"+crypto.randomUUID()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
        const {error} = await bucket.upload(path,file,{contentType:file.type,upsert:false});
        if (error) throw new Error("No se pudo guardar la foto nueva.");
        images = [...images,path];
        refs = [path];
      }
      await commit({ ...current, images, sheetBatch: { ...round, body, drafts, rejected: [],
        references:refs, blockedStep:undefined, cooldown:undefined } });
      setCooldown(undefined);
      setChoice(refs);
      setFile(undefined);
      setBlocked(undefined);
      setAdjust(false);
      if (obsolete.length) await bucket.remove(obsolete);
      if (!current.visualDna) {
        setStatus("Analizando los rasgos de las fotos…");
        const visualDna = await extractDna(autoStart && !round.references && !file && !adjust ? images : refs);
        await commit({ ...version.current, visualDna });
      }
      let nextStart = 0;
      for (const v of sheetViews) {
        current = version.current;
        if (pause.current) break;
        if (current.visualSheet?.[v.id] || current.sheetBatch!.drafts[v.id]) continue;
        // Slow down only batches that actually hit an OpenAI rate limit.
        if (round.paced && round.engine === "openai") {
          while (!pause.current && remainingSeconds(nextStart)>0) {
            setStatus("Pausa entre tomas · "+remainingSeconds(nextStart)+" s");
            await new Promise(resolve=>window.setTimeout(resolve,500));
          }
          if (pause.current) break;
          nextStart = Date.now()+31000;
        }
        setStatus("Generando " + v.label.replace(/^\d+\. /, "").toLowerCase() + "…");
        const image = await renderView({ ...identity, profile_json: {...current, images:refs} }, v, round.engine, round.quality);
        const blob = await (await fetch(image)).blob();
        if (blob.type !== "image/jpeg" || !blob.size || blob.size > 10*1024*1024)
          throw new Error("No se pudo guardar la toma en formato JPEG de hasta 10 MB.");
        const path = `${userId}/${identity.id}/visual-sheet/${v.id}-${crypto.randomUUID()}.jpg`;
        const {error} = await bucket.upload(path, blob, { contentType: blob.type, upsert: false });
        if (error) throw new Error("No se pudo subir la toma. Comprueba tu conexión y almacenamiento.");
        const b = current.sheetBatch!;
        await commit({ ...current, sheetBatch: { ...b, drafts: { ...b.drafts, [v.id]: path } } });
      }
    } catch (e) {
      if (e instanceof SheetWait && version.current.sheetBatch) {
        const latest = version.current;
        const wait = {until:Date.now()+e.delay,suggested:e.suggested};
        setCooldown(wait);
        try {
          await commit({...latest,sheetBatch:{...latest.sheetBatch!,cooldown:wait,paced:true}});
        } catch {setError("No se pudo guardar el tiempo de espera. Recarga la ficha antes de continuar.");}
        return;
      }
      if (e instanceof SheetBlocked && version.current.sheetBatch) {
        const step = e.step === "Toma de la ficha"
          ? sheetViews.find(v=>!version.current.visualSheet?.[v.id] && !version.current.sheetBatch?.drafts[v.id])?.label ?? e.step : e.step;
        setBlocked(step);
        setAdjust(true);
        const latest = version.current;
        try { await commit({...latest,sheetBatch:{...latest.sheetBatch!,blockedStep:step}}); }
        catch {setError("No se pudo guardar la pausa. Revisa las referencias al volver a entrar.");}
        return;
      }
      setError(e instanceof Error ? e.message : "No se pudo completar la operación.");
    } finally {
      busy.current = false;
      busyChanged(false);
      setStatus("");
    }
  }

  // Only start automatically on creation. Reopening a saved job never spends credits.
  const start = useRef(autoStart);
  useEffect(() => {
    if (start.current) { start.current = false; void run(); }
  }, []);

  useEffect(()=>{pause.current=false; return ()=>{pause.current=true;};},[]);
  const ready = !remaining.length;
  const rejectedCount = batch.rejected.length;
  const needsRetry = ready && count + rejectedCount === sheetViews.length;
  const decision = (id: string) => approved[id] ? "Aprobada" :
    batch.rejected.includes(id) ? "Descartada" : "Por revisar";
  const notice = error && <p className="studio-message" role="alert">{error}</p>;
  return <div className="sheet-review">
    <h3>Ficha visual · {imageModels[batch.engine]}</h3>
    <p role="status">{status || (ready ? `${count} aprobadas · ${rejectedCount} descartadas · ${8-count-rejectedCount} por revisar` : blocked || seconds ? "Ficha en pausa" : "Proceso pendiente")}</p>
    {!open && notice}
    {!ready || needsRetry ? <>
      <progress max={8} value={8-remaining.length-rejectedCount} />
      <p>{8-remaining.length-rejectedCount} de 8 tomas guardadas</p>
      {busyLabel ? <>
        <p>Mantén abierta la app. Puedes pausar después del paso actual.</p>
        <button type="button" onClick={() => { pause.current = true; setStatus("Pausando al terminar este paso…"); }}>Pausar</button>
      </> : <>
        {cooldown && <p className="studio-message">
          {seconds ? "OpenAI limitó temporalmente las solicitudes. "+(cooldown.suggested?"Espera sugerida":"Espera indicada")+" · "+seconds+" s."
            : "Terminó la espera. Pulsa Continuar cuando quieras."}
          {" "}Siguiente toma · {remaining[0]?.label}. Solo se generarán las pendientes.
        </p>}
        {!hasBody && <BodyPicker value={body} onChange={setBody} disabled={busyLabel} />}
        {blocked && <p role="alert" className="studio-message">El filtro de contenido detuvo «{blocked}». Cambia las referencias antes de continuar. Las tomas guardadas se conservan.</p>}
        <button type="button" className="text-button" aria-expanded={adjust}
          onClick={()=>setAdjust(!adjust)}>{adjust?"Ocultar referencias":"Revisar referencias"}</button>
        {adjust && <div className="sheet-refs">
          <p>Elige de 1 a 4 fotos claras de la misma persona con ropa de diario. La selección se usará en las tomas pendientes. Conservamos los originales.</p>
          <div className="sheet-grid">{originals.map((path,i)=>
            <button type="button" key={path} disabled={!!file || (!choice.includes(path) && choice.length>=4)}
              aria-pressed={!file && choice.includes(path)}
              onClick={()=>setChoice(choice.includes(path)?choice.filter(p=>p!==path):selectedRefs(originals,[...choice,path]))}>
              {photos[path] && <img src={photos[path]} alt="" />}
              <strong>{!file && choice.includes(path)?"✓ ":""}Foto {i+1}</strong>
            </button>)}</div>
          {originals.length<12 && <label>O añade una nueva como única referencia
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setFile(e.target.files?.[0])}/>
          </label>}
        </div>}
        {file && <button type="button" className="text-button" onClick={()=>{setFile(undefined);setAdjust(false);}}>Quitar foto nueva · {file.name}</button>}
        <p>{profile.visualDna?"Análisis guardado. No se repetirá.":"El análisis usará saldo."}</p>
        <button type="button" disabled={!canRun || seconds>0} onClick={() => run()}>Continuar · {remaining.length+rejectedCount} tomas con saldo</button>
      </>}
    </> : <>
      <p>Abre cada toma para revisarla. Al terminar, se regenerarán solo las descartadas con cargo a tu saldo.</p>
      <div className="sheet-grid">
        {sheetViews.map(v => <button key={v.id} type="button" disabled={busyLabel || !urls[paths[v.id]]}
          onClick={() => setOpen(v.id)}>
          {urls[paths[v.id]] && <img src={urls[paths[v.id]]} alt="" onError={() => setError("Actualiza las miniaturas para volver a ver las fotos.")} />}
          <strong>{v.label}</strong><span>{decision(v.id)}</span>
        </button>)}
      </div>
      {(!Object.values(paths).every(path => urls[path]) || error) &&
        <button type="button" disabled={busyLabel} onClick={() => {setError(""); setRefresh(n => n+1);}}>Actualizar miniaturas</button>}
    </>}
    {!busyLabel && <button type="button" className="text-button" onClick={() => run("manual")}>Salir del proceso automático</button>}
    <dialog ref={dialog} aria-labelledby="shot-title" onClose={() => setOpen("")}>
      {view && <>
        <h3 id="shot-title">{view.label}</h3>
        <img src={urls[paths[open]]} alt={view.label} />
        {notice}
        {decision(open) === "Por revisar" ? <div className="sheet-actions">
          <button type="button" disabled={busyLabel} onClick={() => run({id:open,accept:true})}>Aprobar</button>
          <button type="button" disabled={busyLabel} onClick={() => run({id:open,accept:false})}>Descartar</button>
        </div> : <p>{decision(open)}</p>}
        <button type="button" className="text-button" onClick={() => setOpen("")}>Cerrar</button>
      </>}
    </dialog>
  </div>;
}
