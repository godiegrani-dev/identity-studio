import test from "node:test";
import assert from "node:assert/strict";
import {diagnose,reportedTicks,outcomeFor} from "../src/lib/grokDiagnostics.ts";
test("explicit moderation can arrive on a successful HTTP response",()=>{
  assert.equal(diagnose(200,{data:[{respect_moderation:false,b64_json:"abc"}]}),"content");
  assert.equal(diagnose(403,{error:{code:"content_policy_violation"}}),"content");
  assert.equal(diagnose(400,{error:"Image moderated"}),"content");
  assert.equal(diagnose(403,{error:"account blocked"}),"access");
  assert.equal(diagnose(200,{data:[{b64_json:"abc"}]}),"ok");
});
test("distinguish rate, credits and technical failures",()=>{
  for(const [status,expected] of [[400,"input"],[401,"auth"],[402,"billing"],[403,"access"],[413,"size"],[422,"input"],[429,"rate"],[500,"provider"],[504,"timeout"],[200,"response"]])
    assert.equal(diagnose(status,null),expected);
  assert.equal(diagnose(429,{error:{message:"insufficient credits"}}),"billing");
  assert.equal(diagnose(403,{code:"rate_limit"}),"rate");
  assert.equal(outcomeFor("network"),"uncertain");
  assert.equal(outcomeFor("decode"),"failed");
});
test("preserve explicit zero charges and reject missing or invalid amounts",()=>{
  assert.equal(reportedTicks("400000000")/1e10,0.04);
  assert.equal(reportedTicks(0),0);
  for(const v of [null,undefined,NaN,-1,1.4,"",true,"-1",1e15]) assert.equal(reportedTicks(v),undefined);
});
