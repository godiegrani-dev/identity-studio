export function sceneError(message: string, status: number, alternativeAvailable: boolean) {
  if (!alternativeAvailable || ![402, 422, 429, 502, 503, 504].includes(status)) return message;
  return message + " También puedes probar otro motor en Opciones avanzadas. La calidad puede variar.";
}
