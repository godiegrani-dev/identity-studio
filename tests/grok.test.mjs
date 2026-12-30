import test from "node:test";
import assert from "node:assert/strict";
import {comparisonPhotos,isGrok,isFalModel} from "../src/lib/imageModels.ts";
import {estimateUSD} from "../src/lib/aiCost.ts";

const profile={images:["original","front"],visualSheet:{"body-back":"back","face-front":"front","body-side":"side","face-left-three-quarter":"angle","body-front":"body"}};
test("Grok stays separate from fal engines",()=>{
  for(const value of ["grok","grok2"]) {
    assert.equal(isGrok(value),true);
    assert.equal(isFalModel(value),false);
  }
  assert.equal(isGrok("openai"),false);
});
test("comparison reserves a location and prioritizes face and body",()=>{
  assert.deepEqual(comparisonPhotos(profile,false),["front","angle","body","side"]);
  assert.deepEqual(comparisonPhotos(profile,true),["front","body"]);
  assert.deepEqual(comparisonPhotos({images:["one","one","two"]},true),["one","two"]);
  assert.deepEqual(comparisonPhotos({},false),[]);
});
test("Grok estimates include only submitted references and keep unknown charges pending",()=>{
  assert.equal(estimateUSD("grok-imagine-image",null,1,"1K",4),0.028);
  assert.equal(estimateUSD("grok-imagine-image-2.0",null,1,"1K medium",5),0.11);
  assert.equal(estimateUSD("grok-imagine-image-2.0",null,0,"1K medium",5),null);
  assert.equal(estimateUSD("grok-imagine-image",null,1,"1K",6),null);
});

import {grokFashionDirection,editorialDirection} from "../src/lib/editorial.ts";
test("Grok keeps swimwear and lingerie styling independent of pose and camera",()=>{
  for (const name of ["Bikini rojo","Lencería de encaje"]) {
    const text=grokFashionDirection({name});
    assert.match(text,/chosen pose/);
    assert.match(text,/secure coverage/);
    assert.doesNotMatch(text,/Eye-level|relaxed balanced posture/);
    assert.match(editorialDirection({name}),/Eye-level/);
  }
});
test("pair wardrobe guidance keeps the interaction and separate outfits",()=>{
  const text=grokFashionDirection(undefined,{name:"Traje de baño"});
  assert.match(text,/Swimwear/);
  assert.match(text,/shared action/);
  assert.match(text,/assigned person/);
  assert.doesNotMatch(grokFashionDirection({name:"Vestido"}),/Swimwear/);
});

import {sheetForRole} from "../src/lib/imageModels.ts";

test("beta resumes saved batches on OpenAI without losing progress or inheriting overrides",()=>{
  for(const engine of ["openai","kling","banana","seedream"]){
    const batch={engine,quality:"high",drafts:{front:"stored.jpg"},revision:"v",rejected:["side"]};
    assert.deepEqual(sheetForRole(batch,false),{...batch,engine:"openai",quality:undefined});
    assert.equal(sheetForRole(batch,true),batch);
  }
});
