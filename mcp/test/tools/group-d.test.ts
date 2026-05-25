import { test } from "node:test";
import assert from "node:assert/strict";
import { tools } from "../../src/tools/group-d-ui.ts";

test("group D exposes 4 UI smoke tools", () => {
  const names = tools.map((t) => t.definition.name).sort();
  assert.deepEqual(
    names,
    ["launch_dev_host", "read_dev_host_log", "screenshot", "stop_dev_host"],
  );
});

test("read_dev_host_log accepts stream enum and tail_lines", () => {
  const t = tools.find((x) => x.definition.name === "read_dev_host_log")!;
  const schema = t.definition.inputSchema as {
    properties: { stream: { enum: string[] }; tail_lines: { type: string } };
  };
  assert.deepEqual(schema.properties.stream.enum.sort(), ["both", "stderr", "stdout"]);
  assert.equal(schema.properties.tail_lines.type, "number");
});
