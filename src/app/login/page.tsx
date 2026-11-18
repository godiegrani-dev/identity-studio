
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (!supabase) {
      setMessage("Falta configurar la conexión con Supabase.");
      return;
    }

    setLoading(true);

    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
        });

        if (error) throw error;

        if (data.session) {
          router.push("/");
          router.refresh();
        } else {
          setMessage(
            "Registro recibido. Revisa tu correo para confirmar la cuenta si se solicita."
          );
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;

        router.push("/");
        router.refresh();
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "No se pudo completar la operación."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handlePasswordRecovery() {
    setMessage("");

    if (!supabase) {
      setMessage("Falta configurar la conexión con Supabase.");
      return;
    }

    if (!email.trim()) {
      setMessage("Escribe tu correo electrónico primero.");
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: `${window.location.origin}/reset-password`,
        }
      );

      if (error) throw error;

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
        <p className="eyebrow">ACCESO PRIVADO</p>
        <h2>{mode === "signup" ? "Crea tu espacio." : "Qué bueno verte."}</h2>
        <p>
          {mode === "signup"
            ? "Regístrate para empezar a organizar tus identidades."
            : "Inicia sesión para acceder a tus perfiles."}
        </p>
      </section>

      <section className="workspace">
        <article className="panel">
          <h3>{mode === "signup" ? "Crear cuenta" : "Iniciar sesión"}</h3>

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

            <label htmlFor="password">Contraseña</label>
            <input
              id="password"
              type="password"
              autoComplete={
                mode === "signup" ? "new-password" : "current-password"
              }
              minLength={6}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Mínimo 6 caracteres"
            />

            {mode === "login" && (
              <button
              type="button"
              className="text-button"
              onClick={handlePasswordRecovery}
              disabled={loading}
            >
              ¿Olvidaste tu contraseña?
            </button>
          )}
            <button type="submit" disabled={loading}>
              {loading
                ? "Procesando..."
                : mode === "signup"
                  ? "Crear cuenta"
                  : "Entrar"}
            </button>
          </form>

          {message && (
            <p className="description" role="status">
              {message}
            </p>
          )}

          <p className="description">
            {mode === "signup"
              ? "¿Ya tienes cuenta?"
              : "¿Todavía no tienes cuenta?"}{" "}
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setMode(mode === "signup" ? "login" : "signup");
                setMessage("");
              }}
            >
              {mode === "signup" ? "Inicia sesión" : "Regístrate"}
            </button>
          </p>
        </article>
      </section>
    </main>
  );
}
