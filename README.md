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

````bash
git clone --recurse-submodules <this-repo> ~/vscode-go-contribute
# (Coder workspace startup runs scripts/entrypoint.sh automatically)
# Inside the container:
git codereview login        # one-time Gerrit OAuth
gh auth login               # optional, enables issue lookup tools
claude                       # start the agent
````

See `docs/superpowers/specs/` for the platform design spec.
