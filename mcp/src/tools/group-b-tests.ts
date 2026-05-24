import type { Tool } from "../server.js";
import { runCommand } from "../lib/exec.js";
import { parseMochaJson } from "../lib/mocha-parse.js";
import { EXTENSION_DIR } from "../lib/paths.js";

function envFor(grep?: string) {
  const env = { ...process.env, MOCHA_REPORTER: "json" } as NodeJS.ProcessEnv;
  if (grep) env.MOCHA_GREP = grep;
  return env;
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
    const r = await runCommand("npm", ["run", "unit-test"], {
      cwd: EXTENSION_DIR,
      env: envFor(grep),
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
    const r = await runCommand("npm", ["run", script], {
      cwd: EXTENSION_DIR,
      env: { ...envFor(a.grep), DISPLAY: process.env.DISPLAY ?? ":99" },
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
