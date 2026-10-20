
"use client";

import { useState } from "react";

export default function Home() {
  const [identityName, setIdentityName] = useState("");
  const [scene, setScene] = useState("Editorial elegante");
  const [pose, setPose] = useState("De pie, desenfadada");

  return (
    <main className="studio">
      <header className="topbar">
        <div className="brand-mark">✳</div>
        <div>
          <h1>IDENTITY STUDIO</h1>
          <p>Tu identidad. Infinitas escenas.</p>
        </div>
        <span className="status">MVP · 0.1</span>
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
            Empecemos por identificar el perfil con el que trabajarás.
          </p>

          <label htmlFor="identity">Nombre de la identidad</label>
          <input
            id="identity"
            value={identityName}
            onChange={(event) => setIdentityName(event.target.value)}
            placeholder="Ej. Identidad principal"
          />

          <div className="upload-area">
            <span className="upload-icon">＋</span>
            <strong>Referencias visuales</strong>
            <p>Próximamente: cargar y guardar fotografías.</p>
          </div>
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
          </div>

          <button
            onClick={() =>
              alert(
                `Identidad: ${identityName || "Sin nombre"}\n` +
                `Vestuario: ${scene}\nPose: ${pose}\n\n` +
                "El constructor de prompts llegará en el siguiente paso."
              )
            }
          >
            Probar configuración ↗
          </button>
        </article>
      </section>

      <footer>
        IDENTITY STUDIO · Construido paso a paso
      </footer>
    </main>
  );
}
