// Only handle document navigation. Never store user data or replay generation requests.
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !["/", "/login", "/forgot-password", "/reset-password"].includes(url.pathname)) return;
  event.respondWith(fetch(request).catch(() => new Response(`<!doctype html>
<html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Identity Studio</title>
<style>body{background:#f4f1eb;color:#28261f;text-align:center;font:16px system-ui;margin:25vh 24px}h1{font:36px Georgia}a{display:inline-block;background:#28261f;color:white;padding:14px 20px;border-radius:12px;text-decoration:none}</style>
<main>IDENTITY STUDIO<h1>Sin conexión</h1><p>Conéctate a internet para abrir tu estudio.</p><a href="">Volver a intentar</a></main></html>`,
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
  )));
});
