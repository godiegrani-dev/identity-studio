
"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { studioPath } from "@/lib/openaiQuality";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const passwordInput = useRef<HTMLInputElement>(null);

  function showLogin(notice: string) {
    setMode("login");
    setPassword("");
    setMessage(notice);
    requestAnimationFrame(() => passwordInput.current?.focus());
  }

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

        if (error) {
          if (error.code === "user_already_exists" || error.code === "email_exists" ||
              /^(user already registered|email already exists)[.!]?$/i.test(error.message.trim())) {
            showLogin("Este correo ya está registrado. Inicia sesión con tu contraseña o usa «¿Olvidaste tu contraseña?».");
            return;
          }
          throw error;
        }

        if (data.session) {
          router.push(studioPath("/",window.location.search));
          router.refresh();
        } else {
          // Supabase may conceal whether the address is already registered.
          showLogin(data.user?.identities?.length === 0
            ? "Es posible que este correo ya esté registrado. Inicia sesión o recupera tu contraseña. Si es tu primera vez, revisa tu correo de confirmación."
            : "Revisa tu correo para confirmar la cuenta. Si ya estás registrado, inicia sesión con tu contraseña.");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;

        router.push(studioPath("/",window.location.search));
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

 
  return (
    <main className="studio">
      <header className="topbar">
        <div className="brand-mark" aria-hidden="true">IS</div>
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

          <div role="status" aria-live="polite">
            {message && <p className="studio-message">{message}</p>}
          </div>
          <form onSubmit={handleSubmit}>
            <label htmlFor="email">Correo electrónico</label>
            <input
              id="email"
              readOnly={loading}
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
              ref={passwordInput}
              readOnly={loading}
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
    onClick={() => router.push("/forgot-password")}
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

          <p className="description">
            {mode === "signup"
              ? "¿Ya tienes cuenta?"
              : "¿Todavía no tienes cuenta?"}{" "}
            <button
              type="button"
              className="text-button"
              disabled={loading}
              onClick={() => {
                setPassword("");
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

