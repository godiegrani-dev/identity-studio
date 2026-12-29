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
