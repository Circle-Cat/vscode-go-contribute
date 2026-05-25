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
      { encoding: "binary" },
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
