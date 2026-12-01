# Privacy Policy — AccessPath for Jira Cloud

*Last updated: December 2026*

## 1. Overview

**AccessPath** is a native Atlassian Forge application for Jira Cloud that helps product and QA teams track human-performed accessibility testing across user journeys.

AccessPath runs **100% on Atlassian Forge** (`nodejs24.x` runtime and Forge Hosted Storage). It does **not** operate external backend servers, third-party databases, third-party analytics trackers, or external AI services.

## 2. Data Stored by AccessPath

AccessPath stores only project-level accessibility tracking data inside Atlassian's Forge Hosted Key-Value Store (`@forge/kvs`), isolated per Jira Cloud site installation and per Jira project:

- Journey names, optional descriptions, and ordered step titles.
- Human-recorded test outcomes (`Not tested`, `Passed`, `Failed`), test timestamps, test scope descriptions (e.g., browser/assistive technology setup), observation notes, and user-provided `http://`/`https://` evidence URLs.
- Linked Jira issue keys (e.g., `PROJ-12`) and minimal status-category/timestamp baselines used solely to detect when a linked issue requires a human retest.

**AccessPath does NOT store:**
- User personal data (no user names, email addresses, Atlassian account IDs, or profile details are stored in `@forge/kvs`).
- Jira issue titles (summaries), descriptions, comments, or attachments. All live Jira issue details are fetched dynamically on behalf of the currently logged-in Jira user (`asUser()`) and are never persisted in app storage.

## 3. Permissions & Access Control

AccessPath requests only two minimal Forge scopes:
- `storage:app` — to store journey and test records in Forge Hosted Storage.
- `read:jira-work` — to verify the current user's Jira project permissions (`BROWSE_PROJECTS`, `EDIT_ISSUES`) and read live Jira issue status on behalf of the active user.

AccessPath never creates, edits, or deletes Jira issues and never transmits Jira data outside Atlassian's Forge platform.

## 4. Data Retention & Deletion

- Project editors can delete any journey and its stored test records directly inside AccessPath at any time.
- Uninstalling AccessPath from a Jira Cloud site removes access to stored data in accordance with Atlassian Forge's standard data retention policy.
- Users should avoid entering confidential personal data or credentials into free-text test notes.

## 5. Contact

For support or privacy questions regarding AccessPath, please contact `weycatur@gmail.com` or open an issue at https://github.com/onad1ocrypto/accespath/issues.
