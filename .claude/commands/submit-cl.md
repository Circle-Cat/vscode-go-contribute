---
description: Re-run all gates and mail the CL to Gerrit.
---

Final gate before mailing a CL. In order:

1. `lint` — abort if `ok !== true`.
2. `typecheck` — abort if `ok !== true`.
3. `generate_check` — abort if `ok !== true`.
4. `unit_test({})` — abort if `failed > 0` or `parseError === true`.
5. `integration_test({ grep: <the grep that previously passed in this session> })`
   — abort if `failed > 0`.

If any gate fails, report which one and **do not** proceed.

If all gates pass, in `vscode-go/`:
- Confirm there is a single commit on the branch with a Gerrit-formatted
  message ending with `Change-Id:` (git-codereview adds this on first commit).
- Call `gerrit_mail` with reviewers if the user has named any; otherwise call
  with no reviewers and report the CL URL.
