import { homedir } from "node:os";
import { join } from "node:path";

export const REPO_ROOT = join(homedir(), "vscode-go-contribute");
export const VSCODE_GO_DIR = join(REPO_ROOT, "vscode-go");
export const EXTENSION_DIR = join(VSCODE_GO_DIR, "extension");
export const DEVHOST_PID_FILE = "/tmp/devhost.pid";
export const DEVHOST_STDOUT_FILE = "/tmp/devhost.stdout";
export const DEVHOST_STDERR_FILE = "/tmp/devhost.stderr";
