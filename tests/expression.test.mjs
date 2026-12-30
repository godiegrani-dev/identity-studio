import {test} from "node:test";
import assert from "node:assert/strict";
import {expressionDirection,pairExpression} from "../src/lib/expression.ts";

test("successive takes vary without modifying saved pose or reusing the reference gesture",()=>{
  const pose=Object.freeze({name:"De pie",description:"Manos en la cintura"});
  const variants=Array.from({length:6},(_,i)=>expressionDirection(pose,i));
  assert.equal(new Set(variants).size,6);
  assert.equal(expressionDirection(pose,6),variants[0]);
  assert.equal(expressionDirection(pose,0),variants[0]);
  assert.match(variants[0],/Ignore fixed expressions/);
});

test("explicit moods and gaze override suggestions and still permit small movements",()=>{
  for (const name of ["Seria mirando a cámara","Sonríe con los ojos cerrados","Sin sonrisa, de perfil","Serious, looking away"]) {
    const pose={name};
    for(let i=0;i<6;i++){
      const result=expressionDirection(pose,i);
      assert.doesNotMatch(result,/smile|If gaze is free/);
      assert.match(result,/Keep the requested expression/);
    }
    assert.notEqual(expressionDirection(pose,0),expressionDirection(pose,1));
  }
  assert.match(expressionDirection({name:"De pie",description:"mirada al piso"}),/Respect the specified/);
});

test("two people get different directions within the shared interaction",()=>{
  for(let i=0;i<6;i++){
    const result=pairExpression("Conversan y sonríen",i);
    const [,a,b]=result.match(/1: (.+)\. 2: (.+)\./);
    assert.notEqual(a,b);
    for(const cue of [a,b])assert.match(cue,/smile|laugh/);
  }
});
