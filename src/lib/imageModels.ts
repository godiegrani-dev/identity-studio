export const imageModels = {
  kling: "Kling O1",
  banana: "Nano Banana 2",
  seedream: "Seedream 5.0 Lite",
  openai: "OpenAI",
} as const;

export type ImageModel = keyof typeof imageModels;
export type FalModel = Exclude<ImageModel, "openai">;

export function isFalModel(value: unknown): value is FalModel {
  return value === "kling" || value === "banana" || value === "seedream";
}

export function promptLimit(model: ImageModel) {
  // Reserve room for Kling's image and element instructions.
  return model === "kling" ? 2300 : 12000;
}

export function referenceLimit(model: ImageModel, hasEnvironment: boolean) {
  if (model === "kling") return hasEnvironment ? 4 : 5;
  if (model === "seedream") return hasEnvironment ? 9 : 10;
  return 12;
}

export const sceneModels = {...imageModels, grok:"Grok Imagine", grok2:"Grok Imagine 2.0"} as const;
export type SceneModel = keyof typeof sceneModels;
export function isGrok(value: unknown): value is "grok" | "grok2" {
  return value === "grok" || value === "grok2";
}

export function comparisonPhotos(profile:{visualSheet?:Record<string,string>; images?:string[]}, paired:boolean) {
  const sheet = profile.visualSheet ?? {};
  const priority = paired ? ["face-front","body-front"] :
    ["face-front","face-left-three-quarter","body-front","body-side"];
  return [...new Set([...priority.map(id=>sheet[id]), ...profile.images ?? [], ...Object.values(sheet)]
    .filter(Boolean))].slice(0,paired ? 2 : 4);
}

// Keep reviewed shots and progress when a beta account resumes a legacy batch.
export function sheetForRole<T extends {engine:ImageModel; quality?:string}>(batch:T, isAdmin:boolean) {
  return isAdmin ? batch : {...batch,engine:"openai" as const,quality:undefined};
}
