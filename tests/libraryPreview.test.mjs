import {test} from "node:test";
import assert from "node:assert/strict";
import {previewPrompt, validPreviewText} from "../src/lib/libraryPreview.ts";

for (const [kind,pattern,change] of [
  ["wardrobes", /mannequin/, "Agrega tenis rojos"],
  ["poses", /figure/, "Levanta el brazo derecho"],
  ["environments", /No people/, "Quita el sofá y agrega un piano"]
]) {
  test(kind + " preserves the category across revisions", () => {
    const text = {name:"Ficha",description:"Detalles originales"};
    const initial = previewPrompt(kind,text,"");
    const edit = previewPrompt(kind,text,change);
    assert.match(initial,pattern);
    assert.ok(edit.startsWith(initial));
    assert.ok(edit.includes(change));
    assert.ok(edit.includes(text.description));
  });
}

test("preview text validation accepts a name alone and rejects malformed input", () => {
  assert.ok(validPreviewText({name:"Vestido",description:""}));
  for (const value of [null,{}, {name:" ",description:""}, {name:"Pose",description:[]},
      {name:"Sala",description:"a".repeat(4001)}]) assert.equal(validPreviewText(value),false);
});

import {readPreview, requestLibraryPreview} from "../src/lib/libraryPreview.ts";

test("reads a delayed preview and preserves attribution for transport failures", async () => {
  const draft = {name:"Palacio en el desierto",description:"Tadelakt",image:"data:image/jpeg;base64,/9j/"};
  assert.deepEqual(await readPreview(new Response("\n\n"+JSON.stringify(draft)+"\n")),draft);
  await assert.rejects(readPreview(new Response("gateway",{status:504})),/tiempo de espera/);
  await assert.rejects(readPreview(new Response("<html>",{headers:{"Content-Type":"text/html"}})),/página web/);
  await assert.rejects(readPreview(new Response("broken",{status:502,headers:{"x-vercel-id":"abc-123"}})),/502 · ID abc-123/);
  await assert.rejects(readPreview(new Response('\n{"status":422,"error":"Revisa la descripción."}',{headers:{"Content-Type":"application\/x-ndjson"}})),/Revisa la descripción. \(422\)/);
});

const room = {kind:"environments",name:"Palacio",description:"Arcos de herradura",change:""};
test("access failures stop before sending library data or requesting images",async()=>{
  for(const [response,pattern] of [
    [new Response("<html>",{headers:{"Content-Type":"text/html"}}),/página web/],
    [new Response("",{status:401}),/sesión/],
    [{type:"opaqueredirect",headers:new Headers()},/redirigió/],
    [Response.json({}),/versión/],
  ]) {
    const calls=[];
    await assert.rejects(requestLibraryPreview({},room,async(url,options)=>{
      calls.push(JSON.parse(options.body));
      return response;
    }),pattern);
    assert.deepEqual(calls,[{action:"check-library"}]);
  }
});
test("the verified scene endpoint receives one paid request, even on incomplete delivery",async()=>{
  const calls=[];
  await assert.rejects(requestLibraryPreview({},room,async(url,options)=>{
    assert.equal(url,"/api/generate-image");
    assert.equal(options.redirect,"manual");
    calls.push(JSON.parse(options.body));
    return calls.length===1?Response.json({libraryReady:true}):new Response("broken");
  }),/incompleta/);
  assert.deepEqual(calls,[{action:"check-library"},{action:"render-library",item:room}]);
});
