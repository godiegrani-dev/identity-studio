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
