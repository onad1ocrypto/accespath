# AccessPath for Jira Cloud

**AccessPath** is a native Atlassian Forge app for Jira Cloud that helps product and QA teams track **human-performed accessibility testing across real user journeys** — connecting steps, assistive testing methods, and linked Jira issues with an explicit **human retest workflow**.

## Why AccessPath?

Teams often track accessibility bugs as isolated Jira issues, which makes it hard to answer a critical release question:
*Can someone using a keyboard, screen reader, or high browser zoom actually complete our checkout or sign-up journey end-to-end?*

AccessPath organizes manual accessibility verification into a clear **Journey Step × Assistive Method** matrix (`Keyboard only`, `Screen reader`, `Zoom / reflow`) right inside each Jira project.

## Core Product Boundaries

- **Human-performed testing only:** AccessPath does **not** run automated accessibility scans and does **not** claim WCAG compliance or certification.
- **Explicit truth:** `Passed` means a person explicitly recorded a pass for the stated test scope and assistive setup.
- **Done ≠ Passed:** A linked Jira issue moving to a `Done` status category **never** automatically marks a test as `Passed` — instead, it flags **`Retest needed`** until a person verifies the fix.
- **Honest unknowns:** If a linked issue cannot be accessed (`403`/`404`) or is reopened, AccessPath never shows the cell as `Passed`.

## Architecture

- **Platform:** 100% Atlassian Forge (`nodejs24.x` runtime, no external servers, databases, or external AI APIs).
- **Module:** `jira:projectPage` rendered with **Custom UI** (React + TypeScript + Vite).
- **Jira Data:** Read live on load and on manual **Refresh** via `api.asUser().requestJira(...)` using Jira status categories (`new`, `indeterminate`, `done`) rather than hardcoded status names.
- **Storage:** Forge Hosted Key-Value Store (`@forge/kvs`, scope `storage:app`), scoped per installation and Jira project, with optimistic concurrency versioning (`version`).
- **Minimal Scopes:** `storage:app` and `read:jira-work` (read-only Jira access).

## Local Development & Verification

Requires Node.js 22.x or 24.x and `@forge/cli`.

```bash
# Install dependencies
npm install
npm --prefix static/accesspath-ui install

# Run TypeScript checks, unit & contrast tests, and build Custom UI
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

- [Permissions, Security & Known Limitations](docs/PERMISSIONS_AND_LIMITATIONS.md)
- [Judge Installation & Testing Guide](docs/JUDGE_INSTALL_AND_TESTING.md)
- [Devpost Submission Draft](docs/DEVPOST_SUBMISSION_DRAFT.md)
- [Video Demo Outline (< 5 min)](docs/VIDEO_DEMO_OUTLINE.md)
- [Codegeist 2026 Submission Checklist](docs/SUBMISSION_CHECKLIST.md)
