type Pose = { name: string; description?: string | null };

const expressions = [
  "gentle smile, soft eyes",
  "quiet confidence, relaxed lips",
  "bright smile, cheeks lifted",
  "thoughtful, brow slightly drawn",
  "subtle half-smile, one brow lifted",
  "curious, slightly raised brows",
];
const details = [
  "slight cheek movement",
  "soft lower eyelids",
  "subtle brow movement",
  "relaxed jaw",
  "slight asymmetry at the lip corners",
  "natural tension around the eyes",
];
const gazes = ["toward camera", "just off camera", "toward the action"];

function index(take = 0) {
  return Number.isSafeInteger(take) && take >= 0 ? take % expressions.length : 0;
}

export function expressionDirection(pose?: Pose, take?: number) {
  const n = index(take);
  const text = [pose?.name,pose?.description].filter(Boolean).join(". ");
  const normalized = text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const mood = /\b(sonri\w*|sonre\w*|risa\w*|rie|rien|riendo|carcajad\w*|feliz|felices|alegr\w*|seria\w*|serio\w*|neutr\w*|enoj\w*|enfad\w*|trist\w*|pensativ\w*|concentr\w*|altiv\w*|divertid\w*|sorprend\w*|expresion\w*|gesto\w*|labios|cejas|boca|segur[oa]|firm[e]|tranquil[oa]|seren[oa]|desafiante|sutil|coquet[oa]|melancolic[oa]|intens[oa]|empoderad[oa]|confident|calm|playful|stern|focused|thoughtful|guin\w*|beso\w*|smil\w*|serious|laugh\w*|happy|sad|angry|expression|lips|pout\w*|wink\w*)\b/.test(normalized);
  const gaze = /\b(mira|miran|mirando|mirada|mirar|viend\w*|observ\w*|ojos|vista|lee|leyendo|espaldas|perfil|guin\w*|look\w*|eyes|gaz\w*|watch\w*|profile|reading)\b/.test(normalized);
  return [
    "Preserve facial structure only. Ignore fixed expressions and gaze in identity notes and photos. Let eyes, cheeks, brows and lips move naturally.",
    "Follow the pose and action first, even if the face is turned away.",
    mood ? "Keep the requested expression. If compatible, add " + details[n] + "." : "If compatible: " + expressions[n] + ".",
    gaze ? "Respect the specified eye direction." : "If gaze is free: " + gazes[n % gazes.length] + ".",
  ].join(" ");
}

export function pairExpression(interaction: string, take?: number) {
  const n = index(take);
  const smiles = ["broad smile", "gentle smile", "laughing softly"];
  const choices = interaction === "Conversan y sonríen" ? smiles : expressions;
  return "Ignore reference expressions. Follow the interaction and its gaze. 1: " +
    choices[n % choices.length] + ". 2: " + choices[(n + 1) % choices.length] + ".";
}
