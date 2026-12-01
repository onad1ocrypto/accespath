import api, { route } from '@forge/api';
import type {
  AccessibleJiraIssue,
  JiraStatusCategoryKey,
  LiveJiraIssue,
  ProjectPermissions
} from '../domain/types';
import { normalizeIssueKey } from '../domain/validation';

const GENERIC_UNAVAILABLE_MESSAGE =
  'Issue unavailable or you do not have permission to view it.';

function normalizeStatusCategoryKey(raw: string | undefined): JiraStatusCategoryKey {
  if (raw === 'new' || raw === 'indeterminate' || raw === 'done') {
    return raw;
  }
  return 'undefined';
}

interface RawJiraIssue {
  key?: string;
  fields?: {
    summary?: string;
    updated?: string;
    resolutiondate?: string | null;
    status?: {
      name?: string;
      statusCategory?: {
        key?: string;
        name?: string;
      };
    };
  };
}

function mapAccessibleIssue(raw: RawJiraIssue, fallbackKey: string): AccessibleJiraIssue {
  const key = raw.key ?? fallbackKey;
  return {
    key,
    accessible: true,
    summary: raw.fields?.summary ?? '(No summary)',
    statusName: raw.fields?.status?.name ?? 'Unknown',
    statusCategoryKey: normalizeStatusCategoryKey(raw.fields?.status?.statusCategory?.key),
    statusCategoryName: raw.fields?.status?.statusCategory?.name ?? 'Unknown',
    updated: raw.fields?.updated ?? null,
    resolutionDate: raw.fields?.resolutiondate ?? null,
    browsePath: `/browse/${encodeURIComponent(key)}`
  };
}

export async function checkProjectPermissions(projectId: string): Promise<ProjectPermissions> {
  try {
    const response = await api.asUser().requestJira(
      route`/rest/api/3/mypermissions?permissions=BROWSE_PROJECTS,EDIT_ISSUES&projectId=${projectId}`,
      {
        headers: {
          Accept: 'application/json'
        }
      }
    );

    if (!response.ok) {
      return { canBrowse: false, canEdit: false, verified: false };
    }

    const data = (await response.json()) as {
      permissions?: {
        BROWSE_PROJECTS?: { havePermission?: boolean };
        EDIT_ISSUES?: { havePermission?: boolean };
      };
    };

    return {
      canBrowse: data.permissions?.BROWSE_PROJECTS?.havePermission === true,
      canEdit: data.permissions?.EDIT_ISSUES?.havePermission === true,
      verified: true
    };
  } catch {
    return { canBrowse: false, canEdit: false, verified: false };
  }
}

export async function fetchSingleIssueAsUser(issueKey: string): Promise<LiveJiraIssue> {
  const normalized = normalizeIssueKey(issueKey);
  if (!normalized) {
    return {
      key: issueKey,
      accessible: false,
      reason: 'ACCESS_UNAVAILABLE',
      message: GENERIC_UNAVAILABLE_MESSAGE
    };
  }

  try {
    const response = await api.asUser().requestJira(
      route`/rest/api/3/issue/${normalized}?fields=summary,status,updated,resolutiondate`,
      {
        headers: {
          Accept: 'application/json'
        }
      }
    );

    if (response.status === 403 || response.status === 404 || !response.ok) {
      return {
        key: normalized,
        accessible: false,
        reason: 'ACCESS_UNAVAILABLE',
        message: GENERIC_UNAVAILABLE_MESSAGE
      };
    }

    const raw = (await response.json()) as RawJiraIssue;
    return mapAccessibleIssue(raw, normalized);
  } catch {
    return {
      key: normalized,
      accessible: false,
      reason: 'ACCESS_UNAVAILABLE',
      message: GENERIC_UNAVAILABLE_MESSAGE
    };
  }
}

export async function fetchLiveIssuesAsUser(
  issueKeys: string[]
): Promise<Record<string, LiveJiraIssue>> {
  const uniqueKeys = Array.from(new Set(issueKeys));
  const results: Record<string, LiveJiraIssue> = {};
  const batchSize = 6;

  for (let i = 0; i < uniqueKeys.length; i += batchSize) {
    const batch = uniqueKeys.slice(i, i + batchSize);
    const fetched = await Promise.all(batch.map((key) => fetchSingleIssueAsUser(key)));
    for (const issue of fetched) {
      results[issue.key] = issue;
    }
  }

  return results;
}

function escapeJqlString(input: string): string {
  return input.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export async function searchProjectIssuesAsUser(
  projectId: string,
  rawQuery: string
): Promise<{
  ok: boolean;
  issues: AccessibleJiraIssue[];
  error?: string;
}> {
  const query = rawQuery.trim();
  const maybeKey = normalizeIssueKey(query);

  // If user typed an exact Jira issue key, try direct lookup first (supports cross-project keys too)
  if (maybeKey) {
    const direct = await fetchSingleIssueAsUser(maybeKey);
    if (direct.accessible) {
      return { ok: true, issues: [direct] };
    }
  }

  const jql = query
    ? `project = "${projectId}" AND summary ~ "${escapeJqlString(query.slice(0, 80))}" ORDER BY updated DESC`
    : `project = "${projectId}" ORDER BY updated DESC`;

  try {
    const response = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        jql,
        maxResults: 12,
        fields: ['summary', 'status', 'updated', 'resolutiondate']
      })
    });

    if (response.status === 403) {
      return {
        ok: false,
        issues: [],
        error: 'You do not have permission to search issues in this project.'
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        issues: [],
        error: `Jira search returned status ${response.status}.`
      };
    }

    const data = (await response.json()) as { issues?: RawJiraIssue[] };
    const issues = (data.issues ?? [])
      .filter((item) => Boolean(item.key))
      .map((item) => mapAccessibleIssue(item, item.key ?? 'UNKNOWN'));

    return { ok: true, issues };
  } catch {
    return {
      ok: false,
      issues: [],
      error: 'Unable to search Jira issues right now.'
    };
  }
}
