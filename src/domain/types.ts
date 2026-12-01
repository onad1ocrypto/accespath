export type TestingMethodId = 'keyboard' | 'screen_reader' | 'zoom_reflow';

export interface TestingMethod {
  id: TestingMethodId;
  label: string;
  shortLabel: string;
  description: string;
}

export const DEFAULT_TESTING_METHODS: TestingMethod[] = [
  {
    id: 'keyboard',
    label: 'Keyboard only',
    shortLabel: 'Keyboard',
    description:
      'Complete the step using only keyboard navigation (Tab, Shift+Tab, Enter, Space, Arrow keys, Escape) with visible focus and no traps.'
  },
  {
    id: 'screen_reader',
    label: 'Screen reader',
    shortLabel: 'Screen reader',
    description:
      'Verify headings, labels, roles, status announcements, error messages, and reading order with a screen reader (e.g., NVDA, VoiceOver, JAWS).'
  },
  {
    id: 'zoom_reflow',
    label: 'Zoom / reflow',
    shortLabel: 'Zoom / reflow',
    description:
      'Verify content reflows cleanly at high zoom (200%–400%) and narrow screens without overlapping controls or hidden actions.'
  }
];

export type ManualOutcome = 'NOT_TESTED' | 'PASSED' | 'FAILED';

export type CellDisplayState =
  | 'ISSUE_OPEN'
  | 'ACCESS_UNAVAILABLE'
  | 'RETEST_NEEDED'
  | 'FAILED'
  | 'PASSED'
  | 'NOT_TESTED';

export type JiraStatusCategoryKey = 'new' | 'indeterminate' | 'done' | 'undefined';

export interface EvidenceLink {
  label: string;
  url: string;
}

/**
 * Minimal baseline metadata stored per linked issue when a human records a test
 * or updates links. Intentionally excludes issue summaries, descriptions, and
 * custom workflow names to avoid leaking private Jira issue details in storage.
 */
export interface IssueBaselineSnapshot {
  statusCategoryKey: JiraStatusCategoryKey;
  updated: string | null;
  resolutionDate: string | null;
  linkedAt: string;
  observedAt: string;
}

export interface StoredCellRecord {
  manualOutcome: ManualOutcome;
  testedAt: string | null;
  testScope: string;
  notes: string;
  evidenceLinks: EvidenceLink[];
  linkedIssueKeys: string[];
  issueBaselines: Record<string, IssueBaselineSnapshot>;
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

export interface JourneyCellsDoc {
  version: number;
  updatedAt: string;
  cells: Record<string, StoredCellRecord>;
}

export interface AccessibleJiraIssue {
  key: string;
  accessible: true;
  summary: string;
  statusName: string;
  statusCategoryKey: JiraStatusCategoryKey;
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
