import { test } from "node:test";
import assert from "node:assert/strict";
import { tools } from "../../src/tools/group-c-issue.ts";

test("group C exposes list_milestone_issues, get_issue, gerrit_mail", () => {
  const names = tools.map((t) => t.definition.name).sort();
  assert.deepEqual(names, ["gerrit_mail", "get_issue", "list_milestone_issues"]);
});

test("list_milestone_issues requires milestone (number)", () => {
  const t = tools.find((x) => x.definition.name === "list_milestone_issues")!;
  const schema = t.definition.inputSchema as {
    required?: string[];
    properties: Record<string, { type: string }>;
  };
  assert.ok(schema.required?.includes("milestone"));
  assert.equal(schema.properties.milestone.type, "number");
});

test("gerrit_mail accepts reviewers, topic, draft", () => {
  const t = tools.find((x) => x.definition.name === "gerrit_mail")!;
  const props = (t.definition.inputSchema as { properties: Record<string, unknown> })
    .properties;
  assert.ok("reviewers" in props && "topic" in props && "draft" in props);
});
