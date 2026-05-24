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
