import test from "node:test";
import assert from "node:assert/strict";
import {SheetBlocked,canContinue,selectedRefs} from "../src/lib/sheetRecovery.ts";

test("saved batches default to their first four references and ignore unrelated paths",()=>{
  const images=["a","b","c","d","e"];
  assert.deepEqual(selectedRefs(images),["a","b","c","d"]);
  assert.deepEqual(selectedRefs(images,["e","b","other"]),["b","e"]);
});
test("blocked sheets require a changed, nonempty selection",()=>{
  assert.equal(canContinue(["a","b"],["b","a"],true),false);
  assert.equal(canContinue(["a","b"],[],true),false);
  assert.equal(canContinue(["a","b"],["a"],true),true);
  assert.equal(canContinue(["a"],["a"],false),true);
  assert.equal(canContinue(["a"],["a","b","c","d","e"],false),false);
});
test("the sheet error identifies the step without scene suggestions",()=>{
  const error=new SheetBlocked("1. Rostro frontal");
  assert.match(error.message,/Rostro frontal/);
  assert.doesNotMatch(error.message,/escena|pose de pie/);
});
