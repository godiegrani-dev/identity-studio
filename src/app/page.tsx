
"use client";

import {resumeBatch,startReplacement} from "@/lib/sheetFlow";
import BodyPicker from "./BodyPicker";
import {defaultBody,readBody} from "@/lib/bodySettings";
import { sceneError } from "@/lib/sceneError";
import { interactions } from "@/lib/pairScene";
import { klingPortraits } from "@/lib/klingPair";
import { useEffect, useRef, useState } from "react";
import { extractDna, renderView, sheetViews, type Identity, type Profile } from "./sheet";
import SheetReview from "./SheetReview";
import { InstallGuide } from "./MobileApp";
import { useRouter } from "next/navigation";
import LibraryPreview from "./LibraryPreview";
import LibraryGrid, { prepareCover, uploadCover, removeLibraryItem, type Library } from "./LibraryGrid";
import { supabase } from "@/lib/supabase";

import { studioAccess, studioPath } from "@/lib/openaiQuality";
import { EnginePicker, generateWithFal, openAIHeaders, useImageEngines } from "./ImageEngine";
import { sceneModels as imageModels, isFalModel, isGrok, comparisonPhotos, type SceneModel } from "@/lib/imageModels";

function engineFromPath(path: string) {
  const prefix = path.split("/").pop()?.split("_")[0];
  return isFalModel(prefix) || isGrok(prefix) ? imageModels[prefix] : "OpenAI";
}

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

function pairReferences(identity: Identity, engine: SceneModel) {
  if (engine === "kling") return klingPortraits(identity.profile_json);
  const approved = identity.profile_json.visualSheet ?? {};
  const originals = identity.profile_json.images ?? [];
  return Array.from(new Set([
    approved["face-front"], originals[0],
    approved["face-left-three-quarter"], approved["face-right-three-quarter"], approved["body-front"],
    ...originals, ...Object.values(approved),
  ].filter((path): path is string => !!path))).slice(0, 5);
}

const destinations = [
  { key: "identidades", title: "Identidades", hint: "Perfiles, referencias y fichas visuales" },
  { key: "escenas", title: "Crear escena", hint: "Combina una identidad, vestuario, pose y ambiente" },
  { key: "galeria", title: "Galería", hint: "Imágenes guardadas por identidad" },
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

function useSceneGuide(guidePath: string) {
  const [guide, setGuide] = useState<{ path: string; url: string } | null>(null);
  useEffect(() => {
    setGuide(null);
    if (!guidePath || !supabase) return;
    let active = true;
    supabase.storage.from("identity-references").createSignedUrl(guidePath, 600)
      .then(({ data }) => {
        if (active) setGuide({ path: guidePath, url: data?.signedUrl || "" });
      }).catch(() => {
        if (active) setGuide({ path: guidePath, url: "" });
      });
    return () => { active = false; };
  }, [guidePath]);
  return guide?.path === guidePath ? guide : null;
}

export default function Home() {
  const router = useRouter();
  const [access,setAccess]=useState(()=>studioAccess(false,null,""));
  const {isAdmin,testing,canDownload}=access;
  const engines = useImageEngines(isAdmin);
  const sceneBusy = useRef(false);
  const sceneTakes = useRef(new Map<string, number>());
  const [autoStart, setAutoStart] = useState("");
  const launchingBatch=useRef(false);
  const [batchRunning, setBatchRunning] = useState(false);
  const creating = useRef(false);
  const sheetBusy = useRef<number | null>(null);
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
  const [poses, setPoses] = useState<LibraryItem[]>([]);
  const [selectedPoseId, setSelectedPoseId] = useState("");
  const [klingResolution, setKlingResolution] = useState<"1K" | "2K">("1K");
  const [paired, setPaired] = useState(false);
  const selectedPose = paired ? undefined : poses.find(item => item.id === selectedPoseId);
  const guidePath = engines.scene === "kling" && selectedPose && userId
    ? `${userId}/library/poses/${selectedPoseId}.jpg` : "";
  const [selectedEnvironmentId, setSelectedEnvironmentId] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [partnerWardrobe, setPartnerWardrobe] = useState("");
  const [firstSide, setFirstSide] = useState<"left" | "right">("left");
  const [interaction, setInteraction] = useState(interactions[0]);
  const [compareGrok,setCompareGrok] = useState(false);
  const supportsPair = isGrok(engines.scene) || engines.scene === "openai" || engines.scene === "kling";
  const [selectedIdentityId, setSelectedIdentityId] = useState("");
  const [section, setSection] = useState<Section>("inicio");
  const [galleryId, setGalleryId] = useState("");
  const galleryIdentity = identities.find((item) => item.id === galleryId);
  const [generatedImage, setGeneratedImage] = useState("");
  const [generationHistory, setGenerationHistory] = useState<
  {
    id: string;
    identityId: string;
    engine: string;
    image: string;
    createdAt: string;
  }[]
  >([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [savingGeneration, setSavingGeneration] = useState(false);
  const [expandedImage, setExpandedImage] = useState("");
  
  const [showLargeImage, setShowLargeImage] = useState(false);
  const [sheetView, setSheetView] = useState("face-front");
  const [sheetImage, setSheetImage] = useState("");
  const [savedSheetImages, setSavedSheetImages] = useState<
  { view: string; image: string }[]
  >([]);
  const [sheetGenerating, setSheetGenerating] = useState(false);
  const [sheetError, setSheetError] = useState("");
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [imageError, setImageError] = useState("");
  const [environments, setEnvironments] = useState<LibraryItem[]>([]);
  const environmentPath = selectedEnvironmentId && userId &&
    environments.some(item => item.id === selectedEnvironmentId)
    ? `${userId}/library/environments/${selectedEnvironmentId}.jpg` : "";
  const guide = useSceneGuide(section === "escenas" ? guidePath : "");
  const locationGuide = useSceneGuide(section === "escenas" ? environmentPath : "");
  const loadingLocation = !!environmentPath && !locationGuide;
  const preparingScene = loadingLocation;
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
  const [references, setReferences] = useState<ReferenceImage[]>([]);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [extraReferences, setExtraReferences] = useState<File[]>([]);
  const [savingEdits, setSavingEdits] = useState(false);
  const [editFace, setEditFace] = useState("");
  const [editHairEyes, setEditHairEyes] = useState("");
  const [newBody,setNewBody] = useState(defaultBody);
  const [editBody,setEditBody] = useState(defaultBody);
  const [editPhysique, setEditPhysique] = useState("");
  const [editDistinctiveFeatures, setEditDistinctiveFeatures] = useState("");
  const [editIdentityLock, setEditIdentityLock] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [analyzingIdentity, setAnalyzingIdentity] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [analysisReady, setAnalysisReady] = useState(false);

const [deletingLibraryId, setDeletingLibraryId] = useState("");

async function deleteLibraryItem(library: Library, item: { id: string; name: string }, hasCover: boolean) {
  if (!userId || deletingLibraryId) return;
  const kind = { wardrobes: "el vestuario", poses: "la pose", environments: "el ambiente" }[library];
  if (!window.confirm(`¿Eliminar ${kind} «${item.name}» y su miniatura? Las imágenes generadas se conservarán. Esta acción no se puede deshacer.`)) return;

  setDeletingLibraryId(item.id);
  setMessage("");
  try {
    const cleaned = await removeLibraryItem(userId, library, item.id, hasCover);
    const actions = {
      wardrobes: [setWardrobes, setSelectedWardrobeId],
      poses: [setPoses, setSelectedPoseId],
      environments: [setEnvironments, setSelectedEnvironmentId],
    } as const;
    const [updateItems, updateSelection] = actions[library];
    updateItems(current => current.filter(entry => entry.id !== item.id));
    updateSelection(current => current === item.id ? "" : current);
    setMessage(cleaned
      ? `Se eliminó «${item.name}» de la biblioteca.`
      : `Se eliminó «${item.name}», pero no se pudo confirmar el borrado de su miniatura privada.`);
  } catch (err) {
    setMessage(err instanceof Error ? err.message : "No se pudo eliminar el elemento.");
  } finally {
    setDeletingLibraryId("");
  }
}

const [preview, setPreview] = useState<{
  form: HTMLFormElement; library: Library; name: string; description: string; owner: string;
} | null>(null);

function submitLibrary(form: HTMLFormElement, library: Library, name: string, description: string, file: File | null, skip: boolean) {
  if (saving || preview) return;
  if (!file && !skip && name.trim() && userId) {
    setMessage("");
    setPreview({ form, library, name: name.trim(), description: description.trim(), owner: userId });
    return;
  }
  void saveLibraryItem(form, library, name, description, file);
}

async function saveLibraryItem(
  form: HTMLFormElement, library: Library, rawName: string, rawDescription: string, file: File | null, approved = false
): Promise<boolean> {
  if (!supabase || !userId || saving) return false;
  const name = rawName.trim();
  if (!name) {
    setMessage("Escribe un nombre antes de guardar.");
    return false;
  }

  setSaving(true);
  setMessage("");
  try {
    const cover = file ? await prepareCover(file) : null;
    const { data, error } = await supabase
      .from(library)
      .insert({ owner_id: userId, name, description: rawDescription.trim() })
      .select("id, name, description, created_at")
      .single();
    if (error || !data) throw new Error("No se pudo guardar en la biblioteca.");

    const item = data as LibraryItem;
    let message = "Guardado correctamente en la biblioteca.";
    let complete = true;
    if (cover) {
      try {
        await uploadCover(userId, library, item.id, cover);
      } catch {
        complete = false;
        message = "Se guardaron el nombre y la descripción. La foto no se pudo guardar. Usa «Adjuntar imagen» en la tarjeta.";
      }
    }
    if (library === "wardrobes") {
      setWardrobes(current => [item, ...current]);
      setWardrobeName("");
      setWardrobeDescription("");
      setWardrobeImage(null);
      setWardrobeAnalysisError("");
    } else if (library === "poses") {
      setPoses(current => [item, ...current]);
      setPoseName("");
      setPoseDescription("");
      setPoseImage(null);
      setPoseAnalysisError("");
    } else {
      setEnvironments(current => [item, ...current]);
      setEnvironmentName("");
      setEnvironmentDescription("");
      setEnvironmentImage(null);
      setEnvironmentAnalysisError("");
    }
    form.reset();
    setMessage(message);
    return complete;
  } catch (err) {
    if (approved) throw err;
    setMessage(err instanceof Error ? err.message : "No se pudo guardar en la biblioteca.");
    return false;
  } finally {
    setSaving(false);
  }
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
      headers: await openAIHeaders(),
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
      headers: await openAIHeaders(),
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
      headers: await openAIHeaders(),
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


async function analyzeIdentity() {
  const client = supabase;
  const paths = selectedIdentity?.profile_json?.images?.slice(0, 3) ?? [];
  if (!client || !paths.length || analyzingIdentity) return;

  setAnalyzingIdentity(true);
  setAnalysisReady(false);
  setAnalysisError("");
  setMessage("");

  try {
    const visualDna = await extractDna(paths);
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


// A new visit invalidates pending results, even when reopening the same profile.
const profileVisit = useRef(0);

function changeProfile(identity: Identity | null) {
  profileVisit.current += 1;
  setAutoStart("");
  setSelectedIdentity(identity);
  setEditing(false);
  setSavedImages([]);
  setLoadingImages(!!identity);
  setSavedSheetImages([]);
  setSheetView("face-front");
  setSheetImage("");
  setSheetError("");
  setSheetGenerating(false);
  setMessage("");
}

async function openAutomaticSheet() {
  if (!supabase || !selectedIdentity || launchingBatch.current || batchRunning || sheetGenerating || sheetImage || editing) return;
  const profile=selectedIdentity.profile_json;
  const previous=profile.sheetBatch;
  if (previous && !previous.paused) return;
  launchingBatch.current=true;
  setBatchRunning(true);
  setMessage("");
  try {
    const batch=resumeBatch(profile,{engine:engines.sheet,quality:engines.sheetQuality});
    const complete=sheetViews.every(v=>profile.visualSheet?.[v.id]);
    const next={...profile,sheetBatch:complete && !batch.replacement ? startReplacement(batch) : batch};
    let query=supabase.from("identities").update({profile_json:next}).eq("id",selectedIdentity.id);
    query=previous ? query.eq("profile_json->sheetBatch->>revision",previous.revision)
      : query.is("profile_json->sheetBatch",null);
    const {data,error}=await query.select("id").single();
    if (error || !data) throw Error();
    const updated={...selectedIdentity,profile_json:next};
    changeProfile(updated);
    setIdentities(items=>items.map(item=>item.id===updated.id ? updated : item));
    window.scrollTo(0,0);
  } catch {
    setMessage("No se pudo abrir la ficha automática. Recarga la identidad antes de intentarlo de nuevo.");
  } finally {
    launchingBatch.current=false;
    setBatchRunning(false);
  }
}

async function generateSheetImage() {
  const visit = profileVisit.current;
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

  if (sheetBusy.current === visit) return;
  sheetBusy.current = visit;
  setSheetGenerating(true);
  setSheetError("");
  setSheetImage("");

  try {
    const image = await renderView(selectedIdentity, view, engines.sheet, engines.sheetQuality);
    if (profileVisit.current === visit) setSheetImage(image);
  } catch (error) {
    if (profileVisit.current !== visit) return;
    setSheetError(
      error instanceof Error
        ? error.message
        : "No se pudo generar la toma."
    );
  } finally {
    if (sheetBusy.current === visit) sheetBusy.current = null;
    if (profileVisit.current === visit) setSheetGenerating(false);
  }
}


async function approveSheetImage() {
  const visit = profileVisit.current;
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

    setSelectedIdentity((active) => active?.id === data.id ? (data as Identity) : active);
    setIdentities((previous) =>
      previous.map((identity) =>
        identity.id === data.id ? (data as Identity) : identity
      )
    );

    if (profileVisit.current !== visit) return;
    setSheetImage("");
    setSheetError("");
    setMessage("Toma aprobada y guardada correctamente.");
  } catch (error) {
    if (profileVisit.current !== visit) return;
    setSheetError(
      error instanceof Error
        ? error.message
        : "No se pudo guardar la toma aprobada."
    );
  } finally {
    if (profileVisit.current === visit) setSheetGenerating(false);
  }
}
  
  async function generateImage() {
    if (sceneBusy.current || preparingScene) return;
    const identity = identities.find((item) => item.id === selectedIdentityId);
    const client = supabase;
    if (!identity) {
      setImageError("Selecciona una identidad para generar la imagen.");
      return;
    }
    if (!client || !userId) {
      setImageError("Inicia sesión para generar la imagen.");
      return;
    }

    const partner = paired ? identities.find(item => item.id === partnerId) : undefined;
    if (paired && (!supportsPair || !partner || partner.id === identity.id)) {
      setImageError("Selecciona dos identidades distintas.");
      return;
    }
    const comparing = isGrok(engines.scene) || (isAdmin && engines.scene==="openai" && compareGrok);
    const paths = comparing ? comparisonPhotos(identity.profile_json, !!partner) : partner ? pairReferences(identity, engines.scene) : sceneReferencePaths(identity, sheetViews);
    const secondPaths = !partner ? [] : comparing ? comparisonPhotos(partner.profile_json,true) : pairReferences(partner, engines.scene);
    if (partner && !secondPaths.length) {
      setImageError("La segunda identidad no tiene referencias guardadas.");
      return;
    }
    if (!paths.length) {
      setImageError("La identidad seleccionada no tiene referencias guardadas.");
      return;
    }

    // Keep a consistent take for the generation and its saved history.
    const key = [identity.id, partner?.id].filter(Boolean).sort().join("/");
    const take = comparing ? 0 : sceneTakes.current.get(key) ?? Math.floor(Math.random() * 6);
    const spec = {
      kind: "scene" as const,
      take,
      name: identity.name,
      body: identity.profile_json?.body,
      visualDna: identity.profile_json?.visualDna,
      wardrobe: wardrobes.find(item => item.id === selectedWardrobeId),
      pose: selectedPose,
      environment: environments.find(item => item.id === selectedEnvironmentId),
      hasLocation: !!locationGuide?.url,
      pair: partner ? {
        firstId: identity.id, secondId: partner.id, firstSide, interaction,
        firstCount: paths.length, secondCount: secondPaths.length,
        second: {
          name: partner.name, body: partner.profile_json.body, visualDna: partner.profile_json.visualDna,
          wardrobe: wardrobes.find(item => item.id === partnerWardrobe),
        },
      } : undefined,
    };
    sceneBusy.current = true;
    setIsGeneratingImage(true);
    setImageError("");
    setGeneratedImage("");

    
    try {
      let image: string;
      if (isGrok(engines.scene)) {
        const response = await fetch("/api/grok-image", {
          method:"POST", headers:await openAIHeaders(),
          body:JSON.stringify({model:engines.scene, spec, identityId:identity.id, paths, secondPaths}),
        });
        const result = await response.json().catch(()=>null);
        if (!response.ok || !result?.image)
          throw new Error(sceneError(result?.error || "No se confirmó la imagen. Comprueba el consumo de Grok antes de repetir.",response.status,true));
        image = result.image;
      } else if (isFalModel(engines.scene)) {
        const front = identity.profile_json.visualSheet?.["face-front"];
        const ordered = [...paths];
        if (!partner && front && engines.scene === "kling" && ordered.includes(front)) {
          ordered.splice(ordered.indexOf(front), 1);
          // When a location occupies image 1, all subject photos belong to the element.
          ordered.splice(locationGuide?.url ? 0 : 1, 0, front);
        }
        image = await generateWithFal(engines.scene, spec, identity.id, ordered,
          locationGuide?.url ? selectedEnvironmentId : undefined,
          engines.scene === "kling" ? { resolution: klingResolution, secondPaths: partner ? secondPaths : undefined } : undefined);
      } else {
        const bucket = client.storage.from("identity-references");
        const people = [...paths, ...secondPaths];
        const inputs = locationGuide?.url ? [...people.slice(0, 11), environmentPath] : people;
        const referenceImages = await Promise.all(
          inputs.map(async (path) => {
            const { data, error } = await bucket.createSignedUrl(path, 60 * 60);
            if (error || !data?.signedUrl) {
              throw new Error("No se pudieron cargar todas las referencias. Inténtalo de nuevo.");
            }
            return data.signedUrl;
          })
        );

        const response = await fetch("/api/generate-image", {
          method: "POST",
          headers: await openAIHeaders(),
          body: JSON.stringify({ spec, referenceImages, quality: engines.sceneQuality }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(sceneError(data.error || "No se pudo generar la imagen.", response.status, isAdmin && engines.ready === true));
        }
        image = data.image;
      }
      if (!comparing) sceneTakes.current.set(key, take + 1);
      setGeneratedImage(image);
setSavingGeneration(true);

try {
  const imageResponse = await fetch(image);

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
    `${userId}/generations/${engines.scene}_${crypto.randomUUID()}.${extensionByType[imageBlob.type]}`;

  const { error: uploadError } = await supabase.storage
    .from("identity-references")
    .upload(path, imageBlob, {
      contentType: imageBlob.type,
      upsert: false,
    });

  if (uploadError) throw uploadError;

  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Inicia sesión para guardar la imagen.");
  const record = await fetch("/api/save-generation", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token },
    body: JSON.stringify({ identityId: identity.id, path, engine: engines.scene, spec }),
  });
  if (!record.ok) {
    if (record.status === 400) await supabase.storage.from("identity-references").remove([path]);
    throw new Error("No se pudo confirmar el registro de la imagen en tu galería.");
  }
  const saved = await record.json();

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
      engine: imageModels[engines.scene],
      image: signedImage.signedUrl,
      createdAt: saved.created_at,
    },
    ...current,
  ]);

  setMessage(partner ? "Imagen guardada en las dos galerías." : "Imagen generada y guardada en el historial.");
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
      sceneBusy.current = false;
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
        router.replace(studioPath("/login",window.location.search));
        return;
      }

      setUserId(data.user.id);
      await supabase.rpc("studio_is_admin").then(({data:allowed}) => {
        if (active) setAccess(studioAccess(allowed===true,data.user.app_metadata?.premium_until,window.location.search));
      });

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
      if (selectedIdentity.profile_json?.sheetBatch && !selectedIdentity.profile_json.sheetBatch.paused) {
        setLoadingImages(false);
        return;
      }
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
    if (!selectedIdentity?.profile_json?.sheetBatch || selectedIdentity.profile_json.sheetBatch.paused) void loadSavedSheetImages(() => active);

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
    const id = section === "escenas" ? selectedIdentityId : section === "galeria" ? galleryIdentity?.id : "";
    if (!id || !userId) return;
    let active = true;
    void loadGenerationHistory(id, () => active);
    return () => { active = false; };
  }, [section, galleryIdentity, selectedIdentityId, userId]);
async function loadSavedSheetImages(active: () => boolean) {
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

  if (!active()) return;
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
      .select("id, image_path, created_at")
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
          engine: engineFromPath(item.image_path),
          image: data.signedUrl,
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
          engine: string;
          image: string;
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
  createdAt: string;
}) {
  try {
    if (!canDownload) return;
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
  createdAt: string;
}) {
  if (!supabase || !userId || !galleryIdentity) {
    setMessage("No se puede eliminar la imagen en este momento.");
    return;
  }

  const confirmed = window.confirm(
    "¿Eliminar la imagen de esta galería? Si está en otra galería, se conservará allí. Esta acción no se puede deshacer."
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

    const { data: other, error: checkError } = await supabase.from("generations")
      .select("id").eq("owner_id", userId).eq("image_path", row.image_path)
      .not("identity_id", "is", null).limit(1);
    if (checkError || other?.length) {
      setGenerationHistory(current => current.filter(generation => generation.id !== item.id));
      setMessage(checkError ? "Se quitó de la galería. Se conservó el archivo porque no se pudo comprobar si está compartido."
        : "Se quitó de esta galería y se conservó en la otra.");
      return;
    }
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
  const visit = profileVisit.current;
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

    setSelectedIdentity((active) => active?.id === data.id ? (data as Identity) : active);

    setIdentities((previous) =>
      previous.map((identity) =>
        identity.id === data.id ? (data as Identity) : identity
      )
    );

    if (profileVisit.current !== visit) return;
    setSavedSheetImages((previous) =>
      previous.filter((item) => item.view !== view)
    );

    setMessage("Toma eliminada correctamente.");
  } catch (error) {
    if (profileVisit.current !== visit) return;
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
    images: [...currentPaths, ...uploadedPaths],
    body: editBody,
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

    setSelectedIdentity((active) => active?.id === updatedIdentity.id ? updatedIdentity : active);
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
  const visit = profileVisit.current;
  if (!supabase || !selectedIdentity) return;

  const confirmed = window.confirm(
    `¿Eliminar "${selectedIdentity.name}" y todas sus fotografías? Esta acción no se puede deshacer.`
  );

  if (!confirmed) return;

  setMessage("Eliminando identidad y fotografías...");

  try {
    const profile=selectedIdentity.profile_json;
    const paths = [...new Set([...(profile.images ?? []),...Object.values(profile.visualSheet ?? {}),
      ...Object.values(profile.sheetBatch?.drafts ?? {}),...Object.values(profile.sheetBatch?.replacement?.drafts ?? {}),
      ...Object.values(profile.sheetBatch?.replacement?.accepted ?? {})])].filter(path=>path.startsWith(userId+"/"+selectedIdentity.id+"/"));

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

    if (profileVisit.current !== visit) return;
    changeProfile(null);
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
    if (creating.current || engines.ready === null) return;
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

    if (references.some(({file}) => !["image/jpeg","image/png","image/webp"].includes(file.type) || file.size > 10*1024*1024)) {
      setMessage("Usa imágenes JPEG, PNG o WebP de hasta 10 MB para el análisis.");
      return;
    }
    creating.current = true;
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

      const profile: Profile = {
        images: uploadedPaths,
        sheetBatch: { body:newBody, engine: engines.sheet, quality: engines.sheetQuality, drafts: {}, rejected: [], revision: crypto.randomUUID() },
      };
      const { error: updateError } = await supabase
        .from("identities")
        .update({
          profile_json: profile,
        })
        .eq("id", created.id);

      if (updateError) throw updateError;

      const savedIdentity: Identity = {
        ...created,
        profile_json: profile,
      };

      setIdentities((previous) => [savedIdentity, ...previous]);
      references.forEach((reference) => URL.revokeObjectURL(reference.preview));
      setReferences([]);
      setNewBody(defaultBody);
      setIdentityName("");
      changeProfile(savedIdentity);
      setAutoStart(savedIdentity.id);
      window.scrollTo(0, 0);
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
      creating.current = false;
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

    router.replace(studioPath("/login",window.location.search));
  }


const downloadIdentitySheet = async () => {
  if (!canDownload) return;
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

      {loading ? <div className="studio-launch" role="status"><span className="brand-mark" aria-hidden="true">IS</span><h2>Identity Studio</h2>Cargando tu espacio…</div> : (
        <>
          {testing && <aside className="basic-preview">
            <div><strong>Vista de usuario básico</strong>
              <span>Usas tu biblioteca real. Los cambios se guardan y generar consume saldo.</span>
            </div>
            <a href="/">Volver a administración</a>
          </aside>}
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
              <InstallGuide />
              {isAdmin && <nav className="admin-links" aria-label="Administración">
                <a href="/admin">Panel de costos →</a>
                <a href="/?vista=basica" target="_blank" rel="noopener">Probar como usuario básico ↗</a>
              </nav>}
            </section>
          )}
          {message && <p className="studio-message" role="status">{message}</p>}
      {preview && preview.owner === userId && <LibraryPreview kind={preview.library}
        initial={{name:preview.name,description:preview.description}} close={() => setPreview(null)}
        approve={(draft,file) => saveLibraryItem(preview.form,preview.library,draft.name,draft.description,file,true)} />}
      <section hidden={section !== "vestuarios"} className="library-section">
        <h2>Biblioteca de vestuarios</h2>
        <p>Guarda conjuntos para reutilizarlos en futuras escenas.</p>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            submitLibrary(event.currentTarget, "wardrobes", wardrobeName, wardrobeDescription, wardrobeImage,
              (event.nativeEvent as SubmitEvent).submitter?.getAttribute("name") === "text-only");
          }}
        >
        
<label htmlFor="wardrobe-image">Imagen de referencia del vestuario</label>
<p className="cover-note" id="wardrobe-notice">
  Cada IA interpreta la foto de referencia de forma distinta. El corte, los colores y las texturas del vestuario pueden variar.
</p>
<input
  id="wardrobe-image"
  aria-describedby="wardrobe-notice"
  disabled={saving || analyzingWardrobe}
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
  disabled={saving || !wardrobeImage || analyzingWardrobe}
>
  {analyzingWardrobe ? "Analizando vestuario..." : "Analizar vestuario"}
</button>

{wardrobeAnalysisError && (
  <p className="description">{wardrobeAnalysisError}</p>
  )}

          {wardrobeImage && <p className="cover-note">Al guardar, la foto seleccionada se conservará como miniatura privada.</p>}
          <label htmlFor="wardrobe-name">Nombre del vestuario</label>
          <input
            id="wardrobe-name"
            disabled={saving}
            value={wardrobeName}
            onChange={(event) => setWardrobeName(event.target.value)}
            placeholder="Ej. Vestido rojo de gala"
            required
          />

          <label htmlFor="wardrobe-description">Descripción</label>
          <textarea
            id="wardrobe-description"
            disabled={saving}
            value={wardrobeDescription}
            onChange={(event) => setWardrobeDescription(event.target.value)}
            placeholder="Prendas, colores, materiales, calzado y accesorios..."
            rows={4}
          />

          {!wardrobeImage && <p className="cover-note">La vista previa usa saldo de OpenAI en calidad baja. Podrás pedir cambios antes de guardar.</p>}
          <button type="submit" disabled={saving || analyzingWardrobe}>
            {saving ? "Guardando…" : wardrobeImage ? "Guardar vestuario" : "Generar vista previa"}
          </button>
          {!wardrobeImage && <button type="submit" name="text-only" className="skip-preview"
            disabled={saving || analyzingWardrobe}>Guardar solo texto</button>}
        </form>

        <h3>Vestuario guardado</h3>
        {wardrobes.length === 0 ? (
          <p>Aún no hay vestuarios guardados.</p>
        ) : (
          section === "vestuarios" && (
            <LibraryGrid deleting={deletingLibraryId} onDelete={deleteLibraryItem} key={userId} owner={userId} library="wardrobes" items={wardrobes} />
          )
        )}
      </section>
    
       <section hidden={section !== "poses"} className="library-section">
        <h2>Biblioteca de poses</h2>
        <p>Guarda poses y expresiones para reutilizarlas en distintas escenas.</p>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            submitLibrary(event.currentTarget, "poses", poseName, poseDescription, poseImage,
              (event.nativeEvent as SubmitEvent).submitter?.getAttribute("name") === "text-only");
          }}
        >
        
<label htmlFor="pose-image">Imagen de referencia de la pose</label>
<p className="cover-note" id="pose-notice">
  Cada IA interpreta la foto de referencia de forma distinta. La postura, los gestos y la posición de las manos pueden variar.
</p>
<input
  id="pose-image"
  aria-describedby="pose-notice"
  disabled={saving || analyzingPose}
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
  disabled={saving || !poseImage || analyzingPose}
>
  {analyzingPose ? "Analizando pose..." : "Analizar pose"}
</button>

{poseAnalysisError && (
  <p className="description">{poseAnalysisError}</p>
)}

          {poseImage && <p className="cover-note">Al guardar, la foto seleccionada se conservará como miniatura privada.</p>}
          <label htmlFor="pose-name">Nombre de la pose</label>
          <input
            id="pose-name"
            disabled={saving}
            value={poseName}
            onChange={(event) => setPoseName(event.target.value)}
            placeholder="Ej. De pie, mirando a cámara"
            required
          />

          <label htmlFor="pose-description">Descripción de la pose</label>
          <textarea
            id="pose-description"
            disabled={saving}
            value={poseDescription}
            onChange={(event) => setPoseDescription(event.target.value)}
            placeholder="Postura corporal, posición de brazos, expresión facial..."
            rows={4}
          />

          {!poseImage && <p className="cover-note">La vista previa usa saldo de OpenAI en calidad baja. Podrás pedir cambios antes de guardar.</p>}
          <button type="submit" disabled={saving || analyzingPose}>
            {saving ? "Guardando…" : poseImage ? "Guardar pose" : "Generar vista previa"}
          </button>
          {!poseImage && <button type="submit" name="text-only" className="skip-preview"
            disabled={saving || analyzingPose}>Guardar solo texto</button>}
        </form>

        <h3>Poses guardadas</h3>
        {poses.length === 0 ? (
          <p>Aún no hay poses guardadas.</p>
        ) : (
          section === "poses" && (
            <LibraryGrid deleting={deletingLibraryId} onDelete={deleteLibraryItem} key={userId} owner={userId} library="poses" items={poses} />
          )
        )}
      </section>
      
      <section hidden={section !== "ambientes"} className="library-section">
        <h2>Biblioteca de ambientes</h2>
        <p>Guarda escenarios para reutilizarlos en distintas escenas.</p>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            submitLibrary(event.currentTarget, "environments", environmentName, environmentDescription, environmentImage,
              (event.nativeEvent as SubmitEvent).submitter?.getAttribute("name") === "text-only");
          }}
        >
        
<label htmlFor="environment-image">Imagen de referencia del entorno</label>
<p className="cover-note" id="environment-notice">
  Cada IA interpreta la foto de referencia de forma distinta. La iluminación, los colores y la distribución del espacio pueden variar.
</p>
<input
  id="environment-image"
  aria-describedby="environment-notice"
  disabled={saving || analyzingEnvironment}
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
  disabled={saving || !environmentImage || analyzingEnvironment}
>
  {analyzingEnvironment
    ? "Analizando entorno..."
    : "Analizar entorno"}
</button>

{environmentAnalysisError && (
  <p className="description">{environmentAnalysisError}</p>
)}

          {environmentImage && <p className="cover-note">Al guardar, la foto seleccionada se conservará como miniatura privada.</p>}
          <label htmlFor="environment-name">Nombre del ambiente</label>
          <input
            id="environment-name"
            disabled={saving}
            value={environmentName}
            onChange={(event) => setEnvironmentName(event.target.value)}
            placeholder="Ej. Escalera interior de lujo"
            required
          />

          <label htmlFor="environment-description">Descripción del ambiente</label>
          <textarea
            id="environment-description"
            disabled={saving}
            value={environmentDescription}
            onChange={(event) => setEnvironmentDescription(event.target.value)}
            placeholder="Ubicación, materiales, decoración, atmósfera..."
            rows={4}
          />

          {!environmentImage && <p className="cover-note">La vista previa usa saldo de OpenAI en calidad baja. Podrás pedir cambios antes de guardar.</p>}
          <button type="submit" disabled={saving || analyzingEnvironment}>
            {saving ? "Guardando…" : environmentImage ? "Guardar ambiente" : "Generar vista previa"}
          </button>
          {!environmentImage && <button type="submit" name="text-only" className="skip-preview"
            disabled={saving || analyzingEnvironment}>Guardar solo texto</button>}
        </form>

        <h3>Ambientes guardados</h3>
        {environments.length === 0 ? (
          <p>Aún no hay ambientes guardados.</p>
        ) : (
          section === "ambientes" && (
            <LibraryGrid deleting={deletingLibraryId} onDelete={deleteLibraryItem} key={userId} owner={userId} library="environments" items={environments} />
          )
        )}
      </section>

      <section hidden={section !== "escenas"} className="scene-combiner">
        <h2>Combinador de escenas</h2>
        {isAdmin ? <EnginePicker<SceneModel> experiment={isAdmin ? {compare:compareGrok,setCompare:setCompareGrok} : undefined} paired={paired} value={engines.scene} quality={engines.sceneQuality} onQuality={engines.setSceneQuality} ready={engines.ready} busy={isGeneratingImage}
          change={model => {
            engines.setScene(model);
            setImageError("");
          }} /> : <p className="description">Al generar, se enviarán la descripción y las referencias a OpenAI y se usará saldo.</p>}

        {engines.scene === "kling" && (
          <div className="scene-field">
            <label htmlFor="kling-resolution">Resolución de Kling</label>
            <select id="kling-resolution" value={klingResolution} disabled={isGeneratingImage}
              onChange={e => setKlingResolution(e.target.value === "2K" ? "2K" : "1K")}>
              <option value="1K">1K · Estándar</option>
              <option value="2K">2K · Alta resolución</option>
            </select>
          </div>
        )}
        {paired && <h3>Persona 1 · {firstSide === "left" ? "Izquierda" : "Derecha"}</h3>}
        <div className="scene-fields">
          <div className="scene-field">
            <label htmlFor="scene-identity">Identidad</label>
            <select
              id="scene-identity"
              value={selectedIdentityId}
              disabled={isGeneratingImage}
              onChange={(event) => {
                setSelectedIdentityId(event.target.value);
                setGeneratedImage("");
                setImageError("");
              }}
            >
              <option value="">Selecciona una identidad</option>
              {identities.map((item) => (
                <option key={item.id} value={item.id} disabled={paired && item.id === partnerId}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>

          <div className="scene-field">
            <label htmlFor="scene-wardrobe">Vestuario</label>
            <select
              id="scene-wardrobe"
              disabled={isGeneratingImage}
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

          {!paired && <div className="scene-field">
            <label htmlFor="scene-pose">Pose</label>
            <select
              id="scene-pose"
              disabled={isGeneratingImage}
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
            {guidePath && <div aria-live="polite" className="description"
              style={{ display: "flex", alignItems: "center", gap: 12 }}>
              {guide?.url && <img src={guide.url} alt="Vista previa de la pose" width={60} height={80}
                style={{ objectFit: "contain", borderRadius: 6 }} />}
              <span>{selectedPose?.description?.trim()
                ? "Kling recibirá la descripción de la pose. La foto es solo una vista previa."
                : "Esta pose no tiene descripción. Kling recibirá solo el nombre de la pose."}</span>
            </div>}
          </div>}

          {paired && <div className="scene-field">
            <label htmlFor="first-side">Posición en la foto</label>
            <select id="first-side" value={firstSide} disabled={isGeneratingImage}
              onChange={e => setFirstSide(e.target.value === "left" ? "left" : "right")}>
              <option value="left">Izquierda</option>
              <option value="right">Derecha</option>
            </select>
          </div>}
        </div>
        {supportsPair && <button type="button" className="text-button" style={{paddingBlock:12}}
          disabled={isGeneratingImage} onClick={() => {
            setPaired(!paired);
            setPartnerId(""); setPartnerWardrobe("");
            setFirstSide("left"); setInteraction(interactions[0]);
            setImageError(""); setGeneratedImage("");
          }}>{paired ? "− Quitar segunda identidad" : "+ Agregar segunda identidad"}</button>}
        {paired && <>
          <h3>Persona 2 · {firstSide === "left" ? "Derecha" : "Izquierda"}</h3>
          {identities.length < 2 && <p>Necesitas <a href="#identidades">crear otra identidad</a> para combinarlas.</p>}
          <div className="scene-fields">
            <div className="scene-field">
              <label htmlFor="partner">Segunda identidad</label>
              <select id="partner" value={partnerId} disabled={isGeneratingImage}
                onChange={e => { setPartnerId(e.target.value); setImageError(""); setGeneratedImage(""); }}>
                <option value="">Selecciona otra identidad</option>
                {identities.map(item => <option key={item.id} disabled={item.id === selectedIdentityId}
                  value={item.id}>{item.name}</option>)}
              </select>
            </div>
            <div className="scene-field">
              <label htmlFor="partner-wardrobe">Vestuario de la persona 2</label>
              <select id="partner-wardrobe" disabled={isGeneratingImage} value={partnerWardrobe}
                onChange={e => setPartnerWardrobe(e.target.value)}>
                <option value="">Selecciona un vestuario</option>
                {wardrobes.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </div>
          </div>
          <h3>Escena compartida</h3>
        </>}
        <div className="scene-fields" style={{marginTop: 12}}>
          {paired && <div className="scene-field">
            <label htmlFor="interaction">Pose o interacción en pareja</label>
            <select id="interaction" disabled={isGeneratingImage} value={interaction} onChange={e => { setInteraction(e.target.value); setGeneratedImage(""); }}>
              {interactions.map(text =>
                <option key={text}>{text}</option>)}
            </select>
            <p className="description">Una sola pose para ambas personas. La foto se guardará en las dos galerías.</p>
          </div>}
          <div className="scene-field">
            <label htmlFor="scene-environment">Ambiente</label>
            <select
              id="scene-environment"
              disabled={isGeneratingImage}
              value={selectedEnvironmentId}
              onChange={(event) => {
                setSelectedEnvironmentId(event.target.value);
                setGeneratedImage("");
                setImageError("");
              }}
            >
              <option value="">Selecciona un ambiente</option>
              {environments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            {environmentPath && <div aria-live="polite" className="description">
              {loadingLocation ? "Buscando foto del ambiente…" : locationGuide?.url ? (
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <img src={locationGuide.url} alt="Ambiente seleccionado" width={96} height={72}
                    style={{ objectFit: "contain", borderRadius: 6 }} />
                  <span>Se usará esta foto para el escenario y la luz.</span>
                </div>
              ) : "Sin foto disponible. Se usará la descripción del ambiente."}
            </div>}
          </div>
        </div>

        <button
          type="button"
          className="scene-generate-button"
          onClick={generateImage}
          disabled={isGeneratingImage || preparingScene || engines.ready === null || (paired && (!partnerId || !selectedIdentityId))}
          aria-busy={isGeneratingImage}
        >
          {engines.ready === null ? "Cargando motores…" :
            preparingScene ? "Preparando referencias…" : isGeneratingImage ? "Generando imagen…" : "Generar imagen"}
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

<div className="studio-subsection">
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
        {isAdmin && item.engine+" · "}{new Date(item.createdAt).toLocaleString("es-MX")}
          </p>

        </div>
      ))}
    </div>
  )}
</div>

    {canDownload && <button
      type="button"
      onClick={() => {
                const link = document.createElement("a");
                link.href = generatedImage;
                link.download = "identity-studio-generated.jpg";
                link.click();
              }}
            >
              Descargar imagen
            </button>}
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
      {isAdmin && item.engine+" · "}{new Date(item.createdAt).toLocaleString("es-MX")}
    </p>

{canDownload && <button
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
</button>}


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
            disabled={analyzingIdentity || savingEdits || batchRunning}
            onClick={() => changeProfile(null)}
          >
            ← Volver a mis identidades
          </button>

          <p className="eyebrow">FICHA DE IDENTIDAD</p>
          <h2>{selectedIdentity.name}</h2>
          <p className="description">
            Creada:{" "}
            {new Date(selectedIdentity.created_at).toLocaleDateString("es-MX")}
          </p>

{selectedIdentity.profile_json?.sheetBatch && !selectedIdentity.profile_json.sheetBatch.paused ? (
  <SheetReview isAdmin={isAdmin} key={selectedIdentity.id + (selectedIdentity.profile_json.sheetBatch.replacement ? "-body" : "-all")} identity={selectedIdentity} userId={userId}
    autoStart={autoStart === selectedIdentity.id} busyChanged={setBatchRunning}
    saved={next => {
      setAutoStart("");
      if (next.profile_json.sheetBatch?.paused) setMessage("Avance guardado. Puedes retomar la ficha sin repetir las tomas guardadas.");
      else if (!next.profile_json.sheetBatch && Object.keys(next.profile_json.visualSheet ?? {}).length === 8) {
        setMessage(canDownload ? "Ficha completa. Tus 8 tomas están aprobadas y ya puedes descargar la lámina." : "Ficha completa. Tus 8 tomas están aprobadas y guardadas.");
      }
      setSelectedIdentity(next);
      setIdentities(items => items.map(item => item.id === next.id ? next : item));
    }} />
) : <>
{!editing && <button type="button" disabled={batchRunning || sheetGenerating || !!sheetImage || savingEdits || analyzingIdentity}
  onClick={openAutomaticSheet}>
  {selectedIdentity.profile_json.sheetBatch?.replacement ? "Retomar ajuste corporal" :
    sheetViews.every(v=>selectedIdentity.profile_json.visualSheet?.[v.id]) ? "Ajustar proporciones del cuerpo" :
    "Retomar proceso automático"}
</button>}
<div className="identity-actions">
  <button
    type="button"
    disabled={analyzingIdentity || savingEdits || batchRunning}
    onClick={() => {
      setAnalysisError("");
      setAnalysisReady(false);
      setEditName(selectedIdentity.name);
      setEditBody(readBody(selectedIdentity.profile_json.body));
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

<BodyPicker value={editBody} onChange={setEditBody} disabled={savingEdits || analyzingIdentity} editing />

<label htmlFor="dna-distinctive">Rasgos distintivos</label>
<textarea
  id="dna-distinctive"
  rows={2}
  value={editDistinctiveFeatures}
  onChange={(event) => setEditDistinctiveFeatures(event.target.value)}
  placeholder="Pecas, lunares, accesorios habituales y otros detalles..."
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
      disabled={analyzingIdentity || savingEdits || batchRunning}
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
  disabled={analyzingIdentity || savingEdits || batchRunning}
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
                  disabled={batchRunning}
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
          

<details className="studio-subsection">
  <summary style={{cursor:"pointer", paddingBlock:12}}>Generar una toma manualmente</summary>
  {selectedIdentity.profile_json.sheetBatch?.replacement && <p>Termina o cancela el ajuste corporal antes de cambiar tomas individuales.</p>}
  {isAdmin && <EnginePicker value={engines.sheet} quality={engines.sheetQuality} onQuality={engines.setSheetQuality} ready={engines.ready} busy={sheetGenerating || !!sheetImage}
    change={model => { engines.setSheet(model); setSheetError(""); }} />}
  {!isAdmin && <p className="description">Se usarán tus referencias y saldo para generar la toma con OpenAI.</p>}
  <label htmlFor="sheet-view">Toma que deseas generar</label>
  <select
    id="sheet-view"
    value={sheetView}
    onChange={(event) => setSheetView(event.target.value)}
    disabled={sheetGenerating || !!sheetImage}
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
    disabled={batchRunning || !!selectedIdentity.profile_json.sheetBatch?.replacement || engines.ready === null || sheetGenerating || loadingImages || savedImages.length === 0}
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
        disabled={sheetGenerating}
        onClick={approveSheetImage}
      >
        Aprobar toma
      </button>

      <button
        type="button"
        disabled={sheetGenerating}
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

</details>

<div className="studio-subsection">
  <h3>Ficha visual guardada</h3>
  <p className="description">{Object.keys(selectedIdentity.profile_json?.visualSheet ?? {}).length} de 8 tomas aprobadas</p>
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
              disabled={batchRunning || !!selectedIdentity.profile_json.sheetBatch?.replacement}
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

<div className="studio-subsection">
  <h3>Lámina general de identidad</h3>
  <p className="description">
    Reúne las ocho tomas aprobadas en una cuadrícula para consultar{canDownload && " y descargar"}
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
{canDownload && <button
  type="button"
  className="button"
  onClick={downloadIdentitySheet}
>
  Descargar ficha PNG
</button>}
      </>
    );
  })()}
</div>
</>}
        </section>
      ) : (
        <section className="workspace">
          <article className="panel">
            <h3>Nueva identidad</h3>
            <p className="description">
              Añade fotos de una misma persona. Analizaremos sus rasgos y prepararemos
              cinco vistas de rostro y tres de cuerpo para que las revises.
            </p>

            <label htmlFor="identity-name">Nombre de la identidad</label>
            <input
              id="identity-name" disabled={saving}
              value={identityName}
              onChange={(event) => setIdentityName(event.target.value)}
              placeholder="Ej. Identidad editorial"
            />

            <div className="upload-area">
              <label htmlFor="reference-images">
                Imágenes de referencia (máximo 12)
              </label>
              <input
                id="reference-images" disabled={saving}
                type="file"
                accept="image/jpeg,image/png,image/webp"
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
                      disabled={saving} onClick={() => removeReference(reference.id)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <BodyPicker value={newBody} onChange={setNewBody} disabled={saving} />
            {isAdmin && <EnginePicker value={engines.sheet} quality={engines.sheetQuality} onQuality={engines.setSheetQuality} ready={engines.ready} busy={saving} change={engines.setSheet} />}
            <p className="description">Se usará saldo para el análisis con OpenAI y 8 tomas con {imageModels[engines.sheet]}.
              Al terminar cada revisión, las descartadas se regenerarán automáticamente con costo adicional.</p>
            <button type="button" onClick={createIdentity} disabled={saving || engines.ready === null}>
              {saving ? "Guardando referencias…" : "Crear identidad y generar 8 tomas"}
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
                    disabled={saving} onClick={() => changeProfile(identity)}
                  >
                    <span className="identity-open-text">
                      <strong>{identity.name}</strong>
                      <span className="description">
                        {identity.profile_json?.sheetBatch ? "Ficha en proceso · Continuar" : (identity.profile_json?.images?.length ?? 0) + " imágenes"}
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

      {canDownload && <button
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
      </button>}
    </div>
  </div>
)}
        </>
      )}
    </main>
  );
}
