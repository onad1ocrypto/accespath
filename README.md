<p align="center">
  <img src="docs/assets/accesspath-logo.jpg" alt="AccessPath logo" width="112" />
</p>

<h1 align="center">AccessPath for Jira Cloud</h1>

<p align="center">
  <strong>Track human-performed accessibility testing across user journeys in Jira Cloud — where a Done bug triggers a human retest, never an automatic pass.</strong>
</p>

<p align="center">
  Built 100% on <strong>Atlassian Forge</strong> (<code>nodejs24.x</code> · Custom UI · <code>@forge/kvs</code>) · Minimal Scopes (<code>storage:app</code>, <code>read:jira-work</code>)
</p>

---

## Why AccessPath?

Teams often track accessibility bugs as isolated Jira issues, which makes it hard to answer a critical release question:
*Can someone using a keyboard, screen reader, or high browser zoom actually complete our checkout or sign-up journey end-to-end?*

**AccessPath** adds a dedicated project page inside Jira Cloud that organizes manual accessibility verification into a clear **Journey Step × Assistive Method** matrix (`Keyboard only`, `Screen reader`, `Zoom / reflow`), linked directly to live Jira issues on behalf of the current user.

## Key Capabilities

- **User journeys with ordered steps:** Create multiple journeys per Jira project, and add, edit, reorder, or remove steps as flows evolve.
- **Journey × Assistive Method matrix:** Inspect test readiness across **Keyboard only**, **Screen reader**, and **Zoom / reflow** with clickable summary filters (`Passed`, `Issue open`, `Retest needed`, `Failed`, `Not tested`, `Access unavailable`).
- **Explicit human test records:** Record `Passed`, `Failed`, or `Not tested` along with exact test scope (browser, OS, zoom level, assistive tech), notes, and `https://` evidence links.
- **Honest live Jira status (`asUser`):** Uses Jira status categories (`To Do`, `In Progress`, `Done`) so any custom workflow naming works seamlessly, while respecting every user's actual Jira permissions.
- **Strict human retest workflow:**

| Condition | Displayed Cell State |
| :--- | :--- |
| At least one accessible linked Jira issue is open (including reopened issues) | **Issue open** *(overrides prior Passed)* |
| At least one linked Jira issue is inaccessible (`403`) or deleted (`404`) | **Access unavailable** *(never shown as Passed)* |
| All linked issues are in a `Done` status category after a `Failed` test or after the last `Passed` timestamp | **Retest needed** *(requires explicit human verification)* |
| Human explicitly recorded `Failed` (no open/newly Done linked issues) | **Failed** |
| Human explicitly recorded `Passed` with no open, unavailable, or post-test issue changes | **Passed** |
| No human test has been recorded yet | **Not tested** *(even if a linked issue is Done)* |

## Core Product Boundaries

- **Human-performed testing only:** AccessPath does **not** run automated accessibility scans and does **not** claim WCAG compliance or certification.
- **Explicit truth:** `Passed` means a person explicitly recorded a pass for the stated test scope and assistive setup.
- **Done ≠ Passed:** A linked Jira issue moving to a `Done` status category **never** automatically marks a test as `Passed`.
- **Privacy by design:** No Jira issue titles, descriptions, or user personal data (`accountId`, email, name) are stored in Forge KVS.

## Architecture

- **Platform:** 100% Atlassian Forge (`nodejs24.x` runtime; no external servers, databases, or external AI APIs).
- **Module:** `jira:projectPage` rendered with **Custom UI** (React + TypeScript + Vite).
- **Jira Data:** Read live on load and on manual **Refresh** via `api.asUser().requestJira(...)` (`/rest/api/3/mypermissions`, `/rest/api/3/search/jql`, `/rest/api/3/issue/{key}`).
- **Storage:** Forge Hosted Key-Value Store (`@forge/kvs`, scope `storage:app`), scoped per installation and Jira project, with optimistic concurrency versioning (`version`).
- **Minimal Scopes:** `storage:app` and `read:jira-work` (read-only Jira access).

## Local Development & Verification

Requires Node.js 22.x or 24.x and `@forge/cli`.

```bash
# Install dependencies
npm install
npm --prefix static/accesspath-ui install

# Run TypeScript checks, unit & automated contrast tests, and build Custom UI
npm run build

# Run unit and automated CSS contrast tests only
npm test

# Lint Forge manifest and scopes
forge lint

# Deploy to development or production
forge deploy -e development
forge deploy -e production
```

## Documentation

- [Privacy Policy](PRIVACY.md)
- [Permissions, Security & Known Limitations](docs/PERMISSIONS_AND_LIMITATIONS.md)

## Copyright

Copyright © 2026 SASAM. All rights reserved.

No license is granted to copy, modify, redistribute, or reuse this source code without prior written permission from the author. Third-party dependencies remain subject to their respective licenses.
