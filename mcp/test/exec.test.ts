import { test } from "node:test";
import assert from "node:assert/strict";
import { runCommand } from "../src/lib/exec.ts";

test("runCommand captures stdout and exit code on success", async () => {
  const res = await runCommand("node", ["-e", "console.log('hi')"], {});
  assert.equal(res.exitCode, 0);
  assert.match(res.stdout, /hi/);
  assert.equal(res.stderr, "");
  assert.ok(res.durationMs >= 0);
});

test("runCommand captures stderr and non-zero exit", async () => {
  const res = await runCommand(
    "node",
    ["-e", "console.error('boom'); process.exit(3)"],
    {},
  );
  assert.equal(res.exitCode, 3);
  assert.equal(res.stdout, "");
  assert.match(res.stderr, /boom/);
});

test("runCommand enforces timeout", async () => {
  const res = await runCommand(
    "node",
    ["-e", "setTimeout(()=>{}, 5000)"],
    { timeoutMs: 200 },
  );
  assert.equal(res.timedOut, true);
  assert.notEqual(res.exitCode, 0);
});

test("runCommand passes env and cwd", async () => {
  const res = await runCommand(
    "node",
    ["-e", "console.log(process.cwd() + ':' + (process.env.FOO ?? ''))"],
    { cwd: "/tmp", env: { ...process.env, FOO: "bar" } },
  );
  assert.match(res.stdout, /^\/tmp:bar/);
});
