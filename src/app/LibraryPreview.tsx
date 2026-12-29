"use client";
import { useEffect, useRef, useState } from "react";
import { openAIHeaders } from "./ImageEngine";
import { readPreview, type Draft, type PreviewKind, type PreviewText } from "@/lib/libraryPreview";
import "./preview.css";

const examples = {
  wardrobes: "Cambia el calzado por tenis rojos",
  poses: "Levanta el brazo derecho y mira al frente",
  environments: "Quita el sofá y agrega un piano de cola",
};

export default function LibraryPreview({kind, initial, close, approve}: {
  kind: PreviewKind;
  initial: PreviewText;
  close: () => void;
  approve: (draft: Draft, file: File) => Promise<boolean>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const started = useRef(false);
  const lock = useRef(false);
  const [draft,setDraft] = useState<Draft | null>(null);
  const [change,setChange] = useState("");
  const [busy,setBusy] = useState("");
  const [error,setError] = useState("");
  const [partial,setPartial] = useState(false);

  async function run(action: "preview" | "save") {
    if (lock.current) return;
    lock.current = true;
    setError("");
    setBusy(action === "save" ? "Guardando…" : draft ? "Aplicando cambios…" : "Generando vista previa…");
    try {
      if (action === "save" && draft) {
        const blob = await (await fetch(draft.image)).blob();
        const file = new File([blob], "vista-previa.jpg", {type:"image/jpeg"});
        if (await approve(draft,file)) close();
        else setPartial(true);
        return;
      }
      const response = await fetch("/api/library-preview", {
        method:"POST", headers:{...await openAIHeaders(), Accept:"application/x-ndjson"},
        cache:"no-store",
        body:JSON.stringify({kind,...(draft ?? initial),change:change.trim()}),
      });
      setDraft(await readPreview(response));
      setChange("");
    } catch (err) {
      setError(err instanceof TypeError && action === "preview"
        ? "Se interrumpió la conexión. No se confirmó la generación."
        : err instanceof Error ? err.message : "No se pudo completar la operación.");
    } finally {
      setBusy("");
      lock.current = false;
    }
  }

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    if (!started.current) {
      started.current = true;
      void run("preview");
    }
    return () => node.close();
  }, []);

  return <dialog ref={dialog} className="library-preview" aria-labelledby="preview-heading"
    onCancel={event => { event.preventDefault(); if (!lock.current) close(); }}>
    <header><h2 id="preview-heading">{draft?.name ?? initial.name}</h2>
      <button type="button" aria-label="Cerrar" disabled={!!busy} onClick={close}>×</button>
    </header>
    {draft && <>
      <img src={draft.image} alt={"Vista previa de " + draft.name} />
      {draft.description && <details><summary>Descripción</summary><p>{draft.description}</p></details>}
    </>}
    <div role="status">{busy}</div>
    {error && <p role="alert">{error}</p>}
    {partial && draft ? <p>Se guardó el texto. <a href={draft.image} download="vista-previa.jpg">Descarga la imagen</a> y usa «Adjuntar imagen» en la tarjeta.</p>
      : draft ? <form onSubmit={event => { event.preventDefault(); if (change.trim()) void run("preview"); }}>
        <label htmlFor="preview-change">¿Qué quieres modificar?</label>
        <textarea id="preview-change" rows={2} maxLength={500} value={change} disabled={!!busy}
          placeholder={examples[kind]} onChange={event => setChange(event.target.value)} />
        <small>Cada cambio usa saldo de OpenAI. Aprobar y guardar no tiene costo adicional.</small>
        {change.trim() ? <button type="submit" disabled={!!busy}>Aplicar cambios</button>
          : <button type="button" disabled={!!busy} onClick={() => void run("save")}>Aprobar y guardar</button>}
      </form> : !busy && <button className="retry" onClick={() => void run("preview")}>Volver a generar con saldo</button>}
    {!busy && <button className="back" type="button" onClick={close}>{partial ? "Cerrar" : "Volver al formulario"}</button>}
  </dialog>;
}
