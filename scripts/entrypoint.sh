#!/usr/bin/env bash
set -euo pipefail
cd "$HOME/vscode-go-contribute"

./scripts/bootstrap.sh

# Xvfb on :99 for integration tests + dev host. Use `pgrep -x Xvfb` (exact
# process-name match) instead of `pgrep -f "Xvfb :99"`; the latter matches
# anything with "Xvfb :99" in its argv, which produces false positives when
# this entrypoint is invoked via a wrapper whose own argv contains the string
# (e.g. the SMOKE.md verification commands).
if ! pgrep -x Xvfb >/dev/null; then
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
