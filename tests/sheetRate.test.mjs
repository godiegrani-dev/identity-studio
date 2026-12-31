import test from "node:test";
import assert from "node:assert/strict";
import {sheetLimit,remainingSeconds} from "../src/lib/sheetRate.ts";
const rate = headers => sheetLimit({code:"rate_limit_exceeded",headers:new Headers(headers)},0);
test("temporary limits honor milliseconds before seconds or HTTP dates",()=>{
  assert.equal(rate({"retry-after-ms":"2500","retry-after":"40"}).seconds,3);
  assert.equal(rate({"retry-after":"31"}).seconds,31);
  assert.equal(rate({"retry-after":"Thu, 01 Jan 1970 00:02:00 GMT"}).seconds,120);
  assert.equal(rate({"retry-after":"-1"}).suggested,true);
  assert.equal(rate({}).seconds,60);
});
test("quota, size and unknown errors do not schedule another call",()=>{
  for(const code of ["credit_balance_exhausted","organization_spend_limit_exceeded","billing_not_active","insufficient_quota","project_spend_limit_exceeded"])
    assert.equal(sheetLimit({code}).category,"billing");
  assert.equal(sheetLimit({code:"rate_limit_exceeded",message:"Request too large"}).category,"size");
  assert.equal(sheetLimit({}).category,"unknown");
  assert.equal(sheetLimit({code:"slow_down"}).category,"rate");
});
test("time left survives reload and never turns negative",()=>{
  assert.equal(remainingSeconds(31000,25001),6);
  assert.equal(remainingSeconds(31000,30999),1);
  assert.equal(remainingSeconds(31000,62000),0);
});
