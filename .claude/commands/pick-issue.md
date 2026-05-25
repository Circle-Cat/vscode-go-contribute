---
description: Survey a vscode-go milestone and propose an issue to take on.
---

Use the `list_milestone_issues` MCP tool with `milestone` = the user's argument
(default 75 if none given). For each open issue, classify rough complexity:

- "small" — labels include `good-first-issue`, body < 600 chars, no comments
- "medium" — single label, moderate body, ≤ 3 comments
- "large" — labels include `NeedsInvestigation` or `Debug`, or > 6 comments

List 3 small + 3 medium candidates with one-line summaries. Recommend ONE with
a 2-3 sentence rationale. **Stop and ask the user to confirm** before doing
anything else. Do not start implementing without explicit confirmation.
