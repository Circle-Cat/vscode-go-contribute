#!/usr/bin/env bash
set -euo pipefail
cd "$HOME/vscode-go-contribute"

# (a) submodule — check for extension/package.json since the submodule root
# has no package.json of its own.
if [ ! -f vscode-go/extension/package.json ]; then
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

# (d) vscode-go Go tools (gopls, etc.) — installtools lives under extension/
if ! command -v gopls >/dev/null 2>&1; then
  ( cd vscode-go/extension && go run tools/installtools/main.go )
fi

# (e) vscode-go extension npm deps
if [ ! -d vscode-go/extension/node_modules ]; then
  ( cd vscode-go/extension && npm ci )
fi

echo "bootstrap.sh: done"
