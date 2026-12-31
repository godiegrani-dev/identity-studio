export const interactions = [
  "Posan juntas mirando a la cámara",
  "De espaldas entre sí, mirando a la cámara",
  "Se miran de frente",
  "Conversan y sonríen",
  "Caminan lado a lado hacia la cámara",
  "Caminan tomadas de la mano",
  "Se abrazan de lado mirando a la cámara",
  "Se dan la mano al saludarse",
  "Brindan frente a frente",
  "Bailan en pareja",
  "Sentadas lado a lado conversando",
  "Persona 1 sentada y persona 2 de pie a su lado",
  "Persona 2 sentada y persona 1 de pie a su lado",
];

export function sharedInteraction(value: string) {
  return interactions.includes(value) ? value : interactions[0];
}

// Source indices are zero-based. Prompt references are one-based.
// The location, if present, follows both sets and stays last.
export function portraitOrder(firstCount: number, secondCount: number) {
  const order = [0, firstCount];
  for (let i = 1; i < firstCount + secondCount; i++) {
    if (i !== firstCount) order.push(i);
  }
  const first: number[] = [], second: number[] = [];
  order.forEach((source, i) => (source < firstCount ? first : second).push(i + 1));
  return { order, first, second };
}
