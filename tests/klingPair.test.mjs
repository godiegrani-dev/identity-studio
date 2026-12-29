import { test } from "node:test";
import assert from "node:assert/strict";
import { klingPairImages, klingPortraits } from "../src/lib/klingPair.ts";

test("both three-quarter portraits take priority over body views", () => {
  const refs = klingPortraits({images:["original"], visualSheet:{
    "body-front":"body", "face-front":"front", "face-left-three-quarter":"left", "face-right-three-quarter":"right"
  }});
  assert.deepEqual(refs, ["front","original","left","right"]);
  assert.deepEqual(klingPortraits({images:["a","a","b"]}), ["a","b"]);
});

for (const location of [undefined, "garden"]) {
  test("separate elements and balanced guides " + (location ?? "without background"), () => {
    const input = klingPairImages(["a"], ["b","b2","b3","b4"], location);
    assert.deepEqual(input.image_urls, location ? [location] : ["a","b"]);
    assert.deepEqual(input.elements, [
      {frontal_image_url:"a"},
      {frontal_image_url:"b",reference_image_urls:["b2","b3","b4"]},
    ]);
  });
}
