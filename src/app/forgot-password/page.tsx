
"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (!supabase) {
      setMessage("Falta configurar la conexión con Supabase.");
      return;
    }

    if (!email.trim()) {
      setMessage("Escribe tu correo electrónico.");
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: "https://identity-studio-three.vercel.app/reset-password",
        }
      );

      if (error) throw error;

      setSent(true);
      setMessage(
        "Si el correo corresponde a una cuenta registrada, recibirás instrucciones para recuperar tu contraseña."
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "No se pudo enviar el correo de recuperación."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="studio">
      <header className="topbar">
        <div className="brand-mark">?</div>
        <div>
          <h1>IDENTITY STUDIO</h1>
          <p>Tu espacio creativo privado</p>
        </div>
      </header>

      <section className="welcome">
        <p className="eyebrow">RECUPERACIÓN DE ACCESO</p>
        <h2>Recupera tu espacio.</h2>
        <p>Escribe tu correo y te enviaremos un enlace para restablecer tu contraseña.</p>
      </section>

      <section className="workspace">
        <article className="panel">
          <h3>Recuperar contraseña</h3>

          <form onSubmit={handleSubmit}>
            <label htmlFor="email">Correo electrónico</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="tu@correo.com"
            />

            <button type="submit" disabled={loading || sent}>
              {loading
                ? "Enviando..."
                : sent
                  ? "Correo enviado"
                  : "Enviar enlace de recuperación"}
            </button>
          </form>

          {message && (
            <p className="description" role="status">
              {message}
            </p>
          )}

          <p className="description">
            <a href="/login">Volver a iniciar sesión</a>
          </p>
        </article>
      </section>
    </main>
  );
}
