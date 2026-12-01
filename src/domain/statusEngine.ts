import type {
  AccessibleJiraIssue,
  CellDisplayState,
  EvaluatedCell,
  JourneyRecord,
  JourneySummaryCounts,
  LiveJiraIssue,
  StoredCellRecord,
  TestingMethodId
} from './types';

export function makeCellKey(stepId: string, methodId: TestingMethodId): string {
  return `${stepId}:${methodId}`;
}

export function createEmptyCellRecord(): StoredCellRecord {
  return {
    manualOutcome: 'NOT_TESTED',
    testedAt: null,
    testScope: '',
    notes: '',
    evidenceLinks: [],
    linkedIssueKeys: [],
    issueBaselines: {},
    updatedAt: ''
  };
}

function parseTimestamp(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

function getRetestReasonsForPassedCell(
  record: StoredCellRecord,
  doneIssues: AccessibleJiraIssue[]
): string[] {
  const reasons: string[] = [];
  const testedAtMs = parseTimestamp(record.testedAt);

  if (doneIssues.length > 0 && testedAtMs === null) {
    reasons.push(
      'Last Passed timestamp is missing while linked Done issue(s) exist. Human retest is required.'
    );
    return reasons;
  }

  for (const issue of doneIssues) {
    const baseline = record.issueBaselines[issue.key];
    if (!baseline) {
      reasons.push(
        `Linked issue ${issue.key} (${issue.statusName}) has no recorded baseline at the time of the last test. Human retest is required.`
      );
      continue;
    }

    if (baseline.statusCategoryKey !== 'done') {
      reasons.push(
        `Linked issue ${issue.key} moved into Done (${issue.statusName}) after the last recorded baseline. Human retest is required.`
      );
      continue;
    }

    const resMs = parseTimestamp(issue.resolutionDate);
    if (resMs !== null && testedAtMs !== null && resMs > testedAtMs) {
      reasons.push(
        `Linked issue ${issue.key} was resolved after the last human test. Human retest is required.`
      );
      continue;
    }

    const updatedMs = parseTimestamp(issue.updated);
    if (updatedMs !== null && testedAtMs !== null && updatedMs > testedAtMs) {
      reasons.push(
        `Linked issue ${issue.key} was updated after the last human test. Human verification is required before keeping Passed.`
      );
      continue;
    }

    if (baseline.updated && issue.updated && baseline.updated !== issue.updated) {
      reasons.push(
        `Linked issue ${issue.key} changed since the last recorded test snapshot. Human retest is required.`
      );
    }
  }

  return reasons;
}

/**
 * Pure deterministic cell status evaluator.
 *
 * Precedence (highest to lowest):
 * 1. ISSUE_OPEN         — at least one accessible linked Jira issue is not in the 'done' status category.
 * 2. ACCESS_UNAVAILABLE — at least one linked Jira issue cannot be retrieved/accessed (cannot claim Passed).
 * 3. RETEST_NEEDED      — all linked issues are 'done', and either last human test was FAILED or a post-test/unverified change occurred.
 * 4. FAILED             — human explicitly recorded FAILED (and no linked Done issue triggers retest).
 * 5. PASSED             — human explicitly recorded PASSED and no known open/unavailable/post-test issue invalidates it.
 * 6. NOT_TESTED         — no human test recorded yet.
 */
export function evaluateCellState(
  stepId: string,
  methodId: TestingMethodId,
  storedRecord: StoredCellRecord | undefined,
  liveIssues: Record<string, LiveJiraIssue>
): EvaluatedCell {
  const record = storedRecord ?? createEmptyCellRecord();
  const cellKey = makeCellKey(stepId, methodId);

  const openIssues: AccessibleJiraIssue[] = [];
  const doneIssues: AccessibleJiraIssue[] = [];
  const unavailableIssueKeys: string[] = [];

  for (const key of record.linkedIssueKeys) {
    const issue = liveIssues[key];
    if (!issue || !issue.accessible) {
      unavailableIssueKeys.push(key);
    } else if (issue.statusCategoryKey === 'done') {
      doneIssues.push(issue);
    } else {
      openIssues.push(issue);
    }
  }

  const openIssueKeys = openIssues.map((i) => i.key);
  const doneIssueKeys = doneIssues.map((i) => i.key);

  // 1. ISSUE_OPEN — never show Passed when a linked issue is open (including reopened issues)
  if (openIssues.length > 0) {
    const reasons = openIssues.map(
      (i) => `Linked issue ${i.key} is currently open (${i.statusName}).`
    );
    if (record.manualOutcome === 'PASSED') {
      reasons.push(
        'A previous Passed result is superseded while linked Jira issue(s) remain open.'
      );
    }
    if (unavailableIssueKeys.length > 0) {
      reasons.push(
        `${unavailableIssueKeys.length} additional linked issue(s) could not be verified due to unavailable access.`
      );
    }
    return {
      cellKey,
      stepId,
      methodId,
      displayState: 'ISSUE_OPEN',
      reasons,
      openIssueKeys,
      unavailableIssueKeys,
      doneIssueKeys,
      record
    };
  }

  // 2. ACCESS_UNAVAILABLE — honest unknown state if any linked issue cannot be read
  if (unavailableIssueKeys.length > 0) {
    const reasons = [
      `${unavailableIssueKeys.length} linked Jira issue(s) cannot be accessed or could not be found. Status cannot be verified as Passed.`
    ];
    if (record.manualOutcome === 'PASSED') {
      reasons.push(
        'A previous human Passed record exists, but linked issue status could not be confirmed for your current Jira permissions.'
      );
    }
    return {
      cellKey,
      stepId,
      methodId,
      displayState: 'ACCESS_UNAVAILABLE',
      reasons,
      openIssueKeys,
      unavailableIssueKeys,
      doneIssueKeys,
      record
    };
  }

  // 3. RETEST_NEEDED — a linked issue is Done, requiring human verification
  if (doneIssues.length > 0 && record.manualOutcome === 'FAILED') {
    return {
      cellKey,
      stepId,
      methodId,
      displayState: 'RETEST_NEEDED',
      reasons: [
        `Linked issue(s) ${doneIssueKeys.join(', ')} are in a Done status category, while the last human test result was Failed. A human must retest before marking Passed.`
      ],
      openIssueKeys,
      unavailableIssueKeys,
      doneIssueKeys,
      record
    };
  }

  if (doneIssues.length > 0 && record.manualOutcome === 'PASSED') {
    const retestReasons = getRetestReasonsForPassedCell(record, doneIssues);
    if (retestReasons.length > 0) {
      return {
        cellKey,
        stepId,
        methodId,
        displayState: 'RETEST_NEEDED',
        reasons: retestReasons,
        openIssueKeys,
        unavailableIssueKeys,
        doneIssueKeys,
        record
      };
    }
  }

  // 4. FAILED
  if (record.manualOutcome === 'FAILED') {
    return {
      cellKey,
      stepId,
      methodId,
      displayState: 'FAILED',
      reasons: ['A human explicitly recorded this test as Failed.'],
      openIssueKeys,
      unavailableIssueKeys,
      doneIssueKeys,
      record
    };
  }

  // 5. PASSED
  if (record.manualOutcome === 'PASSED') {
    const scopeNote = record.testScope.trim()
      ? `Scope: ${record.testScope.trim()}.`
      : 'No specific test scope note was recorded.';
    return {
      cellKey,
      stepId,
      methodId,
      displayState: 'PASSED',
      reasons: [
        `A human explicitly recorded Passed. ${scopeNote}`
      ],
      openIssueKeys,
      unavailableIssueKeys,
      doneIssueKeys,
      record
    };
  }

  // 6. NOT_TESTED
  const reasons =
    doneIssues.length > 0
      ? [
          `No human test has been recorded yet. Linked issue(s) ${doneIssueKeys.join(', ')} are Done, but a Done issue never automatically counts as a Passed test.`
        ]
      : ['No human accessibility test has been recorded for this step and method yet.'];

  return {
    cellKey,
    stepId,
    methodId,
    displayState: 'NOT_TESTED',
    reasons,
    openIssueKeys,
    unavailableIssueKeys,
    doneIssueKeys,
    record
  };
}

export function evaluateJourneyMatrix(
  journey: JourneyRecord,
  cellsMap: Record<string, StoredCellRecord>,
  liveIssues: Record<string, LiveJiraIssue>
): {
  evaluatedCells: Record<string, EvaluatedCell>;
  summary: JourneySummaryCounts;
} {
  const evaluatedCells: Record<string, EvaluatedCell> = {};
  const summary: JourneySummaryCounts = {
    total: 0,
    PASSED: 0,
    ISSUE_OPEN: 0,
    RETEST_NEEDED: 0,
    FAILED: 0,
    NOT_TESTED: 0,
    ACCESS_UNAVAILABLE: 0
  };

  for (const step of journey.steps) {
    for (const method of journey.methods) {
      const key = makeCellKey(step.id, method.id);
      const evaluated = evaluateCellState(step.id, method.id, cellsMap[key], liveIssues);
      evaluatedCells[key] = evaluated;
      summary.total += 1;
      summary[evaluated.displayState as CellDisplayState] += 1;
    }
  }

  return { evaluatedCells, summary };
}
