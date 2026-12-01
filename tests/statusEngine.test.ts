import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyCellRecord,
  evaluateCellState,
  evaluateJourneyMatrix,
  makeCellKey
} from '../src/domain/statusEngine.ts';
import {
  normalizeIssueKey,
  sanitizeEvidenceLinks,
  sanitizeLinkedIssueKeys
} from '../src/domain/validation.ts';
import {
  DEFAULT_TESTING_METHODS,
  type JourneyRecord,
  type LiveJiraIssue,
  type StoredCellRecord
} from '../src/domain/types.ts';

function makeOpenIssue(key: string, statusName = 'In Progress', category: 'new' | 'indeterminate' = 'indeterminate'): LiveJiraIssue {
  return {
    key,
    accessible: true,
    summary: `Sample open issue ${key}`,
    statusName,
    statusCategoryKey: category,
    statusCategoryName: category === 'new' ? 'To Do' : 'In Progress',
    updated: '2026-12-01T10:00:00.000Z',
    resolutionDate: null,
    browsePath: `/browse/${key}`
  };
}

function makeDoneIssue(
  key: string,
  overrides: Partial<{ statusName: string; updated: string; resolutionDate: string | null }> = {}
): LiveJiraIssue {
  return {
    key,
    accessible: true,
    summary: `Sample fixed issue ${key}`,
    statusName: overrides.statusName ?? 'Resolved',
    statusCategoryKey: 'done',
    statusCategoryName: 'Done',
    updated: overrides.updated ?? '2026-12-01T12:00:00.000Z',
    resolutionDate: overrides.resolutionDate ?? '2026-12-01T12:00:00.000Z',
    browsePath: `/browse/${key}`
  };
}

function makeUnavailableIssue(key: string): LiveJiraIssue {
  return {
    key,
    accessible: false,
    reason: 'ACCESS_UNAVAILABLE',
    message: 'Issue unavailable or you do not have permission to view it.'
  };
}

describe('evaluateCellState — core status & precedence rules', () => {
  it('returns NOT_TESTED when no record exists', () => {
    const res = evaluateCellState('step-1', 'keyboard', undefined, {});
    assert.equal(res.displayState, 'NOT_TESTED');
    assert.equal(res.openIssueKeys.length, 0);
  });

  it('never marks an untested cell as PASSED even when a linked Jira issue is Done', () => {
    const record: StoredCellRecord = {
      ...createEmptyCellRecord(),
      manualOutcome: 'NOT_TESTED',
      linkedIssueKeys: ['CLSD-5']
    };
    const res = evaluateCellState('step-1', 'screen_reader', record, {
      'CLSD-5': makeDoneIssue('CLSD-5', { statusName: 'Closed' })
    });
    assert.equal(res.displayState, 'NOT_TESTED');
    assert.match(res.reasons[0], /never automatically counts as a Passed/i);
  });

  it('returns PASSED when a human explicitly recorded Passed and no issues are open or changed', () => {
    const record: StoredCellRecord = {
      ...createEmptyCellRecord(),
      manualOutcome: 'PASSED',
      testedAt: '2026-12-01T15:00:00.000Z',
      testScope: 'NVDA + Chrome on Windows',
      linkedIssueKeys: ['CLSD-5'],
      issueBaselines: {
        'CLSD-5': {
          statusCategoryKey: 'done',
          updated: '2026-12-01T12:00:00.000Z',
          resolutionDate: '2026-12-01T12:00:00.000Z',
          linkedAt: '2026-12-01T15:00:00.000Z',
          observedAt: '2026-12-01T15:00:00.000Z'
        }
      }
    };
    const res = evaluateCellState('step-1', 'screen_reader', record, {
      'CLSD-5': makeDoneIssue('CLSD-5', {
        statusName: 'Deployed',
        updated: '2026-12-01T12:00:00.000Z',
        resolutionDate: '2026-12-01T12:00:00.000Z'
      })
    });
    assert.equal(res.displayState, 'PASSED');
    assert.match(res.reasons[0], /NVDA \+ Chrome on Windows/);
  });

  it('returns ISSUE_OPEN when a linked issue is open, overriding a prior PASSED result (reopened issue)', () => {
    const record: StoredCellRecord = {
      ...createEmptyCellRecord(),
      manualOutcome: 'PASSED',
      testedAt: '2026-12-01T15:00:00.000Z',
      linkedIssueKeys: ['CLSD-5']
    };
    const res = evaluateCellState('step-1', 'keyboard', record, {
      'CLSD-5': makeOpenIssue('CLSD-5', 'Reopened', 'new')
    });
    assert.equal(res.displayState, 'ISSUE_OPEN');
    assert.deepEqual(res.openIssueKeys, ['CLSD-5']);
    assert.ok(res.reasons.some((r) => /superseded/i.test(r)));
  });

  it('returns RETEST_NEEDED when a FAILED cell has its linked issue moved to Done (custom workflow name)', () => {
    const record: StoredCellRecord = {
      ...createEmptyCellRecord(),
      manualOutcome: 'FAILED',
      testedAt: '2026-12-01T09:00:00.000Z',
      linkedIssueKeys: ['CLSD-7']
    };
    const res = evaluateCellState('step-2', 'zoom_reflow', record, {
      'CLSD-7': makeDoneIssue('CLSD-7', { statusName: 'Selesai / Released' })
    });
    assert.equal(res.displayState, 'RETEST_NEEDED');
    assert.deepEqual(res.doneIssueKeys, ['CLSD-7']);
    assert.match(res.reasons[0], /must retest before marking Passed/i);
  });

  it('returns RETEST_NEEDED when a PASSED cell has a linked Done issue resolved/updated after testedAt', () => {
    const record: StoredCellRecord = {
      ...createEmptyCellRecord(),
      manualOutcome: 'PASSED',
      testedAt: '2026-12-01T10:00:00.000Z',
      linkedIssueKeys: ['CLSD-8'],
      issueBaselines: {
        'CLSD-8': {
          statusCategoryKey: 'done',
          updated: '2026-12-01T09:00:00.000Z',
          resolutionDate: '2026-12-01T09:00:00.000Z',
          linkedAt: '2026-12-01T10:00:00.000Z',
          observedAt: '2026-12-01T10:00:00.000Z'
        }
      }
    };
    const res = evaluateCellState('step-2', 'keyboard', record, {
      'CLSD-8': makeDoneIssue('CLSD-8', {
        updated: '2026-12-01T18:00:00.000Z',
        resolutionDate: '2026-12-01T18:00:00.000Z'
      })
    });
    assert.equal(res.displayState, 'RETEST_NEEDED');
    assert.match(res.reasons[0], /resolved after the last human test/i);
  });

  it('returns ACCESS_UNAVAILABLE when a linked issue is inaccessible/deleted and never shows PASSED', () => {
    const record: StoredCellRecord = {
      ...createEmptyCellRecord(),
      manualOutcome: 'PASSED',
      testedAt: '2026-12-01T10:00:00.000Z',
      linkedIssueKeys: ['SECRET-99']
    };
    const res = evaluateCellState('step-1', 'keyboard', record, {
      'SECRET-99': makeUnavailableIssue('SECRET-99')
    });
    assert.equal(res.displayState, 'ACCESS_UNAVAILABLE');
    assert.deepEqual(res.unavailableIssueKeys, ['SECRET-99']);
  });

  it('enforces multi-issue precedence: ISSUE_OPEN wins over ACCESS_UNAVAILABLE and Done issues', () => {
    const record: StoredCellRecord = {
      ...createEmptyCellRecord(),
      manualOutcome: 'PASSED',
      testedAt: '2026-12-01T10:00:00.000Z',
      linkedIssueKeys: ['CLSD-1', 'CLSD-2', 'MISSING-9']
    };
    const res = evaluateCellState('step-1', 'keyboard', record, {
      'CLSD-1': makeDoneIssue('CLSD-1', { updated: '2026-12-01T09:00:00.000Z' }),
      'CLSD-2': makeOpenIssue('CLSD-2', 'To Do', 'new'),
      'MISSING-9': makeUnavailableIssue('MISSING-9')
    });
    assert.equal(res.displayState, 'ISSUE_OPEN');
    assert.deepEqual(res.openIssueKeys, ['CLSD-2']);
    assert.deepEqual(res.unavailableIssueKeys, ['MISSING-9']);
  });

  it('computes accurate summary counts across a full journey matrix', () => {
    const journey: JourneyRecord = {
      id: 'j-1',
      projectId: '10019',
      projectKey: 'CLSD',
      name: 'Checkout',
      description: 'Sample',
      steps: [
        { id: 's1', title: 'Choose product' },
        { id: 's2', title: 'Confirm order' }
      ],
      methods: DEFAULT_TESTING_METHODS,
      version: 1,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z'
    };

    const cells: Record<string, StoredCellRecord> = {
      [makeCellKey('s1', 'keyboard')]: {
        ...createEmptyCellRecord(),
        manualOutcome: 'PASSED',
        testedAt: '2026-12-01T10:00:00.000Z'
      },
      [makeCellKey('s1', 'screen_reader')]: {
        ...createEmptyCellRecord(),
        manualOutcome: 'FAILED',
        testedAt: '2026-12-01T10:00:00.000Z',
        linkedIssueKeys: ['CLSD-1']
      },
      [makeCellKey('s2', 'keyboard')]: {
        ...createEmptyCellRecord(),
        manualOutcome: 'FAILED',
        testedAt: '2026-12-01T10:00:00.000Z',
        linkedIssueKeys: ['CLSD-2']
      }
    };

    const { summary } = evaluateJourneyMatrix(journey, cells, {
      'CLSD-1': makeOpenIssue('CLSD-1'),
      'CLSD-2': makeDoneIssue('CLSD-2')
    });

    assert.equal(summary.total, 6);
    assert.equal(summary.PASSED, 1);
    assert.equal(summary.ISSUE_OPEN, 1);
    assert.equal(summary.RETEST_NEEDED, 1);
    assert.equal(summary.NOT_TESTED, 3);
    assert.equal(summary.FAILED, 0);
    assert.equal(summary.ACCESS_UNAVAILABLE, 0);
  });

  it('tracks full lifecycle: Failed -> Done (Retest) -> Human Retest Passed -> Reopened (Issue Open) -> Done again (Retest)', () => {
    // 1. Human fails check and links open issue
    let record: StoredCellRecord = {
      ...createEmptyCellRecord(),
      manualOutcome: 'FAILED',
      testedAt: '2026-12-01T08:00:00.000Z',
      linkedIssueKeys: ['CLSD-5'],
      issueBaselines: {
        'CLSD-5': {
          statusCategoryKey: 'indeterminate',
          updated: '2026-12-01T07:50:00.000Z',
          resolutionDate: null,
          linkedAt: '2026-12-01T08:00:00.000Z',
          observedAt: '2026-12-01T08:00:00.000Z'
        }
      }
    };
    assert.equal(
      evaluateCellState('s1', 'screen_reader', record, { 'CLSD-5': makeOpenIssue('CLSD-5') }).displayState,
      'ISSUE_OPEN'
    );

    // 2. Developer moves CLSD-5 to Done while app is closed -> RETEST_NEEDED (never auto-Passed!)
    const doneFirst = makeDoneIssue('CLSD-5', {
      statusName: 'Resolved',
      updated: '2026-12-01T10:00:00.000Z',
      resolutionDate: '2026-12-01T10:00:00.000Z'
    });
    assert.equal(
      evaluateCellState('s1', 'screen_reader', record, { 'CLSD-5': doneFirst }).displayState,
      'RETEST_NEEDED'
    );

    // 3. Human retests and explicitly records Passed -> PASSED
    record = {
      ...record,
      manualOutcome: 'PASSED',
      testedAt: '2026-12-01T11:00:00.000Z',
      issueBaselines: {
        'CLSD-5': {
          statusCategoryKey: 'done',
          updated: '2026-12-01T10:00:00.000Z',
          resolutionDate: '2026-12-01T10:00:00.000Z',
          linkedAt: '2026-12-01T08:00:00.000Z',
          observedAt: '2026-12-01T11:00:00.000Z'
        }
      }
    };
    assert.equal(
      evaluateCellState('s1', 'screen_reader', record, { 'CLSD-5': doneFirst }).displayState,
      'PASSED'
    );

    // 4. CLSD-5 is reopened in Jira -> immediately ISSUE_OPEN
    assert.equal(
      evaluateCellState('s1', 'screen_reader', record, {
        'CLSD-5': makeOpenIssue('CLSD-5', 'Reopened', 'new')
      }).displayState,
      'ISSUE_OPEN'
    );

    // 5. CLSD-5 is fixed a second time after testedAt -> RETEST_NEEDED again
    const doneSecond = makeDoneIssue('CLSD-5', {
      statusName: 'Done',
      updated: '2026-12-01T14:00:00.000Z',
      resolutionDate: '2026-12-01T14:00:00.000Z'
    });
    assert.equal(
      evaluateCellState('s1', 'screen_reader', record, { 'CLSD-5': doneSecond }).displayState,
      'RETEST_NEEDED'
    );
  });

  it('requires retest when a newly linked Done issue has no baseline on an already Passed cell', () => {
    const record: StoredCellRecord = {
      ...createEmptyCellRecord(),
      manualOutcome: 'PASSED',
      testedAt: '2026-12-01T12:00:00.000Z',
      linkedIssueKeys: ['CLSD-99'],
      issueBaselines: {}
    };
    const res = evaluateCellState('s1', 'keyboard', record, {
      'CLSD-99': makeDoneIssue('CLSD-99', { updated: '2026-12-01T09:00:00.000Z' })
    });
    assert.equal(res.displayState, 'RETEST_NEEDED');
    assert.match(res.reasons[0], /no recorded baseline/i);
  });

  it('requires retest when a Passed cell has Done issue but missing testedAt timestamp', () => {
    const record: StoredCellRecord = {
      ...createEmptyCellRecord(),
      manualOutcome: 'PASSED',
      testedAt: null,
      linkedIssueKeys: ['CLSD-10']
    };
    const res = evaluateCellState('s1', 'zoom_reflow', record, {
      'CLSD-10': makeDoneIssue('CLSD-10')
    });
    assert.equal(res.displayState, 'RETEST_NEEDED');
  });

  it('returns FAILED when human recorded Failed and no linked issues exist', () => {
    const record: StoredCellRecord = {
      ...createEmptyCellRecord(),
      manualOutcome: 'FAILED',
      testedAt: '2026-12-01T10:00:00.000Z',
      linkedIssueKeys: []
    };
    const res = evaluateCellState('s1', 'keyboard', record, {});
    assert.equal(res.displayState, 'FAILED');
  });
});

describe('validation helpers', () => {
  it('normalizes valid Jira keys and rejects invalid formats', () => {
    assert.equal(normalizeIssueKey(' clsd-12 '), 'CLSD-12');
    assert.equal(normalizeIssueKey('bad key'), null);
    assert.equal(normalizeIssueKey('../rest/api'), null);
  });

  it('allows https/http evidence links and rejects javascript: and data: URLs', () => {
    const ok = sanitizeEvidenceLinks([{ label: 'Recording', url: 'https://example.com/a11y' }]);
    assert.equal(ok.ok, true);

    const badJs = sanitizeEvidenceLinks([{ label: 'XSS', url: 'javascript:alert(1)' }]);
    assert.equal(badJs.ok, false);

    const badData = sanitizeEvidenceLinks([{ label: 'Data', url: 'data:text/html,<script>' }]);
    assert.equal(badData.ok, false);
  });

  it('deduplicates linked issue keys safely and enforces max limit', () => {
    const res = sanitizeLinkedIssueKeys(['clsd-1', 'CLSD-1', 'clsd-2']);
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.deepEqual(res.keys, ['CLSD-1', 'CLSD-2']);
    }

    const tooMany = Array.from({ length: 21 }, (_, i) => `CLSD-${i + 1}`);
    const limitRes = sanitizeLinkedIssueKeys(tooMany);
    assert.equal(limitRes.ok, false);
  });
});
