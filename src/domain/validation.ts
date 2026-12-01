import type { EvidenceLink } from './types';

export const ISSUE_KEY_PATTERN = /^[A-Z][A-Z0-9_]+-\d+$/;
export const NUMERIC_ID_PATTERN = /^\d+$/;
export const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

export const MAX_JOURNEY_NAME_LENGTH = 120;
export const MAX_JOURNEY_DESC_LENGTH = 500;
export const MAX_STEP_TITLE_LENGTH = 160;
export const MAX_STEPS_PER_JOURNEY = 30;
export const MAX_JOURNEYS_PER_PROJECT = 30;
export const MAX_SCOPE_LENGTH = 200;
export const MAX_NOTES_LENGTH = 2000;
export const MAX_EVIDENCE_LINKS = 10;
export const MAX_LINKED_ISSUES_PER_CELL = 20;

export function normalizeIssueKey(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase();
  if (!ISSUE_KEY_PATTERN.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export function sanitizeEvidenceLinks(rawLinks: unknown): {
  ok: true;
  links: EvidenceLink[];
} | {
  ok: false;
  error: string;
} {
  if (!Array.isArray(rawLinks)) {
    return { ok: true, links: [] };
  }
  if (rawLinks.length > MAX_EVIDENCE_LINKS) {
    return { ok: false, error: `Maximum ${MAX_EVIDENCE_LINKS} evidence links allowed per cell.` };
  }

  const links: EvidenceLink[] = [];
  for (const item of rawLinks) {
    if (!item || typeof item !== 'object') continue;
    const rawUrl = typeof (item as { url?: unknown }).url === 'string'
      ? (item as { url: string }).url.trim()
      : '';
    const rawLabel = typeof (item as { label?: unknown }).label === 'string'
      ? (item as { label: string }).label.trim()
      : '';

    if (!rawUrl) continue;

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return { ok: false, error: `Invalid evidence URL: "${rawUrl}". Use a full https:// URL.` };
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        ok: false,
        error: `Unsafe evidence URL protocol "${parsed.protocol}". Only http:// and https:// URLs are allowed.`
      };
    }

    links.push({
      label: rawLabel.slice(0, 120) || parsed.hostname,
      url: parsed.toString()
    });
  }

  return { ok: true, links };
}

export function sanitizeLinkedIssueKeys(rawKeys: unknown): {
  ok: true;
  keys: string[];
} | {
  ok: false;
  error: string;
} {
  if (!Array.isArray(rawKeys)) {
    return { ok: true, keys: [] };
  }

  const unique: string[] = [];
  const seen = new Set<string>();

  for (const item of rawKeys) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const normalized = normalizeIssueKey(trimmed);
    if (!normalized) {
      return {
        ok: false,
        error: `Invalid Jira issue key "${trimmed}". Expected format like PROJ-12.`
      };
    }
    if (!seen.has(normalized)) {
      seen.add(normalized);
      unique.push(normalized);
    }
  }

  if (unique.length > MAX_LINKED_ISSUES_PER_CELL) {
    return {
      ok: false,
      error: `Maximum ${MAX_LINKED_ISSUES_PER_CELL} linked Jira issues allowed per cell.`
    };
  }

  return { ok: true, keys: unique };
}
