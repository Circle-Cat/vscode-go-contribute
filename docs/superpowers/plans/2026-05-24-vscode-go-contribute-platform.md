# vscode-go-contribute Platform Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a reusable containerized platform that lets Claude Code make end-to-end Gerrit contributions to `golang/vscode-go` from a Coder workspace, with only one manual step (Gerrit login) needed after the workspace boots.

**Architecture:** Single new git repo (`~/vscode-go-contribute/`) carries the MCP server, Claude config, scripts, and vscode-go as a submodule. A new Dockerfile (`~/devops/coder/docker/build/Dockerfile.vscode-go-contribute.Dockerfile`) provides the toolchain image. Coder mounts the repo at `$HOME/vscode-go-contribute/`; Coder's `startup_script` invokes `scripts/entrypoint.sh`, which runs the idempotent `scripts/bootstrap.sh` and registers a 12-tool stdio MCP server (`vscode-go-test`) with the `claude` CLI.

**Tech Stack:** Ubuntu 24.04 base · Node 18 + npm 10 · TypeScript MCP server using `@modelcontextprotocol/sdk` · Go 1.22 + `git-codereview` · Xvfb + fluxbox + x11vnc + ImageMagick for headless UI tests · `node:test` for MCP unit tests · git submodule for vscode-go.

**Two repos affected:**
- `~/devops/` (existing) — one new Dockerfile.
- `~/vscode-go-contribute/` (new, already `git init`-ed with `docs/` committed) — everything else.

---

## Phase A — Repo bootstrap

### Task 1: Add .gitignore and README to new repo

**Files:**
- Create: `~/vscode-go-contribute/.gitignore`
- Create: `~/vscode-go-contribute/README.md`

- [ ] **Step 1: Write .gitignore**

```gitignore
# MCP server build artifacts
mcp/node_modules/
mcp/dist/

# vscode-go nested deps (managed inside the submodule)
vscode-go/extension/node_modules/

# Runtime state from entrypoint scripts
/tmp/devhost.*
/tmp/xvfb.pid

# Editor cruft
.DS_Store
*.swp
.idea/
.vscode/
```

- [ ] **Step 2: Write README.md**

```markdown
# vscode-go-contribute

Container-based platform for end-to-end Claude Code contributions to
[golang/vscode-go](https://github.com/golang/vscode-go) via Gerrit.

Each Coder workspace launched from this repo gets:

- The full vscode-go toolchain (Node 18, Go 1.22, gopls, Xvfb for headless tests)
- `git-codereview` configured for Gerrit submission
- The `claude` CLI with a pre-registered MCP server (`vscode-go-test`) that
  exposes lint, type-check, unit-test, integration-test, dev-host, and
  Gerrit-mail tools

## Usage

```bash
git clone --recurse-submodules <this-repo> ~/vscode-go-contribute
# (Coder workspace startup runs scripts/entrypoint.sh automatically)
# Inside the container:
git codereview login        # one-time Gerrit OAuth
gh auth login               # optional, enables issue lookup tools
claude                       # start the agent
```

See `docs/superpowers/specs/` for the platform design spec.
```

- [ ] **Step 3: Commit**

```bash
cd ~/vscode-go-contribute && git add .gitignore README.md && git commit -m "$(cat <<'EOF'
chore: add .gitignore and README

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

### Task 2: Add vscode-go as a git submodule

**Files:**
- Create: `~/vscode-go-contribute/.gitmodules` (via `git submodule add`)
- Create: `~/vscode-go-contribute/vscode-go/` (submodule working tree)

- [ ] **Step 1: Add the submodule pointing at the Gerrit canonical origin**

```bash
cd ~/vscode-go-contribute
git submodule add https://go.googlesource.com/vscode-go vscode-go
```

Expected: `.gitmodules` is created; `vscode-go/` is populated; output shows `Cloning into '~/vscode-go-contribute/vscode-go'...`.

- [ ] **Step 2: Verify submodule wiring**

```bash
cd ~/vscode-go-contribute && cat .gitmodules
```

Expected output:
```
[submodule "vscode-go"]
	path = vscode-go
	url = https://go.googlesource.com/vscode-go
```

- [ ] **Step 3: Verify the submodule has a sensible HEAD**

```bash
cd ~/vscode-go-contribute/vscode-go && git rev-parse --short HEAD && git remote -v
```

Expected: a commit SHA + `origin https://go.googlesource.com/vscode-go (fetch|push)`.

- [ ] **Step 4: Commit**

```bash
cd ~/vscode-go-contribute && git add .gitmodules vscode-go && git commit -m "$(cat <<'EOF'
chore: add vscode-go as a git submodule

Pointing at https://go.googlesource.com/vscode-go (the canonical Gerrit
origin, not the GitHub mirror) so `git codereview mail` works inside the
submodule.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Phase B — MCP server scaffold

### Task 3: Create MCP server package.json and tsconfig

**Files:**
- Create: `~/vscode-go-contribute/mcp/package.json`
- Create: `~/vscode-go-contribute/mcp/tsconfig.json`
- Create: `~/vscode-go-contribute/mcp/.gitignore`

- [ ] **Step 1: Write package.json**

```json
{
  "name": "vscode-go-test-mcp",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "dist/server.js",
  "scripts": {
    "build": "tsc",
    "test": "tsx --test test/**/*.test.ts",
    "start": "node dist/server.js"
  },
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.0.0",
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@types/node": "^20.12.0",
    "tsx": "^4.16.0",
    "typescript": "^5.5.0"
  }
}
```

- [ ] **Step 2: Write tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "Node16",
    "moduleResolution": "Node16",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "declaration": false,
    "resolveJsonModule": true
  },
  "include": ["src/**/*.ts"]
}
```

- [ ] **Step 3: Write mcp/.gitignore**

```gitignore
node_modules/
dist/
```

- [ ] **Step 4: Install deps and verify**

```bash
cd ~/vscode-go-contribute/mcp && npm install
```

Expected: `node_modules/` populated; no errors.

- [ ] **Step 5: Commit (lockfile included)**

```bash
cd ~/vscode-go-contribute && git add mcp/package.json mcp/package-lock.json mcp/tsconfig.json mcp/.gitignore && git commit -m "$(cat <<'EOF'
feat(mcp): scaffold TypeScript MCP server package

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

### Task 4: Minimal server.ts that boots with zero tools

**Files:**
- Create: `~/vscode-go-contribute/mcp/src/server.ts`

- [ ] **Step 1: Write minimal stdio MCP server**

```typescript
// mcp/src/server.ts
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

const server = new Server(
  { name: "vscode-go-test", version: "0.1.0" },
  { capabilities: { tools: {} } },
);

// Registry filled in by tool modules in later tasks.
export const TOOLS: Record<
  string,
  {
    definition: {
      name: string;
      description: string;
      inputSchema: Record<string, unknown>;
    };
    handler: (args: unknown) => Promise<unknown>;
  }
> = {};

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: Object.values(TOOLS).map((t) => t.definition),
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const tool = TOOLS[req.params.name];
  if (!tool) {
    return {
      isError: true,
      content: [{ type: "text", text: `Unknown tool: ${req.params.name}` }],
    };
  }
  const result = await tool.handler(req.params.arguments ?? {});
  return {
    content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
  };
});

const transport = new StdioServerTransport();
await server.connect(transport);
```

- [ ] **Step 2: Build and verify**

```bash
cd ~/vscode-go-contribute/mcp && npm run build && ls dist/
```

Expected: `dist/server.js` exists.

- [ ] **Step 3: Verify the server boots and responds to tools/list**

```bash
cd ~/vscode-go-contribute/mcp && (echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"smoke","version":"0"}}}'; sleep 0.2; echo '{"jsonrpc":"2.0","id":2,"method":"tools/list"}') | node dist/server.js | head -c 600
```

Expected: JSON-RPC responses including `"tools":[]` for the second request.

- [ ] **Step 4: Commit**

```bash
cd ~/vscode-go-contribute && git add mcp/src/server.ts && git commit -m "$(cat <<'EOF'
feat(mcp): minimal stdio server with empty tool registry

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Phase C — Library modules (TDD)

### Task 5: lib/paths.ts (constants only, no test)

**Files:**
- Create: `~/vscode-go-contribute/mcp/src/lib/paths.ts`

- [ ] **Step 1: Write paths module**

```typescript
// mcp/src/lib/paths.ts
import { homedir } from "node:os";
import { join } from "node:path";

export const REPO_ROOT = join(homedir(), "vscode-go-contribute");
export const VSCODE_GO_DIR = join(REPO_ROOT, "vscode-go");
export const EXTENSION_DIR = join(VSCODE_GO_DIR, "extension");
export const DEVHOST_PID_FILE = "/tmp/devhost.pid";
export const DEVHOST_STDOUT_FILE = "/tmp/devhost.stdout";
export const DEVHOST_STDERR_FILE = "/tmp/devhost.stderr";
```

- [ ] **Step 2: Commit**

```bash
cd ~/vscode-go-contribute && git add mcp/src/lib/paths.ts && git commit -m "$(cat <<'EOF'
feat(mcp): add path constants library

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

### Task 6: lib/exec.ts with tests (TDD)

**Files:**
- Create: `~/vscode-go-contribute/mcp/test/exec.test.ts`
- Create: `~/vscode-go-contribute/mcp/src/lib/exec.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// mcp/test/exec.test.ts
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
```

- [ ] **Step 2: Run test and confirm it fails**

```bash
cd ~/vscode-go-contribute/mcp && npm test 2>&1 | tail -20
```

Expected: failures with `Cannot find module '../src/lib/exec.ts'` (or compile error).

- [ ] **Step 3: Implement exec.ts**

```typescript
// mcp/src/lib/exec.ts
import { spawn } from "node:child_process";

export interface RunOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  input?: string;
}

export interface RunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut: boolean;
}

const DEFAULT_TIMEOUT_MS = Number(process.env.MCP_EXEC_TIMEOUT_MS ?? 15 * 60 * 1000);

export function runCommand(
  command: string,
  args: string[],
  opts: RunOptions,
): Promise<RunResult> {
  return new Promise((resolve) => {
    const start = Date.now();
    const child = spawn(command, args, {
      cwd: opts.cwd,
      env: opts.env ?? process.env,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 2000);
    }, opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);

    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));

    if (opts.input) {
      child.stdin.write(opts.input);
      child.stdin.end();
    }

    child.on("close", (code, signal) => {
      clearTimeout(timeout);
      resolve({
        exitCode: code ?? (signal ? 128 : -1),
        stdout,
        stderr,
        durationMs: Date.now() - start,
        timedOut,
      });
    });
  });
}
```

- [ ] **Step 4: Run test to verify passing**

```bash
cd ~/vscode-go-contribute/mcp && npm test 2>&1 | tail -20
```

Expected: 4 tests passing, 0 failing.

- [ ] **Step 5: Commit**

```bash
cd ~/vscode-go-contribute && git add mcp/src/lib/exec.ts mcp/test/exec.test.ts && git commit -m "$(cat <<'EOF'
feat(mcp): add runCommand wrapper with timeout, env, and capture

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

### Task 7: lib/mocha-parse.ts with tests (TDD)

**Files:**
- Create: `~/vscode-go-contribute/mcp/test/mocha-parse.test.ts`
- Create: `~/vscode-go-contribute/mcp/src/lib/mocha-parse.ts`

- [ ] **Step 1: Write the failing test with a real Mocha JSON shape fixture**

```typescript
// mcp/test/mocha-parse.test.ts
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
```

- [ ] **Step 2: Run and confirm it fails**

```bash
cd ~/vscode-go-contribute/mcp && npm test 2>&1 | tail -10
```

Expected: `Cannot find module '../src/lib/mocha-parse.ts'`.

- [ ] **Step 3: Implement mocha-parse.ts**

```typescript
// mcp/src/lib/mocha-parse.ts
export interface MochaFailure {
  title: string;
  error: string;
  stack?: string;
}

export interface MochaParsed {
  passed: number;
  failed: number;
  skipped: number;
  failures: MochaFailure[];
  parseError: boolean;
}

function extractJsonObject(raw: string): unknown | null {
  // Mocha may print warnings before/after the JSON. Find the first
  // balanced { ... } block that parses.
  const first = raw.indexOf("{");
  if (first < 0) return null;
  for (let depth = 0, i = first; i < raw.length; i++) {
    const c = raw[i];
    if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(raw.slice(first, i + 1));
        } catch {
          // Try the next opening brace.
          const next = raw.indexOf("{", first + 1);
          if (next < 0) return null;
          return extractJsonObject(raw.slice(next));
        }
      }
    }
  }
  return null;
}

export function parseMochaJson(raw: string): MochaParsed {
  const parsed = extractJsonObject(raw) as
    | { stats?: { passes?: number; failures?: number; pending?: number };
        failures?: { fullTitle?: string; title?: string; err?: { message?: string; stack?: string } }[]; }
    | null;
  if (!parsed || !parsed.stats) {
    return { passed: 0, failed: 0, skipped: 0, failures: [], parseError: true };
  }
  return {
    passed: parsed.stats.passes ?? 0,
    failed: parsed.stats.failures ?? 0,
    skipped: parsed.stats.pending ?? 0,
    failures: (parsed.failures ?? []).map((f) => ({
      title: f.fullTitle ?? f.title ?? "(no title)",
      error: f.err?.message ?? "(no message)",
      stack: f.err?.stack,
    })),
    parseError: false,
  };
}
```

- [ ] **Step 4: Run tests to verify passing**

```bash
cd ~/vscode-go-contribute/mcp && npm test 2>&1 | tail -10
```

Expected: all tests (exec + mocha-parse) passing.

- [ ] **Step 5: Commit**

```bash
cd ~/vscode-go-contribute && git add mcp/src/lib/mocha-parse.ts mcp/test/mocha-parse.test.ts && git commit -m "$(cat <<'EOF'
feat(mcp): parse Mocha JSON reporter output, robust to mixed stdout

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Phase D — Tool implementations

Each tool module exports an object `{ definition, handler }` and is imported into `server.ts` to register itself into the `TOOLS` registry. The pattern is established here and reused.

### Task 8: Wire the tool-registration pattern

**Files:**
- Modify: `~/vscode-go-contribute/mcp/src/server.ts`

- [ ] **Step 1: Update server.ts to import each tool group as it lands**

```typescript
// mcp/src/server.ts
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

// Tool group imports (added by tasks 9-12 as each group lands).
import * as staticChecks from "./tools/group-a-static.js";
import * as testTools from "./tools/group-b-tests.js";
import * as issueTools from "./tools/group-c-issue.js";
import * as uiTools from "./tools/group-d-ui.js";

export interface Tool {
  definition: {
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
  };
  handler: (args: unknown) => Promise<unknown>;
}

export const TOOLS: Record<string, Tool> = {};
for (const mod of [staticChecks, testTools, issueTools, uiTools]) {
  for (const tool of mod.tools) TOOLS[tool.definition.name] = tool;
}

const server = new Server(
  { name: "vscode-go-test", version: "0.1.0" },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: Object.values(TOOLS).map((t) => t.definition),
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const tool = TOOLS[req.params.name];
  if (!tool) {
    return {
      isError: true,
      content: [{ type: "text", text: `Unknown tool: ${req.params.name}` }],
    };
  }
  try {
    const result = await tool.handler(req.params.arguments ?? {});
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  } catch (e) {
    return {
      isError: true,
      content: [{ type: "text", text: `Tool error: ${(e as Error).message}` }],
    };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
```

- [ ] **Step 2: Create empty group files so server still builds**

```bash
mkdir -p ~/vscode-go-contribute/mcp/src/tools
for g in group-a-static group-b-tests group-c-issue group-d-ui; do
  cat > ~/vscode-go-contribute/mcp/src/tools/$g.ts <<'TS'
import type { Tool } from "../server.js";
export const tools: Tool[] = [];
TS
done
```

- [ ] **Step 3: Build and confirm clean**

```bash
cd ~/vscode-go-contribute/mcp && npm run build
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
cd ~/vscode-go-contribute && git add mcp/src/server.ts mcp/src/tools/ && git commit -m "$(cat <<'EOF'
feat(mcp): wire tool-group registration pattern

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

### Task 9: Group A — static checks (lint, typecheck, generate_check)

**Files:**
- Create: `~/vscode-go-contribute/mcp/test/tools/group-a.test.ts`
- Modify: `~/vscode-go-contribute/mcp/src/tools/group-a-static.ts`

- [ ] **Step 1: Write tests covering the 3 tool definitions and command composition**

```typescript
// mcp/test/tools/group-a.test.ts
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
```

- [ ] **Step 2: Run and confirm fail**

```bash
cd ~/vscode-go-contribute/mcp && npm test 2>&1 | tail -10
```

Expected: failures (the file is empty, so `tools` is `[]`).

- [ ] **Step 3: Implement group A**

```typescript
// mcp/src/tools/group-a-static.ts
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
```

- [ ] **Step 4: Test + build**

```bash
cd ~/vscode-go-contribute/mcp && npm test 2>&1 | tail -10 && npm run build
```

Expected: tests pass; build clean.

- [ ] **Step 5: Commit**

```bash
cd ~/vscode-go-contribute && git add mcp/src/tools/group-a-static.ts mcp/test/tools/group-a.test.ts && git commit -m "$(cat <<'EOF'
feat(mcp): group A tools (lint, typecheck, generate_check)

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

### Task 10: Group B — tests (unit_test, integration_test)

**Files:**
- Create: `~/vscode-go-contribute/mcp/test/tools/group-b.test.ts`
- Modify: `~/vscode-go-contribute/mcp/src/tools/group-b-tests.ts`

- [ ] **Step 1: Write tests for the 2 tool definitions**

```typescript
// mcp/test/tools/group-b.test.ts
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
```

- [ ] **Step 2: Run and confirm fail**

```bash
cd ~/vscode-go-contribute/mcp && npm test 2>&1 | tail -10
```

Expected: failures.

- [ ] **Step 3: Implement group B**

```typescript
// mcp/src/tools/group-b-tests.ts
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
```

- [ ] **Step 4: Test + build**

```bash
cd ~/vscode-go-contribute/mcp && npm test 2>&1 | tail -10 && npm run build
```

Expected: tests pass; build clean.

- [ ] **Step 5: Commit**

```bash
cd ~/vscode-go-contribute && git add mcp/src/tools/group-b-tests.ts mcp/test/tools/group-b.test.ts && git commit -m "$(cat <<'EOF'
feat(mcp): group B tools (unit_test, integration_test) with Mocha parsing

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

### Task 11: Group C — issue & Gerrit (list_milestone_issues, get_issue, gerrit_mail)

**Files:**
- Create: `~/vscode-go-contribute/mcp/test/tools/group-c.test.ts`
- Modify: `~/vscode-go-contribute/mcp/src/tools/group-c-issue.ts`

- [ ] **Step 1: Write tests**

```typescript
// mcp/test/tools/group-c.test.ts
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
```

- [ ] **Step 2: Run and confirm fail**

```bash
cd ~/vscode-go-contribute/mcp && npm test 2>&1 | tail -10
```

Expected: failures.

- [ ] **Step 3: Implement group C**

```typescript
// mcp/src/tools/group-c-issue.ts
import type { Tool } from "../server.js";
import { runCommand } from "../lib/exec.js";
import { VSCODE_GO_DIR } from "../lib/paths.js";

const listMilestone: Tool = {
  definition: {
    name: "list_milestone_issues",
    description:
      "List issues in a golang/vscode-go milestone via `gh api`. Returns title, labels, assignees, and a body snippet.",
    inputSchema: {
      type: "object",
      properties: {
        milestone: { type: "number" },
        state: { type: "string", enum: ["open", "closed", "all"], default: "open" },
      },
      required: ["milestone"],
      additionalProperties: false,
    },
  },
  handler: async (args) => {
    const a = args as { milestone: number; state?: string };
    const state = a.state ?? "open";
    const r = await runCommand(
      "gh",
      [
        "api",
        `repos/golang/vscode-go/issues?milestone=${a.milestone}&state=${state}&per_page=100`,
      ],
      {},
    );
    if (r.exitCode !== 0) {
      return { ok: false, error: r.stderr.slice(-2000), exit_code: r.exitCode };
    }
    const all = JSON.parse(r.stdout) as {
      number: number;
      title: string;
      labels: { name: string }[];
      assignees: { login: string }[];
      body: string | null;
      pull_request?: unknown;
    }[];
    return {
      ok: true,
      issues: all
        .filter((i) => !i.pull_request)
        .map((i) => ({
          number: i.number,
          title: i.title,
          labels: i.labels.map((l) => l.name),
          assignees: i.assignees.map((a) => a.login),
          body_snippet: (i.body ?? "").slice(0, 400),
        })),
    };
  },
};

const getIssue: Tool = {
  definition: {
    name: "get_issue",
    description: "Fetch a single golang/vscode-go issue: title, body, labels, comments.",
    inputSchema: {
      type: "object",
      properties: { number: { type: "number" } },
      required: ["number"],
      additionalProperties: false,
    },
  },
  handler: async (args) => {
    const n = (args as { number: number }).number;
    const r = await runCommand(
      "gh",
      [
        "issue",
        "view",
        String(n),
        "--repo",
        "golang/vscode-go",
        "--json",
        "title,body,labels,comments",
      ],
      {},
    );
    if (r.exitCode !== 0) {
      return { ok: false, error: r.stderr.slice(-2000), exit_code: r.exitCode };
    }
    return { ok: true, ...JSON.parse(r.stdout) };
  },
};

const gerritMail: Tool = {
  definition: {
    name: "gerrit_mail",
    description:
      "Run `git codereview mail` inside vscode-go/. Pushes a CL to Gerrit. Returns the CL URL.",
    inputSchema: {
      type: "object",
      properties: {
        reviewers: { type: "array", items: { type: "string" } },
        topic: { type: "string" },
        draft: { type: "boolean", default: false },
      },
      additionalProperties: false,
    },
  },
  handler: async (args) => {
    const a = args as { reviewers?: string[]; topic?: string; draft?: boolean };
    const argv = ["codereview", "mail"];
    if (a.draft) argv.push("-d");
    if (a.topic) argv.push("-topic", a.topic);
    if (a.reviewers?.length) argv.push("-r", a.reviewers.join(","));
    const r = await runCommand("git", argv, { cwd: VSCODE_GO_DIR });
    const urlMatch =
      r.stdout.match(/https:\/\/go-review\.googlesource\.com\/c\/\S+/) ??
      r.stderr.match(/https:\/\/go-review\.googlesource\.com\/c\/\S+/);
    const numMatch = urlMatch?.[0].match(/\/(\d+)(?:$|\/)/);
    return {
      ok: r.exitCode === 0 && urlMatch !== null,
      cl_url: urlMatch?.[0] ?? null,
      cl_number: numMatch ? Number(numMatch[1]) : null,
      exit_code: r.exitCode,
      stdout_tail: r.stdout.slice(-2000),
      stderr_tail: r.stderr.slice(-2000),
    };
  },
};

export const tools: Tool[] = [listMilestone, getIssue, gerritMail];
```

- [ ] **Step 4: Test + build**

```bash
cd ~/vscode-go-contribute/mcp && npm test 2>&1 | tail -10 && npm run build
```

Expected: tests pass; build clean.

- [ ] **Step 5: Commit**

```bash
cd ~/vscode-go-contribute && git add mcp/src/tools/group-c-issue.ts mcp/test/tools/group-c.test.ts && git commit -m "$(cat <<'EOF'
feat(mcp): group C tools (list_milestone_issues, get_issue, gerrit_mail)

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

### Task 12: Group D — UI smoke (launch_dev_host, screenshot, read_dev_host_log, stop_dev_host)

**Files:**
- Create: `~/vscode-go-contribute/mcp/test/tools/group-d.test.ts`
- Modify: `~/vscode-go-contribute/mcp/src/tools/group-d-ui.ts`

- [ ] **Step 1: Write tests**

```typescript
// mcp/test/tools/group-d.test.ts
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
```

- [ ] **Step 2: Run and confirm fail**

```bash
cd ~/vscode-go-contribute/mcp && npm test 2>&1 | tail -10
```

Expected: failures.

- [ ] **Step 3: Implement group D**

```typescript
// mcp/src/tools/group-d-ui.ts
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, openSync } from "node:fs";
import type { Tool } from "../server.js";
import { runCommand } from "../lib/exec.js";
import {
  EXTENSION_DIR,
  DEVHOST_PID_FILE,
  DEVHOST_STDOUT_FILE,
  DEVHOST_STDERR_FILE,
} from "../lib/paths.js";

const launchDevHost: Tool = {
  definition: {
    name: "launch_dev_host",
    description:
      "Spawn a VS Code dev host under Xvfb with the vscode-go extension loaded. Returns the pid and a VNC URL to view the desktop.",
    inputSchema: {
      type: "object",
      properties: {
        workspace_folder: { type: "string" },
        extra_args: { type: "array", items: { type: "string" } },
      },
      additionalProperties: false,
    },
  },
  handler: async (args) => {
    const a = args as { workspace_folder?: string; extra_args?: string[] };
    if (existsSync(DEVHOST_PID_FILE)) {
      return {
        ok: false,
        error:
          "A dev host is already running. Call stop_dev_host first.",
        existing_pid: Number(readFileSync(DEVHOST_PID_FILE, "utf8").trim()),
      };
    }
    const argv = [
      `--extensionDevelopmentPath=${EXTENSION_DIR}`,
      "--disable-workspace-trust",
      ...(a.extra_args ?? []),
    ];
    if (a.workspace_folder) argv.push(a.workspace_folder);
    const out = openSync(DEVHOST_STDOUT_FILE, "w");
    const err = openSync(DEVHOST_STDERR_FILE, "w");
    const child = spawn("code", argv, {
      cwd: EXTENSION_DIR,
      env: { ...process.env, DISPLAY: process.env.DISPLAY ?? ":99" },
      stdio: ["ignore", out, err],
      detached: true,
    });
    child.unref();
    if (typeof child.pid !== "number") {
      return { ok: false, error: "Failed to spawn `code`" };
    }
    writeFileSync(DEVHOST_PID_FILE, String(child.pid));
    return {
      ok: true,
      pid: child.pid,
      vnc_url: "vnc://localhost:5900",
      stdout_file: DEVHOST_STDOUT_FILE,
      stderr_file: DEVHOST_STDERR_FILE,
    };
  },
};

const screenshot: Tool = {
  definition: {
    name: "screenshot",
    description:
      "Capture the current X display as a PNG (base64). Uses ImageMagick `import` against DISPLAY (default :99).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  handler: async () => {
    const r = await runCommand(
      "import",
      ["-window", "root", "-display", process.env.DISPLAY ?? ":99", "png:-"],
      {},
    );
    if (r.exitCode !== 0) {
      return { ok: false, error: r.stderr.slice(-2000), exit_code: r.exitCode };
    }
    return {
      ok: true,
      png_base64: Buffer.from(r.stdout, "binary").toString("base64"),
      duration_ms: r.durationMs,
    };
  },
};

const readDevHostLog: Tool = {
  definition: {
    name: "read_dev_host_log",
    description: "Read the most recent stdout/stderr from the spawned dev host.",
    inputSchema: {
      type: "object",
      properties: {
        stream: { type: "string", enum: ["stdout", "stderr", "both"], default: "both" },
        tail_lines: { type: "number", default: 200 },
      },
      additionalProperties: false,
    },
  },
  handler: async (args) => {
    const a = args as { stream?: "stdout" | "stderr" | "both"; tail_lines?: number };
    const tail = a.tail_lines ?? 200;
    const stream = a.stream ?? "both";
    function tailOf(path: string) {
      if (!existsSync(path)) return "";
      const lines = readFileSync(path, "utf8").split("\n");
      return lines.slice(-tail).join("\n");
    }
    return {
      ok: true,
      stdout: stream === "stderr" ? undefined : tailOf(DEVHOST_STDOUT_FILE),
      stderr: stream === "stdout" ? undefined : tailOf(DEVHOST_STDERR_FILE),
    };
  },
};

const stopDevHost: Tool = {
  definition: {
    name: "stop_dev_host",
    description: "Kill the dev host spawned by launch_dev_host.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  handler: async () => {
    if (!existsSync(DEVHOST_PID_FILE)) {
      return { ok: true, note: "No dev host running." };
    }
    const pid = Number(readFileSync(DEVHOST_PID_FILE, "utf8").trim());
    const r = await runCommand("kill", [String(pid)], {});
    if (r.exitCode === 0 || /No such process/.test(r.stderr)) {
      try {
        const fs = await import("node:fs/promises");
        await fs.unlink(DEVHOST_PID_FILE);
      } catch {}
      return { ok: true, killed_pid: pid };
    }
    return { ok: false, error: r.stderr.slice(-2000), exit_code: r.exitCode };
  },
};

export const tools: Tool[] = [launchDevHost, screenshot, readDevHostLog, stopDevHost];
```

- [ ] **Step 4: Test + build**

```bash
cd ~/vscode-go-contribute/mcp && npm test 2>&1 | tail -10 && npm run build
```

Expected: tests pass; build clean.

- [ ] **Step 5: End-to-end check — tools/list now returns all 12**

```bash
cd ~/vscode-go-contribute/mcp && (echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"smoke","version":"0"}}}'; sleep 0.2; echo '{"jsonrpc":"2.0","id":2,"method":"tools/list"}') | node dist/server.js | grep -o '"name":"[a-z_]*"' | sort -u
```

Expected output (12 lines):
```
"name":"generate_check"
"name":"gerrit_mail"
"name":"get_issue"
"name":"integration_test"
"name":"launch_dev_host"
"name":"lint"
"name":"list_milestone_issues"
"name":"read_dev_host_log"
"name":"screenshot"
"name":"stop_dev_host"
"name":"typecheck"
"name":"unit_test"
```

- [ ] **Step 6: Commit**

```bash
cd ~/vscode-go-contribute && git add mcp/src/tools/group-d-ui.ts mcp/test/tools/group-d.test.ts && git commit -m "$(cat <<'EOF'
feat(mcp): group D tools (launch_dev_host, screenshot, read_dev_host_log, stop_dev_host)

Completes the 12-tool surface.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Phase E — Container scripts

### Task 13: scripts/bootstrap.sh (idempotent setup)

**Files:**
- Create: `~/vscode-go-contribute/scripts/bootstrap.sh`

- [ ] **Step 1: Write bootstrap.sh**

```bash
#!/usr/bin/env bash
set -euo pipefail
cd "$HOME/vscode-go-contribute"

# (a) submodule
if [ ! -f vscode-go/package.json ]; then
  git submodule update --init --recursive
fi

# (b) MCP deps + build
if [ ! -d mcp/node_modules ]; then
  ( cd mcp && npm ci )
fi
if [ ! -f mcp/dist/server.js ]; then
  ( cd mcp && npm run build )
fi

# (c) register MCP with claude CLI (user scope, persistent)
if ! claude mcp list 2>/dev/null | grep -q '^vscode-go-test'; then
  claude mcp add vscode-go-test --scope user -- \
    node "$HOME/vscode-go-contribute/mcp/dist/server.js"
fi

# (d) vscode-go Go tools (gopls, etc.)
if ! command -v gopls >/dev/null 2>&1; then
  ( cd vscode-go && go run tools/installtools/main.go )
fi

# (e) vscode-go extension npm deps
if [ ! -d vscode-go/extension/node_modules ]; then
  ( cd vscode-go/extension && npm ci )
fi

echo "bootstrap.sh: done"
```

- [ ] **Step 2: Make executable**

```bash
chmod +x ~/vscode-go-contribute/scripts/bootstrap.sh
```

- [ ] **Step 3: Lint with bash -n**

```bash
bash -n ~/vscode-go-contribute/scripts/bootstrap.sh
```

Expected: no output (syntax OK).

- [ ] **Step 4: Commit**

```bash
cd ~/vscode-go-contribute && git add scripts/bootstrap.sh && git commit -m "$(cat <<'EOF'
feat(scripts): idempotent bootstrap for MCP + tools + submodule

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

### Task 14: scripts/entrypoint.sh

**Files:**
- Create: `~/vscode-go-contribute/scripts/entrypoint.sh`

- [ ] **Step 1: Write entrypoint.sh**

```bash
#!/usr/bin/env bash
set -euo pipefail
cd "$HOME/vscode-go-contribute"

./scripts/bootstrap.sh

# Xvfb on :99 for integration tests + dev host
if ! pgrep -f "Xvfb :99" >/dev/null; then
  Xvfb :99 -screen 0 1280x800x24 -ac +extension GLX +render -noreset &
  echo $! > /tmp/xvfb.pid
fi
export DISPLAY=:99
grep -qxF 'export DISPLAY=:99' "$HOME/.bashrc" 2>/dev/null \
  || echo 'export DISPLAY=:99' >> "$HOME/.bashrc"

# Window manager (so VS Code actually paints, not just an X root)
if ! pgrep fluxbox >/dev/null; then
  DISPLAY=:99 fluxbox >/dev/null 2>&1 &
fi

# x11vnc on localhost:5900
if ! pgrep x11vnc >/dev/null; then
  x11vnc -display :99 -localhost -nopw -forever -quiet -bg >/dev/null 2>&1
fi

echo "Workspace ready. Run 'claude' to start."
exec bash
```

- [ ] **Step 2: Make executable + syntax check**

```bash
chmod +x ~/vscode-go-contribute/scripts/entrypoint.sh && bash -n ~/vscode-go-contribute/scripts/entrypoint.sh
```

Expected: no output.

- [ ] **Step 3: Commit**

```bash
cd ~/vscode-go-contribute && git add scripts/entrypoint.sh && git commit -m "$(cat <<'EOF'
feat(scripts): entrypoint starts Xvfb/fluxbox/x11vnc and hands off to bash

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

### Task 15: scripts/verify-mcp.sh (used in smoke step 3)

**Files:**
- Create: `~/vscode-go-contribute/scripts/verify-mcp.sh`

- [ ] **Step 1: Write verify-mcp.sh**

```bash
#!/usr/bin/env bash
set -euo pipefail
cd "$HOME/vscode-go-contribute/mcp"

EXPECTED=(
  generate_check
  gerrit_mail
  get_issue
  integration_test
  launch_dev_host
  lint
  list_milestone_issues
  read_dev_host_log
  screenshot
  stop_dev_host
  typecheck
  unit_test
)

out=$(
  (
    printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"verify","version":"0"}}}'
    sleep 0.2
    printf '%s\n' '{"jsonrpc":"2.0","id":2,"method":"tools/list"}'
    sleep 0.5
  ) | node dist/server.js 2>/dev/null
)

missing=()
for name in "${EXPECTED[@]}"; do
  echo "$out" | grep -q "\"name\":\"$name\"" || missing+=("$name")
done

if [ ${#missing[@]} -eq 0 ]; then
  echo "verify-mcp.sh: all 12 tools present"
  exit 0
else
  echo "verify-mcp.sh: missing tools: ${missing[*]}" >&2
  exit 1
fi
```

- [ ] **Step 2: Make executable + run against the local build**

```bash
chmod +x ~/vscode-go-contribute/scripts/verify-mcp.sh && ~/vscode-go-contribute/scripts/verify-mcp.sh
```

Expected: `verify-mcp.sh: all 12 tools present`.

- [ ] **Step 3: Commit**

```bash
cd ~/vscode-go-contribute && git add scripts/verify-mcp.sh && git commit -m "$(cat <<'EOF'
feat(scripts): verify-mcp.sh asserts all 12 tools present

Used as the smoke-test gate for MCP server readiness.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Phase F — Dockerfile (in ~/devops)

### Task 16: Create Dockerfile.vscode-go-contribute.Dockerfile

**Files:**
- Create: `~/devops/coder/docker/build/Dockerfile.vscode-go-contribute.Dockerfile`

- [ ] **Step 1: Write the Dockerfile**

```dockerfile
FROM ubuntu:24.04
USER root
ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl git golang sudo vim wget git-review \
    apt-transport-https gnupg ca-certificates \
    python3 python3-pip jq make build-essential openssh-client \
    xvfb fluxbox x11vnc xauth dbus-x11 imagemagick \
    libnss3 libgtk-3-0 libxss1 libasound2t64 libxkbfile1 \
    libsecret-1-0 libgbm1 libnotify4 libxshmfence1 \
    libdrm2 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 \
 && rm -rf /var/lib/apt/lists/*

# Node 18 (matches vscode-go CI workflows: test-smoke, test-long, test-long-all)
RUN curl -fsSL https://deb.nodesource.com/setup_18.x | bash - \
 && apt-get install -y nodejs \
 && rm -rf /var/lib/apt/lists/* \
 && npm install -g npm@10

# GitHub CLI
RUN curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg \
      | dd of=/usr/share/keyrings/githubcli-archive-keyring.gpg \
 && chmod go+r /usr/share/keyrings/githubcli-archive-keyring.gpg \
 && echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
      > /etc/apt/sources.list.d/github-cli.list \
 && apt-get update && apt-get install -y gh && rm -rf /var/lib/apt/lists/*

# Claude Code CLI (the agent)
RUN npm install -g @anthropic-ai/claude-code

# git-codereview (the Gerrit submission tool used by the Go project ecosystem;
# NOT the apt `git-review` which is the OpenStack tool)
ENV GOPATH=/opt/go GOBIN=/usr/local/bin
RUN go install golang.org/x/review/git-codereview@latest \
 && chmod 755 /usr/local/bin/git-codereview

ARG USER=coder
RUN groupadd --force docker \
 && useradd --groups sudo,docker --no-create-home --shell /bin/bash ${USER} \
 && echo "${USER} ALL=(ALL) NOPASSWD:ALL" >/etc/sudoers.d/${USER} \
 && chmod 0440 /etc/sudoers.d/${USER}

USER ${USER}
WORKDIR /home/${USER}

# No ENTRYPOINT. Coder's startup_script invokes
#   $HOME/vscode-go-contribute/scripts/entrypoint.sh
```

- [ ] **Step 2: Commit in the devops repo**

```bash
cd ~/devops && git add coder/docker/build/Dockerfile.vscode-go-contribute.Dockerfile && git commit -m "$(cat <<'EOF'
coder/docker/build: add Dockerfile.vscode-go-contribute.Dockerfile

New image for the vscode-go contribution platform: ubuntu:24.04 with
Node 18, Go 1.22, gopls deps, Xvfb stack, claude CLI, gh CLI, and
git-codereview installed. No ENTRYPOINT — Coder's startup_script
calls scripts/entrypoint.sh in the workspace repo.

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Phase G — .claude/ configuration

### Task 17: .claude/settings.json

**Files:**
- Create: `~/vscode-go-contribute/.claude/settings.json`

- [ ] **Step 1: Write settings.json**

```json
{
  "permissions": {
    "defaultMode": "bypassPermissions"
  }
}
```

- [ ] **Step 2: Commit**

```bash
cd ~/vscode-go-contribute && git add .claude/settings.json && git commit -m "$(cat <<'EOF'
feat(claude): bypassPermissions in container (container is the sandbox)

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

### Task 18: .claude/CLAUDE.md runbook

**Files:**
- Create: `~/vscode-go-contribute/.claude/CLAUDE.md`

- [ ] **Step 1: Write CLAUDE.md**

```markdown
# vscode-go contribution runbook

You are inside a Coder workspace built from `vscode-go-contribute`. Your job:
end-to-end contributions to `golang/vscode-go` via Gerrit.

## Where things are

- Extension source you edit: `$HOME/vscode-go-contribute/vscode-go/extension/`
- Submodule root (run `git codereview` here): `$HOME/vscode-go-contribute/vscode-go/`
- MCP server (`vscode-go-test`) is already registered — its tools are how you
  build/test/submit.

## Submission model — Gerrit only

`golang/vscode-go` does **not** accept GitHub PRs. The canonical repo is
`https://go.googlesource.com/vscode-go`. **Always** submit via:

```
gerrit_mail({ reviewers: [...] })
```

**Never** `gh pr create`. Never push to a GitHub fork.

## Available MCP tools (`vscode-go-test` server)

| Tool | When to use |
|---|---|
| `list_milestone_issues({milestone, state?})` | Enumerate work in a milestone (default state=open). |
| `get_issue({number})` | Read the full issue body + comments before designing a fix. |
| `lint({fix?})` | Before every commit. |
| `typecheck` | After non-trivial TS edits. |
| `generate_check` | Before mailing (CI requires generated docs in sync). |
| `unit_test({grep?})` | After every behavioral change. |
| `integration_test({grep?, with_gopls?})` | Before mailing. Narrow with `grep` for fast iteration; broaden before mailing. |
| `launch_dev_host` / `screenshot` / `read_dev_host_log` / `stop_dev_host` | UI behavior smoke for visible changes. |
| `gerrit_mail({reviewers?, topic?, draft?})` | Final submission. |

## Standard flow

1. `list_milestone_issues({milestone: 75})` — or take the issue # the user gave you.
2. `get_issue({number: N})` — read body + comments fully.
3. `cd vscode-go && git checkout -b N-<slug>`.
4. Implement the change in `vscode-go/extension/`.
5. `lint` + `typecheck` + `generate_check` — all `ok: true`.
6. `unit_test()` — `failed === 0`.
7. `integration_test({grep: <narrowest relevant suite>})` — `failed === 0`. Once
   green, re-run with broader/no grep.
8. (Optional) For UI changes: `launch_dev_host` → `screenshot` →
   `read_dev_host_log` → `stop_dev_host`.
9. In `vscode-go/`, `git add` your changes and commit with Gerrit conventions:

   ```
   extension/<scope>: <imperative summary, lowercase>

   <body explaining the why>

   Fixes golang/vscode-go#<N>
   ```

10. `gerrit_mail({ reviewers: [<maintainer handle>] })` → returns the CL URL.

## Test discipline (non-negotiable)

A CL is not mailed unless **all** of these are green in the **same session**:

- `lint` → `ok: true`
- `typecheck` → `ok: true`
- `unit_test()` → `failed: 0`, `parseError: false`
- A relevant `integration_test({grep: ...})` → `failed: 0`

No exceptions. If a test is flaky, narrow with `grep`, debug, fix or report.
Do not bypass.

## Auth assumed

- Gerrit: `git codereview login` has been run (`.gitcookies` is present).
- GitHub: if `list_milestone_issues` / `get_issue` returns an auth error, ask
  the user to `gh auth login`.

## What you do NOT do

- Do not edit anything outside `vscode-go-contribute/vscode-go/` for an issue
  fix. The MCP server, scripts, Dockerfile, etc. are platform — out of scope.
- Do not bump the submodule pointer in the parent repo unless explicitly asked.
- Do not run `gh pr create`. Do not push to GitHub forks.
```

- [ ] **Step 2: Commit**

```bash
cd ~/vscode-go-contribute && git add .claude/CLAUDE.md && git commit -m "$(cat <<'EOF'
feat(claude): add CLAUDE.md runbook for contribution flow

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

### Task 19: Slash commands

**Files:**
- Create: `~/vscode-go-contribute/.claude/commands/pick-issue.md`
- Create: `~/vscode-go-contribute/.claude/commands/submit-cl.md`

- [ ] **Step 1: Write /pick-issue**

```markdown
---
description: Survey a vscode-go milestone and propose an issue to take on.
---

Use the `list_milestone_issues` MCP tool with `milestone` = the user's argument
(default 75 if none given). For each open issue, classify rough complexity:

- "small" — labels include `good-first-issue`, body < 600 chars, no comments
- "medium" — single label, moderate body, ≤ 3 comments
- "large" — labels include `NeedsInvestigation` or `Debug`, or > 6 comments

List 3 small + 3 medium candidates with one-line summaries. Recommend ONE with
a 2-3 sentence rationale. **Stop and ask the user to confirm** before doing
anything else. Do not start implementing without explicit confirmation.
```

- [ ] **Step 2: Write /submit-cl**

```markdown
---
description: Re-run all gates and mail the CL to Gerrit.
---

Final gate before mailing a CL. In order:

1. `lint` — abort if `ok !== true`.
2. `typecheck` — abort if `ok !== true`.
3. `generate_check` — abort if `ok !== true`.
4. `unit_test({})` — abort if `failed > 0` or `parseError === true`.
5. `integration_test({ grep: <the grep that previously passed in this session> })`
   — abort if `failed > 0`.

If any gate fails, report which one and **do not** proceed.

If all gates pass, in `vscode-go/`:
- Confirm there is a single commit on the branch with a Gerrit-formatted
  message ending with `Change-Id:` (git-codereview adds this on first commit).
- Call `gerrit_mail` with reviewers if the user has named any; otherwise call
  with no reviewers and report the CL URL.
```

- [ ] **Step 3: Commit**

```bash
cd ~/vscode-go-contribute && git add .claude/commands/ && git commit -m "$(cat <<'EOF'
feat(claude): add /pick-issue and /submit-cl slash commands

Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>
EOF
)"
```

---

## Phase H — Smoke verification (the §9 acceptance gate)

These are the 7 verifications from spec §9. **All must pass before the platform is declared done.** Use the image tag `vgc:test` throughout.

### Task 20: Smoke #1 — `docker build`

- [ ] **Step 1: Build the image**

```bash
cd ~/devops && docker build \
  -f coder/docker/build/Dockerfile.vscode-go-contribute.Dockerfile \
  -t vgc:test .
```

Expected: final line `Successfully tagged vgc:test` (or equivalent for buildx), exit 0.

- [ ] **Step 2: Confirm image exists**

```bash
docker images vgc:test --format '{{.Repository}}:{{.Tag}} {{.Size}}'
```

Expected: `vgc:test <size>` (size ≥ 1 GB is normal — Node + Go + Electron deps).

### Task 21: Smoke #2 — entrypoint boots inside the container

- [ ] **Step 1: Run the entrypoint and check Xvfb + MCP registration**

```bash
docker run --rm \
  -v ~/vscode-go-contribute:/home/coder/vscode-go-contribute \
  vgc:test bash -lc '
    $HOME/vscode-go-contribute/scripts/entrypoint.sh </dev/null &
    sleep 25
    echo "=== xvfb ==="
    pgrep -af "Xvfb :99" || echo "MISSING_XVFB"
    echo "=== mcp ==="
    claude mcp list 2>&1 | grep -E "^vscode-go-test" || echo "MISSING_MCP"
  '
```

Expected output contains a line starting with `Xvfb :99` (a PID + the command) **and** a line starting with `vscode-go-test`. Neither `MISSING_XVFB` nor `MISSING_MCP` should appear.

### Task 22: Smoke #3 — verify-mcp.sh reports 12 tools

- [ ] **Step 1: Run verify-mcp inside the container**

```bash
docker run --rm \
  -v ~/vscode-go-contribute:/home/coder/vscode-go-contribute \
  vgc:test bash -lc '
    cd $HOME/vscode-go-contribute && ./scripts/bootstrap.sh && ./scripts/verify-mcp.sh
  '
```

Expected last line: `verify-mcp.sh: all 12 tools present`.

### Task 23: Smoke #4 — `lint` MCP tool against vscode-go master HEAD

- [ ] **Step 1: Invoke the `lint` tool via a JSON-RPC stdin sequence**

```bash
docker run --rm \
  -v ~/vscode-go-contribute:/home/coder/vscode-go-contribute \
  vgc:test bash -lc '
    cd $HOME/vscode-go-contribute && ./scripts/bootstrap.sh >/dev/null
    cd mcp
    (
      printf %s\\n "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"initialize\",\"params\":{\"protocolVersion\":\"2024-11-05\",\"capabilities\":{},\"clientInfo\":{\"name\":\"s\",\"version\":\"0\"}}}"
      sleep 0.3
      printf %s\\n "{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/call\",\"params\":{\"name\":\"lint\",\"arguments\":{}}}"
      sleep 30
    ) | node dist/server.js
  ' | tail -c 2000
```

Expected: the final JSON-RPC response contains a `content[0].text` field whose JSON parses to an object with `"ok": true|false`, `"exit_code"`, and `"stdout_tail"`. Result shape valid regardless of findings.

### Task 24: Smoke #5 — `unit_test` MCP tool runs the full unit suite

- [ ] **Step 1: Invoke `unit_test` with no grep**

```bash
docker run --rm \
  -v ~/vscode-go-contribute:/home/coder/vscode-go-contribute \
  vgc:test bash -lc '
    cd $HOME/vscode-go-contribute && ./scripts/bootstrap.sh >/dev/null
    cd mcp
    (
      printf %s\\n "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"initialize\",\"params\":{\"protocolVersion\":\"2024-11-05\",\"capabilities\":{},\"clientInfo\":{\"name\":\"s\",\"version\":\"0\"}}}"
      sleep 0.3
      printf %s\\n "{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/call\",\"params\":{\"name\":\"unit_test\",\"arguments\":{}}}"
      sleep 180
    ) | node dist/server.js
  ' | tail -c 4000
```

Expected: result JSON has `"passed": N` with `N > 0` and `"failed": 0`.

### Task 25: Smoke #6 — `integration_test` MCP tool with a narrow grep

- [ ] **Step 1: Invoke `integration_test` with a known-stable grep**

The narrow grep `extension activation` matches a small bootstrap suite that VS Code integration tests run early, used as the smoke target.

```bash
docker run --rm \
  -v ~/vscode-go-contribute:/home/coder/vscode-go-contribute \
  vgc:test bash -lc '
    cd $HOME/vscode-go-contribute && ./scripts/bootstrap.sh >/dev/null
    # Start Xvfb
    Xvfb :99 -screen 0 1280x800x24 -ac +extension GLX +render -noreset &
    sleep 1
    export DISPLAY=:99
    cd mcp
    (
      printf %s\\n "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"initialize\",\"params\":{\"protocolVersion\":\"2024-11-05\",\"capabilities\":{},\"clientInfo\":{\"name\":\"s\",\"version\":\"0\"}}}"
      sleep 0.3
      printf %s\\n "{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/call\",\"params\":{\"name\":\"integration_test\",\"arguments\":{\"grep\":\"extension activation\"}}}"
      sleep 600
    ) | node dist/server.js
  ' | tail -c 4000
```

Expected: result JSON has `"failed": 0`. VS Code download (~150 MB) occurs on first run.

**Note for executor:** if the chosen grep matches zero tests on the current vscode-go master HEAD, swap to another short, currently-passing grep such as the first describe block from any spec file under `vscode-go/extension/test/integration/`. The acceptance criterion is *the MCP tool ran a real Xvfb integration suite and reported `failed: 0`*, not the specific grep.

### Task 26: Smoke #7 — dev host launch + screenshot + stop

- [ ] **Step 1: launch_dev_host → screenshot → stop_dev_host round trip**

```bash
docker run --rm \
  -v ~/vscode-go-contribute:/home/coder/vscode-go-contribute \
  vgc:test bash -lc '
    cd $HOME/vscode-go-contribute && ./scripts/bootstrap.sh >/dev/null
    Xvfb :99 -screen 0 1280x800x24 -ac +extension GLX +render -noreset &
    sleep 1
    DISPLAY=:99 fluxbox >/dev/null 2>&1 &
    sleep 1
    export DISPLAY=:99
    cd mcp
    (
      printf %s\\n "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"initialize\",\"params\":{\"protocolVersion\":\"2024-11-05\",\"capabilities\":{},\"clientInfo\":{\"name\":\"s\",\"version\":\"0\"}}}"
      sleep 0.3
      printf %s\\n "{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/call\",\"params\":{\"name\":\"launch_dev_host\",\"arguments\":{}}}"
      sleep 20
      printf %s\\n "{\"jsonrpc\":\"2.0\",\"id\":3,\"method\":\"tools/call\",\"params\":{\"name\":\"screenshot\",\"arguments\":{}}}"
      sleep 5
      printf %s\\n "{\"jsonrpc\":\"2.0\",\"id\":4,\"method\":\"tools/call\",\"params\":{\"name\":\"stop_dev_host\",\"arguments\":{}}}"
      sleep 3
    ) | node dist/server.js | tee /tmp/smoke7.out >/dev/null
    # Decode and size-check the screenshot
    PNG_LEN=$(grep -o "\"png_base64\":\"[^\"]*\"" /tmp/smoke7.out | head -1 | wc -c)
    echo "png_base64_length=$PNG_LEN"
    [ "$PNG_LEN" -gt 1400 ] && echo "SMOKE7_OK" || echo "SMOKE7_FAIL_PNG"
    grep -q "\"killed_pid\":" /tmp/smoke7.out && echo "SMOKE7_KILLED_OK" || echo "SMOKE7_KILL_MISS"
  '
```

Expected: both `SMOKE7_OK` and `SMOKE7_KILLED_OK` appear in stdout.

(Threshold 1400 chars of base64 ≈ 1 KB binary, matching spec §9 row 7.)

### Task 27: Final commit + declare ready

- [ ] **Step 1: Confirm no uncommitted changes in either repo**

```bash
cd ~/vscode-go-contribute && git status --porcelain
cd ~/devops && git status --porcelain
```

Expected: both empty.

- [ ] **Step 2: Print summary**

```bash
echo "=== vscode-go-contribute commits ==="
cd ~/vscode-go-contribute && git log --oneline
echo "=== devops new files ==="
cd ~/devops && git log --oneline -- coder/docker/build/Dockerfile.vscode-go-contribute.Dockerfile
echo "=== platform ready ==="
```

- [ ] **Step 3: Report back to user**

Final user-facing message must include:
- All 7 smoke verifications passed (cite the green markers from tasks 20–26).
- The two commit log summaries from step 2.
- Reminder of the one-time manual step: `git codereview login` (and `gh auth login` if MCP issue tools are wanted).
- Suggest next step: a separate brainstorming session to pick a milestone-75 issue and implement it inside a workspace launched from this image.
