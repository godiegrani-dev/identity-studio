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
