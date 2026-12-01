# Codegeist 2026 Submission Checklist — AccessPath

**Submission Deadline:** December 22, 2026, 12:00 PM PST (**Wednesday, December 23, 2026, 03:00 WIB**)  
*(Verify exact deadline and all personal eligibility rules directly at `https://codegeist2026.devpost.com/rules` in your browser.)*

---

## 1. Rules & Eligibility (Manual Verification by Developer)
- [ ] Read `https://codegeist2026.devpost.com/rules` directly in your browser.
- [ ] Confirm personal eligibility (age of majority, country of residence, non-affiliated with Atlassian/Sponsor).
- [ ] Confirm AI coding assistance policy (if unclear in Official Rules, send the short inquiry email to the hackathon manager and disclose AI assistance if required).
- [ ] Confirm track selection: **Apps for Software Teams**.

## 2. Technical Readiness & Real Testing
- [x] Runs 100% on Atlassian Forge (`nodejs24.x`, `jira:projectPage`, `@forge/kvs`, `asUser()` Jira REST API v3).
- [x] Minimal scopes only (`storage:app`, `read:jira-work`).
- [x] Unit tests for status precedence engine & validation (`npm test`) passing.
- [x] Automated CSS WCAG 2.1 AA contrast & reduced-motion checks passing.
- [x] `forge lint` passing with 0 issues.
- [x] Re-deploy updated Phase 3 code to `development` and manually verify:
  - [x] Keyboard navigation (`Tab`, `Shift+Tab`, matrix Arrow keys, modal focus trap & `Escape`).
  - [x] Narrow-screen / high-zoom reflow (resize browser to ~600px and test `Jump to Cell Details`).
  - [ ] *(Optional if available)* Quick manual screen-reader check (e.g., Windows Narrator or NVDA) — only claim screen-reader testing if you actually perform it.
  - [x] Two journeys, `Not tested`, `Passed`, `Issue open`, `Retest needed`, `Reopened`, `Access unavailable`, and `F5` persistence.

## 3. Production Deployment & Judge Installation Link (CRITICAL)
> **Warning:** Do **NOT** publish or submit this App ID to the Atlassian Marketplace if you rely on its Forge Sharing installation link — Marketplace listing disables standard Forge Sharing installation links on the same App ID.

- [x] Run `npm run build` and `forge lint`.
- [x] Deploy to production: `forge deploy -e production`.
- [ ] Open [Atlassian Developer Console](https://developer.atlassian.com/console/myapps) → select **AccessPath** → **Distribution**.
- [ ] Switch distribution status to **Sharing** (external sharing), fill required contact/privacy fields, and copy the **Installation Link**.
- [ ] **Verify the actual installation link yourself** (install production version on your Jira site and test end-to-end as a judge would).
- [ ] Paste the verified installation link into `docs/JUDGE_INSTALL_AND_TESTING.md` and your Devpost submission form.

## 4. Demo Video & Devpost Assets (English)
- [ ] Record English YouTube demo video (**under 5 minutes**, 1080p, synthetic data only, no credentials visible).
- [ ] Upload video to YouTube and set visibility to **Public** (verify in an incognito browser window).
- [ ] Take 3–5 clean screenshots of the working app in Jira (matrix overview, Retest Needed callout, Edit Journey modal, Access Unavailable handling).
- [ ] Paste final Devpost description (adapted from `docs/DEVPOST_SUBMISSION_DRAFT.md`), installation link, and testing instructions into Devpost.
- [ ] Submit on Devpost **at least 12–24 hours before** December 23, 2026 03:00 WIB to avoid last-minute upload issues.
