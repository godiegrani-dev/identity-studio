import {bodyViewDirection,buildDirection} from "@/lib/bodySettings";
import { expressionDirection, pairExpression } from "@/lib/expression";
import { editorialDirection, grokFashionDirection } from "@/lib/editorial";
import { portraitOrder, sharedInteraction } from "@/lib/pairScene";
import "server-only";
import { promptLimit, isGrok, type SceneModel } from "@/lib/imageModels";
import type { Profile } from "../sheet";

type Selection = { name: string; description?: string | null };
type Person = {
  name: string;
  visualDna?: Profile["visualDna"];
  body?: Profile["body"];
  wardrobe?: Selection;
  pose?: Selection;
};
type Scene = Person & {
  kind: "scene";
  take?: number;
  pair?: {
    firstId: string;
    secondId: string;
    firstCount: number;
    secondCount: number;
    firstSide: "left" | "right";
    second: Person;
    interaction: string;
  };
  environment?: Selection;
  hasLocation: boolean;
};
export type GenerationSpec = Scene | {
  kind: "sheet";
  viewId: string;
  visualDna?: Profile["visualDna"];
  body?: Profile["body"];
};

const views = new Map([
  ["face-front", "close-up frontal del rostro, mirada directa y expresión neutra"],
  ["face-left-three-quarter", "primer plano del rostro en ángulo tres cuartos hacia la izquierda"],
  ["face-right-three-quarter", "primer plano del rostro en ángulo tres cuartos hacia la derecha"],
  ["face-left-profile", "perfil izquierdo del rostro, nariz y mandíbula claramente visibles"],
  ["face-right-profile", "perfil derecho del rostro, nariz y mandíbula claramente visibles"],
  ["body-front", "vista frontal de cuerpo entero, postura neutral y brazos ligeramente separados"],
  ["body-side", "vista lateral de cuerpo entero, postura natural y neutral"],
  ["body-back", "vista posterior de cuerpo entero, postura neutral"],
]);

export function buildText(spec: GenerationSpec, engine: SceneModel) {
  if (spec?.kind === "scene" && typeof spec.name === "string") return spec.pair ? pairText(spec, engine) : sceneText(spec, engine);
  if (isGrok(engine) || spec?.kind !== "sheet") return "";
  const direction = views.get(spec.viewId);
  if (!direction) return "";
  const view = { id: spec.viewId, prompt: direction };
  const custom = view.id.startsWith("body-") && !!buildDirection(spec.body);
  const visualDna = spec.visualDna;
    const traits = [
      visualDna?.face && `Rostro: ${visualDna.face}`,
      visualDna?.hairEyes && `Cabello y ojos: ${visualDna.hairEyes}`,
      view.id.startsWith("body-") && !custom && visualDna?.physique && `Constitución: ${visualDna.physique}`,
      visualDna?.distinctiveFeatures &&
        `Rasgos distintivos: ${visualDna.distinctiveFeatures}`,
      !custom && visualDna?.identityLock &&
        `Conservación de identidad: ${visualDna.identityLock}`,
    ]
      .filter((value): value is string => !!value);
    const budget = Math.floor((promptLimit(engine) - (view.id.startsWith("body-") ? 1150 : 850)) / Math.max(traits.length, 1));
    const identityDescription = traits.map(value => value.length > budget
      ? value.slice(0, budget - 1).trimEnd() + "…" : value).join("\n");

    const prompt = [
      "Create one photorealistic character identity reference photograph.",
      "Use the supplied original reference photos as the primary visual source.",
      "Preserve the same adult person's recognizable facial features, hair, eye color, and skin tone.",
      "Do not invent a different person or combine multiple identities.",
      "Neutral studio lighting, plain light gray background, realistic anatomy, no text, no collage, no watermark.",
      `Requested view: ${view.prompt}.`,
      identityDescription
        ? `Additional visual identity description:\n${identityDescription}`
        : "",
      view.id.startsWith("body-")
        ? bodyViewDirection(spec.body)
        : "Studio headshot, face and shoulders visible, wearing a plain crew-neck shirt. Eye-level camera.",
    ]
      .filter(Boolean)
      .join("\n\n");

    return prompt;
}

function sceneText({name, body, visualDna, wardrobe, pose, environment, hasLocation, take}: Scene, engine: SceneModel) {
  const target = buildDirection(body);
  if (target) visualDna = {...visualDna,physique:undefined,identityLock:undefined};
  const expression = expressionDirection(pose, take);
  const grok = isGrok(engine);
  const limit = grok ? 12000 : promptLimit(engine);
  const editorial = editorialDirection(wardrobe);
  const locationDirection = !environment ? "" :
    (grok || engine === "openai") && hasLocation
      ? "The last image defines the setting and light only. Use the earlier images for identity only. "
      : "Use the selected location. Ignore backgrounds in identity and pose references. ";

  function compactPrompt() {
    const intro = grok ? [
      "Create one vertical full-length photo of the adult in Image 1. Frame the entire figure including feet. Keep facial structure, hair and natural skin texture.",
      grokFashionDirection(wardrobe),
      target || "Preserve body proportions.",
      locationDirection, expression,
    ].filter(Boolean).join("\n") : expression + "\n" + locationDirection + (editorial ? editorial + " Keep the selected pose natural and non-sexual. " : "") + "One photorealistic fashion editorial, full body including both shoes. Preserve the same adult subject, natural face, hair, skin texture. Realistic anatomy, hands and balance. " + (target || "Preserve body proportions.");
    const details = [visualDna?.identityLock, visualDna?.face, visualDna?.hairEyes,
      visualDna?.physique, visualDna?.distinctiveFeatures].filter(Boolean).join(" ");
    const parts = [
      pose && `Required pose: ${pose.name}. ${pose.description?.trim() || ""}`,
      wardrobe && `Wardrobe: ${wardrobe.name}. ${wardrobe.description || ""}`,
      environment && `Location: ${environment.name}. ${environment.description || ""}`,
      details && `Identity: ${details}`,
    ].filter((part): part is string => !!part);

    // Share space among long descriptions without dropping any selected category.
    let remaining = limit - intro.length - parts.length;
    const sizes = parts.map(part => part.length);
    const order = sizes.map((_, i) => i).sort((a, b) => sizes[a] - sizes[b]);
    order.forEach((index, i) => {
      sizes[index] = Math.min(sizes[index], Math.floor(remaining / (parts.length - i)));
      remaining -= sizes[index];
    });
    return [intro, ...parts.map((part, i) => {
      if (part.length <= sizes[i]) return part;
      return part.slice(0, sizes[i] - 1).replace(/\s+\S*$/, "").trimEnd() + "…";
    })].join("\n");
  }

  if (engine !== "openai" || editorial) return compactPrompt();

  const sections = [
    "MASTER IDENTITY LOCK — HIGH-FIDELITY SCENE GENERATION",
    "",
    "1. ABSOLUTE IDENTITY PRIORITY",
    `Subject identity: ${name}.`,
    "Preserve the established identity consistently across the entire image.",
    target || "Do not redesign, beautify, reinterpret, or replace the subject's facial or bodily characteristics.",
    "Maintain natural facial geometry, eye shape and spacing, nose structure, lip shape, jawline, hairline, distinctive marks, and natural asymmetry wherever visible in the references.",
    target ? "Use the target build consistently in all poses. Fit the selected wardrobe to this build." : "Maintain established body proportions and natural anatomy. Clothing, pose, perspective, lighting, and environment must adapt to the subject rather than redefine the subject.",
    visualDna?.face
      ? `FACE IDENTITY: ${visualDna.face}`
      : "",
    visualDna?.hairEyes
      ? `HAIR AND EYES: ${visualDna.hairEyes}`
      : "",
    visualDna?.physique
      ? `BODY PROPORTIONS: ${visualDna.physique}`
      : "",
    visualDna?.distinctiveFeatures
      ? `DISTINCTIVE FEATURES: ${visualDna.distinctiveFeatures}`
      : "",

visualDna?.identityLock
  ? `ADDITIONAL IDENTITY CONSTRAINTS: ${visualDna.identityLock}`
  : "",
"",
"1A. ANATOMICAL CONSISTENCY LOCK — HIGH-FIDELITY BODY GEOMETRY",
...(target ? [] : [
"Preserve the established anatomical proportions of the subject across every pose, camera angle, wardrobe, and environment.",
"TORSO AND SKELETAL PROPORTIONS: Maintain shoulder width, clavicle structure, ribcage proportions, torso length, natural waist position, pelvic structure, and the established waist-to-hip relationship.",
"LOWER BODY ANATOMY: Preserve the established thigh proportions, inner-thigh spacing, outer-thigh contour, knee width and placement, patella structure, calf circumference, calf projection, ankle proportions, and leg-length ratios.",
"LEG SILHOUETTE: Maintain the subject's established natural leg shape and proportions. Do not artificially increase thigh volume, quadriceps definition, calf size, or gluteal projection.",
]),
"JOINT AND MOVEMENT CONSISTENCY: Preserve anatomically plausible shoulder, elbow, wrist, hip, knee, and ankle articulation. Adapt joint positions naturally to the requested pose without changing the underlying anatomical proportions.",
"POSE-DEPENDENT DEFORMATION: Allow realistic muscle, skin, and soft-tissue deformation caused by sitting, bending, walking, crossing the legs, or rotating the torso. Do not interpret temporary pose deformation as a permanent change in body structure.",
"CAMERA AND PERSPECTIVE IMMUNITY: Do not artificially lengthen, shorten, widen, compress, or inflate body parts because of camera angle, lens perspective, framing, or foreshortening.",
"WARDROBE ANATOMY IMMUNITY: Garments, seams, tight fabrics, skirts, footwear, and accessories must conform to the established body underneath. Clothing must never redefine the subject's anatomy.",
"FOOTWEAR CONSISTENCY: High heels may naturally change foot angle and posture, but must not artificially increase calf volume, alter leg length, or redefine ankle anatomy.",
"Maintain natural anatomical asymmetry, realistic body proportions, and consistent physical structure. Identity anatomy takes priority over idealized fashion proportions.",
"",
"2. WARDROBE AND FOOTWEAR",
    wardrobe
      ? `Apply the saved outfit "${wardrobe.name}". ${wardrobe.description || "Use the saved wardrobe as the clothing reference."}`
      : "Choose wardrobe and footwear appropriate to the requested scene.",
    "Preserve the described garments, colors, materials, construction, layering, footwear, and visible accessories. Clothing must conform naturally to the subject's anatomy.",
    "",
    "3. POSE, EXPRESSION AND ACTION",
    expression,
    pose
      ? `Reproduce the saved pose "${pose.name}". ${pose.description || "Use the saved pose as the reference."}`
      : "Use a natural, physically plausible editorial pose and appropriate expression.",
    "Respect the described body orientation, head direction, gaze, shoulder alignment, arm and hand positions, weight distribution, leg placement, and visible action. Avoid replacing the requested pose with a generic frontal standing pose.",
    "",
    "4. ENVIRONMENT AND LIGHTING",
    environment
      ? `Recreate the saved environment "${environment.name}". ${environment.description || "Use the saved environment as the scene reference."}`
      : "Choose a coherent environment appropriate to the scene.",
    "Preserve the described architecture, decor, materials, color palette, lighting direction, shadow behavior, depth, and atmosphere. Ensure that the subject is naturally integrated into the scene.",
    "",
    "5. PHYSICAL AND PHOTOGRAPHIC COHERENCE",
    "Professional photorealistic fashion editorial photography.",
    "Anatomically coherent body, realistic hands and feet, physically plausible balance and joint articulation, natural skin texture, realistic fabric folds, consistent perspective, and physically coherent lighting and shadows.",
    "Use realistic photographic depth, detailed textures, natural color reproduction, and a coherent camera perspective.",
    "Avoid artificial skin, plastic textures, distorted anatomy, duplicated limbs, inconsistent shadows, and unwanted changes to identity.",
    "",
    "6. FINAL PRIORITY RULE",
    "Identity fidelity takes priority over styling and scene interpretation. The selected wardrobe, pose, and environment must work together without changing the established identity.",
    "Generate one coherent image that combines all selected components."
  ];

  const full = locationDirection + sections.filter(Boolean).join("\n");
  return full.length <= limit ? full : compactPrompt();
}


function pairText(scene: Scene, engine: SceneModel) {
  const pair = scene.pair!;
  const kling = engine === "kling";
  const grok = isGrok(engine);
  const max = grok ? 2 : kling ? 4 : 5;
  if ((!grok && !kling && engine !== "openai") || !pair.second ||
      ![pair.firstId, pair.secondId].every(id => typeof id === "string" && /^[a-f0-9-]{36}$/i.test(id)) ||
      pair.firstId.toLowerCase() === pair.secondId.toLowerCase() ||
      ![pair.firstCount, pair.secondCount].every(n => Number.isInteger(n) && n >= 1 && n <= max) ||
      !["left", "right"].includes(pair.firstSide)) return "";

  function clip(text: string | undefined | null, size: number) {
    const clean = (text || "").trim().replace(/@(Image|Element)/gi, "$1");
    return clean.length <= size ? clean : clean.slice(0, size - 1) + "…";
  }
  const refs = portraitOrder(pair.firstCount, pair.secondCount);
  function person(subject: Person, index: number, side: string, numbers: number[]) {
    const ref = kling ? "@Element" + index : "primary likeness Image " + numbers[0] +
      (numbers.length > 1 ? ", additional views " + numbers.slice(1).join(", ") : "");
    const target = buildDirection(subject.body);
    const dna = subject.visualDna;
    const physique = target ? undefined : dna?.physique;
    const traits = kling
      ? [clip(dna?.face, target ? 95 : 125), clip(dna?.hairEyes, target ? 70 : 125), clip(dna?.distinctiveFeatures, 55), clip(physique, 35)].filter(Boolean).join(" ")
      : [dna?.face,dna?.hairEyes,physique,dna?.distinctiveFeatures]
        .map(t => clip(t, 380)).filter(Boolean).join(" ");
    const describe = (item: Selection | undefined) => item && [item.name,item.description].filter(Boolean).join(". ");
    return [
      "Persona " + index + " (" + ref + "), viewer's " + side + ". " + traits + " " + (target || "Match original build."),
      "Outfit: " + (clip(describe(subject.wardrobe), kling ? 205 : 1050) || "editorial styling"),
    ].join("\n");
  }
  const last = pair.firstCount + pair.secondCount + 1;
  const guide = scene.hasLocation
    ? (kling ? "@Image" : "Image " + last) + " is the setting and light only. Ignore any people in it."
    : kling ? "@Image1 matches @Element1. @Image2 matches @Element2. Faces only." : "";
  return [
    kling ? "Full-body photo of two adults, shoes visible. Match each face and hair to its own element. Never blend or swap features. Ignore reference outfits, poses and backgrounds." :
    "One full-body photograph of exactly two adults. Image 1 and Image 2 show DIFFERENT people. Match both faces equally, keeping the original facial structure, hair color and age of each. Never average or swap faces. Ignore reference outfits, poses and backgrounds. Both faces clearly visible, shoes in frame, no collage.",
    grok ? grokFashionDirection(scene.wardrobe, pair.second.wardrobe) : editorialDirection(scene.wardrobe, pair.second.wardrobe),
    person(scene, 1, pair.firstSide, refs.first),
    person(pair.second, 2, pair.firstSide === "left" ? "right" : "left", refs.second),
    "Shared pose for both people, keeping assigned sides: " + sharedInteraction(pair.interaction),
    pairExpression(sharedInteraction(pair.interaction), scene.take),
    "Shared setting: " + (clip(scene.environment && [scene.environment.name,scene.environment.description].join(". "), kling ? 180 : 1200) || "coherent editorial scene"),
    guide,
  ].filter(Boolean).join("\n");
}
