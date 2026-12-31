import {test} from "node:test";
import assert from "node:assert/strict";
import {sceneError} from "../src/lib/sceneError.ts";

test("scene errors retain the reason and explain the quality tradeoff", () => {
  for (const status of [402,422,429,502,503,504]) {
    const text = sceneError("Motivo.", status, true);
    assert.match(text, /^Motivo\. .*otro motor en Opciones avanzadas\. La calidad puede variar\.$/);
    assert.equal(sceneError("Motivo.",status,false),"Motivo.");
  }
});

test("no engine suggestion for invalid input or sign-in problems", () => {
  for (const status of [400,401,403]) assert.equal(sceneError("Error.",status,true),"Error.");
});
