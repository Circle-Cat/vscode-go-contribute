import type { Tool } from "../server.js";
import { runCommand } from "../lib/exec.js";
import { VSCODE_GO_DIR } from "../lib/paths.js";

const listMilestone: Tool = {
  definition: {
    name: "list_milestone_issues",
    description:
      "List issues in a golang/vscode-go milestone via `gh api`. Returns title, labels, assignees, and a body snippet.",
    inputSchema: {
      type: "object",
      properties: {
        milestone: { type: "number" },
        state: { type: "string", enum: ["open", "closed", "all"], default: "open" },
      },
      required: ["milestone"],
      additionalProperties: false,
    },
  },
  handler: async (args) => {
    const a = args as { milestone: number; state?: string };
    const state = a.state ?? "open";
    const r = await runCommand(
      "gh",
      [
        "api",
        `repos/golang/vscode-go/issues?milestone=${a.milestone}&state=${state}&per_page=100`,
      ],
      {},
    );
    if (r.exitCode !== 0) {
      return { ok: false, error: r.stderr.slice(-2000), exit_code: r.exitCode };
    }
    const all = JSON.parse(r.stdout) as {
      number: number;
      title: string;
      labels: { name: string }[];
      assignees: { login: string }[];
      body: string | null;
      pull_request?: unknown;
    }[];
    return {
      ok: true,
      issues: all
        .filter((i) => !i.pull_request)
        .map((i) => ({
          number: i.number,
          title: i.title,
          labels: i.labels.map((l) => l.name),
          assignees: i.assignees.map((a) => a.login),
          body_snippet: (i.body ?? "").slice(0, 400),
        })),
    };
  },
};

const getIssue: Tool = {
  definition: {
    name: "get_issue",
    description: "Fetch a single golang/vscode-go issue: title, body, labels, comments.",
    inputSchema: {
      type: "object",
      properties: { number: { type: "number" } },
      required: ["number"],
      additionalProperties: false,
    },
  },
  handler: async (args) => {
    const n = (args as { number: number }).number;
    const r = await runCommand(
      "gh",
      [
        "issue",
        "view",
        String(n),
        "--repo",
        "golang/vscode-go",
        "--json",
        "title,body,labels,comments",
      ],
      {},
    );
    if (r.exitCode !== 0) {
      return { ok: false, error: r.stderr.slice(-2000), exit_code: r.exitCode };
    }
    return { ok: true, ...JSON.parse(r.stdout) };
  },
};

const gerritMail: Tool = {
  definition: {
    name: "gerrit_mail",
    description:
      "Run `git codereview mail` inside vscode-go/. Pushes a CL to Gerrit. Returns the CL URL.",
    inputSchema: {
      type: "object",
      properties: {
        reviewers: { type: "array", items: { type: "string" } },
        topic: { type: "string" },
        draft: { type: "boolean", default: false },
      },
      additionalProperties: false,
    },
  },
  handler: async (args) => {
    const a = args as { reviewers?: string[]; topic?: string; draft?: boolean };
    const argv = ["codereview", "mail"];
    if (a.draft) argv.push("-d");
    if (a.topic) argv.push("-topic", a.topic);
    if (a.reviewers?.length) argv.push("-r", a.reviewers.join(","));
    const r = await runCommand("git", argv, { cwd: VSCODE_GO_DIR });
    const urlMatch =
      r.stdout.match(/https:\/\/go-review\.googlesource\.com\/c\/\S+/) ??
      r.stderr.match(/https:\/\/go-review\.googlesource\.com\/c\/\S+/);
    const numMatch = urlMatch?.[0].match(/\/(\d+)(?:$|\/)/);
    // ok tracks process success only; cl_url is best-effort (Gerrit may
    // print the URL to stderr in formats that don't match if its output
    // changes). Caller can still inspect exit_code + stdout_tail.
    return {
      ok: r.exitCode === 0,
      cl_url: urlMatch?.[0] ?? null,
      cl_number: numMatch ? Number(numMatch[1]) : null,
      exit_code: r.exitCode,
      stdout_tail: r.stdout.slice(-2000),
      stderr_tail: r.stderr.slice(-2000),
    };
  },
};

export const tools: Tool[] = [listMilestone, getIssue, gerritMail];
