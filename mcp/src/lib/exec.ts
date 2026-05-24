import { spawn } from "node:child_process";

export interface RunOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  input?: string;
  // When 'binary', stdout is preserved byte-for-byte (each byte maps to a
  // char 0x00..0xFF). Use for processes producing binary stdout like PNG.
  // Default 'utf8'.
  encoding?: "utf8" | "binary";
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
    const stdoutChunks: Buffer[] = [];
    let stderr = "";
    let timedOut = false;

    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 2000);
    }, opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);

    child.stdout.on("data", (d) =>
      stdoutChunks.push(Buffer.isBuffer(d) ? d : Buffer.from(d)),
    );
    child.stderr.on("data", (d) => (stderr += d.toString()));

    if (opts.input) {
      child.stdin.write(opts.input);
      child.stdin.end();
    }

    child.on("close", (code, signal) => {
      clearTimeout(timeout);
      const stdoutBuf = Buffer.concat(stdoutChunks);
      const stdout =
        opts.encoding === "binary"
          ? stdoutBuf.toString("binary")
          : stdoutBuf.toString("utf8");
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
