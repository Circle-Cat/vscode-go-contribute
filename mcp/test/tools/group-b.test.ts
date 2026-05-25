import { test } from "node:test";
import assert from "node:assert/strict";
import { tools } from "../../src/tools/group-b-tests.ts";

test("group B exposes unit_test and integration_test", () => {
  const names = tools.map((t) => t.definition.name).sort();
  assert.deepEqual(names, ["integration_test", "unit_test"]);
});

test("integration_test schema accepts grep and with_gopls", () => {
  const t = tools.find((x) => x.definition.name === "integration_test")!;
  const props = (t.definition.inputSchema as { properties: Record<string, unknown> })
    .properties;
  assert.ok("grep" in props);
  assert.ok("with_gopls" in props);
});
