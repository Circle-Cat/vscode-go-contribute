# Handoff — vscode-go-contribute 平台

实现阶段完成。Spec §9 烟雾验证按用户选择，留到有 Docker 的机器上做。

## 落地的东西

### `~/vscode-go-contribute/` — 24 个 commit 在 `master`，工作树干净

- **Repo 骨架**：`.gitignore`、`README.md`、vscode-go git submodule（指向 `https://go.googlesource.com/vscode-go`，Gerrit canonical 源）
- **MCP server (`mcp/`)**：TypeScript，`@modelcontextprotocol/sdk`，stdio 传输
  - 3 个 lib 模块：`paths.ts`、`exec.ts`（带 binary encoding）、`mocha-parse.ts`
  - 12 个工具分 4 组：A 静态检查、B 测试、C issue/Gerrit、D UI 烟雾
  - **17/17 测试通过**
- **3 个 shell 脚本**：
  - `scripts/bootstrap.sh`（幂等：submodule init、MCP 依赖+build、`claude mcp add`、gopls install、extension npm ci）
  - `scripts/entrypoint.sh`（起 Xvfb + fluxbox + x11vnc，handoff 给 bash）
  - `scripts/verify-mcp.sh`（确认 12 个工具到位）
- **`.claude/` 配置**：
  - `settings.json`：`defaultMode: "bypassPermissions"`
  - `CLAUDE.md`：端到端运行手册（Gerrit-only 提交模型、12 工具目录、标准 10 步流程、测试纪律）
  - `commands/pick-issue.md`、`commands/submit-cl.md`
- **`SMOKE.md`**：7 个绑定 Docker 的检查命令，可以直接复制到有 Docker 的机器上跑

### `~/devops/` — 2 个新 commit 在 `main`

- `coder/docker/build/Dockerfile.vscode-go-contribute.Dockerfile`：ubuntu 24.04 + Node 18 + Go 1.22 + Xvfb 栈（含 fluxbox/x11vnc/imagemagick）+ VS Code Electron 运行依赖 + claude CLI + gh + git-codereview
- 修了 GOPATH/GOBIN：让 gopls 能以非 root 用户在 bootstrap 时正常安装

## Final review 抓到的 5 个问题（已修，体现在 commit `cf95b3b` 和 `6ea2246`）

| # | 严重程度 | 修复内容 |
|---|---|---|
| 1 | **Critical** | `generate_check` 的 cwd 错了 —— vscode-go 的 `tools/generate.go` 在 `extension/` 下面，不是 submodule 根 |
| 2 | **Critical** | `screenshot` 返回的 PNG 是坏的 —— `exec.ts` 把二进制按 UTF-8 解码会损坏字节。加了 `encoding: "binary"` 选项 + 回归测试 |
| 3 | **Critical** | Dockerfile 里 `ENV GOBIN=/usr/local/bin` 一直延续到 coder 用户 → bootstrap 跑 gopls install 时静默失败。把 install env 内联到那个 RUN 里，给用户重置 |
| 4 | **Important** | `bootstrap.sh` 里 `installtools/main.go` 路径同样错了 —— 同 #1 一起修了 |
| 5 | **Important** | `gerrit_mail.ok` 之前和 URL 正则匹配耦合 —— 万一 Gerrit 输出格式哪天改了，明明 mail 成功了 ok 也会变成 false。解耦了 |

## 实现阶段为什么没跑 §9 烟雾

实现是在一个本身没 Docker daemon 的 Coder workspace 里完成的（`/.dockerenv` 存在、PID 1 是 `coder` init、systemd 不可用）。本应跑 §9 的 7 步 docker build/run 检查，全转写进 `SMOKE.md` 等用户在 Docker-capable host 上跑。

## 下一步（用户操作）

平台**代码完成了，但还不算 ready**。要正式宣布 ready：

1. 找一台有 Docker daemon 的机器（笔记本、CI 机器、有 Docker 的 Coder host 都行），把 `vscode-go-contribute` 用 `git clone --recurse-submodules` 克隆下来，同时把 `devops` 这边的 commit 拉下来
2. 打开 `vscode-go-contribute/SMOKE.md`，按顺序跑 7 个命令
3. 跑完反馈结果

**7 个全过** → 平台 ready，可以开新的 brainstorming 会话挑一个 v0.54.0 的 issue，进到平台启出来的 workspace 里实现它

**7 个有失败** → 把 stdout/stderr 贴回来 debug。**平台级修复都在 host 两个 repo 里改，不要在容器里改**：改完重 build 镜像、重跑失败的那一步。

## 相关文档位置

- 设计 spec：`docs/superpowers/specs/2026-05-24-vscode-go-contribute-platform-design.md`
- 实现计划：`docs/superpowers/plans/2026-05-24-vscode-go-contribute-platform.md`
- 烟雾命令：`SMOKE.md`
- agent 运行手册：`.claude/CLAUDE.md`

## 关键 commit

`vscode-go-contribute`：
- `b5dd745` 初始 spec
- `f1ba98a` 实现计划
- `3c50e5d` vscode-go submodule
- `15db888` 完成 12 工具
- `5b732e5` verify-mcp.sh
- `27b4138` SMOKE.md
- `cf95b3b` post-review 修复

`devops`：
- `53c6608` 新 Dockerfile
- `6ea2246` GOPATH/GOBIN 修复
