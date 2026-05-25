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
