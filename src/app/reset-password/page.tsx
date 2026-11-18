
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (!supabase) {
      setMessage("Falta configurar la conexión con Supabase.");
      return;
    }

    if (password.length < 6) {
      setMessage("La contraseña debe tener al menos 6 caracteres.");
      return;
    }

    if (password !== confirmPassword) {
      setMessage("Las contraseñas no coinciden.");
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.updateUser({
        password,
      });

      if (error) throw error;

      setMessage("Contraseña actualizada correctamente. Redirigiendo...");

      setTimeout(() => {
        router.push("/login");
        router.refresh();
      }, 1500);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar la contraseña."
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
        <h2>Nueva contraseña.</h2>
        <p>Establece una nueva contraseña para tu cuenta.</p>
      </section>

      <section className="workspace">
        <article className="panel">
          <h3>Restablecer contraseña</h3>

          <form onSubmit={handleSubmit}>
            <label htmlFor="new-password">Nueva contraseña</label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              minLength={6}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Mínimo 6 caracteres"
            />

            <label htmlFor="confirm-password">
              Confirmar contraseña
            </label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              minLength={6}
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Repite tu contraseña"
            />

            <button type="submit" disabled={loading}>
              {loading ? "Actualizando..." : "Guardar nueva contraseña"}
            </button>
          </form>

          {message && (
            <p className="description" role="status">
              {message}
            </p>
          )}
        </article>
      </section>
    </main>
  );
}
