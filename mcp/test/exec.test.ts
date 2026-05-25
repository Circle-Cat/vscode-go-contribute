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

test("runCommand preserves binary stdout when encoding=binary", async () => {
  // Write bytes 0x89 0x50 0x4E 0x47 0xff 0x00 0x80 (PNG-like, plus high bytes).
  const script = `process.stdout.write(Buffer.from([0x89,0x50,0x4e,0x47,0xff,0x00,0x80]))`;
  const res = await runCommand("node", ["-e", script], { encoding: "binary" });
  assert.equal(res.exitCode, 0);
  const buf = Buffer.from(res.stdout, "binary");
  assert.deepEqual(
    Array.from(buf),
    [0x89, 0x50, 0x4e, 0x47, 0xff, 0x00, 0x80],
  );
});
