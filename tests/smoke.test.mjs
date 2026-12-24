// Starter test: replace or extend with the app's own hand-verified tests.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("series config carries the disclaimer constant", () => {
  const cfg = JSON.parse(readFileSync(new URL("../lib/series-config.json", import.meta.url), "utf8"));
  assert.match(cfg.disclaimer, /^Disclaimer: Provided as-is, with no warranty\./);
});
