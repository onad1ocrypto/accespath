# AccessPath — YouTube Demo Video Outline (Target: 3:45 – 4:15, Under 5 Minutes)

> **Rule reminder:** Codegeist 2026 requires a **public YouTube video under 5 minutes** in **English**. Aim for ~4 minutes flat so you have a safe buffer under the 5:00 limit.

---

### 0:00 – 0:35 | The Problem & Product Promise
- **Visual:** Start directly inside a Jira Cloud project (`AccessPath` open in the left sidebar showing a populated matrix — no long slide deck!).
- **Narration:**
  - *"Teams track accessibility bugs as individual Jira issues, yet right before a release it's still hard to answer one simple question: can someone using a keyboard, a screen reader, or high zoom actually complete our core user journey?"*
  - *"Even worse, when a bug ticket moves to Done, teams often assume the step is fixed before a human ever retests it."*
  - *"AccessPath is a 100% native Atlassian Forge app for Jira Cloud that maps user journeys against assistive testing methods and enforces an honest human retest workflow."*

### 0:35 – 1:15 | Creating & Organizing Journeys
- **Visual:** Show switching between 2 journeys (`Checkout Flow` and `Support Request Submission`) via **Active journey**, then open **Edit Journey & Steps** and move a step with `↑`/`↓`.
- **Narration:**
  - *"Each Jira project can track multiple journeys with ordered steps. Every step is evaluated across Keyboard only, Screen reader, and Zoom/reflow."*
  - *"Notice our clear product boundary: AccessPath records human-performed testing — it never runs fake WCAG certification claims, and untested items start honestly as Not tested."*

### 1:15 – 2:45 | Live Workflow Demo: Open Bug → Done → Retest Needed → Human Retest → Reopened
- **Visual:**
  1. Click **Step 1 × Keyboard only**, show a `Passed` cell with explicit **Test scope** (e.g., `Chrome + Keyboard only`), notes, and `https://` evidence link.
  2. Click **Step 1 × Screen reader** where a `Failed` result is linked to an open Jira issue (`Issue open` badge + summary count updates).
  3. Click the linked issue key (`KEY ↗`) to open the real Jira issue in a tab, transition its status to **Done**.
  4. Return to AccessPath and click **↻ Refresh Jira Status** → highlight the cell turning **`↻ Retest needed`** (with the yellow banner explaining why).
  5. Click **✓ Confirm Human Retest — Passed** → cell updates to **`✓ Passed`** with a fresh timestamp.
  6. *(Quick 15s highlight)* Show **`? Access unavailable`** on a cell linked to a nonexistent/restricted issue (`FAKE-9999`) to prove it never leaks issue details and never shows `Passed`.
- **Narration:**
  - *"Because AccessPath checks Jira status categories live on behalf of the current user, it works with any Jira workflow names. Moving an issue to Done never auto-passes a test — it flags Retest needed until a person confirms the fix."*

### 2:45 – 3:30 | Accessibility & Security Built Into the App
- **Visual:**
  - Briefly demonstrate **keyboard navigation** (`Tab`, Arrow keys across matrix cells, visible blue focus outlines, `Escape` closing the modal).
  - Resize browser window narrower to show responsive reflow and the **Jump to Cell Details** button.
- **Narration:**
  - *"AccessPath itself is built with semantic table headers, icon-plus-text status badges (never color alone), keyboard focus management, verified WCAG AA contrast ratios, and reduced-motion support."*
  - *"Under the hood, it runs entirely on Forge (`nodejs24.x` + `@forge/kvs`) with only `storage:app` and `read:jira-work` scopes. Every request verifies project permissions server-side as the current user, and Jira issue titles are never stored in KVS."*

### 3:30 – 4:00 | Wrap-Up & Call to Action
- **Visual:** Return to the full matrix overview showing summary counts (`Passed`, `Issue open`, `Retest needed`, `Not tested`, `Access unavailable`).
- **Narration:**
  - *"AccessPath gives software and QA teams connected accessibility context right inside Jira so they can ship user journeys with honest confidence. Thanks for watching — try it via our Forge installation link on Devpost!"*

---

### Recording Tips
- Record at **1080p** (1920×1080) with clean browser zoom (100%–110%) so text is crisp and readable.
- Hide personal bookmarks, notifications, and unrelated browser tabs (and do **not** show your Atlassian API token or Developer Console credentials!).
- Use synthetic demo data only.
- Upload to YouTube as **Public** (not Private!) and double-check total runtime is **< 5:00**.
