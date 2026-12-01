import Resolver from '@forge/resolver';
import {
  evaluateJourneyMatrix,
  makeCellKey
} from './domain/statusEngine';
import {
  DEFAULT_TESTING_METHODS,
  type IssueBaselineSnapshot,
  type JourneyRecord,
  type JourneyStep,
  type ManualOutcome,
  type ProjectContextInfo,
  type StoredCellRecord,
  type TestingMethodId
} from './domain/types';
import {
  MAX_JOURNEYS_PER_PROJECT,
  MAX_JOURNEY_DESC_LENGTH,
  MAX_JOURNEY_NAME_LENGTH,
  MAX_NOTES_LENGTH,
  MAX_SCOPE_LENGTH,
  MAX_STEPS_PER_JOURNEY,
  MAX_STEP_TITLE_LENGTH,
  NUMERIC_ID_PATTERN,
  SAFE_ID_PATTERN,
  sanitizeEvidenceLinks,
  sanitizeLinkedIssueKeys
} from './domain/validation';
import {
  checkProjectPermissions,
  fetchLiveIssuesAsUser,
  searchProjectIssuesAsUser
} from './services/jiraClient';
import {
  SAMPLE_JOURNEY_TEMPLATES,
  createJourneyRecord,
  deleteJourneyRecord,
  generateId,
  getJourneyCellsDoc,
  getJourneyRecord,
  getProjectJourneyIndex,
  saveCellToJourney,
  updateJourneyRecord
} from './services/storage';

const resolver = new Resolver();

const VALID_METHODS = new Set<string>(DEFAULT_TESTING_METHODS.map((m) => m.id));
const VALID_OUTCOMES = new Set<string>(['NOT_TESTED', 'PASSED', 'FAILED']);

function extractProjectContext(
  context: Record<string, unknown> | undefined
): ProjectContextInfo | null {
  const extension = context?.extension as
    | { project?: { id?: string | number; key?: string } }
    | undefined;
  const rawId = extension?.project?.id;
  const projectId = rawId !== undefined && rawId !== null ? String(rawId) : '';
  const projectKey = extension?.project?.key ? String(extension.project.key) : '';

  if (!projectId || !NUMERIC_ID_PATTERN.test(projectId)) {
    return null;
  }

  return { projectId, projectKey };
}

function validateStepsInput(rawSteps: unknown): {
  ok: true;
  steps: JourneyStep[];
} | {
  ok: false;
  error: string;
} {
  if (!Array.isArray(rawSteps) || rawSteps.length === 0) {
    return { ok: false, error: 'A journey must include at least one step.' };
  }
  if (rawSteps.length > MAX_STEPS_PER_JOURNEY) {
    return {
      ok: false,
      error: `A journey can contain at most ${MAX_STEPS_PER_JOURNEY} steps.`
    };
  }

  const steps: JourneyStep[] = [];
  const usedIds = new Set<string>();

  for (const item of rawSteps) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Invalid step entry.' };
    }
    const rawTitle =
      typeof (item as { title?: unknown }).title === 'string'
        ? (item as { title: string }).title.trim()
        : '';
    if (!rawTitle) {
      return { ok: false, error: 'Every journey step must have a non-empty title.' };
    }
    if (rawTitle.length > MAX_STEP_TITLE_LENGTH) {
      return {
        ok: false,
        error: `Step titles must be ${MAX_STEP_TITLE_LENGTH} characters or fewer.`
      };
    }

    const rawId =
      typeof (item as { id?: unknown }).id === 'string'
        ? (item as { id: string }).id.trim()
        : '';
    let id = rawId && SAFE_ID_PATTERN.test(rawId) ? rawId : generateId('stp');
    if (usedIds.has(id)) {
      id = generateId('stp');
    }
    usedIds.add(id);

    steps.push({ id, title: rawTitle });
  }

  return { ok: true, steps };
}

async function buildJourneyViewPayload(projectId: string, journey: JourneyRecord) {
  const cellsDoc = await getJourneyCellsDoc(projectId, journey.id);

  const allLinkedKeys: string[] = [];
  for (const cell of Object.values(cellsDoc.cells)) {
    for (const key of cell.linkedIssueKeys) {
      allLinkedKeys.push(key);
    }
  }

  const liveIssues = await fetchLiveIssuesAsUser(allLinkedKeys);
  const { evaluatedCells, summary } = evaluateJourneyMatrix(
    journey,
    cellsDoc.cells,
    liveIssues
  );

  return {
    journey,
    cellsVersion: cellsDoc.version,
    evaluatedCells,
    liveIssues,
    summary,
    lastRefreshedAt: new Date().toISOString()
  };
}

resolver.define('getProjectOverview', async (req) => {
  const project = extractProjectContext(req.context as Record<string, unknown> | undefined);
  if (!project) {
    return {
      ok: false,
      error: 'Jira project context is unavailable. Open AccessPath from a Jira project sidebar.'
    };
  }

  const permissions = await checkProjectPermissions(project.projectId);
  if (!permissions.verified || !permissions.canBrowse) {
    return {
      ok: false,
      project,
      permissions,
      error: 'You do not have permission to view AccessPath data in this Jira project.'
    };
  }

  const journeys = await getProjectJourneyIndex(project.projectId);
  return {
    ok: true,
    project,
    permissions,
    journeys
  };
});

resolver.define('getJourneyView', async (req) => {
  const project = extractProjectContext(req.context as Record<string, unknown> | undefined);
  if (!project) {
    return { ok: false, error: 'Jira project context is unavailable.' };
  }

  const permissions = await checkProjectPermissions(project.projectId);
  if (!permissions.verified || !permissions.canBrowse) {
    return {
      ok: false,
      error: 'You do not have permission to view AccessPath journeys in this project.'
    };
  }

  const payload = (req.payload ?? {}) as { journeyId?: unknown };
  const journeyId = typeof payload.journeyId === 'string' ? payload.journeyId.trim() : '';
  if (!journeyId || !SAFE_ID_PATTERN.test(journeyId)) {
    return { ok: false, error: 'Invalid journey identifier.' };
  }

  const journey = await getJourneyRecord(project.projectId, journeyId);
  if (!journey) {
    return { ok: false, error: 'Journey not found. It may have been deleted.' };
  }

  const view = await buildJourneyViewPayload(project.projectId, journey);
  return { ok: true, ...view };
});

resolver.define('createJourney', async (req) => {
  const project = extractProjectContext(req.context as Record<string, unknown> | undefined);
  if (!project) {
    return { ok: false, error: 'Jira project context is unavailable.' };
  }

  const permissions = await checkProjectPermissions(project.projectId);
  if (!permissions.verified || !permissions.canBrowse || !permissions.canEdit) {
    return {
      ok: false,
      error: 'You need Browse Projects and Edit Issues permission in this project to create journeys.'
    };
  }

  const existing = await getProjectJourneyIndex(project.projectId);
  if (existing.length >= MAX_JOURNEYS_PER_PROJECT) {
    return {
      ok: false,
      error: `This project already has the maximum of ${MAX_JOURNEYS_PER_PROJECT} journeys.`
    };
  }

  const payload = (req.payload ?? {}) as {
    name?: unknown;
    description?: unknown;
    steps?: unknown;
  };
  const name = typeof payload.name === 'string' ? payload.name.trim() : '';
  const description = typeof payload.description === 'string' ? payload.description.trim() : '';

  if (!name || name.length > MAX_JOURNEY_NAME_LENGTH) {
    return {
      ok: false,
      error: `Journey name is required and must be ${MAX_JOURNEY_NAME_LENGTH} characters or fewer.`
    };
  }
  if (description.length > MAX_JOURNEY_DESC_LENGTH) {
    return {
      ok: false,
      error: `Description must be ${MAX_JOURNEY_DESC_LENGTH} characters or fewer.`
    };
  }

  const stepsCheck = validateStepsInput(payload.steps);
  if (!stepsCheck.ok) {
    return { ok: false, error: stepsCheck.error };
  }

  const { journey } = await createJourneyRecord({
    projectId: project.projectId,
    projectKey: project.projectKey,
    name,
    description,
    steps: stepsCheck.steps
  });

  const journeys = await getProjectJourneyIndex(project.projectId);
  const view = await buildJourneyViewPayload(project.projectId, journey);

  return { ok: true, journeys, ...view };
});

resolver.define('loadSampleJourney', async (req) => {
  const project = extractProjectContext(req.context as Record<string, unknown> | undefined);
  if (!project) {
    return { ok: false, error: 'Jira project context is unavailable.' };
  }

  const permissions = await checkProjectPermissions(project.projectId);
  if (!permissions.verified || !permissions.canBrowse || !permissions.canEdit) {
    return {
      ok: false,
      error: 'You need Browse Projects and Edit Issues permission to create a sample journey.'
    };
  }

  const existing = await getProjectJourneyIndex(project.projectId);
  if (existing.length >= MAX_JOURNEYS_PER_PROJECT) {
    return {
      ok: false,
      error: `This project already has the maximum of ${MAX_JOURNEYS_PER_PROJECT} journeys.`
    };
  }

  const payload = (req.payload ?? {}) as { templateId?: unknown };
  const templateId = payload.templateId === 'onboarding' ? 'onboarding' : 'checkout';
  const template = SAMPLE_JOURNEY_TEMPLATES[templateId];

  const steps: JourneyStep[] = template.stepTitles.map((title) => ({
    id: generateId('stp'),
    title
  }));

  const { journey } = await createJourneyRecord({
    projectId: project.projectId,
    projectKey: project.projectKey,
    name: template.name,
    description: template.description,
    steps
  });

  const journeys = await getProjectJourneyIndex(project.projectId);
  const view = await buildJourneyViewPayload(project.projectId, journey);

  return { ok: true, journeys, ...view };
});

resolver.define('updateJourney', async (req) => {
  const project = extractProjectContext(req.context as Record<string, unknown> | undefined);
  if (!project) {
    return { ok: false, error: 'Jira project context is unavailable.' };
  }

  const permissions = await checkProjectPermissions(project.projectId);
  if (!permissions.verified || !permissions.canBrowse || !permissions.canEdit) {
    return {
      ok: false,
      error: 'You need Browse Projects and Edit Issues permission to edit journeys.'
    };
  }

  const payload = (req.payload ?? {}) as {
    journeyId?: unknown;
    expectedVersion?: unknown;
    name?: unknown;
    description?: unknown;
    steps?: unknown;
  };

  const journeyId = typeof payload.journeyId === 'string' ? payload.journeyId.trim() : '';
  const expectedVersion =
    typeof payload.expectedVersion === 'number' ? payload.expectedVersion : -1;
  const name = typeof payload.name === 'string' ? payload.name.trim() : '';
  const description = typeof payload.description === 'string' ? payload.description.trim() : '';

  if (!journeyId || !SAFE_ID_PATTERN.test(journeyId)) {
    return { ok: false, error: 'Invalid journey identifier.' };
  }
  if (!name || name.length > MAX_JOURNEY_NAME_LENGTH) {
    return {
      ok: false,
      error: `Journey name is required and must be ${MAX_JOURNEY_NAME_LENGTH} characters or fewer.`
    };
  }
  if (description.length > MAX_JOURNEY_DESC_LENGTH) {
    return {
      ok: false,
      error: `Description must be ${MAX_JOURNEY_DESC_LENGTH} characters or fewer.`
    };
  }

  const stepsCheck = validateStepsInput(payload.steps);
  if (!stepsCheck.ok) {
    return { ok: false, error: stepsCheck.error };
  }

  const updateRes = await updateJourneyRecord({
    projectId: project.projectId,
    journeyId,
    expectedVersion,
    name,
    description,
    steps: stepsCheck.steps
  });

  if (!updateRes.ok) {
    return updateRes;
  }

  const journeys = await getProjectJourneyIndex(project.projectId);
  const view = await buildJourneyViewPayload(project.projectId, updateRes.journey);
  return { ok: true, journeys, ...view };
});

resolver.define('deleteJourney', async (req) => {
  const project = extractProjectContext(req.context as Record<string, unknown> | undefined);
  if (!project) {
    return { ok: false, error: 'Jira project context is unavailable.' };
  }

  const permissions = await checkProjectPermissions(project.projectId);
  if (!permissions.verified || !permissions.canBrowse || !permissions.canEdit) {
    return {
      ok: false,
      error: 'You need Browse Projects and Edit Issues permission to delete journeys.'
    };
  }

  const payload = (req.payload ?? {}) as { journeyId?: unknown };
  const journeyId = typeof payload.journeyId === 'string' ? payload.journeyId.trim() : '';
  if (!journeyId || !SAFE_ID_PATTERN.test(journeyId)) {
    return { ok: false, error: 'Invalid journey identifier.' };
  }

  await deleteJourneyRecord(project.projectId, journeyId);
  const journeys = await getProjectJourneyIndex(project.projectId);
  return { ok: true, journeys };
});

resolver.define('saveCellRecord', async (req) => {
  const project = extractProjectContext(req.context as Record<string, unknown> | undefined);
  if (!project) {
    return { ok: false, error: 'Jira project context is unavailable.' };
  }

  const permissions = await checkProjectPermissions(project.projectId);
  if (!permissions.verified || !permissions.canBrowse || !permissions.canEdit) {
    return {
      ok: false,
      error: 'You need Browse Projects and Edit Issues permission to save test results.'
    };
  }

  const payload = (req.payload ?? {}) as {
    journeyId?: unknown;
    expectedCellsVersion?: unknown;
    stepId?: unknown;
    methodId?: unknown;
    manualOutcome?: unknown;
    confirmHumanTest?: unknown;
    testScope?: unknown;
    notes?: unknown;
    evidenceLinks?: unknown;
    linkedIssueKeys?: unknown;
  };

  const journeyId = typeof payload.journeyId === 'string' ? payload.journeyId.trim() : '';
  const stepId = typeof payload.stepId === 'string' ? payload.stepId.trim() : '';
  const methodId = typeof payload.methodId === 'string' ? payload.methodId.trim() : '';
  const manualOutcome =
    typeof payload.manualOutcome === 'string' ? payload.manualOutcome.trim() : '';
  const expectedCellsVersion =
    typeof payload.expectedCellsVersion === 'number' ? payload.expectedCellsVersion : -1;
  const confirmHumanTest = payload.confirmHumanTest === true;

  if (!journeyId || !SAFE_ID_PATTERN.test(journeyId)) {
    return { ok: false, error: 'Invalid journey identifier.' };
  }
  if (!stepId || !SAFE_ID_PATTERN.test(stepId)) {
    return { ok: false, error: 'Invalid step identifier.' };
  }
  if (!VALID_METHODS.has(methodId)) {
    return { ok: false, error: 'Invalid testing method.' };
  }
  if (!VALID_OUTCOMES.has(manualOutcome)) {
    return { ok: false, error: 'Invalid manual test outcome.' };
  }

  const journey = await getJourneyRecord(project.projectId, journeyId);
  if (!journey) {
    return { ok: false, error: 'Journey not found.' };
  }
  if (!journey.steps.some((s) => s.id === stepId)) {
    return { ok: false, error: 'Selected step no longer exists in this journey.' };
  }

  const testScope =
    typeof payload.testScope === 'string' ? payload.testScope.trim().slice(0, MAX_SCOPE_LENGTH) : '';
  const notes =
    typeof payload.notes === 'string' ? payload.notes.trim().slice(0, MAX_NOTES_LENGTH) : '';

  const evidenceCheck = sanitizeEvidenceLinks(payload.evidenceLinks);
  if (!evidenceCheck.ok) {
    return { ok: false, error: evidenceCheck.error };
  }

  const keysCheck = sanitizeLinkedIssueKeys(payload.linkedIssueKeys);
  if (!keysCheck.ok) {
    return { ok: false, error: keysCheck.error };
  }

  const cellsDoc = await getJourneyCellsDoc(project.projectId, journeyId);
  const cellKey = makeCellKey(stepId, methodId as TestingMethodId);
  const previous = cellsDoc.cells[cellKey];
  const now = new Date().toISOString();

  const liveLinked = await fetchLiveIssuesAsUser(keysCheck.keys);
  const outcomeChanged = (previous?.manualOutcome ?? 'NOT_TESTED') !== manualOutcome;
  const shouldRefreshTestTimestamp =
    manualOutcome !== 'NOT_TESTED' && (confirmHumanTest || outcomeChanged || !previous?.testedAt);

  const testedAt =
    manualOutcome === 'NOT_TESTED'
      ? null
      : shouldRefreshTestTimestamp
        ? now
        : previous?.testedAt ?? now;

  const issueBaselines: Record<string, IssueBaselineSnapshot> = {};
  for (const key of keysCheck.keys) {
    const prevBaseline = previous?.issueBaselines?.[key];
    const live = liveLinked[key];

    if (shouldRefreshTestTimestamp) {
      if (live && live.accessible) {
        issueBaselines[key] = {
          statusCategoryKey: live.statusCategoryKey,
          updated: live.updated,
          resolutionDate: live.resolutionDate,
          linkedAt: prevBaseline?.linkedAt ?? now,
          observedAt: now
        };
      }
    } else if (prevBaseline) {
      issueBaselines[key] = prevBaseline;
    } else if (live && live.accessible && manualOutcome !== 'PASSED') {
      issueBaselines[key] = {
        statusCategoryKey: live.statusCategoryKey,
        updated: live.updated,
        resolutionDate: live.resolutionDate,
        linkedAt: now,
        observedAt: now
      };
    }
  }

  const nextRecord: StoredCellRecord = {
    manualOutcome: manualOutcome as ManualOutcome,
    testedAt,
    testScope,
    notes,
    evidenceLinks: evidenceCheck.links,
    linkedIssueKeys: keysCheck.keys,
    issueBaselines,
    updatedAt: now
  };

  const saveRes = await saveCellToJourney({
    projectId: project.projectId,
    journeyId,
    expectedCellsVersion,
    cellKey,
    record: nextRecord
  });

  if (!saveRes.ok) {
    return saveRes;
  }

  const view = await buildJourneyViewPayload(project.projectId, journey);
  return { ok: true, ...view };
});

resolver.define('searchProjectIssues', async (req) => {
  const project = extractProjectContext(req.context as Record<string, unknown> | undefined);
  if (!project) {
    return { ok: false, issues: [], error: 'Jira project context is unavailable.' };
  }

  const permissions = await checkProjectPermissions(project.projectId);
  if (!permissions.verified || !permissions.canBrowse) {
    return {
      ok: false,
      issues: [],
      error: 'You do not have permission to search Jira issues in this project.'
    };
  }

  const payload = (req.payload ?? {}) as { query?: unknown };
  const query = typeof payload.query === 'string' ? payload.query : '';

  return searchProjectIssuesAsUser(project.projectId, query);
});

export const handler = resolver.getDefinitions();
