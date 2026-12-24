import test from "node:test";
import assert from "node:assert/strict";
import { loadPlan, savePlan, clearPlan, STORAGE_KEY } from "../lib/store.mjs";
import { emptyPlan, planFromExample } from "../lib/plan.mjs";

const fake = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), _m: m };
};

test("save then load returns the same plan", () => {
  const s = fake(); const p = planFromExample("save", "2027-01-04");
  assert.equal(savePlan(s, p), true);
  assert.deepEqual(loadPlan(s), p);
});

test("a blank plan removes the saved entry", () => {
  const s = fake(); savePlan(s, planFromExample("save", "2027-01-04"));
  assert.ok(s._m.has(STORAGE_KEY));
  savePlan(s, emptyPlan("2027-01-04"));
  assert.equal(s._m.has(STORAGE_KEY), false);
});

test("damaged or foreign data loads as null", () => {
  for (const raw of ["{", "null", "[]", JSON.stringify({ v: 2, plan: {} }), JSON.stringify({ plan: {} }), ""]) assert.equal(loadPlan(fake({ [STORAGE_KEY]: raw })), null, raw);
  assert.equal(loadPlan(fake()), null);
});

test("blocked or full storage never throws", () => {
  const boom = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("full"); }, removeItem() { throw new Error("blocked"); } };
  assert.equal(loadPlan(boom), null);
  assert.equal(savePlan(boom, planFromExample("save", "2027-01-04")), false);
  assert.equal(clearPlan(boom), false);
  assert.equal(savePlan(null, planFromExample("save", "2027-01-04")), false);
  assert.equal(loadPlan(null), null);
});

test("clear removes the plan", () => {
  const s = fake(); savePlan(s, planFromExample("save", "2027-01-04"));
  assert.equal(clearPlan(s), true);
  assert.equal(loadPlan(s), null);
});
