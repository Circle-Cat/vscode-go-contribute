import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMochaJson } from "../src/lib/mocha-parse.ts";

const FIXTURE = JSON.stringify({
  stats: { passes: 2, failures: 1, pending: 1, tests: 4 },
  failures: [
    {
      title: "thing fails",
      fullTitle: "Suite thing fails",
      err: { message: "boom", stack: "Error: boom\n    at x" },
    },
  ],
  passes: [
    { title: "ok 1", fullTitle: "Suite ok 1" },
    { title: "ok 2", fullTitle: "Suite ok 2" },
  ],
  pending: [{ title: "skipped", fullTitle: "Suite skipped" }],
});

test("parseMochaJson reports counts and failure details", () => {
  const r = parseMochaJson(FIXTURE);
  assert.equal(r.passed, 2);
  assert.equal(r.failed, 1);
  assert.equal(r.skipped, 1);
  assert.equal(r.failures.length, 1);
  assert.equal(r.failures[0].title, "Suite thing fails");
  assert.match(r.failures[0].error, /boom/);
  assert.match(r.failures[0].stack ?? "", /Error: boom/);
});

test("parseMochaJson tolerates non-JSON output", () => {
  const r = parseMochaJson("this is not json\nyolo");
  assert.equal(r.passed, 0);
  assert.equal(r.failed, 0);
  assert.equal(r.skipped, 0);
  assert.equal(r.parseError, true);
});

test("parseMochaJson extracts JSON from mixed stdout", () => {
  const mixed = "noise before\n" + FIXTURE + "\nnoise after";
  const r = parseMochaJson(mixed);
  assert.equal(r.passed, 2);
  assert.equal(r.failed, 1);
});
