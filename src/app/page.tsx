"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Identity = {
  id: string;
  name: string;
  profile_json: { images?: string[] };
  created_at: string;
};

type ReferenceImage = {
  id: string;
  name: string;
  file: File;
  preview: string;
};

export default function Home() {
  const router = useRouter();
  const [userId, setUserId] = useState("");
  const [identities, setIdentities] = useState<Identity[]>([]);
  const [identityName, setIdentityName] = useState("");
  const [scene, setScene] = useState("Editorial elegante");
  const [pose, setPose] = useState("De pie, desenfadada");
  const [references, setReferences] = useState<ReferenceImage[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;

    async function initialize() {
      if (!supabase) {
        if (active) {
          setMessage("Falta configurar la conexión con Supabase.");
          setLoading(false);
        }
        return;
      }

      const { data, error } = await supabase.auth.getUser();

      if (!active) return;

      if (error || !data.user) {
        router.replace("/login");
        return;
      }

      setUserId(data.user.id);

      const { data: rows, error: loadError } = await supabase
        .from("identities")
        .select("id, name, profile_json, created_at")
        .order("created_at", { ascending: false });

      if (!active) return;

      if (loadError) {
        setMessage("No se pudieron cargar las identidades: " + loadError.message);
      } else {
        setIdentities((rows ?? []) as Identity[]);
      }

      setLoading(false);
    }

    initialize();

    return () => {
      active = false;
    };
  }, [router]);

  function addReferences(files: FileList | null) {
    if (!files) return;

    const remaining = Math.max(0, 12 - references.length);
    const selected = Array.from(files).slice(0, remaining);

    const newReferences = selected.map((file) => ({
      id: crypto.randomUUID(),
      name: file.name,
      file,
      preview: URL.createObjectURL(file),
    }));

    setReferences((previous) => [...previous, ...newReferences]);

    if (files.length > remaining) {
      setMessage("Puedes guardar hasta 12 imágenes por identidad.");
    } else {
      setMessage("");
    }
  }

  function removeReference(id: string) {
    const item = references.find((reference) => reference.id === id);
    if (item) URL.revokeObjectURL(item.preview);

    setReferences((previous) =>
      previous.filter((reference) => reference.id !== id)
    );
  }

  async function createIdentity() {
    if (!supabase || !userId) {
      setMessage("No hay una sesión activa. Inicia sesión de nuevo.");
      return;
    }

    const name = identityName.trim();

    if (!name) {
      setMessage("Escribe un nombre para la identidad.");
      return;
    }

    if (references.length === 0) {
      setMessage("Añade al menos una imagen de referencia.");
      return;
    }

    setSaving(true);
    setMessage("");

    let createdId: string | null = null;
    const uploadedPaths: string[] = [];

    try {
      const { data: created, error: insertError } = await supabase
        .from("identities")
        .insert({
          owner_id: userId,
          name,
          profile_json: {
            scene,
            pose,
            images: [],
          },
        })
        .select("id, name, profile_json, created_at")
        .single();

      if (insertError) throw insertError;

      createdId = created.id;

      for (const reference of references) {
        const safeName = reference.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${userId}/${created.id}/${crypto.randomUUID()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from("identity-references")
          .upload(path, reference.file, {
            upsert: false,
            contentType: reference.file.type || "application/octet-stream",
          });

        if (uploadError) throw uploadError;

        uploadedPaths.push(path);
      }

      const { error: updateError } = await supabase
        .from("identities")
        .update({
          profile_json: {
            scene,
            pose,
            images: uploadedPaths,
          },
        })
        .eq("id", created.id);

      if (updateError) throw updateError;

      setIdentities((previous) => [
        {
          ...created,
          profile_json: {
            scene,
            pose,
            images: uploadedPaths,
          },
        } as Identity,
        ...previous,
      ]);

      references.forEach((reference) => URL.revokeObjectURL(reference.preview));
      setReferences([]);
      setIdentityName("");
      setMessage("Identidad guardada correctamente, incluidas sus imágenes.");
    } catch (error) {
      if (uploadedPaths.length > 0 && supabase) {
        await supabase.storage
          .from("identity-references")
          .remove(uploadedPaths);
      }

      if (createdId && supabase) {
        await supabase.from("identities").delete().eq("id", createdId);
      }

      setMessage(
        error instanceof Error
          ? "No se pudo guardar: " + error.message
          : "Ocurrió un error al guardar la identidad."
      );
    } finally {
      setSaving(false);
    }
  }

  async function signOut() {
    if (!supabase) return;

    const { error } = await supabase.auth.signOut();

    if (error) {
      setMessage("No se pudo cerrar sesión: " + error.message);
      return;
    }

    router.replace("/login");
  }

  return (
    <main className="studio">
      <header className="topbar">
        <div className="brand-mark">✳</div>
        <div>
          <h1>IDENTITY STUDIO</h1>
          <p>Tu espacio creativo privado</p>
        </div>
        <button type="button" onClick={signOut}>Salir</button>
      </header>

      <section className="welcome">
        <p className="eyebrow">TU ARCHIVO CREATIVO</p>
        <h2>Identidades que permanecen.</h2>
        <p>Organiza tus referencias y prepara nuevas escenas visuales.</p>
      </section>

      {loading ? (
        <section className="panel">
          <p>Cargando tu espacio...</p>
        </section>
      ) : (
        <>
          <section className="workspace">
            <article className="panel">
              <h3>Nueva identidad</h3>
              <p className="description">
                Asigna un nombre y añade las imágenes de referencia.
                Se guardarán en tu espacio privado.
              </p>

              <label htmlFor="identity-name">Nombre de la identidad</label>
              <input
                id="identity-name"
                value={identityName}
                onChange={(event) => setIdentityName(event.target.value)}
                placeholder="Ej. Identidad editorial"
              />

              <div className="upload-area">
                <label htmlFor="reference-images">Imágenes de referencia (máximo 12)</label>
                <input
                  id="reference-images"
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(event) => {
                    addReferences(event.target.files);
                    event.target.value = "";
                  }}
                />

                <div className="reference-grid">
                  {references.map((reference) => (
                    <div className="reference-card" key={reference.id}>
                      <img src={reference.preview} alt={reference.name} />
                      <span>{reference.name}</span>
                      <button
                        className="remove-reference"
                        type="button"
                        aria-label={`Quitar ${reference.name}`}
                        onClick={() => removeReference(reference.id)}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <label htmlFor="scene">Estilo de escena</label>
              <select
                id="scene"
                value={scene}
                onChange={(event) => setScene(event.target.value)}
              >
                <option>Editorial elegante</option>
                <option>Moda urbana</option>
                <option>Retrato cinematográfico</option>
                <option>Estilo de vida mediterráneo</option>
                <option>Fantasía realista</option>
              </select>

              <label htmlFor="pose">Pose o actitud</label>
              <select
                id="pose"
                value={pose}
                onChange={(event) => setPose(event.target.value)}
              >
                <option>De pie, desenfadada</option>
                <option>Sentada con elegancia</option>
                <option>Caminando</option>
                <option>Sonriendo a la cámara</option>
                <option>Actitud rockera</option>
                <option>Pose editorial dinámica</option>
              </select>

              <button
                type="button"
                onClick={createIdentity}
                disabled={saving || loading}
              >
                {saving ? "Guardando..." : "Guardar identidad"}
              </button>

              {message && (
                <p className="description" role="status">{message}</p>
              )}
            </article>

            <article className="panel">
              <h3>Mis identidades</h3>
              <p className="description">
                Tus perfiles guardados aparecerán aquí incluso después de
                cerrar o volver a abrir la aplicación.
              </p>

              {identities.length === 0 ? (
                <p className="empty-state">
                  Aún no hay identidades guardadas.
                </p>
              ) : (
                <div className="identity-list">
                  {identities.map((identity) => (
                    <div className="identity-item" key={identity.id}>
                      <strong>{identity.name}</strong>
                      <p className="description">
                        {identity.profile_json?.images?.length ?? 0} imágenes
                      </p>
                      <p className="description">
                        Creada: {new Date(identity.created_at).toLocaleDateString("es-MX")}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </article>
          </section>
        </>
      )}
    </main>
  );
}
