import test from "node:test";
import assert from "node:assert/strict";
import {totals,sceneCosts} from "../src/lib/costReport.ts";

const scene={day:"2026-12-30",provider:"openai",model:"model",quality:"medium",people:1,
  operation:"scene",calls:2,cost:0.2,images:2,failed:0,uncertain:0,pending:0,unverified:2};
test("separate model, provider, quality and pair, counting each scene once",()=>{
  const groups=sceneCosts([scene,scene,{...scene,provider:"fal"},{...scene,people:2},
    {...scene,quality:"high"},{...scene,operation:"sheet"}],"openai",0.3);
  assert.equal(groups.length,3);
  assert.equal(groups[0].images,4);
  assert.equal(groups[0].remaining,3);
  assert.equal(groups[1].people,2);
});
test("partial costs and missing balances do not produce forecasts",()=>{
  assert.equal(sceneCosts([scene],"openai")[0].remaining,null);
  assert.equal(sceneCosts([{...scene,pending:1}],"openai",2)[0].remaining,null);
  assert.equal(sceneCosts([scene],"openai",-1)[0].remaining,0);
  assert.equal(sceneCosts([{...scene,images:0}],"openai",2)[0].remaining,null);
});
test("include known costs of unsuccessful attempts, count only image operations",()=>{
  const failed={...scene,images:0,failed:1,cost:0.1,calls:1};
  const data=[scene,failed,{...failed,operation:"analysis"},{...failed,operation:"preview_text"}];
  const t=totals(data);
  assert.equal(t.images,2);
  assert.equal(t.failed,1);
  assert.equal(t.cost,0.5);
  assert.equal(sceneCosts(data,"openai",3)[0].remaining,20);
});
