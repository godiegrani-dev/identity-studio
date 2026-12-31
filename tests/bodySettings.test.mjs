import {test} from "node:test";
import assert from "node:assert/strict";
import {readBody,defaultBody,buildDirection,bodyViewDirection} from "../src/lib/bodySettings.ts";

test("legacy profiles keep original proportions and use opaque sports swimwear",()=>{
  assert.deepEqual(readBody(),defaultBody);
  assert.equal(buildDirection(), "");
  assert.match(bodyViewDirection(),/opaque navy one-piece athletic swimsuit/);
});
test("all custom builds support distinct strengths without adding clothes to scenes",()=>{
  const variants=new Set();
  for(const build of ["slim","athletic","curvy","full"]) {
    for(const strength of ["subtle","moderate","pronounced"]) {
      const body={build,strength,outfit:"sport"};
      const value=buildDirection(body);
      assert.ok(value.includes(strength));
      assert.doesNotMatch(value,/swimsuit|shorts/);
      assert.ok(bodyViewDirection(body).includes(value));
      assert.match(bodyViewDirection(body),/sports top/);
      variants.add(value);
    }
  }
  assert.equal(variants.size,12);
});
test("unexpected profile fields cannot inject text",()=>{
  assert.deepEqual(readBody({strength:"constructor",build:"arbitrary",outfit:"__proto__"}),defaultBody);
});

test("fully covered studio option preserves the requested build",()=>{
  const text=bodyViewDirection({outfit:"covered",build:"slim",strength:"subtle"});
  assert.match(text,/long-sleeved athletic shirt/);
  assert.match(text,/full-length straight track pants/);
  assert.match(text,/leaner silhouette/);
  assert.doesNotMatch(text,/swimsuit|shorts/);
});
