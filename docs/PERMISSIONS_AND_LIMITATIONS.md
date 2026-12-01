# Permissions, Security & Known Limitations

## 1. Requested Forge Scopes

AccessPath declares only the two minimum scopes required in `manifest.yml`:

| Scope | Why It Is Needed |
| :--- | :--- |
| `storage:app` | Persists journeys, ordered steps, human-recorded test outcomes, scope/notes, evidence links, and linked Jira issue keys in Forge Hosted Key-Value Store (`@forge/kvs`). |
| `read:jira-work` | Verifies the current user's project permissions (`/rest/api/3/mypermissions`), searches accessible project issues (`/rest/api/3/search/jql`), and reads live issue status categories (`/rest/api/3/issue/{key}`). |

AccessPath **does not** request `write:jira-work` and never creates, modifies, or transitions Jira issues.

## 2. Authorization & Privacy Design

- **Installation isolation:** `@forge/kvs` isolates stored data per Atlassian app installation.
- **Server-side project authorization:** Every backend resolver verifies the current user's Jira permissions on the active project via `api.asUser().requestJira('/rest/api/3/mypermissions?permissions=BROWSE_PROJECTS,EDIT_ISSUES&projectId=...')`:
  - Viewing journeys and matrices requires `BROWSE_PROJECTS`.
  - Creating/editing/deleting journeys and recording test results requires both `BROWSE_PROJECTS` and `EDIT_ISSUES`.
  - Read-only users (`BROWSE_PROJECTS` without `EDIT_ISSUES`) can view matrices and accessible linked issues, while write actions are rejected on the server and disabled in the UI.
- **Current-user (`asUser`) Jira access only:** AccessPath never uses `api.asApp()` to read Jira issues. If a user lacks permission to view a linked issue (or if the issue was deleted), Jira returns `403`/`404` and AccessPath displays a generic **`Access unavailable`** state (*"Issue unavailable or you do not have permission to view it"*) without exposing the issue title or confirming whether a restricted issue exists.
- **No Jira issue content stored in KVS:** Issue summaries, descriptions, comments, and custom workflow names are fetched live via `asUser()` and are **not** saved into `@forge/kvs`.
- **Safe evidence links:** Evidence URLs are validated server-side and client-side to allow only `http://` and `https://` protocols (rejecting `javascript:` and `data:` URIs).
- **No external network transmission:** No Jira data or notes are sent to external backends, third-party analytics, or external AI APIs.

## 3. Known Limitations & Transparent Disclosures

1. **Linked issue keys in project storage:** Linked Jira issue keys (e.g., `PROJ-12`) are stored in `@forge/kvs` under the project so the matrix remembers which issues are linked. Anyone with `BROWSE_PROJECTS` on the AccessPath project can see that key string, even if Jira restricts them from viewing the issue's title or status (`Access unavailable`).
2. **Project-wide visibility of human notes:** Test scopes, notes, and evidence links entered by a human are stored per Jira project and visible to all users who have `BROWSE_PROJECTS` permission on that project. Teams should not place confidential credentials or private customer data in test notes.
3. **Refresh-on-load (non-real-time) Jira status:** Live Jira issue status is fetched when opening a journey or clicking **Refresh Jira Status**. Changes made to Jira issues while AccessPath is open appear after clicking **Refresh Jira Status** or reloading the page.
4. **Inferred retest on post-test updates:** Because AccessPath does not subscribe to real-time Jira issue webhooks in the MVP, if a linked `Done` issue has an `updated` or `resolutiondate` timestamp newer than the cell's last human `testedAt` timestamp, AccessPath conservatively flags **`Retest needed`** rather than assuming the change was harmless.
5. **Custom UI iframe boundary:** Because Custom UI renders inside a Jira iframe, screen-reader focus transitions across the host Jira navigation bar and the iframe depend on browser and assistive technology behavior. Automated contrast checks in `tests/accessibilityChecks.test.ts` verify CSS color contrast (>= 4.5:1), which is distinct from manual keyboard and screen-reader testing.
6. **Concurrent editing:** Optimistic concurrency (`version` check) prevents silent overwrites when two people edit the same journey or test matrix at once; the second saver is prompted to click **Refresh** first.
7. **Per-installation KVS limits:** Forge KVS enforces a 240 KiB maximum value size per key. AccessPath splits journeys into separate keys (`proj:{id}:index`, `proj:{id}:journey:{id}`, `proj:{id}:journey:{id}:cells`) and caps projects at 30 journeys / 30 steps per journey to remain comfortably within storage limits.
