# AccessPath — Devpost Submission Draft (Codegeist 2026)

> **Track:** Apps for Software Teams  
> **Tagline (short):** Track human-performed accessibility testing across user journeys in Jira — where a Done bug triggers a human retest, never an automatic pass.

---

## Inspiration

Most software teams track accessibility issues as individual Jira bugs. That helps fix isolated tickets, but it leaves a dangerous blind spot right before a release: **nobody can easily tell whether an important user journey actually works across the different ways people use a product.**

In a four-step checkout flow, a person using a screen reader can be completely blocked at Step 2 even if Steps 1, 3, and 4 work — and even worse, when a developer moves a bug ticket to **Done**, teams often assume the flow is accessible again before anyone has actually retested it with assistive technology.

We built **AccessPath** to bring connected user-journey context directly into Jira Cloud so product and QA teams can ship with honest confidence.

## What It Does

AccessPath adds an **AccessPath** project page directly to any Jira Cloud project:

- **User journeys with ordered steps:** Create multiple journeys per Jira project (or start from a synthetic sample template), and add, edit, reorder, or remove steps as product flows evolve.
- **Journey × Assistive Method matrix:** View every step across three core manual testing methods — **Keyboard only**, **Screen reader**, and **Zoom / reflow** — alongside clickable summary counts.
- **Explicit human test records:** Record `Passed`, `Failed`, or `Not tested` along with the **exact test scope** (e.g., browser, OS, zoom level, screen reader used), observation notes, and `https://` evidence links.
- **Live Jira issue context (`asUser`):** Search and link existing Jira issues directly to any `(step, method)` cell and inspect their live status using Jira's status categories (`To Do`, `In Progress`, `Done`) — supporting any custom workflow naming.
- **Strict, honest retest workflow:**
  - An untested cell is never shown as `Passed` even if linked issues are `Done`.
  - Any open linked issue (including a **reopened** issue) immediately overrides `Passed` with **`Issue open`**.
  - When a linked issue moves to `Done`, AccessPath flags **`Retest needed`** with a clear explanation and requires an explicit human retest before marking **`Passed`**.
  - When a linked issue cannot be accessed (`403`) or no longer exists (`404`), AccessPath shows **`Access unavailable`** with a generic message — never leaking private issue titles and never displaying `Passed`.

## How We Built It

- **100% Atlassian Forge (`nodejs24.x`):** Serverless backend resolvers (`@forge/resolver`), Forge Hosted Key-Value Store (`@forge/kvs`), and `jira:projectPage` module — no external servers, third-party databases, or external AI APIs.
- **Custom UI (React + TypeScript + Vite):** Chosen over UI Kit so we could implement a semantic HTML `<table>` matrix (`<caption>`, `<th scope="col/row">`), arrow-key cell navigation, WAI-ARIA modal focus trapping, `aria-live` status announcements, `prefers-reduced-motion` support, responsive narrow-screen reflow, and programmatically verified WCAG 2.1 AA text contrast (>= 4.5:1).
- **Security-first Jira integration:** Minimal scopes (`storage:app`, `read:jira-work`). Every resolver checks project permissions (`BROWSE_PROJECTS`, `EDIT_ISSUES`) server-side via `/rest/api/3/mypermissions`, fetches issue details exclusively as the active user (`api.asUser().requestJira`), never stores Jira issue titles/descriptions in KVS, and uses optimistic concurrency versioning to guard against concurrent overwrites.
- **Deterministic state engine & automated tests:** Pure TypeScript status precedence engine (`src/domain/statusEngine.ts`) verified by automated unit tests (`node --test`) covering multi-issue precedence, reopen lifecycles, URL sanitization, and CSS color contrast checks.

## Challenges We Ran Into

- **Honest status without fragile assumptions:** Different Jira sites use different workflow status names (`Resolved`, `Closed`, `Released`, `Done`). Using Jira's `statusCategory.key` alongside baseline timestamps lets AccessPath work across workflows while honestly signaling when a post-test update requires human verification.
- **Avoiding private data leakage in shared project storage:** Because Forge KVS is scoped per app installation, storing Jira issue summaries in KVS could leak restricted issue details to unauthorized viewers. Keeping only issue keys and minimal status-category baselines in KVS — while loading all issue titles live via `asUser()` — preserves privacy and handles `403`/`404` gracefully.
- **Designing an accessible matrix inside a Custom UI iframe:** Ensuring every status uses both an icon and text label, providing keyboard focus trapping in dialogs, adding arrow-key matrix navigation, and adding a quick jump control to the details panel on narrow viewports required careful semantic markup.

## Accomplishments That We're Proud Of

- A focused, zero-external-backend Forge app that solves a real gap between isolated Jira bug tracking, generic test-management suites, and heavyweight VPAT compliance tools.
- Strict adherence to accessibility honesty: no fake automated "WCAG compliant" badges, no silent `Done -> Passed` shortcuts, and clear separation between automated contrast/unit tests and manual assistive-tech testing.

## What We Learned

- Designing for accessibility and least-privilege security from day one simplifies architecture instead of complicating it.
- Modern Forge (`nodejs24.x`, `@forge/kvs`, `/rest/api/3/search/jql`, `asUser()` permission checks) makes it straightforward to build self-contained, privacy-respecting Jira apps.

## What's Next for AccessPath

- Custom testing methods per team (e.g., *High contrast / forced colors*, *Voice control*, *Mobile touch targets*).
- Optional event-driven Jira issue triggers for near-real-time retest indicators once validated for scale.
- CSV/Markdown release-readiness snapshot export for QA sign-off reviews (clearly scoped to human-recorded checks and limitations).

## Built With

- Atlassian Forge (`@forge/api`, `@forge/kvs`, `@forge/resolver`, `@forge/bridge`)
- Jira Cloud Platform REST API v3
- React, TypeScript, Vite

---

> **AI Assistance Disclosure Note (check official Devpost form before submitting):**  
> *Development of AccessPath used AI coding assistance (Antigravity / Gemini) for architecture planning, code authoring, and test drafting, with all deployment, Jira Cloud site testing, and final product decisions verified directly by the developer.*
