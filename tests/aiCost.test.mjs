import test from "node:test";
import assert from "node:assert/strict";
import {estimateUSD, analysisModel, imageModel} from "../src/lib/aiCost.ts";

test("charge each image call once using the reported text and image breakdown", () => {
  const usage = {input_tokens:1200, input_tokens_details:{text_tokens:200,image_tokens:1000},output_tokens:500};
  assert.equal(estimateUSD(imageModel,usage,1,"medium"),0.024);
  assert.equal(estimateUSD(imageModel,{...usage, input_tokens_details:{image_tokens:0}}),0.021);
});

test("mini analysis discounts only cached tokens", () => {
  assert.equal(estimateUSD(analysisModel,{input_tokens:1000,input_tokens_details:{cached_tokens:200},output_tokens:100}),0.0005);
});

test("unknown prices or incomplete usage stay pending", () => {
  for (const usage of [undefined, {}, {input_tokens:30,output_tokens:100},
    {input_tokens:10,output_tokens:1,input_tokens_details:{image_tokens:12}},
    {input_tokens:10,output_tokens:1,input_tokens_details:{image_tokens:5,cached_tokens:5}}])
    assert.equal(estimateUSD(imageModel,usage),null);
  assert.equal(estimateUSD("unknown", {input_tokens:10,output_tokens:1}),null);
});

test("fal uses supported output sizes and does not charge missing images", () => {
  assert.equal(estimateUSD("fal-ai/kling-image/o1",null,1,"2K"),0.028);
  assert.equal(estimateUSD("fal-ai/nano-banana-2/edit",null,1,"1K"),0.08);
  assert.equal(estimateUSD("fal-ai/bytedance/seedream/v5/lite/edit",null,1,"1600x2400"),0.035);
  assert.equal(estimateUSD("fal-ai/kling-image/o1",null,0,"1K"),null);
  assert.equal(estimateUSD("fal-ai/kling-image/o1",null,1,"4K"),null);
});
