
"use client";

import { useState } from "react";

type ReferenceImage = {
  id: string;
  name: string;
  url: string;
};

export default function Home() {
  const [identityName, setIdentityName] = useState("");
  const [scene, setScene] = useState("Editorial elegante");
  const [pose, setPose] = useState("De pie, desenfadada");
  const [references, setReferences] = useState<ReferenceImage[]>([]);
  const [message, setMessage] = useState("");

  function addReferences(files: FileList | null) {
    if (!files) return;

    const selected = Array.from(files).filter((file) =>
      file.type.startsWith("image/")
    );

    if (selected.length + references.length > 12) {
      setMessage("Puedes seleccionar un máximo de 12 referencias.");
      return;
    }

    const newReferences = selected.map((file) => ({
      id: crypto.randomUUID(),
      name: file.name,
      url: URL.createObjectURL(file),
    }));

    setReferences((current) => [...current, ...newReferences]);
    setMessage(`${newReferences.length} referencia(s) añadida(s).`);
  }

  function removeReference(id: string) {
    setReferences((current) => {
      const target = current.find((image) => image.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return current.filter((image) => image.id !== id);
    });
  }

  function prepareScene() {
    if (!identityName.trim()) {
      setMessage("Escribe un nombre para la identidad.");
      return;
    }

    if (references.length === 0) {
      setMessage("Añade al menos una fotografía de referencia.");
      return;
    }

    setMessage(
      `Perfil preparado: ${identityName}. ` +
      `${references.length} referencias seleccionadas. ` +
      "El guardado permanente se añadirá en el siguiente paso."
    );
  }

  return (
    <main className="studio">
      <header className="topbar">
        <div className="brand-mark">✳</div>
        <div>
          <h1>IDENTITY STUDIO</h1>
          <p>Tu identidad. Infinitas escenas.</p>
        </div>
        <span className="status">MVP · 0.2</span>
      </header>

      <section className="welcome">
        <p className="eyebrow">TU ESTUDIO CREATIVO</p>
        <h2>Una identidad.<br />Una nueva historia.</h2>
        <p>
          Organiza tus referencias y prepara nuevas escenas
          sin reconstruir tus prompts desde cero.
        </p>
      </section>

      <section className="workspace">
        <article className="panel">
          <span className="step">01 — IDENTIDAD</span>
          <h3>Biblioteca de identidades</h3>
          <p className="description">
            Crea un perfil y selecciona sus fotografías de referencia.
          </p>

          <label htmlFor="identity">Nombre de la identidad</label>
          <input
            id="identity"
            value={identityName}
            onChange={(event) => setIdentityName(event.target.value)}
            placeholder="Ej. Identidad principal"
            maxLength={70}
          />

          <label htmlFor="references">Fotografías de referencia</label>
          <div className="upload-area">
            <span className="upload-icon">＋</span>
            <strong>Seleccionar fotografías</strong>
            <p>JPG, PNG o WebP · Máximo 12 imágenes</p>
            <input
              id="references"
              type="file"
              accept="image/*"
              multiple
              onChange={(event) => {
                addReferences(event.target.files);
                event.target.value = "";
              }}
            />
          </div>

          {references.length > 0 && (
            <div className="reference-grid">
              {references.map((image) => (
                <div className="reference-card" key={image.id}>
                  <img src={image.url} alt={image.name} />
                  <button
                    type="button"
                    className="remove-reference"
                    onClick={() => removeReference(image.id)}
                    aria-label={`Eliminar ${image.name}`}
                  >
                    ×
                  </button>
                  <span title={image.name}>{image.name}</span>
                </div>
              ))}
            </div>
          )}

          <button type="button" onClick={prepareScene}>
            Preparar identidad ↗
          </button>

          {message && (
            <p className="description" role="status">{message}</p>
          )}

          <p className="description">
            En esta etapa las fotografías solo se mantienen en memoria
            mientras la página está abierta. Todavía no se guardan
            permanentemente ni se envían a ningún servicio.
          </p>
        </article>

        <article className="panel">
          <span className="step">02 — ESCENA</span>
          <h3>Diseña tu siguiente imagen</h3>
          <p className="description">
            Cambia la situación sin perder de vista la identidad.
          </p>

          <label htmlFor="scene">Estilo de vestuario</label>
          <select
            id="scene"
            value={scene}
            onChange={(event) => setScene(event.target.value)}
          >
            <option>Editorial elegante</option>
            <option>Casual contemporáneo</option>
            <option>Rockera</option>
            <option>Deportiva</option>
            <option>Vestido de noche</option>
          </select>

          <label htmlFor="pose">Pose o acción</label>
          <select
            id="pose"
            value={pose}
            onChange={(event) => setPose(event.target.value)}
          >
            <option>De pie, desenfadada</option>
            <option>Despeinándose con energía</option>
            <option>En cuclillas, de frente</option>
            <option>Bailando espontáneamente</option>
            <option>Sentada con naturalidad</option>
          </select>

          <div className="preview">
            <span>VISTA PREVIA DE LA CONFIGURACIÓN</span>
            <strong>{identityName.trim() || "Tu identidad"}</strong>
            <p>{scene} · {pose}</p>
            <p>{references.length} fotografías seleccionadas</p>
          </div>

          <button type="button" onClick={prepareScene}>
            Preparar escena ↗
          </button>
        </article>
      </section>

      <footer>IDENTITY STUDIO · Construido paso a paso</footer>
    </main>
  );
}
