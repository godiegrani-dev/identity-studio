import {test} from "node:test";
import assert from "node:assert/strict";
import {interactions, sharedInteraction, portraitOrder} from "../src/lib/pairScene.ts";

test("legacy independent poses resolve to one shared pose", () => {
  assert.equal(sharedInteraction("Cada persona mantiene su pose"), interactions[0]);
  for (const pose of interactions) assert.equal(sharedInteraction(pose),pose);
});

test("OpenAI reference indices match both people for every supported group size", () => {
  for (let a=1;a<=5;a++) for (let b=1;b<=5;b++) {
    const {order,first,second}=portraitOrder(a,b);
    assert.deepEqual(order.slice(0,2),[0,a]);
    assert.equal(order.length,a+b);
    assert.deepEqual(first.map(i=>order[i-1]),Array.from({length:a},(_,i)=>i));
    assert.deepEqual(second.map(i=>order[i-1]),Array.from({length:b},(_,i)=>a+i));
  }
});
