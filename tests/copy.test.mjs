// The app's own words must stay neutral: no health, medical or weight topics in examples, prompts or UI copy.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { EXAMPLES } from "../lib/examples.mjs";
import { SMART_FIELDS, hasHealthWord, HEALTH_NOTE } from "../lib/plan.mjs";

test("examples and SMART prompts contain no health words", () => {
  // The gym example may say "gym" (visits are counted, nothing is claimed). Every other health word stays out.
  for (const ex of EXAMPLES) for (const v of Object.values(ex).flat()) assert.equal(hasHealthWord(String(v).replace(/\bgym\b/gi, "")), false, `${ex.id}: ${v}`);
  for (const f of SMART_FIELDS) for (const v of [f.name, f.prompt, f.placeholder]) assert.equal(hasHealthWord(v), false, v);
});

test("component copy has no health words (the neutral note is imported, not typed)", () => {
  for (const f of readdirSync(new URL("../components/", import.meta.url)).filter((n) => n.endsWith(".tsx"))) {
    const src = readFileSync(new URL(`../components/${f}`, import.meta.url), "utf8");
    assert.equal(hasHealthWord(src.replace(/HEALTH_NOTE|mentionsHealth|health(?=[ ,)}&-])/g, "")), false, f);
  }
  assert.match(HEALTH_NOTE, /no health, medical or weight advice/);
});

test("series disclaimer and hub link come from config, not retyped in components", () => {
  for (const f of readdirSync(new URL("../components/", import.meta.url)).filter((n) => n.endsWith(".tsx"))) {
    assert.doesNotMatch(readFileSync(new URL(`../components/${f}`, import.meta.url), "utf8"), /Provided as-is|playing-santa-hub/, f);
  }
});
