"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

export type Library = "wardrobes" | "poses" | "environments";
type Item = { id: string; name: string; description: string };
const bucket = "identity-references";
const pathFor = (owner: string, library: Library, id: string) =>
  `${owner}/library/${library}/${id}.jpg`;

// The card and the viewer share one private, resized copy without EXIF metadata.
export async function prepareCover(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 7 * 1024 * 1024) {
    throw new Error("Usa una imagen JPEG, PNG o WebP de hasta 7 MB.");
  }
  const source = new Image();
  source.src = URL.createObjectURL(file);
  try {
    await source.decode();
    const scale = Math.min(1, 1440 / Math.max(source.naturalWidth, source.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(source.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(source.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error();
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(blob => blob ? resolve(blob) : reject(), "image/jpeg", 0.88)
    );
  } catch {
    throw new Error("No se pudo leer la imagen. Prueba con otra fotografía.");
  } finally {
    URL.revokeObjectURL(source.src);
  }
}

export async function uploadCover(owner: string, library: Library, id: string, blob: Blob, replace = false) {
  if (!supabase || !owner) throw new Error("Inicia sesión para adjuntar imágenes.");
  const { error } = await supabase.storage.from(bucket)
    .upload(pathFor(owner, library, id), blob, {
      contentType: "image/jpeg", cacheControl: "0", upsert: replace,
    });
  if (error) throw new Error("No se pudo guardar la imagen en el almacenamiento privado.");
}

export async function removeLibraryItem(owner: string, library: Library, id: string, hasCover: boolean) {
  if (!supabase || !owner) throw new Error("Inicia sesión para eliminar este elemento.");
  const { data, error } = await supabase.from(library).delete()
    .eq("owner_id", owner).eq("id", id).select("id").single();
  if (error || data?.id !== id) {
    throw new Error("No se pudo eliminar el elemento. Revisa tus permisos o recarga la biblioteca.");
  }

  // Only remove the private copy after the database confirms the deletion.
  const path = pathFor(owner, library, id);
  try {
    const result = await supabase.storage.from(bucket).remove([path]);
    return !result.error && (!hasCover || !!result.data?.length);
  } catch {
    return false;
  }
}

export default function LibraryGrid({ owner, library, items, deleting, onDelete }: {
  deleting: string;
  onDelete: (library: Library, item: Item, hasCover: boolean) => Promise<void>;
  owner: string;
  library: Library;
  items: Item[];
}) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState({ id: "", message: "" });
  const [zoom, setZoom] = useState<{ name: string; url: string } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const client = supabase;
    if (!client || !owner) return;
    let active = true;
    async function load() {
      try {
        const next: Record<string, string> = {};
        for (let start = 0; start < items.length && active; start += 50) {
          const paths = items.slice(start, start + 50).map(item => pathFor(owner, library, item.id));
          const { data, error } = await client!.storage.from(bucket).createSignedUrls(paths, 3600);
          if (error) throw error;
          for (const entry of data) {
            if (entry.path && entry.signedUrl) next[entry.path] = entry.signedUrl;
          }
        }
        if (active) {
          setUrls(next);
          setLoadError(false);
        }
      } catch {
        if (active) setLoadError(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    const timer = window.setInterval(load, 50 * 60 * 1000);
    return () => { active = false; window.clearInterval(timer); };
  }, [owner, library, items, revision]);

  useEffect(() => {
    if (zoom) dialog.current?.showModal();
  }, [zoom]);

  async function attach(id: string, file: File, replace: boolean) {
    setBusy(id);
    setError({ id: "", message: "" });
    try {
      const blob = await prepareCover(file);
      await uploadCover(owner, library, id, blob, replace);
      setRevision(value => value + 1);
    } catch (err) {
      setError({ id, message: err instanceof Error ? err.message : "No se pudo adjuntar la imagen." });
    } finally {
      setBusy("");
    }
  }

  return (
    <>
      {loadError && <p role="alert">No se pudieron cargar las miniaturas.{" "}
        <button type="button" onClick={() => setRevision(value => value + 1)}>Reintentar</button>
      </p>}
      <ul className="library-covers">
        {items.map(item => {
          const url = urls[pathFor(owner, library, item.id)];
          const inputId = `cover-${library}-${item.id}`;
          return (
            <li key={item.id}>
              {url ? (
                <button type="button" className="cover-preview" aria-label={`Ampliar ${item.name}`}
                  onClick={() => setZoom({ name: item.name, url })}>
                  <img loading="lazy" src={url} alt={item.name}
                    onError={() => setLoadError(true)} />
                  <span aria-hidden="true">⤢</span>
                </button>
              ) : (
                <label htmlFor={inputId} className="cover-empty">
                  <span aria-hidden="true">＋</span>
                  {busy === item.id ? "Guardando…" : loading ? "Cargando…" : "Adjuntar imagen"}
                </label>
              )}
              <input type="file" id={inputId} className="cover-input"
                aria-label={`${url ? "Cambiar" : "Adjuntar"} imagen de ${item.name}`}
                accept="image/jpeg,image/png,image/webp" disabled={loading || !!busy || !!deleting}
                onChange={event => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (file) void attach(item.id, file, !!url);
                }} />
              <button type="button" className="cover-delete"
                title="Eliminar de la biblioteca" aria-label={`Eliminar ${item.name}`}
                disabled={loading || !!busy || !!deleting}
                onClick={() => void onDelete(library, item, !!url)}>
                {deleting === item.id ? "…" : "×"}
              </button>
              <strong>{item.name}</strong>
              {url && <label htmlFor={inputId} className="cover-change">
                {busy === item.id ? "Guardando…" : "Cambiar imagen"}
              </label>}
              {error.id === item.id && <p role="alert">{error.message}</p>}
              {item.description && <details>
                <summary>Ver descripción</summary>
                <p>{item.description}</p>
              </details>}
            </li>
          );
        })}
      </ul>
      <dialog ref={dialog} className="cover-dialog" aria-label={zoom?.name}
        onClose={() => setZoom(null)}
        onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
        {zoom && <div>
          <button type="button" aria-label="Cerrar imagen" onClick={() => dialog.current?.close()}>×</button>
          <img src={zoom.url} alt={zoom.name} />
          <strong>{zoom.name}</strong>
        </div>}
      </dialog>
    </>
  );
}
