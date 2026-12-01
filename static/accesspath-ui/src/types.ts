export type TestingMethodId = 'keyboard' | 'screen_reader' | 'zoom_reflow';

export interface TestingMethod {
  id: TestingMethodId;
  label: string;
  shortLabel: string;
  description: string;
}

export type ManualOutcome = 'NOT_TESTED' | 'PASSED' | 'FAILED';

export type CellDisplayState =
  | 'ISSUE_OPEN'
  | 'ACCESS_UNAVAILABLE'
  | 'RETEST_NEEDED'
  | 'FAILED'
  | 'PASSED'
  | 'NOT_TESTED';

export interface EvidenceLink {
  label: string;
  url: string;
}

export interface StoredCellRecord {
  manualOutcome: ManualOutcome;
  testedAt: string | null;
  testScope: string;
  notes: string;
  evidenceLinks: EvidenceLink[];
  linkedIssueKeys: string[];
  updatedAt: string;
}

export interface JourneyStep {
  id: string;
  title: string;
}

export interface JourneyRecord {
  id: string;
  projectId: string;
  projectKey: string;
  name: string;
  description: string;
  steps: JourneyStep[];
  methods: TestingMethod[];
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface JourneyIndexItem {
  id: string;
  name: string;
  description: string;
  stepCount: number;
  updatedAt: string;
}

export interface AccessibleJiraIssue {
  key: string;
  accessible: true;
  summary: string;
  statusName: string;
  statusCategoryKey: 'new' | 'indeterminate' | 'done' | 'undefined';
  statusCategoryName: string;
  updated: string | null;
  resolutionDate: string | null;
  browsePath: string;
}

export interface UnavailableJiraIssue {
  key: string;
  accessible: false;
  reason: 'ACCESS_UNAVAILABLE';
  message: string;
}

export type LiveJiraIssue = AccessibleJiraIssue | UnavailableJiraIssue;

export interface EvaluatedCell {
  cellKey: string;
  stepId: string;
  methodId: TestingMethodId;
  displayState: CellDisplayState;
  reasons: string[];
  openIssueKeys: string[];
  unavailableIssueKeys: string[];
  doneIssueKeys: string[];
  record: StoredCellRecord;
}

export interface JourneySummaryCounts {
  total: number;
  PASSED: number;
  ISSUE_OPEN: number;
  RETEST_NEEDED: number;
  FAILED: number;
  NOT_TESTED: number;
  ACCESS_UNAVAILABLE: number;
}

export interface ProjectContextInfo {
  projectId: string;
  projectKey: string;
}

export interface ProjectPermissions {
  canBrowse: boolean;
  canEdit: boolean;
  verified: boolean;
}

export interface JourneyViewData {
  journey: JourneyRecord;
  cellsVersion: number;
  evaluatedCells: Record<string, EvaluatedCell>;
  liveIssues: Record<string, LiveJiraIssue>;
  summary: JourneySummaryCounts;
  lastRefreshedAt: string;
}

export const STATUS_META: Record<
  CellDisplayState,
  { label: string; icon: string; badgeClass: string; cellClass: string }
> = {
  PASSED: {
    label: 'Passed',
    icon: '✓',
    badgeClass: 'badge badge-passed',
    cellClass: 'cell-btn cell-passed'
  },
  ISSUE_OPEN: {
    label: 'Issue open',
    icon: '!',
    badgeClass: 'badge badge-open',
    cellClass: 'cell-btn cell-open'
  },
  RETEST_NEEDED: {
    label: 'Retest needed',
    icon: '↻',
    badgeClass: 'badge badge-retest',
    cellClass: 'cell-btn cell-retest'
  },
  FAILED: {
    label: 'Failed',
    icon: '✕',
    badgeClass: 'badge badge-failed',
    cellClass: 'cell-btn cell-failed'
  },
  NOT_TESTED: {
    label: 'Not tested',
    icon: '○',
    badgeClass: 'badge badge-not-tested',
    cellClass: 'cell-btn cell-not-tested'
  },
  ACCESS_UNAVAILABLE: {
    label: 'Access unavailable',
    icon: '?',
    badgeClass: 'badge badge-unavailable',
    cellClass: 'cell-btn cell-unavailable'
  }
};

export function formatShortTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Not recorded';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}
