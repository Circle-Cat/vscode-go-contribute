import type { Tool } from "../server.js";
import { runCommand } from "../lib/exec.js";
import { EXTENSION_DIR, VSCODE_GO_DIR } from "../lib/paths.js";

const lint: Tool = {
  definition: {
    name: "lint",
    description:
      "Run `npm run lint` inside vscode-go/extension. Returns structured findings.",
    inputSchema: {
      type: "object",
      properties: { fix: { type: "boolean", default: false } },
      additionalProperties: false,
    },
  },
  handler: async (args) => {
    const fix = (args as { fix?: boolean }).fix === true;
    const r = await runCommand("npm", ["run", fix ? "lint:fix" : "lint"], {
      cwd: EXTENSION_DIR,
    });
    return {
      ok: r.exitCode === 0,
      exit_code: r.exitCode,
      stdout_tail: r.stdout.slice(-4000),
      stderr_tail: r.stderr.slice(-4000),
      duration_ms: r.durationMs,
    };
  },
};

const typecheck: Tool = {
  definition: {
    name: "typecheck",
    description: "Run TypeScript `tsc --noEmit` inside vscode-go/extension.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  handler: async () => {
    const r = await runCommand("npx", ["tsc", "--noEmit"], { cwd: EXTENSION_DIR });
    return {
      ok: r.exitCode === 0,
      exit_code: r.exitCode,
      errors_tail: r.stdout.slice(-4000),
      stderr_tail: r.stderr.slice(-2000),
      duration_ms: r.durationMs,
    };
  },
};

const generateCheck: Tool = {
  definition: {
    name: "generate_check",
    description:
      "Run `go run tools/generate.go -w=false -gopls=true` to verify generated docs are in sync. Upstream CI requires this.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  handler: async () => {
    const r = await runCommand(
      "go",
      ["run", "tools/generate.go", "-w=false", "-gopls=true"],
      { cwd: VSCODE_GO_DIR },
    );
    return {
      ok: r.exitCode === 0,
      exit_code: r.exitCode,
      drift_report: r.stdout.slice(-4000),
      stderr_tail: r.stderr.slice(-2000),
      duration_ms: r.durationMs,
    };
  },
};

export const tools: Tool[] = [lint, typecheck, generateCheck];
