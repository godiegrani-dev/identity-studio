// Standard USD rates, https://developers.openai.com/api/docs/models/ and fal.ai model pages.
// Persist the version alongside estimates, so tariff changes don't rewrite history.
export const priceVersion = "2026-12-30";
export const imageModel = "gpt-image-2.5-sunburst";
export const analysisModel = "gpt-4.1-mini";

export type Usage = {
  input_tokens?: number;
  output_tokens?: number;
  input_tokens_details?: { image_tokens?: number; text_tokens?: number; cached_tokens?: number };
  output_tokens_details?: { reasoning_tokens?: number; image_tokens?: number; text_tokens?: number };
};

function count(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
}

export function estimateUSD(model: string, usage?: Usage | null, images = 0, quality = "", references = 0) {
  // fal rates apply only to the resolutions actually requested by Identity Studio.
  if (images === 1) {
    if (count(references) && references >= 1 && references <= 5) {
      if (model === "grok-imagine-image" && quality === "1K") return (20 + 2 * references) / 1000;
      if (model === "grok-imagine-image-2.0" && quality === "1K medium") return (6 + references) / 100;
    }
    if (model === "fal-ai/kling-image/o1" && ["1K","2K"].includes(quality)) return 0.028;
    if (model === "fal-ai/nano-banana-2/edit" && quality === "1K") return 0.08;
    if (model === "fal-ai/bytedance/seedream/v5/lite/edit" && quality === "1600x2400") return 0.035;
  }
  const {input_tokens: input, output_tokens: output, input_tokens_details: details} = usage ?? {};
  if (!count(input) || !count(output) || input + output === 0) return null;
  const cached = details?.cached_tokens ?? 0;
  if (!count(cached) || cached > input) return null;
  if (model === analysisModel)
    return ((input - cached) * 4 + cached + output * 16) / 10_000_000;
  if (model !== imageModel || cached > 0) return null; // cached modality unknown
  const image = details?.image_tokens;
  if (!count(image) || image > input ||
      (details?.text_tokens !== undefined && details.text_tokens !== input - image)) return null;
  const billedOutput = usage?.output_tokens_details?.image_tokens ?? output;
  if (!count(billedOutput) || billedOutput > output) return null;
  return ((input - image) * 5 + image * 8 + billedOutput * 30) / 1_000_000;
}
