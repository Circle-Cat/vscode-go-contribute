# Platform smoke verification (spec §9 acceptance gate)

The 7 checks below correspond 1-to-1 with the seven rows in
`docs/superpowers/specs/2026-05-24-vscode-go-contribute-platform-design.md`
section 9. **Run all 7 on a host with a working Docker daemon.** All must pass
before the platform can be declared ready.

The implementation phase did **not** run these because that work happened
inside a non-Docker-capable Coder workspace (verified at implementation time:
`/.dockerenv` exists; no nested daemon). Each check is a single command — copy,
paste, watch.

## Prerequisites on the smoke-test host

- Docker Engine 20.10+ running and reachable via the default unix socket.
- The repo `vscode-go-contribute` cloned with `--recurse-submodules` (so
  `vscode-go/` is populated).
- The repo `devops` cloned (or just the new Dockerfile copied somewhere).
- Working network for the `docker build` step (apt + npm + go module pulls).

Set these once per shell session:
```bash
export VGC_REPO=/path/to/vscode-go-contribute
export DEVOPS_REPO=/path/to/devops
```

---

## Check 1 — `docker build`

```bash
cd "$DEVOPS_REPO" && docker build \
  -f coder/docker/build/Dockerfile.vscode-go-contribute.Dockerfile \
  -t vgc:test .
```

**Pass criterion:** exit 0; final line includes the new image tag.

Then confirm the image exists:
```bash
docker images vgc:test --format '{{.Repository}}:{{.Tag}} {{.Size}}'
```

Expected: a single line `vgc:test <size>` — size ≥ 1 GB is normal (Node + Go +
Electron deps).

---

## Check 2 — Entrypoint boots inside the container

```bash
docker run --rm \
  -v "$VGC_REPO":/home/coder/vscode-go-contribute \
  vgc:test bash -lc '
    $HOME/vscode-go-contribute/scripts/entrypoint.sh </dev/null &
    sleep 25
    echo "=== xvfb ==="
    pgrep -af "Xvfb :99" || echo "MISSING_XVFB"
    echo "=== mcp ==="
    claude mcp list 2>&1 | grep -E "^vscode-go-test" || echo "MISSING_MCP"
  '
```

**Pass criterion:** output contains a line starting with `Xvfb :99` **and** a
line starting with `vscode-go-test`. Neither `MISSING_XVFB` nor `MISSING_MCP`
appears.

The mount target is `/home/coder/...` because the base image fixes
`USER=coder`, so `$HOME` resolves to `/home/coder` inside the container.

---

## Check 3 — `verify-mcp.sh` reports all 12 tools

```bash
docker run --rm \
  -v "$VGC_REPO":/home/coder/vscode-go-contribute \
  vgc:test bash -lc '
    cd $HOME/vscode-go-contribute && ./scripts/bootstrap.sh && ./scripts/verify-mcp.sh
  '
```

**Pass criterion:** final line is `verify-mcp.sh: all 12 tools present`, exit 0.

---

## Check 4 — `lint` MCP tool returns a structured result

```bash
docker run --rm \
  -v "$VGC_REPO":/home/coder/vscode-go-contribute \
  vgc:test bash -lc '
    cd $HOME/vscode-go-contribute && ./scripts/bootstrap.sh >/dev/null
    cd mcp
    (
      printf "%s\n" "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"initialize\",\"params\":{\"protocolVersion\":\"2024-11-05\",\"capabilities\":{},\"clientInfo\":{\"name\":\"s\",\"version\":\"0\"}}}"
      sleep 0.3
      printf "%s\n" "{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/call\",\"params\":{\"name\":\"lint\",\"arguments\":{}}}"
      sleep 60
    ) | node dist/server.js
  ' | tail -c 2000
```

**Pass criterion:** the final JSON-RPC response contains a `content[0].text`
field whose JSON parses to `{ "ok": <bool>, "exit_code": <int>,
"stdout_tail": ..., "stderr_tail": ..., "duration_ms": <int> }`. Lint findings
themselves may be empty or non-empty — the assertion is that the tool returned
a structured response, not that the code passed lint.

---

## Check 5 — `unit_test` MCP tool runs the full unit suite

```bash
docker run --rm \
  -v "$VGC_REPO":/home/coder/vscode-go-contribute \
  vgc:test bash -lc '
    cd $HOME/vscode-go-contribute && ./scripts/bootstrap.sh >/dev/null
    cd mcp
    (
      printf "%s\n" "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"initialize\",\"params\":{\"protocolVersion\":\"2024-11-05\",\"capabilities\":{},\"clientInfo\":{\"name\":\"s\",\"version\":\"0\"}}}"
      sleep 0.3
      printf "%s\n" "{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/call\",\"params\":{\"name\":\"unit_test\",\"arguments\":{}}}"
      sleep 240
    ) | node dist/server.js
  ' | tail -c 4000
```

**Pass criterion:** result JSON includes `"passed": N` with `N > 0` and
`"failed": 0`.

---

## Check 6 — `integration_test` runs under Xvfb

The narrow grep `extension activation` matches a stable bootstrap suite. If
upstream renames or removes it, swap to any short, currently-passing grep
discoverable under `vscode-go/extension/test/integration/`.

```bash
docker run --rm \
  -v "$VGC_REPO":/home/coder/vscode-go-contribute \
  vgc:test bash -lc '
    cd $HOME/vscode-go-contribute && ./scripts/bootstrap.sh >/dev/null
    Xvfb :99 -screen 0 1280x800x24 -ac +extension GLX +render -noreset &
    sleep 1
    export DISPLAY=:99
    cd mcp
    (
      printf "%s\n" "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"initialize\",\"params\":{\"protocolVersion\":\"2024-11-05\",\"capabilities\":{},\"clientInfo\":{\"name\":\"s\",\"version\":\"0\"}}}"
      sleep 0.3
      printf "%s\n" "{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/call\",\"params\":{\"name\":\"integration_test\",\"arguments\":{\"grep\":\"extension activation\"}}}"
      sleep 600
    ) | node dist/server.js
  ' | tail -c 4000
```

**Pass criterion:** result JSON has `"failed": 0`. First run downloads
VS Code (~150 MB) — be patient.

**Acceptance criterion (per spec §9):** the MCP tool ran a real Xvfb
integration suite and reported `failed: 0`. Not bound to the specific grep
string.

---

## Check 7 — dev host launch + screenshot + stop round trip

```bash
docker run --rm \
  -v "$VGC_REPO":/home/coder/vscode-go-contribute \
  vgc:test bash -lc '
    cd $HOME/vscode-go-contribute && ./scripts/bootstrap.sh >/dev/null
    Xvfb :99 -screen 0 1280x800x24 -ac +extension GLX +render -noreset &
    sleep 1
    DISPLAY=:99 fluxbox >/dev/null 2>&1 &
    sleep 1
    export DISPLAY=:99
    cd mcp
    (
      printf "%s\n" "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"initialize\",\"params\":{\"protocolVersion\":\"2024-11-05\",\"capabilities\":{},\"clientInfo\":{\"name\":\"s\",\"version\":\"0\"}}}"
      sleep 0.3
      printf "%s\n" "{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/call\",\"params\":{\"name\":\"launch_dev_host\",\"arguments\":{}}}"
      sleep 20
      printf "%s\n" "{\"jsonrpc\":\"2.0\",\"id\":3,\"method\":\"tools/call\",\"params\":{\"name\":\"screenshot\",\"arguments\":{}}}"
      sleep 5
      printf "%s\n" "{\"jsonrpc\":\"2.0\",\"id\":4,\"method\":\"tools/call\",\"params\":{\"name\":\"stop_dev_host\",\"arguments\":{}}}"
      sleep 3
    ) | node dist/server.js | tee /tmp/smoke7.out >/dev/null
    # MCP wraps tool results in a stringified `text` field, so internal quotes
    # arrive escaped as \" and the field looks like \"png_base64\": \"...\"
    # in the raw stdout. Grep for the escaped form (and the literal
    # killed_pid token) accordingly.
    PNG_LEN=$(grep -oE "\\\\\"png_base64\\\\\":[[:space:]]*\\\\\"[A-Za-z0-9+/=]+\\\\\"" /tmp/smoke7.out | head -1 | wc -c)
    echo "png_base64_length=$PNG_LEN"
    [ "$PNG_LEN" -gt 1400 ] && echo "SMOKE7_OK" || echo "SMOKE7_FAIL_PNG"
    grep -q "killed_pid" /tmp/smoke7.out && echo "SMOKE7_KILLED_OK" || echo "SMOKE7_KILL_MISS"
  '
```

**Pass criterion:** both `SMOKE7_OK` and `SMOKE7_KILLED_OK` appear in stdout.
(1400 base64 chars ≈ 1 KB binary, matching spec §9 row 7.)

---

## After all 7 pass

Reply to the platform-implementation thread:

> Smoke 1–7 all green. Platform declared ready.

That is the signal for the implementer to stop deferring §9 and update the
final status report.

If any check fails: capture the full stdout/stderr, paste it back, and the
implementer will diagnose. Do not patch the platform from inside the container
— platform fixes go in the host repos (`vscode-go-contribute` and
`devops`) and require a rebuild + re-run of the failing check.
