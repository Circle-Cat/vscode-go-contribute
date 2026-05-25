import type { Tool } from "../server.js";
import { runCommand } from "../lib/exec.js";
import { parseMochaJson } from "../lib/mocha-parse.js";
import { EXTENSION_DIR } from "../lib/paths.js";

// vscode-go's `unit-test` / `test` / `test:gopls` npm scripts don't read
// MOCHA_REPORTER from the environment (Mocha has no such env var). Pass
// `--reporter json` (and optionally `--grep ...`) as CLI args through
// `npm run ... -- ...` so they get appended to the underlying mocha
// invocation.
function mochaArgs(grep?: string): string[] {
  const args = ["--", "--reporter", "json"];
  if (grep) args.push("--grep", grep);
  return args;
}

const unitTest: Tool = {
  definition: {
    name: "unit_test",
    description:
      "Run `npm run unit-test` inside vscode-go/extension. Returns structured Mocha results.",
    inputSchema: {
      type: "object",
      properties: { grep: { type: "string" } },
      additionalProperties: false,
    },
  },
  handler: async (args) => {
    const grep = (args as { grep?: string }).grep;
    const r = await runCommand("npm", ["run", "unit-test", ...mochaArgs(grep)], {
      cwd: EXTENSION_DIR,
    });
    const parsed = parseMochaJson(r.stdout);
    return {
      ok: r.exitCode === 0 && parsed.failed === 0 && !parsed.parseError,
      exit_code: r.exitCode,
      ...parsed,
      stderr_tail: r.stderr.slice(-2000),
      duration_ms: r.durationMs,
    };
  },
};

const integrationTest: Tool = {
  definition: {
    name: "integration_test",
    description:
      "Run vscode-go integration tests under Xvfb. Downloads VS Code on first run. When with_gopls=true, uses the gopls test variant.",
    inputSchema: {
      type: "object",
      properties: {
        grep: { type: "string" },
        with_gopls: { type: "boolean", default: false },
      },
      additionalProperties: false,
    },
  },
  handler: async (args) => {
    const a = args as { grep?: string; with_gopls?: boolean };
    const script = a.with_gopls ? "test:gopls" : "test";
    const r = await runCommand("npm", ["run", script, ...mochaArgs(a.grep)], {
      cwd: EXTENSION_DIR,
      env: { ...process.env, DISPLAY: process.env.DISPLAY ?? ":99" },
    });
    const parsed = parseMochaJson(r.stdout);
    return {
      ok: r.exitCode === 0 && parsed.failed === 0 && !parsed.parseError,
      exit_code: r.exitCode,
      ...parsed,
      stderr_tail: r.stderr.slice(-4000),
      duration_ms: r.durationMs,
    };
  },
};

export const tools: Tool[] = [unitTest, integrationTest];
