# vscode-go-contribute Platform — Design Spec

**Date:** 2026-05-24
**Status:** Design approved by user; pending spec review.
**Author:** Claude Code (Opus 4.7) via superpowers:brainstorming
**Implementation target:** This repo (`vscode-go-contribute`) + one new file in `~/devops/coder/docker/build/`

## 1. Purpose

Build a reusable, containerized platform that lets an LLM agent (Claude Code) make end-to-end contributions to [`golang/vscode-go`](https://github.com/golang/vscode-go) — currently targeting milestone `v0.54.0` (milestone #75). Each contribution session runs entirely inside a Coder workspace; the only manual setup is logging in to Gerrit (and optionally GitHub).

The platform is **issue-agnostic**. Picking a specific issue and implementing it is a separate brainstorming/plan cycle that happens *inside* a workspace launched from this platform.

## 2. Scope

**In scope:**
- A new Dockerfile (`~/devops/coder/docker/build/Dockerfile.vscode-go-contribute.Dockerfile`) that produces a Coder-compatible workspace image with the full vscode-go toolchain + Xvfb + Claude Code.
- A new git repo (`~/vscode-go-contribute/`) containing the MCP server, Claude config, scripts, the vscode-go source as a git submodule, and this spec.
- A stdio MCP server (`vscode-go-test`) exposing 12 tools that cover the standard test suite + UI-level smoke for VS Code extension changes.
- `.claude/` configuration (CLAUDE.md runbook, settings.json permissions, slash commands) that makes the agent's one-shot flow deterministic.
- Entrypoint + bootstrap scripts that make the container `docker run` → `claude` ready with no extra setup.
- Smoke verification of the assembled platform.

**Out of scope (for this spec):**
- Implementing any specific milestone v0.54.0 issue. That is a separate spec produced once the platform is up.
- Setting up the Coder template `.tf` files. Existing Coder templates in `~/devops/coder/docker/` already cover that pattern; the new Dockerfile is a drop-in alternative image.
- Cloning vscode-go at runtime (Coder handles the parent repo clone via `--recurse-submodules`).
- Forking vscode-go on GitHub or publishing changes via GitHub PRs (vscode-go uses Gerrit; PRs are not accepted upstream).

## 3. Architecture

```
HOST
  ~/devops/coder/docker/build/
    └── Dockerfile.vscode-go-contribute.Dockerfile     ← NEW (single file)

  ~/vscode-go-contribute/                              ← NEW git repo
    ├── .gitmodules
    ├── .claude/
    │   ├── CLAUDE.md
    │   ├── settings.json
    │   └── commands/
    │       ├── pick-issue.md
    │       └── submit-cl.md
    ├── mcp/
    │   ├── package.json
    │   ├── tsconfig.json
    │   └── src/
    │       ├── server.ts
    │       ├── lib/{exec,mocha-parse,paths}.ts
    │       └── tools/{lint,typecheck,generate-check,
    │                  unit-test,integration-test,
    │                  list-milestone,get-issue,gerrit-mail,
    │                  launch-dev-host,screenshot,
    │                  read-dev-log,stop-dev-host}.ts
    ├── scripts/
    │   ├── entrypoint.sh
    │   └── bootstrap.sh
    ├── vscode-go/         ← submodule → https://go.googlesource.com/vscode-go
    ├── docs/superpowers/specs/   ← this file
    └── README.md

CONTAINER (after Coder mounts the repo at the user's $HOME)
  $HOME/vscode-go-contribute/             ← same tree as host
  Preinstalled toolchain (see §4)
```

### 3.1 Repo-vs-image split

| Concern | Lives in | Rebuilt when |
|---|---|---|
| Toolchain (node, go, xvfb, claude CLI, gh, …) | Image | Dockerfile changes |
| MCP server source | Repo (mounted) | Never — just `npm ci` at runtime |
| Claude config | Repo (mounted) | Never |
| vscode-go source | Submodule in repo | Submodule pointer update |

The Dockerfile is **repo-agnostic** — it has no `COPY` of the new repo, no clone, no knowledge of MCP/CLAUDE. This lets us iterate on the MCP and Claude config without rebuilding the image.

### 3.2 Mount layout

Coder mounts the cloned `vscode-go-contribute` repo at `$HOME/vscode-go-contribute/` (relying on Coder's standard "clone repo to user home" behavior). All paths in scripts/configs reference `$HOME` or `~`, never a hard-coded `/home/coder/...`.

### 3.3 Submodule choice (Git submodule, not subtree)

`vscode-go/` is a git submodule pointing at `https://go.googlesource.com/vscode-go` (canonical Gerrit origin, **not** the GitHub mirror). Rationale:

- One `git clone --recurse-submodules` of the parent repo brings everything down — matches the user's "one repo to clone" requirement.
- The submodule keeps its own remote and history, so `git codereview mail` works normally from inside `vscode-go/`. Subtree merging would make `git codereview` painful.
- Parent repo never commits vscode-go's code changes into its own history — only the submodule pointer moves (and that's optional, agent doesn't need to bump it).

## 4. Dockerfile

`~/devops/coder/docker/build/Dockerfile.vscode-go-contribute.Dockerfile`:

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

# Node 18 — matches all three vscode-go CI workflows
RUN curl -fsSL https://deb.nodesource.com/setup_18.x | bash - \
 && apt-get install -y nodejs \
 && rm -rf /var/lib/apt/lists/* \
 && npm install -g npm@10

RUN curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg \
      | dd of=/usr/share/keyrings/githubcli-archive-keyring.gpg \
 && chmod go+r /usr/share/keyrings/githubcli-archive-keyring.gpg \
 && echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
      > /etc/apt/sources.list.d/github-cli.list \
 && apt-get update && apt-get install -y gh && rm -rf /var/lib/apt/lists/*

RUN npm install -g @anthropic-ai/claude-code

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
# Intentionally no ENTRYPOINT — Coder's startup_script invokes
#   $HOME/vscode-go-contribute/scripts/entrypoint.sh
```

### 4.1 Package selection rationale

| Package(s) | Why |
|---|---|
| `xvfb`, `fluxbox`, `x11vnc`, `xauth`, `dbus-x11` | Headless X server for VS Code integration tests; fluxbox provides a window manager so the dev host renders; x11vnc lets the agent/human view the dev host via VNC |
| `imagemagick` | Provides `import` for the `screenshot` MCP tool |
| `libnss3`, `libgtk-3-0`, `libxss1`, `libasound2t64`, … | VS Code Electron runtime dependencies on Linux (the standard set per VS Code's `code` binary) |
| `libasound2t64` (not `libasound2`) | Ubuntu 24.04 ships the 64-bit `time_t` migration package |
| `python3` | vscode-go's `tools/generate.go` shells out to Python in places |
| `git-codereview` (via `go install`) | Canonical Gerrit submission tool; **not** the apt package `git-review`, which is the OpenStack tool |
| Node 18 | Matches `test-smoke.yml`, `test-long.yml`, `test-long-all.yml` (verified). `engines.node` in `extension/package.json` says `>=16.14.2`, but using 18 stays faithful to CI |
| `npm@10` global | `docs/contributing.md` requires npm v7+; we lock to 10 to match CI tooling era |

## 5. Entrypoint + bootstrap

### 5.1 `~/vscode-go-contribute/scripts/entrypoint.sh`

```bash
#!/usr/bin/env bash
set -euo pipefail
cd "$HOME/vscode-go-contribute"

./scripts/bootstrap.sh

# Xvfb on :99 for all integration tests and dev hosts
if ! pgrep -f "Xvfb :99" >/dev/null; then
  Xvfb :99 -screen 0 1280x800x24 -ac +extension GLX +render -noreset &
  echo $! > /tmp/xvfb.pid
fi
export DISPLAY=:99
grep -q 'DISPLAY=:99' ~/.bashrc 2>/dev/null || echo 'export DISPLAY=:99' >> ~/.bashrc

# x11vnc on localhost:5900 (Coder forwards) — for UI smoke viewing
if ! pgrep x11vnc >/dev/null; then
  x11vnc -display :99 -localhost -nopw -forever -quiet -bg >/dev/null 2>&1
fi

echo "Workspace ready. Run 'claude' to start."
exec bash
```

### 5.2 `~/vscode-go-contribute/scripts/bootstrap.sh`

Idempotent. Safe to re-run on every workspace start.

```bash
#!/usr/bin/env bash
set -euo pipefail
cd "$HOME/vscode-go-contribute"

# (a) Submodule
[ -f vscode-go/package.json ] || git submodule update --init --recursive

# (b) MCP deps + build
[ -d mcp/node_modules ] || ( cd mcp && npm ci )
[ -f mcp/dist/server.js ] || ( cd mcp && npm run build )

# (c) Register MCP with the claude CLI (user scope, persists)
if ! claude mcp list 2>/dev/null | grep -q '^vscode-go-test'; then
  claude mcp add vscode-go-test --scope user -- \
    node "$HOME/vscode-go-contribute/mcp/dist/server.js"
fi

# (d) vscode-go Go tools (gopls, etc.)
if ! command -v gopls >/dev/null; then
  ( cd vscode-go && go run tools/installtools/main.go )
fi

# (e) Install vscode-go npm deps (cached on the workspace volume)
if [ ! -d vscode-go/extension/node_modules ]; then
  ( cd vscode-go/extension && npm ci )
fi
```

### 5.3 Engineer workflow (steady state)

```bash
# One time per workspace:
git codereview login          # Gerrit OAuth → ~/.gitcookies
gh auth login                 # Optional; enables MCP issue lookup tools

# Every session:
claude
# → /pick-issue 75   (or describe the issue directly)
# → agent works the issue, calling MCP tools end-to-end
# → /submit-cl       (only after green test suite)
```

## 6. MCP server (`vscode-go-test`)

### 6.1 Transport & language

- **Language:** TypeScript (`tsc` build to `mcp/dist/`)
- **SDK:** `@modelcontextprotocol/sdk`
- **Transport:** stdio (spawned by `claude` CLI per `claude mcp add ... -- node mcp/dist/server.js`)

### 6.2 Tool surface (12 tools)

#### Group A — Static checks

| Tool | Input | Output | Backing call |
|---|---|---|---|
| `lint` | `{ fix?: boolean }` | `{ ok: boolean, findings: [{file,line,rule,message}] }` | `cd vscode-go/extension && npm run lint` |
| `typecheck` | `{}` | `{ ok: boolean, errors: [{file,line,column,message}] }` | `cd vscode-go/extension && npx tsc --noEmit` |
| `generate_check` | `{}` | `{ ok: boolean, drift: string[] }` | `cd vscode-go && go run tools/generate.go -w=false -gopls=true` |

#### Group B — Tests

| Tool | Input | Output | Backing call |
|---|---|---|---|
| `unit_test` | `{ grep?: string }` | `{ passed, failed, skipped, failures: [{title,error,stack}] }` | `MOCHA_GREP=$grep npm run unit-test`, Mocha JSON reporter |
| `integration_test` | `{ grep?: string, with_gopls?: boolean }` | Same shape as `unit_test` + `{ vscode_version }` | `DISPLAY=:99 MOCHA_GREP=$grep npm run test`. When `with_gopls=true`, runs the `npm run test:gopls` variant that boots the suite with a real gopls process. |

#### Group C — Issue / Gerrit

| Tool | Input | Output | Backing call |
|---|---|---|---|
| `list_milestone_issues` | `{ milestone: number, state?: "open"\|"all" }` | `{ issues: [{number,title,labels,assignees,body_snippet}] }` | `gh api repos/golang/vscode-go/issues?milestone=N&state=...` |
| `get_issue` | `{ number: number }` | `{ title, body, labels, comments: [{author,body}] }` | `gh issue view N --repo golang/vscode-go --json ...` |
| `gerrit_mail` | `{ reviewers?: string[], topic?: string, draft?: boolean }` | `{ ok, cl_url, cl_number }` | `cd vscode-go && git codereview mail [-r ...]`; parse stdout for the `https://go-review.googlesource.com/c/...` URL. When `draft=true`, passes `-d` to create a draft CL (not visible to reviewers until published). |

#### Group D — UI smoke

| Tool | Input | Output | Backing call |
|---|---|---|---|
| `launch_dev_host` | `{ workspace_folder?: string, extra_args?: string[] }` | `{ pid, vnc_url: "vnc://localhost:5900" }` | Spawn `code --extensionDevelopmentPath=$HOME/vscode-go-contribute/vscode-go/extension [args]` under `DISPLAY=:99`; PID + log paths persisted to `/tmp/devhost.{pid,stdout,stderr}` |
| `screenshot` | `{}` | `{ png_base64: string }` | `import -window root -display :99 png:-` |
| `read_dev_host_log` | `{ stream?: "stdout"\|"stderr"\|"both", tail_lines?: number }` | `{ stdout, stderr }` | Read `/tmp/devhost.stdout` / `/tmp/devhost.stderr` |
| `stop_dev_host` | `{}` | `{ ok: boolean }` | `kill $(cat /tmp/devhost.pid)` |

### 6.3 Cross-cutting concerns

- **Working directory:** All MCP tools resolve `vscode-go/extension` from `$HOME/vscode-go-contribute/vscode-go/extension` via `lib/paths.ts`. No CWD-dependent behavior.
- **Subprocess exec:** `lib/exec.ts` wraps `node:child_process.spawn`, captures stdout/stderr to memory, enforces a default 15-minute timeout (override via `MCP_EXEC_TIMEOUT_MS`), and returns `{ stdout, stderr, exit_code, duration_ms }`.
- **Mocha output parsing:** `lib/mocha-parse.ts` consumes the Mocha `json` reporter (set `MOCHA_REPORTER=json` in the test env) and produces the structured response shape.
- **Errors:** Tools never throw to MCP. Failures return `{ ok: false, error: <human-readable>, raw: <stderr tail> }`. This keeps the agent's loop deterministic — it can `if not ok: read raw and decide`.

## 7. Claude configuration

### 7.1 `.claude/settings.json`

```json
{
  "permissions": {
    "defaultMode": "bypassPermissions"
  }
}
```

Rationale: the container is the sandbox. Inside, the agent has free shell access (npm/go/git/code/…). The host is unaffected except for the one bind-mounted directory. If the user later wants tighter controls, replace `defaultMode` with an explicit allowlist.

### 7.2 `.claude/CLAUDE.md` — agent runbook

Contents (full file written during implementation):

- **Workspace location:** `$HOME/vscode-go-contribute/vscode-go/extension` is the extension source; all edits go there.
- **Submission model:** **Gerrit only.** Always `git codereview mail`. Never `gh pr create`, never push to a GitHub fork — those won't merge upstream.
- **MCP tool catalog:** name, signature, when to use, for all 12 `vscode-go-test` tools.
- **Standard flow:**
  1. `list_milestone_issues({milestone: 75})` to enumerate options (or accept user-provided issue #).
  2. `get_issue({number})` for the chosen issue's full body + comments.
  3. `cd vscode-go && git checkout -b <issue-N-slug>`.
  4. Implement.
  5. `lint` + `typecheck` + `generate_check` — all must be `ok: true`.
  6. `unit_test` — all green.
  7. `integration_test({grep: <narrowed>})` — green for the relevant suite. Re-run with broader grep before mailing.
  8. (Optional) `launch_dev_host` + `screenshot` for UI changes.
  9. `git add` + commit with Gerrit conventions: `extension/<scope>: <imperative summary>` first line, blank line, body, `Fixes golang/vscode-go#<N>` trailer.
  10. `gerrit_mail` → returns CL URL.
- **Test discipline:** A CL is not mailed unless `lint`, `typecheck`, `unit_test`, and a relevant `integration_test` are all green in the same session. No bypass.

### 7.3 `.claude/commands/pick-issue.md`

Slash command body: instruct the agent to call `list_milestone_issues({milestone: <arg or 75>})`, summarize each issue's complexity (label heuristics + body length + comment count), recommend one with rationale, and wait for user confirmation before starting work.

### 7.4 `.claude/commands/submit-cl.md`

Slash command body: re-run `lint` + `typecheck` + `unit_test` + the previously-passing `integration_test` grep; if any fails, abort and report. Otherwise commit with the Gerrit-formatted message and call `gerrit_mail`.

## 8. Authentication model

Two credentials needed, both one-time per workspace:

| Credential | Command | Persistence |
|---|---|---|
| Gerrit OAuth | `git codereview login` | Writes `~/.gitcookies` |
| GitHub (optional) | `gh auth login` | Writes `~/.config/gh/hosts.yml` |

Both files live under `$HOME`, which Coder typically persists across workspace restarts. No other auth needed; the platform is "ready" the moment the workspace boots and these two have been done once.

## 9. Smoke verification (the platform's own acceptance test)

After implementation, execute the following in order. All must pass before the platform is considered ready.

| # | Check | Pass criterion |
|---|---|---|
| 1 | `docker build -f ~/devops/coder/docker/build/Dockerfile.vscode-go-contribute.Dockerfile -t vgc:test .` | exit 0 |
| 2 | `docker run --rm -it -v ~/vscode-go-contribute:/home/coder/vscode-go-contribute vgc:test bash -lc '$HOME/vscode-go-contribute/scripts/entrypoint.sh'` (target path is `/home/coder/...` because the base image fixes `USER=coder`, so `$HOME=/home/coder` inside the container) | Xvfb running, `claude mcp list` shows `vscode-go-test`, no errors in bootstrap |
| 3 | `npx @modelcontextprotocol/inspector --cli node mcp/dist/server.js --method tools/list` from inside the container lists all 12 tools | 12 tool names present with valid JSON-schema input shapes |
| 4 | `lint` tool invoked against vscode-go master HEAD | Returns structured `{ok, findings}`; result shape valid even if findings non-empty |
| 5 | `unit_test` tool invoked with no grep | `passed > 0`, `failed == 0` |
| 6 | `integration_test` tool with a narrow grep (e.g. `grep: "extension activation"`) | VS Code download succeeds, Xvfb runs the suite, `failed == 0` |
| 7 | `launch_dev_host` + `screenshot` + `stop_dev_host` round-trip | Screenshot PNG ≥ 1 KB; dev host pid in `/tmp/devhost.pid`; clean kill |

## 10. Non-goals / explicit YAGNI

- No multi-stage Docker build (dev image, size not critical).
- No Coder Terraform template wrapper (`main.tf`, etc.) — Coder integrates with the Dockerfile directly.
- No `send_command` MCP tool that drives the VS Code command palette via `xdotool`. UI behavior is verified via either Mocha integration tests (programmatic) or VNC viewing (manual/visual), not synthesized keystrokes.
- No fork-based GitHub workflow. Gerrit is the only submission path.
- No automatic issue selection. The agent always proposes an issue to the user before starting work.

## 11. Open questions deferred to writing-plans

- Exact `node:child_process` spawn options for VS Code under Xvfb (some flags differ across `@vscode/test-electron` versions).
- Whether to pin the vscode-go submodule to a tag or track `master`. Default plan: track `master`, but record the SHA in each CL's commit message.
- Whether to expose `gh auth status` as an MCP tool or assume the user runs it manually.
- Go version multiplexing. Ubuntu 24.04's `golang` package is Go 1.22. Some open issues (e.g. #3744) target Go 1.24+ behavior. Options: (a) leave the agent to `go install golang.org/dl/go1.24@latest` on demand; (b) preinstall a fixed alternate Go in the image; (c) install via `gvm`/asdf. Default plan: (a), unless the chosen issue forces otherwise.
