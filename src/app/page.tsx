
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Profile = {
  scene?: string;
  pose?: string;
  images?: string[];
  visualDna?: {
    face?: string;
    hairEyes?: string;
    physique?: string;
    distinctiveFeatures?: string;
    identityLock?: string;
  };
  visualSheet?: Record<string, string>;
};

type Identity = {
  id: string;
  name: string;
  profile_json: Profile;
  created_at: string;
};

type ReferenceImage = {
  id: string;
  name: string;
  file: File;
  preview: string;
};

type LibraryItem = {
  id: string;
  name: string;
  description: string;
  created_at: string;
};

type SavedImage = {
  path: string;
  url: string;
};

function sceneReferencePaths(identity: Identity, views: { id: string }[]) {
  const profile = identity.profile_json;
  const approved = new Set(
    views.map(({ id }) => profile?.visualSheet?.[id])
      .filter((path): path is string => !!path)
  );
  const originals = [...new Set(profile?.images ?? [])]
    .filter((path) => path && !approved.has(path));

  // Reserve a slot for each approved view, keeping originals first.
  return [...originals.slice(0, 12 - approved.size), ...approved].slice(0, 12);
}

const destinations = [
  { key: "identidades", title: "Identidades", hint: "Perfiles, referencias y fichas visuales" },
  { key: "escenas", title: "Crear escena", hint: "Combina una identidad, vestuario, pose y ambiente" },
  { key: "galeria", title: "Galería", hint: "Imágenes y prompts por identidad" },
  { key: "vestuarios", title: "Vestuarios", hint: "conjunto", icon: "M9 6a3 3 0 1 1 3 3v2L2 18v1h20v-1l-10-7" },
  { key: "poses", title: "Poses", hint: "pose", icon: "M14 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0M4 6l8 3 8-3M12 9l-1 6-5 6m5-6 6 2 1 5" },
  { key: "ambientes", title: "Ambientes", hint: "ambiente", icon: "M2 20l7-10 4 6 3-4 6 8H2ZM19 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0" },
] as const;

type Section = "inicio" | (typeof destinations)[number]["key"];

function Cover({ section }: { section: Section }) {
  return (
    <svg className="studio-cover" viewBox="0 0 360 160" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      {section === "identidades" ? (
        <>
          <rect width="360" height="160" fill="#dfb799"/>
          <circle cx="193" cy="94" r="85" fill="#f6dcc0"/>
          <path fill="#86503e" d="M35 170Q42 130 104 110T139 40Q157 0 197 21L200 125L157 170Z"/>
          <path fill="#402d29" d="M78 168Q92 123 138 113Q156 106 150 91C104 47 143 8 179 12C209 13 229 27 229 55L242 76Q243 79 232 80L234 87L229 90L232 93L228 98Q231 114 207 107Q196 137 267 164Z"/>
          <path d="M213 29Q167 36 176 80T126 135M224 57Q212 53 203 61M209 66l11 2 5-3M206 107Q192 102 185 91M169 63Q153 57 163 79L172 82M176 16Q117 47 150 87" stroke="#d5a589" fill="none"/>
          <circle cx="169" cy="91" r="10" stroke="#f5cd8f" strokeWidth="2" fill="none"/>
        </>
      ) : section === "escenas" ? (
        <>
          <rect width="360" height="160" fill="#434c41"/>
          <path fill="#222f2a" d="M0 0h204L21 160H0zM360 0v160H240Z"/>
          <path fill="#c79568" d="M99 160V91a81 81 0 0 1 162 0v69Z"/>
          <path fill="#f3d9b4" d="M111 160V91a75 75 0 0 1 150 0v69Z"/>
          <circle cx="209" cy="68" r="23" fill="#d87a4e"/>
          <path fill="#a69d77" d="M111 86q25-14 59 3t91-5v76H111Z"/>
          <path fill="#607465" d="M111 111q40-2 73-15t77-28v92H111Z"/>
          <path fill="#283d36" d="M111 105q39-14 150 35v20H111Z"/>
          <path stroke="#ffe4b7" fill="none" d="M25 38V19h20m270 0h20v19M25 122v19h20m270 0h20v-19"/>
        </>
      ) : (
        <>
          <rect width="360" height="160" fill="#c3c6b7"/>
          <path fill="#a0a996" d="M0 160L213 0h147v160Z"/>
          <g transform="rotate(-13 150 80)">
            <rect x="83" y="22" width="122" height="139" fill="#f6efdc"/>
            <path fill="#894e36" d="M91 30h106v107H91z"/>
            <circle cx="127" cy="65" r="22" fill="#f1c794"/>
            <path fill="#cc845b" d="M91 98l106-39v78H91Z"/>
          </g>
          <g transform="rotate(10 211 80)">
            <rect x="157" y="9" width="119" height="139" fill="#fff9ec"/>
            <path fill="#34433a" d="M165 17h103v109H165z"/>
            <circle cx="222" cy="63" r="31" fill="#c3c6af"/>
            <path fill="#dfaa79" d="M165 126V94l103-55v87Z"/>
            <path fill="#794734" d="M165 126V75q41 3 103 51Z"/>
          </g>
        </>
      )}
    </svg>
  );
}

export default function Home() {
  const router = useRouter();
  const [userId, setUserId] = useState("");
  const [identities, setIdentities] = useState<Identity[]>([]);
  const [wardrobes, setWardrobes] = useState<LibraryItem[]>([]);  
  const [wardrobeName, setWardrobeName] = useState("");
  const [wardrobeDescription, setWardrobeDescription] = useState("");
  
  const [wardrobeImage, setWardrobeImage] = useState<File | null>(null);
  const [analyzingWardrobe, setAnalyzingWardrobe] = useState(false);
  const [wardrobeAnalysisError, setWardrobeAnalysisError] = useState("");
  const [environmentImage, setEnvironmentImage] = useState<File | null>(null);
  const [analyzingEnvironment, setAnalyzingEnvironment] = useState(false);
  const [environmentAnalysisError, setEnvironmentAnalysisError] = useState("");
  const [poseImage, setPoseImage] = useState<File | null>(null);
  const [analyzingPose, setAnalyzingPose] = useState(false);
  const [poseAnalysisError, setPoseAnalysisError] = useState("");
  const [poseName, setPoseName] = useState("");
  const [poseDescription, setPoseDescription] = useState("");
  const [environmentName, setEnvironmentName] = useState("");
  const [environmentDescription, setEnvironmentDescription] = useState("");
  const [selectedWardrobeId, setSelectedWardrobeId] = useState("");
  const [selectedPoseId, setSelectedPoseId] = useState("");
  const [selectedEnvironmentId, setSelectedEnvironmentId] = useState("");
  const [selectedIdentityId, setSelectedIdentityId] = useState("");
  const [section, setSection] = useState<Section>("inicio");
  const [galleryId, setGalleryId] = useState("");
  const galleryIdentity = identities.find((item) => item.id === galleryId);
  const [expandedGeneration, setExpandedGeneration] = useState<{
  image: string;
  prompt: string;
  } | null>(null);
  const [combinedPrompt, setCombinedPrompt] = useState("");
  const [generatedImage, setGeneratedImage] = useState("");
  const [generationHistory, setGenerationHistory] = useState<
  {
    id: string;
    identityId: string;
    image: string;
    prompt: string;
    createdAt: string;
  }[]
  >([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [savingGeneration, setSavingGeneration] = useState(false);
  const [expandedImage, setExpandedImage] = useState("");
  
  const [showLargeImage, setShowLargeImage] = useState(false);
  const [sheetView, setSheetView] = useState("face-front");
  const sheetViews = [
  { id: "face-front", label: "1. Rostro frontal", prompt: "close-up frontal del rostro, mirada directa y expresión neutra" },
  { id: "face-left-three-quarter", label: "2. Rostro tres cuartos izquierdo", prompt: "primer plano del rostro en ángulo tres cuartos hacia la izquierda" },
  { id: "face-right-three-quarter", label: "3. Rostro tres cuartos derecho", prompt: "primer plano del rostro en ángulo tres cuartos hacia la derecha" },
  { id: "face-left-profile", label: "4. Perfil izquierdo", prompt: "perfil izquierdo del rostro, nariz y mandíbula claramente visibles" },
  { id: "face-right-profile", label: "5. Perfil derecho", prompt: "perfil derecho del rostro, nariz y mandíbula claramente visibles" },
  { id: "body-front", label: "6. Cuerpo frontal", prompt: "vista frontal de cuerpo entero, postura neutral y brazos ligeramente separados" },
  { id: "body-side", label: "7. Cuerpo lateral", prompt: "vista lateral de cuerpo entero, postura natural y neutral" },
  { id: "body-back", label: "8. Cuerpo posterior", prompt: "vista posterior de cuerpo entero, postura neutral" },
  ];
  const [sheetImage, setSheetImage] = useState("");
  const [sheetImages, setSheetImages] = useState<
  { view: string; image: string }[]
  >([]);
  const [savedSheetImages, setSavedSheetImages] = useState<
  { view: string; image: string }[]
  >([]);
  const [sheetGenerating, setSheetGenerating] = useState(false);
  const [sheetError, setSheetError] = useState("");
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [imageError, setImageError] = useState("");
  const [poses, setPoses] = useState<LibraryItem[]>([]);
  const [environments, setEnvironments] = useState<LibraryItem[]>([]);
  const [selectedIdentity, setSelectedIdentity] =
    useState<Identity | null>(null);
  const sceneHistory = generationHistory.filter(
    (item) => item.identityId === selectedIdentityId
  );
  const identityHistory = generationHistory.filter(
    (item) => item.identityId === galleryId
  );
  const [savedImages, setSavedImages] = useState<SavedImage[]>([]);
  const [loadingImages, setLoadingImages] = useState(false);
  const [identityName, setIdentityName] = useState("");
  const [scene, setScene] = useState("Editorial elegante");
  const [pose, setPose] = useState("De pie, desenfadada");
  const [references, setReferences] = useState<ReferenceImage[]>([]);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editScene, setEditScene] = useState("Editorial elegante");
  const [editPose, setEditPose] = useState("De pie, desenfadada");
  const [extraReferences, setExtraReferences] = useState<File[]>([]);
  const [savingEdits, setSavingEdits] = useState(false);
  const [masterPrompt, setMasterPrompt] = useState("");
  const [sceneWardrobe, setSceneWardrobe] = useState("");
  const [scenePose, setScenePose] = useState("");
  const [sceneEnvironment, setSceneEnvironment] = useState("");
  const [sceneLighting, setSceneLighting] = useState("");
  const [editFace, setEditFace] = useState("");
  const [editHairEyes, setEditHairEyes] = useState("");
  const [editPhysique, setEditPhysique] = useState("");
  const [editDistinctiveFeatures, setEditDistinctiveFeatures] = useState("");
  const [editIdentityLock, setEditIdentityLock] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [analyzingIdentity, setAnalyzingIdentity] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [analysisReady, setAnalysisReady] = useState(false);

async function saveWardrobe() {
  if (!supabase || !userId) {
    setMessage("Inicia sesión para guardar el vestuario.");
    return;
  }

  const name = wardrobeName.trim();
  const description = wardrobeDescription.trim();

  if (!name) {
    setMessage("Escribe un nombre para el vestuario.");
    return;
  }

  setSaving(true);
  setMessage("");

  const { data, error } = await supabase
    .from("wardrobes")
    .insert({
      owner_id: userId,
      name,
      description,
    })
    .select("id, name, description, created_at")
    .single();

  setSaving(false);

  if (error) {
    setMessage("No se pudo guardar el vestuario: " + error.message);
    return;
  }

  setWardrobes((current) => [data as LibraryItem, ...current]);
  setWardrobeName("");
  setWardrobeDescription("");
  setMessage("Vestuario guardado correctamente.");
}
  

async function analyzeWardrobe() {
  if (!wardrobeImage) {
    setWardrobeAnalysisError("Primero selecciona una imagen de vestuario.");
    return;
  }

  setAnalyzingWardrobe(true);
  setWardrobeAnalysisError("");
  setMessage("");

  try {
    if (wardrobeImage.size > 7 * 1024 * 1024) {
      throw new Error("La imagen debe pesar menos de 7 MB.");
    }

    const imageDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        if (typeof reader.result === "string") {
          resolve(reader.result);
        } else {
          reject(new Error("No se pudo leer la imagen."));
        }
      };

      reader.onerror = () => reject(new Error("Error al leer la imagen."));
      reader.readAsDataURL(wardrobeImage);
    });

    const response = await fetch("/api/analyze-wardrobe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: imageDataUrl }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "No se pudo analizar el vestuario.");
    }

    setWardrobeName(result.wardrobe.name ?? "");
    setWardrobeDescription(result.wardrobe.description ?? "");
    setMessage("Análisis terminado. Revisa la descripción antes de guardar.");
  } catch (error: unknown) {
    setWardrobeAnalysisError(
      error instanceof Error
        ? error.message
        : "No se pudo analizar el vestuario."
    );
  } finally {
    setAnalyzingWardrobe(false);
  }
}

async function savePose() {
  if (!supabase || !userId) {
    setMessage("Inicia sesión para guardar la pose.");
    return;
  }

  const name = poseName.trim();
  const description = poseDescription.trim();

  if (!name) {
    setMessage("Escribe un nombre para la pose.");
    return;
  }

  setSaving(true);
  setMessage("");

  const { data, error } = await supabase
    .from("poses")
    .insert({
      owner_id: userId,
      name,
      description,
    })
    .select("id, name, description, created_at")
    .single();

  setSaving(false);

  if (error) {
    setMessage("No se pudo guardar la pose: " + error.message);
    return;
  }

  setPoses((current) => [data as LibraryItem, ...current]);
  setPoseName("");
  setPoseDescription("");
  setMessage("Pose guardada correctamente.");
}


async function analyzePose() {
  if (!poseImage) {
    setPoseAnalysisError("Primero selecciona una imagen de referencia de la pose.");
    return;
  }

  setAnalyzingPose(true);
  setPoseAnalysisError("");
  setMessage("");

  try {
    if (poseImage.size > 7 * 1024 * 1024) {
      throw new Error("La imagen debe pesar menos de 7 MB.");
    }

    const imageDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        if (typeof reader.result === "string") {
          resolve(reader.result);
        } else {
          reject(new Error("No se pudo leer la imagen."));
        }
      };

      reader.onerror = () => reject(new Error("Error al leer la imagen."));
      reader.readAsDataURL(poseImage);
    });

    const response = await fetch("/api/analyze-pose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: imageDataUrl }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "No se pudo analizar la pose.");
    }

    setPoseName(result.pose.name ?? "");
    setPoseDescription(result.pose.description ?? "");
    setMessage("Análisis de pose terminado. Revisa la descripción antes de guardar.");
  } catch (error: unknown) {
    setPoseAnalysisError(
      error instanceof Error
        ? error.message
        : "No se pudo analizar la pose."
    );
  } finally {
    setAnalyzingPose(false);
  }
}

async function saveEnvironment() {
  if (!supabase || !userId) {
    setMessage("Inicia sesión para guardar el ambiente.");
    return;
  }

  const name = environmentName.trim();
  const description = environmentDescription.trim();

  if (!name) {
    setMessage("Escribe un nombre para el ambiente.");
    return;
  }

  setSaving(true);
  setMessage("");

  const { data, error } = await supabase
    .from("environments")
    .insert({
      owner_id: userId,
      name,
      description,
    })
    .select("id, name, description, created_at")
    .single();

  setSaving(false);

  if (error) {
    setMessage("No se pudo guardar el ambiente: " + error.message);
    return;
  }

  setEnvironments((current) => [data as LibraryItem, ...current]);
  setEnvironmentName("");
  setEnvironmentDescription("");
  setMessage("Ambiente guardado correctamente.");
}


async function analyzeEnvironment() {
  if (!environmentImage) {
    setEnvironmentAnalysisError(
      "Primero selecciona una imagen del entorno."
    );
    return;
  }

  setAnalyzingEnvironment(true);
  setEnvironmentAnalysisError("");
  setMessage("");

  try {
    if (environmentImage.size > 7 * 1024 * 1024) {
      throw new Error("La imagen debe pesar menos de 7 MB.");
    }

    const imageDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        if (typeof reader.result === "string") {
          resolve(reader.result);
        } else {
          reject(new Error("No se pudo leer la imagen."));
        }
      };

      reader.onerror = () => reject(new Error("Error al leer la imagen."));
      reader.readAsDataURL(environmentImage);
    });

    const response = await fetch("/api/analyze-environment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: imageDataUrl }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error || "No se pudo analizar el entorno."
      );
    }

    setEnvironmentName(result.environment.name ?? "");
    setEnvironmentDescription(result.environment.description ?? "");
    setMessage(
      "Análisis del entorno terminado. Revisa la descripción antes de guardar."
    );
  } catch (error: unknown) {
    setEnvironmentAnalysisError(
      error instanceof Error
        ? error.message
        : "No se pudo analizar el entorno."
    );
  } finally {
    setAnalyzingEnvironment(false);
  }
}


function generateCombinedPrompt() {
  const identity = identities.find(
    (item) => item.id === selectedIdentityId
  );

  const wardrobe = wardrobes.find(
    (item) => item.id === selectedWardrobeId
  );

  const pose = poses.find(
    (item) => item.id === selectedPoseId
  );

  const environment = environments.find(
    (item) => item.id === selectedEnvironmentId
  );

  if (!identity) {
    setMessage("Selecciona una identidad.");
    return;
  }

  const visualDna = identity.profile_json?.visualDna;

  const sections = [
    "MASTER IDENTITY LOCK — HIGH-FIDELITY SCENE GENERATION",
    "",
    "1. ABSOLUTE IDENTITY PRIORITY",
    `Subject identity: ${identity.name}.`,
    "Preserve the established identity consistently across the entire image.",
    "Do not redesign, beautify, reinterpret, or replace the subject's facial or bodily characteristics.",
    "Maintain natural facial geometry, eye shape and spacing, nose structure, lip shape, jawline, hairline, distinctive marks, and natural asymmetry wherever visible in the references.",
    "Maintain established body proportions and natural anatomy. Clothing, pose, perspective, lighting, and environment must adapt to the subject rather than redefine the subject.",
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
"Preserve the established anatomical proportions of the subject across every pose, camera angle, wardrobe, and environment.",
"TORSO AND SKELETAL PROPORTIONS: Maintain shoulder width, clavicle structure, ribcage proportions, torso length, natural waist position, pelvic structure, and the established waist-to-hip relationship.",
"LOWER BODY ANATOMY: Preserve the established thigh proportions, inner-thigh spacing, outer-thigh contour, knee width and placement, patella structure, calf circumference, calf projection, ankle proportions, and leg-length ratios.",
"LEG SILHOUETTE: Maintain the subject's established natural leg shape and proportions. Do not artificially increase thigh volume, quadriceps definition, calf size, or gluteal projection.",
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

  setCombinedPrompt(sections.filter(Boolean).join("\n"));
  setMessage("Prompt maestro combinado generado correctamente.");
}

async function analyzeIdentity() {
  const client = supabase;
  const paths = selectedIdentity?.profile_json?.images?.slice(0, 3) ?? [];
  if (!client || !paths.length || analyzingIdentity) return;

  setAnalyzingIdentity(true);
  setAnalysisReady(false);
  setAnalysisError("");
  setMessage("");

  try {
    const bucket = client.storage.from("identity-references");
    const referenceImages = await Promise.all(
      paths.map(async (path, index) => {
        const { data, error } = await bucket.createSignedUrl(path, 3600);
        if (error || !data?.signedUrl) {
          throw new Error(`No se pudo acceder a la referencia ${index + 1}. Revisa tu sesión y la fotografía guardada.`);
        }
        return data.signedUrl;
      })
    );

    const response = await fetch("/api/analyze-identity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ referenceImages }),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
      throw new Error(data?.error || (response.status === 504
        ? "El análisis tardó demasiado. Inténtalo de nuevo."
        : `El análisis no devolvió una respuesta válida (HTTP ${response.status}).`));
    }

    const visualDna = data.visualDna;

    if (
      !visualDna ||
      typeof visualDna.face !== "string" ||
      typeof visualDna.hairEyes !== "string" ||
      typeof visualDna.physique !== "string" ||
      typeof visualDna.distinctiveFeatures !== "string" ||
      typeof visualDna.identityLock !== "string"
    ) {
      throw new Error("La respuesta de la IA no contiene todos los campos esperados.");
    }

    if (!Object.values(visualDna).some((value) => typeof value === "string" && value.trim())) {
      throw new Error("No se detectaron rasgos visibles. Revisa las referencias.");
    }
    setAnalysisReady(true);
    setEditFace(visualDna.face);
    setEditHairEyes(visualDna.hairEyes);
    setEditPhysique(visualDna.physique);
    setEditDistinctiveFeatures(visualDna.distinctiveFeatures);
    setEditIdentityLock(visualDna.identityLock);

  } catch (error) {
    setAnalysisError(error instanceof Error && !(error instanceof TypeError)
      ? error.message
      : "No se pudo conectar con el servicio de análisis. Revisa tu conexión.");
  } finally {
    setAnalyzingIdentity(false);
  }
}


async function generateSheetImage() {
  if (!selectedIdentity) {
    setSheetError("Selecciona primero una identidad.");
    return;
  }

  const view = sheetViews.find((item) => item.id === sheetView);

  if (!view) {
    setSheetError("Selecciona una toma válida.");
    return;
  }

  if (savedImages.length === 0) {
    setSheetError("Esta identidad no tiene referencias cargadas.");
    return;
  }

  setSheetGenerating(true);
  setSheetError("");
  setSheetImage("");

  try {
    const visualDna = selectedIdentity.profile_json?.visualDna;

    const identityDescription = [
      visualDna?.face && `Rostro: ${visualDna.face}`,
      visualDna?.hairEyes && `Cabello y ojos: ${visualDna.hairEyes}`,
      visualDna?.physique && `Constitución: ${visualDna.physique}`,
      visualDna?.distinctiveFeatures &&
        `Rasgos distintivos: ${visualDna.distinctiveFeatures}`,
      visualDna?.identityLock &&
        `Conservación de identidad: ${visualDna.identityLock}`,
    ]
      .filter(Boolean)
      .join("\n");

    const prompt = [
      "Create one photorealistic character identity reference photograph.",
      "Use the supplied original reference photos as the primary visual source.",
      "Preserve the same adult person's recognizable facial features, hair, eye color, skin tone and visible body proportions.",
      "Do not invent a different person or combine multiple identities.",
      "Neutral studio lighting, plain light gray background, realistic anatomy, no text, no collage, no watermark.",
      `Requested view: ${view.prompt}.`,
      identityDescription
        ? `Additional visual identity description:\n${identityDescription}`
        : "",
      view.id.startsWith("body-")
        ? "Full body visible from head to feet, wearing simple opaque fitted neutral clothing."
        : "Head and face clearly visible, shoulders included, no extreme perspective.",
    ]
      .filter(Boolean)
      .join("\n\n");

    const response = await fetch("/api/generate-image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt,
        referenceImages: savedImages.slice(0, 4).map((image) => image.url),
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "No se pudo generar la toma.");
    }

    if (typeof data.image !== "string" || !data.image.startsWith("data:image/")) {
      throw new Error("La respuesta no contiene una imagen válida.");
    }

    setSheetImage(data.image);
  } catch (error) {
    setSheetError(
      error instanceof Error
        ? error.message
        : "No se pudo generar la toma."
    );
  } finally {
    setSheetGenerating(false);
  }
}


async function approveSheetImage() {
  if (!supabase || !userId || !selectedIdentity || !sheetImage) {
    setSheetError("No se puede guardar la toma en este momento.");
    return;
  }

  const view = sheetViews.find((item) => item.id === sheetView);

  if (!view) {
    setSheetError("Selecciona una toma válida.");
    return;
  }

  setSheetGenerating(true);
  setSheetError("");

  try {
    const response = await fetch(sheetImage);

    if (!response.ok) {
      throw new Error("No se pudo preparar la imagen aprobada.");
    }

    const blob = await response.blob();

    if (blob.type !== "image/jpeg" || blob.size > 10 * 1024 * 1024) {
      throw new Error("La imagen debe ser JPEG y pesar como máximo 10 MB.");
    }

    const path = `${userId}/${selectedIdentity.id}/visual-sheet/${view.id}-${crypto.randomUUID()}.jpg`;

    const { error: uploadError } = await supabase.storage
      .from("identity-references")
      .upload(path, blob, {
        contentType: "image/jpeg",
        upsert: false,
      });

    if (uploadError) throw uploadError;

    const currentSheet = selectedIdentity.profile_json?.visualSheet ?? {};
    const updatedSheet = {
      ...currentSheet,
      [view.id]: path,
    };

    const updatedProfile = {
      ...selectedIdentity.profile_json,
      visualSheet: updatedSheet,
    };

    const { data, error } = await supabase
      .from("identities")
      .update({ profile_json: updatedProfile })
      .eq("id", selectedIdentity.id)
      .select("id, name, profile_json, created_at")
      .single();

    if (error) {
      await supabase.storage.from("identity-references").remove([path]);
      throw error;
    }

    setSelectedIdentity(data as Identity);
    setIdentities((previous) =>
      previous.map((identity) =>
        identity.id === data.id ? (data as Identity) : identity
      )
    );

    setSheetImages((current) => [
      ...current.filter((item) => item.view !== view.id),
      { view: view.id, image: sheetImage },
    ]);

    setSheetImage("");
    setSheetError("");
    setMessage("Toma aprobada y guardada correctamente.");
  } catch (error) {
    setSheetError(
      error instanceof Error
        ? error.message
        : "No se pudo guardar la toma aprobada."
    );
  } finally {
    setSheetGenerating(false);
  }
}
  
  async function generateImage() {
    if (!combinedPrompt.trim()) {
      setImageError("Primero genera un prompt combinado.");
      return;
    }

    const identity = identities.find((item) => item.id === selectedIdentityId);
    const client = supabase;
    if (!identity || !client || !userId) {
      setImageError("Inicia sesión y selecciona una identidad disponible.");
      return;
    }

    const paths = sceneReferencePaths(identity, sheetViews);
    if (!paths.length) {
      setImageError("La identidad seleccionada no tiene referencias guardadas.");
      return;
    }

    setIsGeneratingImage(true);
    setImageError("");
    setGeneratedImage("");

    
    try {
      const bucket = client.storage.from("identity-references");
      const referenceImages = await Promise.all(
        paths.map(async (path) => {
          const { data, error } = await bucket.createSignedUrl(path, 60 * 60);
          if (error || !data?.signedUrl) {
            throw new Error("No se pudieron cargar todas las referencias. Inténtalo de nuevo.");
          }
          return data.signedUrl;
        })
      );

      const response = await fetch("/api/generate-image", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ prompt: combinedPrompt, referenceImages }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "No se pudo generar la imagen.");
      }

      
setGeneratedImage(data.image);
setSavingGeneration(true);

try {
  const imageResponse = await fetch(data.image);

  if (!imageResponse.ok) {
    throw new Error("No se pudo preparar la imagen para guardarla.");
  }

  const imageBlob = await imageResponse.blob();

  if (
    !["image/jpeg", "image/png", "image/webp"].includes(imageBlob.type) ||
    imageBlob.size > 10 * 1024 * 1024
  ) {
    throw new Error("La imagen debe ser JPEG, PNG o WebP y pesar como máximo 10 MB.");
  }

  if (!supabase || !userId) {
    throw new Error("Inicia sesión para guardar la imagen.");
  }

  const extensionByType: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  };

  const path =
    `${userId}/generations/${crypto.randomUUID()}.${extensionByType[imageBlob.type]}`;

  const { error: uploadError } = await supabase.storage
    .from("identity-references")
    .upload(path, imageBlob, {
      contentType: imageBlob.type,
      upsert: false,
    });

  if (uploadError) throw uploadError;

  const { data: saved, error: insertError } = await supabase
    .from("generations")
    .insert({
      owner_id: userId,
      identity_id: identity.id,
      image_path: path,
      prompt: combinedPrompt,
    })
    .select("id, prompt, created_at")
    .single();

  if (insertError) {
    await supabase.storage.from("identity-references").remove([path]);
    throw insertError;
  }

  const { data: signedImage, error: signedError } = await supabase.storage
    .from("identity-references")
    .createSignedUrl(path, 60 * 60);

  if (signedError || !signedImage?.signedUrl) {
    throw new Error("La imagen se guardó, pero no se pudo crear su vista previa.");
  }

  setGeneratedImage(signedImage.signedUrl);

  setGenerationHistory((current) => [
    {
      id: saved.id,
      identityId: identity.id,
      image: signedImage.signedUrl,
      prompt: saved.prompt,
      createdAt: saved.created_at,
    },
    ...current,
  ]);

  setMessage("Imagen generada y guardada en el historial.");
} catch (saveError) {
  setMessage(
    `La imagen se generó, pero no se pudo completar su guardado: ${
      saveError instanceof Error
        ? saveError.message
        : "Error desconocido."
    }`
  );
} finally {
  setSavingGeneration(false);
}

    } catch (error) {
      setImageError(
        error instanceof Error
          ? error.message
          : "Ocurrió un error al generar la imagen."
      );
    } finally {
      setIsGeneratingImage(false);
    }
  }

  useEffect(() => {

    let active = true;

    async function initialize() {
      if (!supabase) {
        if (active) {
          setMessage("Falta configurar la conexión con Supabase.");
          setLoading(false);
        }
        return;
      }

      const { data, error } = await supabase.auth.getUser();

      if (!active) return;

      if (error || !data.user) {
        router.replace("/login");
        return;
      }

      setUserId(data.user.id);

      const { data: rows, error: loadError } = await supabase
        .from("identities")
        .select("id, name, profile_json, created_at")
        .order("created_at", { ascending: false });

      if (!active) return;

      if (loadError) {
        setMessage("No se pudieron cargar las identidades: " + loadError.message);
      } else {
        setIdentities((rows ?? []) as Identity[]);
      }
  
const [wardrobesResult, posesResult, environmentsResult] =
  await Promise.all([
    supabase
      .from("wardrobes")
      .select("id, name, description, created_at")
      .order("created_at", { ascending: false }),
    supabase
      .from("poses")
      .select("id, name, description, created_at")
      .order("created_at", { ascending: false }),
    supabase
      .from("environments")
      .select("id, name, description, created_at")
      .order("created_at", { ascending: false }),
  ]);

if (!active) return;

if (wardrobesResult.error || posesResult.error || environmentsResult.error) {
  setMessage("Las identidades se cargaron, pero hubo un problema al cargar las bibliotecas.");
} else {
  setWardrobes((wardrobesResult.data ?? []) as LibraryItem[]);
  setPoses((posesResult.data ?? []) as LibraryItem[]);
  setEnvironments((environmentsResult.data ?? []) as LibraryItem[]);
}

     setLoading(false);
    }

    initialize();

    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    let active = true;

    async function loadPrivateImages() {
      setSavedImages([]);

      if (!supabase || !selectedIdentity) return;

      setLoadingImages(true);

      try {
        const paths = selectedIdentity.profile_json?.images ?? [];

        const results = await Promise.all(
          paths.map(async (path) => {
            const { data, error } = await supabase!
              .storage
              .from("identity-references")
              .createSignedUrl(path, 60 * 60);

            if (error || !data?.signedUrl) {
              return null;
            }

            return {
              path,
              url: data.signedUrl,
            };
          })
        );

        if (active) {
          setSavedImages(
            results.filter((item): item is SavedImage => item !== null)
          );
        }
      } finally {
        if (active) setLoadingImages(false);
      }
    }

    loadPrivateImages();
    loadSavedSheetImages();

    return () => {
      active = false;
    };
  }, [selectedIdentity]);

  useEffect(() => {
    function navigate() {
      const key = window.location.hash.slice(1);
      setSection(destinations.find((entry) => entry.key === key)?.key ?? "inicio");
      setShowLargeImage(false);
      setExpandedImage("");
      setMessage("");
      window.scrollTo(0, 0);
    }
    navigate();
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);

  useEffect(() => {
    if (section !== "galeria" || !galleryIdentity || !userId) return;
    let active = true;
    void loadGenerationHistory(galleryIdentity.id, () => active);
    return () => { active = false; };
  }, [section, galleryIdentity, userId]);
async function loadSavedSheetImages() {
  if (!supabase || !selectedIdentity) {
    setSavedSheetImages([]);
    return;
  }

  const sheet = selectedIdentity.profile_json?.visualSheet ?? {};
  const entries = Object.entries(sheet);

  const results = await Promise.all(
    entries.map(async ([view, path]) => {
      const { data, error } = await supabase!
        .storage
        .from("identity-references")
        .createSignedUrl(path, 60 * 60);

      if (error || !data?.signedUrl) return null;

      return {
        view,
        image: data.signedUrl,
      };
    })
  );

  setSavedSheetImages(
    results.filter(
      (item): item is { view: string; image: string } => item !== null
    )
  );
}

async function loadGenerationHistory(identityId: string, active: () => boolean) {
  if (!supabase || !userId) {
    setGenerationHistory([]);
    return;
  }

  setLoadingHistory(true);

  try {
    const { data: rows, error } = await supabase
      .from("generations")
      .select("id, image_path, prompt, created_at")
      .eq("owner_id", userId)
      .eq("identity_id", identityId)
      .order("created_at", { ascending: false });

    if (error) throw error;

    const results = await Promise.all(
      (rows ?? []).map(async (item) => {
        const { data, error } = await supabase!
          .storage
          .from("identity-references")
          .createSignedUrl(item.image_path, 60 * 60);

        if (error || !data?.signedUrl) return null;

        return {
          id: item.id,
          identityId,
          image: data.signedUrl,
          prompt: item.prompt,
          createdAt: item.created_at,
        };
      })
    );

    if (!active()) return;
    setGenerationHistory(
      results.filter(
        (
          item
        ): item is {
          id: string;
          identityId: string;
          image: string;
          prompt: string;
          createdAt: string;
        } => item !== null
      )
    );
  } catch (error) {
    if (!active()) return;
    console.error("Error cargando el historial:", error);
    setMessage("No se pudo cargar el historial de imágenes.");
  } finally {
    if (active()) setLoadingHistory(false);
  }
}


async function downloadGeneration(item: {
  id: string;
  image: string;
  prompt: string;
  createdAt: string;
}) {
  try {
    const response = await fetch(item.image);

    if (!response.ok) {
      throw new Error("No se pudo recuperar la imagen.");
    }

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `identity-studio-${item.id}.jpg`;
    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(objectUrl);
  } catch (error) {
    console.error("Error descargando imagen:", error);
    setMessage("No se pudo descargar la imagen. Inténtalo de nuevo.");
  }
}

async function deleteGeneration(item: {
  id: string;
  image: string;
  prompt: string;
  createdAt: string;
}) {
  if (!supabase || !userId || !galleryIdentity) {
    setMessage("No se puede eliminar la imagen en este momento.");
    return;
  }

  const confirmed = window.confirm(
    "¿Quieres eliminar esta imagen de forma permanente? Esta acción no se puede deshacer."
  );

  if (!confirmed) return;

  try {
    const { data: row, error: readError } = await supabase
      .from("generations")
      .select("id, image_path")
      .eq("id", item.id)
      .eq("owner_id", userId)
      .eq("identity_id", galleryIdentity.id)
      .single();

    if (readError) throw readError;
    if (!row) throw new Error("No se encontró la generación.");

    const { error: deleteError } = await supabase
      .from("generations")
      .delete()
      .eq("id", item.id)
      .eq("owner_id", userId)
      .eq("identity_id", galleryIdentity.id);

    if (deleteError) throw deleteError;

    const { error: storageError } = await supabase.storage
      .from("identity-references")
      .remove([row.image_path]);

    setGenerationHistory((current) =>
      current.filter((generation) => generation.id !== item.id)
    );

    if (storageError) {
      setMessage(
        "Registro eliminado, pero no se pudo borrar el archivo: " +
          storageError.message
      );
      return;
    }

    setMessage("Imagen eliminada correctamente.");
  } catch (error) {
    setMessage(
      error instanceof Error
        ? error.message
        : "No se pudo eliminar la imagen."
    );
  }
}

async function deleteSavedSheetImage(view: string) {
  if (!supabase || !selectedIdentity || !userId) {
    setMessage("No se puede eliminar la toma en este momento.");
    return;
  }

  const confirmed = window.confirm(
    "¿Seguro que quieres eliminar esta toma de la ficha visual? Esta acción no se puede deshacer."
  );

  if (!confirmed) return;

  const currentSheet = selectedIdentity.profile_json?.visualSheet ?? {};
  const path = currentSheet[view];

  if (!path) {
    setMessage("No se encontró la ruta de esta toma guardada.");
    return;
  }

  setMessage("");

  try {

    const updatedSheet = { ...currentSheet };
    delete updatedSheet[view];

    const updatedProfile = {
      ...selectedIdentity.profile_json,
      visualSheet: updatedSheet,
    };

    const { data, error } = await supabase
      .from("identities")
      .update({ profile_json: updatedProfile })
      .eq("id", selectedIdentity.id)
      .select("id, name, profile_json, created_at")
      .single();

    if (error) throw error;
    const { error: removeError } = await supabase.storage
  .from("identity-references")
  .remove([path]);

if (removeError) {
  console.error("No se pudo borrar el archivo de la ficha visual:", removeError);
}

    setSelectedIdentity(data as Identity);

    setIdentities((previous) =>
      previous.map((identity) =>
        identity.id === data.id ? (data as Identity) : identity
      )
    );

    setSavedSheetImages((previous) =>
      previous.filter((item) => item.view !== view)
    );

    setSheetImages((previous) =>
      previous.filter((item) => item.view !== view)
    );

    setMessage("Toma eliminada correctamente.");
  } catch (error) {
    setMessage(
      error instanceof Error
        ? error.message
        : "No se pudo eliminar la toma."
    );
  }
}

  function addReferences(files: FileList | null) {
    if (!files) return;

    const remaining = Math.max(0, 12 - references.length);
    const selected = Array.from(files).slice(0, remaining);

    const newReferences = selected.map((file) => ({
      id: crypto.randomUUID(),
      name: file.name,
      file,
      preview: URL.createObjectURL(file),
    }));

    setReferences((previous) => [...previous, ...newReferences]);

    if (files.length > remaining) {
      setMessage("Puedes guardar hasta 12 imágenes por identidad.");
    } else {
      setMessage("");
    }
  }

  function removeReference(id: string) {
    const item = references.find((reference) => reference.id === id);
    if (item) URL.revokeObjectURL(item.preview);

    setReferences((previous) =>
      previous.filter((reference) => reference.id !== id)
    );
  }

function generateMasterPrompt(identity: Identity) {
  const profile = identity.profile_json;
  const dna = profile?.visualDna;

  const sections = [
    "MASTER IDENTITY LOCK — HIGH-FIDELITY VISUAL PROMPT",
    "",
    "IDENTITY",
    `Identity name: ${identity.name}`,
    "Use the supplied reference photographs as visual guidance for this identity.",
    "",
    "FACE AND IDENTITY",
    dna?.face?.trim() || "No facial description provided. Use the reference photographs as guidance.",
    "",
    "HAIR AND EYES",
    dna?.hairEyes?.trim() || "No hair or eye description provided. Use the reference photographs as guidance.",
    "",
    "PHYSIQUE AND PROPORTIONS",
    dna?.physique?.trim() || "No physique description provided. Preserve natural, reference-consistent proportions.",
    "",
    "DISTINCTIVE FEATURES",
    dna?.distinctiveFeatures?.trim() || "No distinctive features specified. Preserve visible identifying details from the references.",
    "",
    "IDENTITY PRESERVATION RULES",
    dna?.identityLock?.trim() || "Preserve the described identity consistently. Do not invent unsupported facial or physical traits.",
    "Wardrobe, pose, expression, lighting and environment must not redefine the underlying identity.",
    "",
    "SCENE CONFIGURATION",
    "",
    "WARDR?BE AND FOOTWEAR",
    sceneWardrobe.trim() || "Choose wardrobe and footwear appropriate to the scene.",
    "",
    "POSE, EXPRESSION AND ACTION",
    scenePose.trim() || profile?.pose || "De pie, desenfadada",
    "",
    "ENVIRONMENT",
    sceneEnvironment.trim() || profile?.scene || "Editorial elegante",
    "",
    "LIGHTING AND FRAMING",
    sceneLighting.trim() || "Professional editorial lighting and a well-composed full scene.",

    "REFERENCE GUIDANCE",
    `${profile?.images?.length ?? 0} reference image(s) are associated with this identity in the private library. Attach or select those images in the image-generation tool when needed; this text alone does not transmit them.`,
    "",
    "QUALITY",
    "Create a coherent, photorealistic image with natural skin texture, realistic anatomy, consistent facial features and physically plausible lighting.",
  ];

  setMasterPrompt(sections.join("\n"));
}
  
async function saveIdentityEdits() {
  if (!supabase || !selectedIdentity) return;

  const name = editName.trim();

  if (!name) {
    setMessage("Escribe un nombre para la identidad.");
    return;
  }

  const currentPaths = selectedIdentity.profile_json?.images ?? [];

  if (currentPaths.length + extraReferences.length > 12) {
    setMessage("El máximo permitido es de 12 fotografías.");
    return;
  }

  setSavingEdits(true);
  setMessage("");

  const uploadedPaths: string[] = [];

  try {
    for (const file of extraReferences) {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${userId}/${selectedIdentity.id}/${crypto.randomUUID()}-${safeName}`;

      const { error } = await supabase.storage
        .from("identity-references")
        .upload(path, file, {
          upsert: false,
          contentType: file.type || "application/octet-stream",
        });

      if (error) throw error;

      uploadedPaths.push(path);
    }


    const updatedProfile = {
    ...selectedIdentity.profile_json,
    scene: editScene,
    pose: editPose,
    images: [...currentPaths, ...uploadedPaths],
    visualDna: {
    ...selectedIdentity.profile_json?.visualDna,
    face: editFace,
    hairEyes: editHairEyes,
    physique: editPhysique,
    distinctiveFeatures: editDistinctiveFeatures,
    identityLock: editIdentityLock,
    },
   };

    const { data, error } = await supabase
      .from("identities")
      .update({
        name,
        profile_json: updatedProfile,
      })
      .eq("id", selectedIdentity.id)
      .select("id, name, profile_json, created_at")
      .single();

    if (error) throw error;

    setIdentities((previous) =>
      previous.map((identity) =>
        identity.id === data.id ? (data as Identity) : identity
      )
    );

    setSelectedIdentity(data as Identity);
    setExtraReferences([]);
    setEditing(false);
    setMessage("Identidad actualizada correctamente.");
  } catch (error) {
    if (uploadedPaths.length > 0) {
      await supabase.storage
        .from("identity-references")
        .remove(uploadedPaths);
    }

    setMessage(
      error instanceof Error
        ? "No se pudieron guardar los cambios: " + error.message
        : "Ocurrió un error al actualizar la identidad."
    );
  } finally {
    setSavingEdits(false);
  }
}

async function deleteReference(path: string) {
  if (!supabase || !selectedIdentity) return;

  const confirmed = window.confirm(
    "¿Quieres eliminar esta fotografía de forma permanente? Esta acción no se puede deshacer."
  );

  if (!confirmed) return;

  setMessage("");

  try {
    const currentPaths = selectedIdentity.profile_json?.images ?? [];

    if (!currentPaths.includes(path)) {
      setMessage("La fotografía ya no figura en esta identidad.");
      return;
    }

    const { error: deleteError } = await supabase.storage
      .from("identity-references")
      .remove([path]);

    if (deleteError) throw deleteError;

    const updatedProfile = {
      ...selectedIdentity.profile_json,
      images: currentPaths.filter((item) => item !== path),
    };

    const { data, error: updateError } = await supabase
      .from("identities")
      .update({ profile_json: updatedProfile })
      .eq("id", selectedIdentity.id)
      .select("id, name, profile_json, created_at")
      .single();

    if (updateError) {
      setMessage(
        "El archivo se eliminó, pero no se pudo actualizar la ficha. " +
        "Recarga la página antes de continuar."
      );
      return;
    }

    const updatedIdentity = data as Identity;

    setSelectedIdentity(updatedIdentity);
    setIdentities((previous) =>
      previous.map((identity) =>
        identity.id === updatedIdentity.id ? updatedIdentity : identity
      )
    );

    setMessage("Fotografía eliminada correctamente.");
  } catch (error) {
    setMessage(
      error instanceof Error
        ? "No se pudo eliminar la fotografía: " + error.message
        : "Ocurrió un error al eliminar la fotografía."
    );
  }
}

async function deleteIdentity() {
  if (!supabase || !selectedIdentity) return;

  const confirmed = window.confirm(
    `¿Eliminar "${selectedIdentity.name}" y todas sus fotografías? Esta acción no se puede deshacer.`
  );

  if (!confirmed) return;

  setMessage("Eliminando identidad y fotografías...");

  try {
    const paths = selectedIdentity.profile_json?.images ?? [];

    for (let i = 0; i < paths.length; i += 100) {
      const batch = paths.slice(i, i + 100);

      const { error: storageError } = await supabase.storage
        .from("identity-references")
        .remove(batch);

      if (storageError) throw storageError;
    }

    const { error: databaseError } = await supabase
      .from("identities")
      .delete()
      .eq("id", selectedIdentity.id);

    if (databaseError) {
      setMessage(
        "Las fotografías se eliminaron, pero no se pudo borrar el registro. Recarga la página antes de continuar."
      );
      return;
    }

    setIdentities((previous) =>
      previous.filter((identity) => identity.id !== selectedIdentity.id)
    );

    setSelectedIdentity(null);
    setSavedImages([]);
    setEditing(false);
    setMessage("Identidad eliminada correctamente.");
  } catch (error) {
    setMessage(
      error instanceof Error
        ? "No se pudo completar la eliminación: " + error.message
        : "Ocurrió un error al eliminar la identidad."
    );
  }
}

  async function createIdentity() {
    if (!supabase || !userId) {
      setMessage("No hay una sesión activa. Inicia sesión de nuevo.");
      return;
    }

    const name = identityName.trim();

    if (!name) {
      setMessage("Escribe un nombre para la identidad.");
      return;
    }

    if (references.length === 0) {
      setMessage("Añade al menos una imagen de referencia.");
      return;
    }

    setSaving(true);
    setMessage("");

    let createdId: string | null = null;
    const uploadedPaths: string[] = [];

    try {
      const { data: created, error: insertError } = await supabase
        .from("identities")
        .insert({
          owner_id: userId,
          name,
          profile_json: {
            scene,
            pose,
            images: [],
          },
        })
        .select("id, name, profile_json, created_at")
        .single();

      if (insertError) throw insertError;

      createdId = created.id;

      for (const reference of references) {
        const safeName = reference.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${userId}/${created.id}/${crypto.randomUUID()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from("identity-references")
          .upload(path, reference.file, {
            upsert: false,
            contentType: reference.file.type || "application/octet-stream",
          });

        if (uploadError) throw uploadError;

        uploadedPaths.push(path);
      }

      const { error: updateError } = await supabase
        .from("identities")
        .update({
          profile_json: {
            scene,
            pose,
            images: uploadedPaths,
          },
        })
        .eq("id", created.id);

      if (updateError) throw updateError;

      const savedIdentity: Identity = {
        ...created,
        profile_json: {
          scene,
          pose,
          images: uploadedPaths,
        },
      };

      setIdentities((previous) => [savedIdentity, ...previous]);
      references.forEach((reference) => URL.revokeObjectURL(reference.preview));
      setReferences([]);
      setIdentityName("");
      setMessage("Identidad guardada correctamente, incluidas sus imágenes.");
    } catch (error) {
      if (uploadedPaths.length > 0 && supabase) {
        await supabase.storage
          .from("identity-references")
          .remove(uploadedPaths);
      }

      if (createdId && supabase) {
        await supabase.from("identities").delete().eq("id", createdId);
      }

      setMessage(
        error instanceof Error
          ? "No se pudo guardar: " + error.message
          : "Ocurrió un error al guardar la identidad."
      );
    } finally {
      setSaving(false);
    }
  }

  async function signOut() {
    if (!supabase) return;

    const { error } = await supabase.auth.signOut();

    if (error) {
      setMessage("No se pudo cerrar sesión: " + error.message);
      return;
    }

    router.replace("/login");
  }


const downloadIdentitySheet = async () => {
  const requiredViews = [
    "face-front",
    "face-left-three-quarter",
    "face-right-three-quarter",
    "face-left-profile",
    "face-right-profile",
    "body-front",
    "body-side",
    "body-back",
  ];

  const orderedItems = requiredViews.map((view) =>
    savedSheetImages.find((item) => item.view === view)
  );

  if (orderedItems.some((item) => !item)) {
    setMessage("Necesitas guardar las ocho tomas antes de descargar la lámina.");
    return;
  }

  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");

    if (!ctx) {
      throw new Error("No se pudo crear el lienzo.");
    }

    canvas.width = 1600;
    canvas.height = 1070;

    ctx.fillStyle = "#f4f1eb";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#25221f";
    ctx.font = "bold 34px Arial";
    ctx.fillText("FICHA VISUAL DE IDENTIDAD", 40, 48);

    ctx.fillStyle = "#706961";
    ctx.font = "18px Arial";
    ctx.fillText("8 vistas de referencia aprobadas", 40, 80);

    const margin = 40;
    const gap = 20;
    const cardWidth = 365;
    const cardHeight = 440;
    const imageWidth = 341;
    const imageHeight = 360;
    const startY = 110;

    for (let i = 0; i < requiredViews.length; i++) {
      const item = orderedItems[i]!;

      const img = new Image();
      img.crossOrigin = "anonymous";

      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(
          new Error("No se pudo cargar una de las imágenes.")
        );
        img.src = item.image;
      });

      const col = i % 4;
      const row = Math.floor(i / 4);
      const x = margin + col * (cardWidth + gap);
      const y = startY + row * (cardHeight + 20);

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x, y, cardWidth, cardHeight);

      const scale = Math.min(
        imageWidth / img.width,
        imageHeight / img.height
      );

      const drawWidth = img.width * scale;
      const drawHeight = img.height * scale;
      const drawX = x + 12 + (imageWidth - drawWidth) / 2;
      const drawY = y + 12 + (imageHeight - drawHeight) / 2;

      ctx.drawImage(img, drawX, drawY, drawWidth, drawHeight);

      const label =
        sheetViews.find((view) => view.id === requiredViews[i])?.label ??
        requiredViews[i];

      ctx.fillStyle = "#25221f";
      ctx.font = "16px Arial";
      ctx.textAlign = "center";
      ctx.fillText(label, x + cardWidth / 2, y + 410);
      ctx.textAlign = "left";
    }

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) {
          resolve(result);
        } else {
          reject(new Error("No se pudo crear el archivo PNG."));
        }
      }, "image/png");
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "ficha-visual-identidad.png";
    link.click();

    URL.revokeObjectURL(url);
    setMessage("Ficha visual descargada correctamente.");
  } catch (error) {
    console.error("Error al descargar la ficha visual:", error);
    setMessage(
      "No se pudo exportar la lámina. Comprueba la carga y los permisos de las imágenes."
    );
  }
};

  const counts = { vestuarios: wardrobes.length, poses: poses.length, ambientes: environments.length };
  const current = destinations.find((entry) => entry.key === section);

  return (
    <main className="studio studio-app">
      <header className="topbar">
        <a className="studio-logo" href="#inicio" aria-label="Identity Studio, ir al inicio">
          <span className="brand-mark" aria-hidden="true">IS</span>
          <h1>IDENTITY STUDIO</h1>
        </a>
        <button type="button" className="studio-exit" onClick={signOut}>Salir</button>
      </header>

      {loading ? <p role="status">Cargando tu espacio…</p> : (
        <>
          {current ? (
            <nav className="studio-nav" aria-label="Secciones">
              <a href="#inicio">← Inicio</a>
              <select aria-label="Cambiar de sección" value={section}
                onChange={(event) => { window.location.hash = event.target.value; }}>
                {destinations.map(({ key, title }) => <option key={key} value={key}>{title}</option>)}
              </select>
            </nav>
          ) : (
            <section className="studio-home">
              <h2>Tu estudio</h2>
              <nav className="studio-cards" aria-label="Herramientas">
                {destinations.map(({ key, title, hint }) => key in counts ? null : (
                  <a key={key} href={`#${key}`}>
                    <Cover section={key} />
                    <div>
                      <span className="card-arrow" aria-hidden="true">↗</span>
                      <h3>{title}</h3>
                      <p>{hint}</p>
                    </div>
                  </a>
                ))}
              </nav>
              <h3 className="library-heading">Bibliotecas</h3>
              <nav className="studio-cards libraries" aria-label="Bibliotecas">
                {destinations.map((entry) => {
                  if (!("icon" in entry)) return null;
                  const count = counts[entry.key];
                  return (
                    <a key={entry.key} href={`#${entry.key}`}>
                      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round"><path d={entry.icon}/></svg>
                      <div>
                        <strong>{entry.title}</strong>
                        <p>{count} {entry.hint}{count === 1 ? "" : "s"}</p>
                      </div>
                      <span aria-hidden="true">→</span>
                    </a>
                  );
                })}
              </nav>
            </section>
          )}
          {message && <p className="studio-message" role="status">{message}</p>}
      <section hidden={section !== "vestuarios"} className="library-section">
        <h2>Biblioteca de vestuarios</h2>
        <p>Guarda conjuntos para reutilizarlos en futuras escenas.</p>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void saveWardrobe();
          }}
        >
        
<label htmlFor="wardrobe-image">Imagen de referencia del vestuario</label>
<input
  id="wardrobe-image"
  type="file"
  accept="image/jpeg,image/png,image/webp"
  onChange={(event) => {
    const file = event.currentTarget.files?.[0] ?? null;
    setWardrobeImage(file);
    setWardrobeAnalysisError("");
  }}
/>

<button
  type="button"
  onClick={analyzeWardrobe}
  disabled={!wardrobeImage || analyzingWardrobe}
>
  {analyzingWardrobe ? "Analizando vestuario..." : "Analizar vestuario"}
</button>

{wardrobeAnalysisError && (
  <p className="description">{wardrobeAnalysisError}</p>
  )}

          <label htmlFor="wardrobe-name">Nombre del vestuario</label>
          <input
            id="wardrobe-name"
            value={wardrobeName}
            onChange={(event) => setWardrobeName(event.target.value)}
            placeholder="Ej. Vestido rojo de gala"
            required
          />

          <label htmlFor="wardrobe-description">Descripción</label>
          <textarea
            id="wardrobe-description"
            value={wardrobeDescription}
            onChange={(event) => setWardrobeDescription(event.target.value)}
            placeholder="Prendas, colores, materiales, calzado y accesorios..."
            rows={4}
          />

          <button type="submit" disabled={saving}>
            {saving ? "Guardando..." : "Guardar vestuario"}
          </button>
        </form>

        <h3>Vestuario guardado</h3>
        {wardrobes.length === 0 ? (
          <p>Aún no hay vestuarios guardados.</p>
        ) : (
          <ul>
            {wardrobes.map((item) => (
              <li key={item.id}>
                <strong>{item.name}</strong>
                {item.description && <p>{item.description}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    
       <section hidden={section !== "poses"} className="library-section">
        <h2>Biblioteca de poses</h2>
        <p>Guarda poses y expresiones para reutilizarlas en distintas escenas.</p>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void savePose();
          }}
        >
        
<label htmlFor="pose-image">Imagen de referencia de la pose</label>
<input
  id="pose-image"
  type="file"
  accept="image/jpeg,image/png,image/webp"
  onChange={(event) => {
    const file = event.currentTarget.files?.[0] ?? null;
    setPoseImage(file);
    setPoseAnalysisError("");
  }}
/>

<button
  type="button"
  onClick={analyzePose}
  disabled={!poseImage || analyzingPose}
>
  {analyzingPose ? "Analizando pose..." : "Analizar pose"}
</button>

{poseAnalysisError && (
  <p className="description">{poseAnalysisError}</p>
)}

          <label htmlFor="pose-name">Nombre de la pose</label>
          <input
            id="pose-name"
            value={poseName}
            onChange={(event) => setPoseName(event.target.value)}
            placeholder="Ej. De pie, mirando a cámara"
            required
          />

          <label htmlFor="pose-description">Descripción de la pose</label>
          <textarea
            id="pose-description"
            value={poseDescription}
            onChange={(event) => setPoseDescription(event.target.value)}
            placeholder="Postura corporal, posición de brazos, expresión facial..."
            rows={4}
          />

          <button type="submit" disabled={saving}>
            {saving ? "Guardando..." : "Guardar pose"}
          </button>
        </form>

        <h3>Poses guardadas</h3>
        {poses.length === 0 ? (
          <p>Aún no hay poses guardadas.</p>
        ) : (
          <ul>
            {poses.map((item) => (
              <li key={item.id}>
                <strong>{item.name}</strong>
                {item.description && <p>{item.description}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
      
      <section hidden={section !== "ambientes"} className="library-section">
        <h2>Biblioteca de ambientes</h2>
        <p>Guarda escenarios para reutilizarlos en distintas escenas.</p>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void saveEnvironment();
          }}
        >
        
<label htmlFor="environment-image">Imagen de referencia del entorno</label>
<input
  id="environment-image"
  type="file"
  accept="image/jpeg,image/png,image/webp"
  onChange={(event) => {
    const file = event.currentTarget.files?.[0] ?? null;
    setEnvironmentImage(file);
    setEnvironmentAnalysisError("");
  }}
/>

<button
  type="button"
  onClick={analyzeEnvironment}
  disabled={!environmentImage || analyzingEnvironment}
>
  {analyzingEnvironment
    ? "Analizando entorno..."
    : "Analizar entorno"}
</button>

{environmentAnalysisError && (
  <p className="description">{environmentAnalysisError}</p>
)}

          <label htmlFor="environment-name">Nombre del ambiente</label>
          <input
            id="environment-name"
            value={environmentName}
            onChange={(event) => setEnvironmentName(event.target.value)}
            placeholder="Ej. Escalera interior de lujo"
            required
          />

          <label htmlFor="environment-description">Descripción del ambiente</label>
          <textarea
            id="environment-description"
            value={environmentDescription}
            onChange={(event) => setEnvironmentDescription(event.target.value)}
            placeholder="Ubicación, materiales, decoración, atmósfera..."
            rows={4}
          />

          <button type="submit" disabled={saving}>
            {saving ? "Guardando..." : "Guardar ambiente"}
          </button>
        </form>

        <h3>Ambientes guardados</h3>
        {environments.length === 0 ? (
          <p>Aún no hay ambientes guardados.</p>
        ) : (
          <ul>
            {environments.map((item) => (
              <li key={item.id}>
                <strong>{item.name}</strong>
                {item.description && <p>{item.description}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section hidden={section !== "escenas"} className="scene-combiner">
        <h2>Combinador de escenas</h2>
       
        <div className="scene-fields">
          <div className="scene-field">
            <label htmlFor="scene-identity">Identidad</label>
            <select
              id="scene-identity"
              value={selectedIdentityId}
              disabled={isGeneratingImage}
              onChange={(event) => {
                setSelectedIdentityId(event.target.value);
                setCombinedPrompt("");
                setGeneratedImage("");
                setImageError("");
              }}
            >
              <option value="">Selecciona una identidad</option>
              {identities.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>

          <div className="scene-field">
            <label htmlFor="scene-wardrobe">Vestuario</label>
            <select
              id="scene-wardrobe"
              value={selectedWardrobeId}
              onChange={(event) => setSelectedWardrobeId(event.target.value)}
            >
              <option value="">Selecciona un vestuario</option>
              {wardrobes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>

          <div className="scene-field">
            <label htmlFor="scene-pose">Pose</label>
            <select
              id="scene-pose"
              value={selectedPoseId}
              onChange={(event) => setSelectedPoseId(event.target.value)}
            >
              <option value="">Selecciona una pose</option>
              {poses.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>

          <div className="scene-field">
            <label htmlFor="scene-environment">Ambiente</label>
            <select
              id="scene-environment"
              value={selectedEnvironmentId}
              onChange={(event) => setSelectedEnvironmentId(event.target.value)}
            >
              <option value="">Selecciona un ambiente</option>
              {environments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        
        <button
          type="button"
          className="scene-generate-button"
          onClick={generateCombinedPrompt}
        >
          Generar prompt combinado
        </button>

  
        {combinedPrompt && (
          <div className="master-prompt-result">
            <label htmlFor="combined-prompt">Prompt generado</label>
            <textarea
              id="combined-prompt"
              value={combinedPrompt}
              onChange={(event) => setCombinedPrompt(event.target.value)}
              rows={18}
            />

            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(combinedPrompt);
                setMessage("Prompt copiado al portapapeles.");
              }}
            >
              Copiar prompt
            </button>

            <button
              type="button"
              className="scene-generate-button"
              onClick={generateImage}
              disabled={isGeneratingImage || !combinedPrompt.trim()}
            >
              {isGeneratingImage ? "Generando imagen..." : "Generar imagen"}
            </button>

            {imageError && <p role="alert">{imageError}</p>}

            {generatedImage && (
              <div className="generated-image-result">
                <img
                  src={generatedImage}
                  alt="Imagen generada por Identity Studio"
                  onClick={() => {
                    setExpandedImage(generatedImage);
                    setShowLargeImage(true);
                  }}
                  style={{
                    display: "block",
                    width: "160px",
                    maxWidth: "100%",
                    height: "auto",
                    borderRadius: "12px",
                    marginTop: "16px",
                    cursor: "pointer",
                  }} 
                />

<div className="master-prompt-section">
  <h3>Historial de imágenes generadas</h3>
  <p className="description">
    Imágenes guardadas en tu biblioteca privada, disponibles después de recargar.
  </p>

  {loadingHistory ? (
    <p className="description">Cargando historial...</p>
  ) : sceneHistory.length === 0 ? (
    <p className="description">
      Todavía no hay imágenes guardadas en el historial.
    </p>
  ) : (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
        gap: "16px",
      }}
    >
      {sceneHistory.map((item) => (
        <div
          key={item.id}
          style={{
            minWidth: 0,
            padding: "12px",
            border: "1px solid #ddd",
            borderRadius: "10px",
          }}
        >
          <img
            src={item.image}
            alt="Imagen generada guardada"
            onClick={() => {
            setExpandedImage(item.image);
            setShowLargeImage(true);
            }}
            style={{
              width: "100%",
              display: "block",
              borderRadius: "8px",
              cursor: "pointer",
            }}
          />

          <p className="description">
            {new Date(item.createdAt).toLocaleString("es-MX")}
          </p>

          <details>
            <summary>Ver prompt</summary>
            <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {item.prompt}
            </p>
          </details>
        </div>
      ))}
    </div>
  )}
</div>

    <button
      type="button"
      onClick={() => {
                    const link = document.createElement("a");
                    link.href = generatedImage;
                    link.download = "identity-studio-generated.jpg";
                    link.click();
                  }}
                >
                  Descargar imagen
                </button>
              </div>
            )}
          </div>
        )}
      </section>
      {section === "galeria" && (
        <section className="panel studio-gallery">
          <h2>Galería</h2>
          {identities.length === 0 ? (
            <a href="#identidades">Crea tu primera identidad</a>
          ) : (
            <>
              <label htmlFor="gallery-identity">Ver imágenes de</label>
              <select id="gallery-identity" value={galleryIdentity?.id ?? ""}
                onChange={(event) => {
                  setGalleryId(event.target.value);
                  setMessage("");
                }}>
                <option value="">Selecciona una identidad</option>
                {identities.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </>
          )}
          {galleryIdentity && (
            <div style={{ marginTop: "16px" }}>
              {loadingHistory ? (
                <p className="description">Cargando imágenes...</p>
              ) : identityHistory.length === 0 ? (
                <p className="description">
                  Esta identidad todavía no tiene generaciones guardadas.
                </p>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(min(150px, 100%), 1fr))",
                    gap: "12px",
                  }}
                >
                
{identityHistory.map((item) => (
  <div
    key={item.id}
    style={{
      minWidth: 0,
      maxWidth: "180px",
    }}
  >
    <div
      style={{
        position: "relative",
        width: "100%",
      }}
    >

<button
  type="button"
  onClick={() => {
    setExpandedImage(item.image);
    setShowLargeImage(true);
  }}
  aria-label="Ampliar imagen generada"
  style={{
    display: "block",
    width: "100%",
    padding: 0,
    margin: 0,
    border: "none",
    background: "transparent",
    cursor: "zoom-in",
  }}
>
  <img
    src={item.image}
    alt={`Generación de ${galleryIdentity.name}`}
    style={{
      display: "block",
      width: "100%",
      aspectRatio: "3 / 4",
      objectFit: "cover",
      borderRadius: "8px",
    }}
  />
</button>

      <button
        type="button"
        aria-label="Eliminar generación"
        title="Eliminar imagen"
        onClick={() => void deleteGeneration(item)}
        style={{
          position: "absolute",
          top: "5px",
          right: "5px",
          width: "26px",
          height: "26px",
          padding: 0,
          border: "none",
          borderRadius: "50%",
          background: "#b42318",
          color: "#ffffff",
          fontSize: "19px",
          fontWeight: "bold",
          lineHeight: 1,
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        ×
      </button>
    </div>


    <p className="description">
      {new Date(item.createdAt).toLocaleString("es-MX")}
    </p>

<button
  type="button"
  onClick={() => void downloadGeneration(item)}
  style={{
    margin: "4px 0 10px",
    padding: "6px 10px",
    border: "none",
    borderRadius: "6px",
    background: "#292820",
    color: "#ffffff",
    fontSize: "12px",
    cursor: "pointer",
  }}
>
  Descargar
</button>

    <details>

      <summary>Ver prompt</summary>
      <p
        style={{
          whiteSpace: "pre-wrap",
          overflowWrap: "anywhere",
          fontSize: "12px",
        }}
      >
        {item.prompt}
      </p>
    </details>
  </div>
))}

                </div>
              )}
            </div>
          )}
        </section>
      )}

      <div hidden={section !== "identidades"}>
      {selectedIdentity ? (
        <section className="panel identity-detail">
          <button
            type="button"
            className="detail-back"
            disabled={analyzingIdentity || savingEdits}
            onClick={() => {
              setEditing(false);
              setSelectedIdentity(null);
            }}
          >
            ← Volver a mis identidades
          </button>

          <p className="eyebrow">FICHA DE IDENTIDAD</p>
          <h2>{selectedIdentity.name}</h2>
          <p className="description">
            Creada:{" "}
            {new Date(selectedIdentity.created_at).toLocaleDateString("es-MX")}
          </p>

          <div className="profile-settings">
            <p>
              <strong>Estilo de escena:</strong>{" "}
              {selectedIdentity.profile_json?.scene ?? "No especificado"}
            </p>
            <p>
              <strong>Pose o acción:</strong>{" "}
              {selectedIdentity.profile_json?.pose ?? "No especificada"}
            </p>
          </div>

<div className="identity-actions">
  <button
    type="button"
    disabled={analyzingIdentity || savingEdits}
    onClick={() => {
      setAnalysisError("");
      setAnalysisReady(false);
      setEditName(selectedIdentity.name);
      setEditScene(
        selectedIdentity.profile_json?.scene ?? "Editorial elegante"
      );
      setEditPose(
        selectedIdentity.profile_json?.pose ?? "De pie, desenfadada"
      );
      setEditFace(selectedIdentity.profile_json?.visualDna?.face ?? "");
      setEditHairEyes(
        selectedIdentity.profile_json?.visualDna?.hairEyes ?? ""
      );
      setEditPhysique(
        selectedIdentity.profile_json?.visualDna?.physique ?? ""
      );
      setEditDistinctiveFeatures(
        selectedIdentity.profile_json?.visualDna?.distinctiveFeatures ?? ""
      );
      setEditIdentityLock(
        selectedIdentity.profile_json?.visualDna?.identityLock ?? ""
      );
      setExtraReferences([]);
      setEditing(true);
      setMessage("");
    }}
  >
    Editar identidad
  </button>
</div>

{editing && (
  <div className="edit-form">
    <h3>Editar identidad</h3>

    <label htmlFor="edit-name">Nombre</label>
    <input
      id="edit-name"
      value={editName}
      onChange={(event) => setEditName(event.target.value)}
      placeholder="Nombre de la identidad"
    />

    <label htmlFor="edit-scene">Estilo de escena</label>
    <select
      id="edit-scene"
      value={editScene}
      onChange={(event) => setEditScene(event.target.value)}
    >
      <option>Editorial elegante</option>
      <option>Moda urbana</option>
      <option>Retrato cinematográfico</option>
      <option>Estilo de vida mediterráneo</option>
      <option>Fantasía realista</option>
    </select>

    <label htmlFor="edit-pose">Pose o acción</label>
    <select
      id="edit-pose"
      value={editPose}
      onChange={(event) => setEditPose(event.target.value)}
    >
      <option>De pie, desenfadada</option>
      <option>Sentada con elegancia</option>
      <option>Caminando</option>
      <option>Sonriendo a la cámara</option>
      <option>Actitud rockera</option>
      <option>Pose editorial dinámica</option>
    </select>

<h3>ADN visual</h3>
<p className="description">
  Describe los rasgos que deben mantenerse estables al cambiar de escena.
</p>

<button
  type="button"
  className="button"
  disabled={analyzingIdentity || savingEdits || !selectedIdentity.profile_json?.images?.length}
  onClick={analyzeIdentity}
>
  {analyzingIdentity
    ? "Analizando referencias..."
    : "Analizar referencias"}
</button>

{analysisError ? (
  <p role="alert" style={{ color: "#982d22", marginTop: "12px" }}>{analysisError}</p>
) : !selectedIdentity.profile_json?.images?.length ? (
  <p className="description">Guarda al menos una fotografía antes de analizar.</p>
) : analysisReady ? (
  <p role="status" className="description">
    Revisa los rasgos detectados en los campos siguientes. Para conservarlos,
    pulsa «Guardar cambios».
  </p>
) : (
  <p className="description">Se analizarán hasta tres fotos originales guardadas.</p>
)} 
    
<label htmlFor="dna-face">Rostro e identidad</label>
<textarea
  id="dna-face"
  rows={3}
  value={editFace}
  onChange={(event) => setEditFace(event.target.value)}
  placeholder="Forma facial, ojos, cejas, nariz, labios..."
/>

<label htmlFor="dna-hair">Cabello y ojos</label>
<textarea
  id="dna-hair"
  rows={2}
  value={editHairEyes}
  onChange={(event) => setEditHairEyes(event.target.value)}
  placeholder="Color, textura, longitud del cabello y color de ojos..."
/>

<label htmlFor="dna-physique">Complexión y proporciones</label>
<textarea
  id="dna-physique"
  rows={2}
  value={editPhysique}
  onChange={(event) => setEditPhysique(event.target.value)}
  placeholder="Descripción general de la silueta y proporciones..."
/>

<label htmlFor="dna-distinctive">Rasgos distintivos</label>
<textarea
  id="dna-distinctive"
  rows={2}
  value={editDistinctiveFeatures}
  onChange={(event) => setEditDistinctiveFeatures(event.target.value)}
  placeholder="Pecas, lunares, accesorios habituales y otros detalles..."
/>

<label htmlFor="dna-lock">Bloqueo de identidad</label>
<textarea
  id="dna-lock"
  rows={4}
  value={editIdentityLock}
  onChange={(event) => setEditIdentityLock(event.target.value)}
  placeholder="Conservar los rasgos faciales, el cabello y las características distintivas en todas las escenas..."
/>

<label htmlFor="extra-images">Añadir fotografías nuevas</label>
<input
  id="extra-images"
  type="file"
  accept="image/*"
  multiple
  onChange={(event) => {
    const files = Array.from(event.currentTarget.files ?? []);
    const currentCount =
      selectedIdentity?.profile_json?.images?.length ?? 0;
    const remaining = Math.max(0, 12 - currentCount);

    setExtraReferences(files.slice(0, remaining));

    if (files.length > remaining) {
      setMessage("Puedes añadir hasta 12 fotografías en total.");
    } else if (files.length > 0) {
      setMessage(`${files.length} fotografía(s) seleccionada(s).`);
    } else {
      setMessage("");
    }
  }}
/>
<p className="description">
  {extraReferences.length > 0
    ? `${extraReferences.length} fotografía(s) seleccionada(s)`
    : "Ningún archivo seleccionado"}
</p>

<button
  type="button"
  onClick={saveIdentityEdits}
  disabled={savingEdits || analyzingIdentity}
>
  {savingEdits ? "Guardando cambios..." : "Guardar cambios"}
</button>

    <button
      type="button"
      disabled={analyzingIdentity || savingEdits}
      onClick={() => {
        setEditing(false);
        setExtraReferences([]);
        setMessage("");
      }}
    >
      Cancelar edición
    </button>
  </div>
)}

<button
  type="button"
  className="delete-identity-button"
  disabled={analyzingIdentity || savingEdits}
  onClick={deleteIdentity}
>
  Eliminar identidad
</button>

          <a className="gallery-link" href="#galeria" onClick={() => setGalleryId(selectedIdentity.id)}>
            Ver galería de {selectedIdentity.name} →
          </a>
          <h3>Fotografías de referencia</h3>
          {loadingImages ? (
            <p>Cargando fotografías privadas...</p>
          ) : savedImages.length > 0 ? (
            <div className="reference-grid saved-reference-grid">
              {savedImages.map((image, index) => (
                <div className="reference-card" key={image.path}>
                  <a
                    href={image.url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Abrir fotografía ${index + 1}`}
                  >
                    <img
                      src={image.url}
                      alt={`Referencia ${index + 1} de ${selectedIdentity.name}`}
                    />
                  </a>
                  <span>Referencia {index + 1}</span>              
                  <button
                  type="button"
                  className="remove-reference"
                  aria-label="Eliminar fotografía"
                  title="Eliminar fotografía"
                  onClick={() => deleteReference(image.path)}
                  >
                  ×
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="description">
              No se pudieron cargar las fotografías. Comprueba que los archivos
              existan y que tu cuenta tenga permiso para leerlos.
            </p>
          )}
          

<div className="master-prompt-section">
  <h3>Ficha visual</h3>
  <p className="description">
    Genera ocho tomas de referencia de esta identidad. Revisa cada imagen
    antes de aprobarla y guardarla en tu ficha.
  </p>

  <label htmlFor="sheet-view">Toma que deseas generar</label>
  <select
    id="sheet-view"
    value={sheetView}
    onChange={(event) => setSheetView(event.target.value)}
    disabled={sheetGenerating}
  >
    {sheetViews.map((view) => (
      <option key={view.id} value={view.id}>
        {view.label}
      </option>
    ))}
  </select>

  <button
    type="button"
    className="button"
    onClick={generateSheetImage}
    disabled={sheetGenerating || loadingImages || savedImages.length === 0}
  >
    {sheetGenerating ? "Generando toma..." : "Generar toma"}
  </button>

  {sheetError && (
    <p className="description">{sheetError}</p>
  )}

  {sheetImage && (
    <div className="generated-image-result">
      <img
        src={sheetImage}
        alt="Toma pendiente de aprobación para la ficha visual"
        style={{ display: "block", width: "100%", maxWidth: "320px", borderRadius: "12px", marginTop: "16px" }}
      />

      <p className="description">
        Revisa el rostro, el cabello y las proporciones antes de aprobar esta toma.
      </p>

      <button
        type="button"
        className="button"
      onClick={approveSheetImage}
      >
        Aprobar toma
      </button>

      <button
        type="button"
        onClick={() => {
          setSheetImage("");
          setSheetError("");
        }}
      >
        Descartar
      </button>

      <button
        type="button"
        onClick={generateSheetImage}
        disabled={sheetGenerating}
      >
        Regenerar
      </button>
    </div>
  )}

  <p className="description">
    Tomas aprobadas en esta sesión: {sheetImages.length} de 8.
  </p>

  {sheetImages.length > 0 && (
    <div className="generated-image-result">
      {sheetImages.map((item) => (
        <div key={item.view}>
          <p>{sheetViews.find((view) => view.id === item.view)?.label}</p>
          <img
            src={item.image}
            alt={`Toma aprobada: ${item.view}`}
            style={{ width: "140px", maxWidth: "100%", borderRadius: "8px" }}
          />
        </div>
      ))}
    </div>
  )}
</div>


<div className="master-prompt-section">
  <h3>Ficha visual guardada</h3>
  <p className="description">
    Tomas aprobadas que se recuperaron del almacenamiento privado.
  </p>

  {savedSheetImages.length === 0 ? (
    <p className="description">
      Todavía no se han cargado tomas guardadas para esta identidad.
    </p>
  ) : (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
        gap: "12px",
        alignItems: "start",
      }}
    >
      
{[...savedSheetImages]
  .sort(
    (a, b) =>
      sheetViews.findIndex((view) => view.id === a.view) -
      sheetViews.findIndex((view) => view.id === b.view)
  )
  .map((item) => (
        <div key={item.view} style={{ minWidth: 0 }}>
          <p style={{ fontSize: "12px" }}>
            {sheetViews.find((view) => view.id === item.view)?.label ??
              item.view}
          </p>

          <div
            style={{
              position: "relative",
              width: "100%",
              maxWidth: "180px",
            }}
          >
            <img
              src={item.image}
              alt={`Ficha visual guardada: ${item.view}`}
              style={{
                display: "block",
                width: "100%",
                borderRadius: "8px",
              }}
            />

            <button
              type="button"
              onClick={() => deleteSavedSheetImage(item.view)}
              title="Eliminar esta toma"
              aria-label={`Eliminar toma ${item.view}`}
              style={{
                position: "absolute",
                top: "6px",
                right: "6px",
                zIndex: 1,
                width: "28px",
                height: "28px",
                borderRadius: "50%",
                border: "none",
                background: "#b42318",
                color: "#ffffff",
                fontSize: "18px",
                fontWeight: "bold",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              ×
            </button>
          </div>
        </div>
      ))}
    </div>
  )}
</div>

<div className="master-prompt-section">
  <h3>Lámina general de identidad</h3>
  <p className="description">
    Reúne las ocho tomas aprobadas en una cuadrícula para consultar y descargar
    la ficha visual de esta identidad.
  </p>

  {(() => {
    const requiredViews = [
      "face-front",
      "face-left-three-quarter",
      "face-right-three-quarter",
      "face-left-profile",
      "face-right-profile",
      "body-front",
      "body-side",
      "body-back",
    ];

    const complete = requiredViews.every((view) =>
      savedSheetImages.some((item) => item.view === view)
    );

    if (!complete) {
      return (
        <p className="description">
          La lámina estará disponible cuando estén guardadas las ocho tomas
          requeridas.
        </p>
      );
    }

    return (
      <>
        <div
          id="identity-sheet"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
            gap: "12px",
            padding: "16px",
            background: "#f4f1eb",
            borderRadius: "12px",
          }}
        >
          {requiredViews.map((view) => {
            const item = savedSheetImages.find(
              (saved) => saved.view === view
            );

            return (
              <div key={view} style={{ minWidth: 0 }}>
                <img
                  src={item!.image}
                  alt={view}
                  style={{
                    width: "100%",
                    height: "auto",
                    display: "block",
                    borderRadius: "6px",
                  }}
                />
                <p style={{ fontSize: "12px", textAlign: "center" }}>
                  {sheetViews.find((entry) => entry.id === view)?.label ??
                    view}
                </p>
              </div>
            );
          })}
        </div>

        <p className="description">
          La cuadrícula muestra las imágenes originales aprobadas, sin volver
          a generarlas ni modificar el ADN visual.
        </p>       
<button
  type="button"
  className="button"
  onClick={downloadIdentitySheet}
>
  Descargar ficha PNG
</button>
      </>
    );
  })()}
</div>
          
<div className="master-prompt-section">
  <h3>Prompt maestro</h3>
  <p className="description">
    Construye un prompt reutilizable con el ADN visual, la escena y la pose
    de esta identidad.
  </p>
  
<div className="scene-builder">
  <h3>Constructor de escenas</h3>
  <p className="description">
    Cambia los elementos de la escena sin modificar el ADN visual guardado.
  </p>

  <label htmlFor="profile-wardrobe">Vestuario y calzado</label>
  <textarea
    id="profile-wardrobe"
    rows={3}
    value={sceneWardrobe}
    onChange={(event) => setSceneWardrobe(event.target.value)}
    placeholder="Ej. Vestido negro de satén y tacones elegantes..."
  />

  <label htmlFor="profile-pose">Pose, expresión y acción</label>
  <textarea
    id="profile-pose"
    rows={3}
    value={scenePose}
    onChange={(event) => setScenePose(event.target.value)}
    placeholder="Ej. De pie, sonriendo a la cámara, con una mano en la cintura..."
  />

  <label htmlFor="profile-environment">Escenario y entorno</label>
  <textarea
    id="profile-environment"
    rows={3}
    value={sceneEnvironment}
    onChange={(event) => setSceneEnvironment(event.target.value)}
    placeholder="Ej. Suite de hotel de lujo con ventanales y vistas a la ciudad..."
  />

  <label htmlFor="profile-lighting">Iluminación y encuadre</label>
  <textarea
    id="profile-lighting"
    rows={3}
    value={sceneLighting}
    onChange={(event) => setSceneLighting(event.target.value)}
    placeholder="Ej. Luz natural suave, encuadre vertical de cuerpo completo..."
  />
</div>

  <button
    type="button"
    onClick={() => generateMasterPrompt(selectedIdentity)}
  >
    Generar prompt maestro
  </button>

  {masterPrompt && (
    <div className="master-prompt-result">
      <label htmlFor="master-prompt-output">Prompt generado</label>
      <textarea
        id="master-prompt-output"
        rows={16}
        value={masterPrompt}
        onChange={(event) => setMasterPrompt(event.target.value)}
      />

      <button
        type="button"
        onClick={() => {
          void navigator.clipboard.writeText(masterPrompt).then(
            () => setMessage("Prompt copiado al portapapeles."),
            () => setMessage("No se pudo copiar automáticamente. Selecciona el texto y cópialo manualmente.")
          );
        }}
      >
        Copiar prompt
      </button>
    </div>
  )}
</div>

        </section>
      ) : (
        <section className="workspace">
          <article className="panel">
            <h3>Nueva identidad</h3>
            <p className="description">
              Asigna un nombre y añade las imágenes de referencia.
              Se guardarán en tu espacio privado.
            </p>

            <label htmlFor="identity-name">Nombre de la identidad</label>
            <input
              id="identity-name"
              value={identityName}
              onChange={(event) => setIdentityName(event.target.value)}
              placeholder="Ej. Identidad editorial"
            />

            <div className="upload-area">
              <label htmlFor="reference-images">
                Imágenes de referencia (máximo 12)
              </label>
              <input
                id="reference-images"
                type="file"
                accept="image/*"
                multiple
                onChange={(event) => {
                  addReferences(event.target.files);
                  event.target.value = "";
                }}
              />

              <div className="reference-grid">
                {references.map((reference) => (
                  <div className="reference-card" key={reference.id}>
                    <img src={reference.preview} alt={reference.name} />
                    <span>{reference.name}</span>
                    <button
                      className="remove-reference"
                      type="button"
                      aria-label={`Quitar ${reference.name}`}
                      onClick={() => removeReference(reference.id)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <label htmlFor="scene">Estilo de escena</label>
            <select
              id="scene"
              value={scene}
              onChange={(event) => setScene(event.target.value)}
            >
              <option>Editorial elegante</option>
              <option>Moda urbana</option>
              <option>Retrato cinematográfico</option>
              <option>Estilo de vida mediterráneo</option>
              <option>Fantasía realista</option>
            </select>

            <label htmlFor="pose">Pose o actitud</label>
            <select
              id="pose"
              value={pose}
              onChange={(event) => setPose(event.target.value)}
            >
              <option>De pie, desenfadada</option>
              <option>Sentada con elegancia</option>
              <option>Caminando</option>
              <option>Sonriendo a la cámara</option>
              <option>Actitud rockera</option>
              <option>Pose editorial dinámica</option>
            </select>

            <button
              type="button"
              onClick={createIdentity}
              disabled={saving}
            >
              {saving ? "Guardando..." : "Guardar identidad"}
            </button>

          </article>

          <article className="panel">
            <h3>Mis identidades</h3>
            <p className="description">
              Abre una identidad para ver sus fotografías y configuración.
            </p>

            {identities.length === 0 ? (
              <p className="empty-state">Aún no hay identidades guardadas.</p>
            ) : (
              <div className="identity-list">
                {identities.map((identity) => (
                  <button
                    type="button"
                    className="identity-open"
                    key={identity.id}
                    onClick={() => {
                      setMessage("");
                      setSelectedIdentity(identity);
                    }}
                  >
                    <span className="identity-open-text">
                      <strong>{identity.name}</strong>
                      <span className="description">
                        {identity.profile_json?.images?.length ?? 0} imágenes
                      </span>
                      <span className="description">
                        Creada:{" "}
                        {new Date(identity.created_at).toLocaleDateString("es-MX")}
                      </span>
                    </span>
                    <span aria-hidden="true">→</span>
                  </button>
                ))}
              </div>
            )}
          </article>
        </section>
      )}
      </div>

{showLargeImage && (
  <div
    onClick={() => setShowLargeImage(false)}
    style={{
      position: "fixed",
      inset: 0,
      zIndex: 9999,
      background: "rgba(0, 0, 0, 0.92)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "20px",
      cursor: "zoom-out",
    }}
  >
    <div
      onClick={(event) => event.stopPropagation()}
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        maxWidth: "95vw",
        maxHeight: "95vh",
      }}
    >
      <button
        type="button"
        onClick={() => setShowLargeImage(false)}
        aria-label="Cerrar imagen"
        style={{
          position: "absolute",
          top: "10px",
          right: "10px",
          zIndex: 2,
          width: "36px",
          height: "36px",
          border: "none",
          borderRadius: "50%",
          background: "#b42318",
          color: "#ffffff",
          fontSize: "24px",
          cursor: "pointer",
        }}
      >
        ×
      </button>

      <img
        src={expandedImage}
        alt="Imagen generada ampliada"
        style={{
          display: "block",
          maxWidth: "95vw",
          maxHeight: "85vh",
          objectFit: "contain",
          borderRadius: "12px",
        }}
      />

      <button
        type="button"     
        onClick={() => {
          const item = generationHistory.find(
          (entry) => entry.image === expandedImage
          );

          if (item) {
        void downloadGeneration(item);
        }
      }}

        style={{
          marginTop: "12px",
          padding: "10px 18px",
          border: "none",
          borderRadius: "8px",
          background: "#ffffff",
          color: "#222222",
          fontSize: "14px",
          fontWeight: "bold",
          cursor: "pointer",
        }}
      >
        Descargar imagen
      </button>
    </div>
  </div>
)}
        </>
      )}
    </main>
  );
}
