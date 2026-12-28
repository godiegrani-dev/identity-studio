import { test } from "node:test";
import assert from "node:assert/strict";
import { falFailure } from "../src/lib/falFailure.ts";

const loc = (...path) => ({ detail: [{ loc: ["body", ...path], msg: "invalid" }] });
const guides = { environment: true };
for (const [name, status, payload, expected, pattern, model = "kling", headers = {}] of [
  ["opaque rejection", 422, {detail: "Validation error"}, "unknown", /sin indicar/],
  ["content in second detail", 422, {detail: [{msg:"not allowed"}, {type:"content_policy_violation"}]}, "content", /filtro de contenido/],
  ["explicit public figure restriction", 422, {error:{message:"Public figures not allowed"}}, "likeness", /figuras públicas/],
  ["header", 422, {}, "reference", /referencia/, "banana", {"x-fal-error-type":"image_load_error"}],
  ["Kling identity", 422, loc("elements",0,"reference_image_urls",1), "reference", /identidad/],
  ["environment", 422, loc("image_urls",0), "reference", /foto del ambiente/],
  ["identity", 422, loc("elements",0,"frontal_image_url"), "reference", /identidad/],
  ["seedream identity", 422, loc("image_urls",1), "reference", /identidad/, "seedream"],
  ["resolution", 422, loc("resolution"), "parameter", /resolución/],
  ["prompt", 400, loc("prompt"), "parameter", /descripción/],
  ["spending cap", 403, {detail:"spending limit exceeded"}, "limit", /límite de gasto/],
  ["insufficient balance", 403, {detail:"insufficient_balance"}, "funds", /saldo insuficiente/],
  ["billing unspecified", 402, {}, "billing", /facturación/],
  ["permissions", 403, {}, "access", /acceso/],
  ["rate", 429, {}, "rate", /demasiadas/],
]) {
  test(name, async () => {
    const response = Response.json({...payload, input:"celebrity private data"}, {
      status, headers: {...headers, "x-fal-request-id":"req-123456"},
    });
    const result = await (await falFailure(response, model, guides)).json();
    assert.equal(result.category, expected);
    assert.match(result.error, pattern);
    assert.match(result.error, /req-123456/);
    assert.doesNotMatch(result.error, /private data/);
  });
}
test("no guides or leaked values", async () => {
  const response = Response.json({detail: [{loc:["body","image_urls",0], msg:"https://private.example", input:"Insufficient funds"}],
    request_id:"https://private.example"}, {status:422});
  const result = await (await falFailure(response, "kling", {environment:false})).json();
  assert.match(result.error, /identidad/);
  assert.doesNotMatch(JSON.stringify(result), /private|https/);
});
