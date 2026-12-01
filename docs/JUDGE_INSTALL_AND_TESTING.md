# Judge Installation & Testing Guide — AccessPath

> **Before submitting on Devpost:** Replace `[PASTE YOUR PRODUCTION INSTALLATION LINK HERE]` below with your real Forge Sharing installation link generated from the Atlassian Developer Console after running `forge deploy -e production`.

## 1. Installation

1. Open the Forge installation link: `[PASTE YOUR PRODUCTION INSTALLATION LINK HERE]`
2. Select a **Jira Cloud** test site where you have site administrator permissions and at least one Jira project (with 1–2 sample issues).
3. Review the requested permissions (`storage:app` and `read:jira-work`) and complete installation.
4. Open any Jira project on that site and click **AccessPath** in the left project sidebar (under **Apps** / project pages).

No external API keys, third-party accounts, or additional configuration are required.

## 2. Step-by-Step Testing Walkthrough (3–5 Minutes)

### Step A — Create Two Journeys & Reorder Steps
1. On the empty state screen, click **Load Checkout Sample** to create a synthetic 4-step journey (`Checkout Flow (Sample)`). All 12 checks honestly start as **`Not tested`**.
2. Click **+ New Journey** to create a second journey (for example, `Support Request Submission` with 2–3 steps), then switch between both journeys using the **Active journey** selector.
3. Click **Edit Journey & Steps**, move a step using the `↑` / `↓` buttons, and click **Save Changes**.

### Step B — Record a Manual Pass with Scope & Evidence
1. Select the cell for **Step 1 × Keyboard only**.
2. In the right-hand details panel, choose **Passed**, enter a test scope (e.g., `Chrome + Keyboard only`), add a short note and optional `https://` evidence link, and click **Save Cell Changes**.
3. Notice the cell updates to **`✓ Passed`** and the summary bar increments.

### Step C — Verify the Core Differentiator (`Issue open` → `Retest needed` → `Passed` → `Reopened`)
1. Select **Step 1 × Screen reader**.
2. Choose **Failed**, click **Browse Project Issues**, link an open Jira issue from your project (e.g., an issue in `To Do` or `In Progress`), and click **Save Cell Changes**.
   - **Expected result:** The cell displays **`! Issue open`** (not `Passed`), listing the open Jira issue and its status category.
3. Click the linked issue key (`KEY-1 ↗`) to open it in Jira and transition it to a **Done** status (any status in Jira's `Done` status category).
4. Return to AccessPath and click **↻ Refresh Jira Status**.
   - **Expected result:** The cell changes to **`↻ Retest needed`** — **never** automatically to `Passed` — with an explicit explanation and a **Confirm Human Retest — Passed** button.
5. Click **✓ Confirm Human Retest — Passed**.
   - **Expected result:** The cell updates to **`✓ Passed`** with a new human test timestamp.
6. *(Optional)* Reopen that same Jira issue back to `To Do` / `In Progress`, return to AccessPath, and click **↻ Refresh Jira Status**.
   - **Expected result:** The cell immediately reverts to **`! Issue open`**, overriding the previous `Passed` state.

### Step D — Verify Honest Handling of Missing / Inaccessible Issues
1. Select **Step 2 × Zoom / reflow**, type a nonexistent issue key such as `FAKE-9999` into **Type issue key**, click **+ Link Key**, and click **Save Cell Changes**.
   - **Expected result:** The cell displays **`? Access unavailable`** with a generic message (*"Issue unavailable or you do not have permission to view it"*). Even if you attempt to set manual outcome to `Passed`, AccessPath refuses to display `Passed` while a linked issue cannot be verified.

### Step E — Persistence & Keyboard Accessibility Check
1. Reload the browser page (`F5`) — all journeys, steps, notes, and linked issues persist in Forge Hosted Storage (`@forge/kvs`).
2. Use `Tab`, `Shift+Tab`, Arrow keys inside the matrix, `Enter`/`Space` on buttons, and `Escape` inside the **Create / Edit Journey** dialog to verify keyboard navigation and visible focus indicators.
