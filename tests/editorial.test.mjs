import { test } from "node:test";
import assert from "node:assert/strict";
import { editorialDirection, openAIProblem } from "../src/lib/editorial.ts";

test("existing outfits and both sides of a pair", () => {
  const swim = {name:"Conjunto", description:"Traje de baño estampado"};
  const lace = {name:"LENCERÍA negra"};
  assert.match(editorialDirection(swim), /^Swimwear/);
  assert.match(editorialDirection(undefined, lace), /^Lingerie/);
  assert.match(editorialDirection(lace,swim), /^Fashion/);
  assert.match(editorialDirection({name:"Biquini rojo"}), /^Swimwear/);
  assert.equal(editorialDirection({name:"Vestido con encaje y sandalias de playa"}),"");
  assert.equal(editorialDirection(),"");
});

test("confirmed content blocks get actionable suggestions, other errors stay distinct", () => {
  assert.match(openAIProblem("moderation_blocked",400).error,/pose/);
  assert.match(openAIProblem("content_policy_violation",400,true).error,/referencia/);
  assert.equal(openAIProblem("insufficient_quota",429).status,402);
  assert.equal(openAIProblem(null,429).status,429);
  assert.equal(openAIProblem(null,503).status,503);
  assert.equal(openAIProblem("invalid_image",400).status,502);
});
