import test from "node:test";
import assert from "node:assert/strict";
import {approvedForReview,resumeBatch,startReplacement,cancelReplacement,reviewShot} from "../src/lib/sheetFlow.ts";

const defaults={engine:"openai",quality:"low"};
const faces=["face-front","face-left-profile","face-right-profile","face-left-three-quarter","face-right-three-quarter"];
const bodies=["body-front","body-side","body-back"];
const shots=(ids,label="old")=>Object.fromEntries(ids.map(id=>[id,label+"-"+id]));
const old=shots([...faces,...bodies]);
const body={build:"athletic",strength:"moderate",outfit:"sport"};

function begin(profile) {
  return {...profile,sheetBatch:{...startReplacement(resumeBatch(profile,defaults)),body,drafts:shots(bodies,"new")}};
}

test("resume a legacy manual profile and skip approved views",()=>{
  const p={visualSheet:shots(faces.slice(0,2)),visualDna:{face:"known"}};
  const state=resumeBatch(p,defaults);
  assert.equal(state.paused,false);
  assert.equal(state.engine,"openai");
  assert.equal(Object.keys(approvedForReview({...p,sheetBatch:state})).length,2);
});

test("resume retains pending images, moderation state and cooldown, respecting manual approvals",()=>{
  const prior={...defaults,paused:true,revision:"prior",drafts:shots(faces),rejected:[faces[1]],cooldown:{until:500},blockedStep:"front"};
  const p={sheetBatch:prior,visualSheet:shots([faces[1]],"manual")};
  const next=resumeBatch(p,defaults);
  assert.equal(Object.keys(next.drafts).length,4);
  assert.deepEqual(next.rejected,[]);
  assert.equal(next.cooldown.until,500);
  assert.equal(next.blockedStep,"front");
  assert.notEqual(next.revision,prior.revision);
});

test("approved body stays visible until all replacements pass, including across reload",()=>{
  const initial=begin({visualSheet:old});
  let p=reviewShot(initial,bodies[0],true).next;
  assert.deepEqual(p.visualSheet,old);
  assert.equal(p.body,undefined);
  assert.equal(approvedForReview(p)[bodies[0]],"new-body-front");
  p=JSON.parse(JSON.stringify(p));
  p.sheetBatch=resumeBatch(p,defaults);
  assert.equal(Object.keys(p.sheetBatch.drafts).length,2);
  p=reviewShot(p,bodies[1],true).next;
  const result=reviewShot(p,bodies[2],true);
  assert.deepEqual(result.next.visualSheet,{...shots(faces),...shots(bodies,"new")});
  assert.deepEqual(result.retired,Object.values(shots(bodies)));
  assert.equal(result.next.sheetBatch,undefined);
  assert.deepEqual(result.next.body,body);
});

test("cancelling after partial approval restores all previous drafts and decisions",()=>{
  const batch={...defaults,drafts:old,rejected:[faces[0]],revision:"old"};
  const p=reviewShot(begin({sheetBatch:batch}),bodies[0],true).next;
  const restored=cancelReplacement(p);
  assert.deepEqual(restored.sheetBatch.drafts,old);
  assert.deepEqual(restored.sheetBatch.rejected,batch.rejected);
  assert.equal(restored.body,undefined);
  assert.equal(cancelReplacement(begin({visualSheet:old})).sheetBatch,undefined);
});

test("only rejected body views are retried and pending portraits stay pending",()=>{
  const p=begin({sheetBatch:{...defaults,drafts:old,rejected:[],revision:"old"}});
  const a=reviewShot(p,bodies[0],false);
  assert.equal(a.retry,false);
  const b=reviewShot(a.next,bodies[1],true);
  const c=reviewShot(b.next,bodies[2],true);
  assert.equal(c.retry,true);
  assert.deepEqual(c.next.sheetBatch.rejected,[bodies[0]]);
  c.next.sheetBatch.rejected=[];
  c.next.sheetBatch.drafts[bodies[0]]="retry";
  const d=reviewShot(c.next,bodies[0],true).next;
  assert.deepEqual(d.sheetBatch.drafts,shots(faces));
  assert.equal(d.visualSheet[bodies[0]],"retry");
  assert.equal(d.sheetBatch.replacement,undefined);
  assert.equal(d.sheetBatch.drafts[bodies[0]],undefined);
});

test("seven approved views leave the missing eighth paused without paid retries",()=>{
  const seven=[...faces,...bodies.slice(0,2)];
  const blockedStep="8. Cuerpo posterior";
  let p={sheetBatch:{...defaults,drafts:shots(seven),blockedStep,rejected:[],revision:"v"}};
  for(const id of seven){
    const {next,retry}=reviewShot(p,id,true);
    assert.equal(retry,false);
    assert.equal(next.sheetBatch.blockedStep,blockedStep);
    p=next;
  }
  assert.deepEqual(p.visualSheet,shots(seven));
  p.sheetBatch.drafts["body-back"]="final";
  const final=reviewShot(p,"body-back",true).next;
  assert.equal(final.sheetBatch,undefined);
  assert.equal(Object.keys(final.visualSheet).length,8);
});

test("early approval of two replacements leaves the originals active",()=>{
  const p=begin({visualSheet:old});
  delete p.sheetBatch.drafts["body-back"];
  const a=reviewShot(p,"body-front",true);
  const b=reviewShot(a.next,"body-side",true);
  assert.deepEqual(b.next.visualSheet,old);
  assert.equal(b.retry,false);
  assert.deepEqual(b.retired,[]);
});
