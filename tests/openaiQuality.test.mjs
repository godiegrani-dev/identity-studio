import {test} from "node:test";
import assert from "node:assert/strict";
import {resolveQuality} from "../src/lib/openaiQuality.ts";

const now = Date.parse("2026-12-29T00:00:00Z");
for (const kind of ["scene","sheet"]) {
  test(kind + " enforces paid period even with client overrides", () => {
    for (const request of ["low","medium","high",undefined]) {
      for (const expiry of [undefined,null,"invalid","2026-12-28T12:00:00Z",new Date(now).toISOString()])
        assert.equal(resolveQuality(false,request,kind,expiry,now),"medium");
      assert.equal(resolveQuality(false,request,kind,"2027-01-01T00:00:00Z",now),"high");
    }
  });
  test(kind + " allows only known preview options", () => {
    for (const request of ["low","medium","high"])
      assert.equal(resolveQuality(true,request,kind,undefined),request);
    assert.equal(resolveQuality(true,"invalid",kind,undefined),kind==="sheet"?"low":"medium");
  });
}

import {studioAccess,studioPath} from "../src/lib/openaiQuality.ts";
test("basic preview hides admin tools and premium downloads without changing account",()=>{
  const expiry="2027-01-01";
  assert.deepEqual(studioAccess(true,expiry,"?vista=basica",now),{testing:true,isAdmin:false,canDownload:false});
  assert.deepEqual(studioAccess(true,null,"",now),{testing:false,isAdmin:true,canDownload:true});
  assert.equal(studioAccess(false,expiry,"?vista=basica",now).canDownload,true);
  for (const search of ["?vista=admin","?vista=basica","?premium=1",""])
    assert.deepEqual(studioAccess(false,null,search,now),{testing:false,isAdmin:false,canDownload:false});
});
test("only carry the known basic view through sign-in",()=>{
  assert.equal(studioPath("/login","?vista=basica&next=elsewhere"),"/login?vista=basica");
  assert.equal(studioPath("/","?vista=basica"),"/?vista=basica");
  assert.equal(studioPath("/","?vista=admin"),"/");
});
