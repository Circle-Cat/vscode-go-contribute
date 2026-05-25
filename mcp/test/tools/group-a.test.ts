import { test } from "node:test";
import assert from "node:assert/strict";
import { tools } from "../../src/tools/group-a-static.ts";

test("group A exposes lint, typecheck, generate_check", () => {
  const names = tools.map((t) => t.definition.name).sort();
  assert.deepEqual(names, ["generate_check", "lint", "typecheck"]);
});

test("each definition has a non-empty description and inputSchema", () => {
  for (const t of tools) {
    assert.ok(t.definition.description.length > 0, `${t.definition.name} description`);
    assert.equal(typeof t.definition.inputSchema, "object");
  }
});
