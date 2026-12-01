import { randomUUID } from 'node:crypto';
import { kvs } from '@forge/kvs';
import {
  DEFAULT_TESTING_METHODS,
  type JourneyCellsDoc,
  type JourneyIndexItem,
  type JourneyRecord,
  type JourneyStep,
  type StoredCellRecord
} from '../domain/types';

function indexKey(projectId: string): string {
  return `proj:${projectId}:index`;
}

function journeyKey(projectId: string, journeyId: string): string {
  return `proj:${projectId}:journey:${journeyId}`;
}

function cellsKey(projectId: string, journeyId: string): string {
  return `proj:${projectId}:journey:${journeyId}:cells`;
}

export function generateId(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 12)}`;
}

export async function getProjectJourneyIndex(projectId: string): Promise<JourneyIndexItem[]> {
  const list = await kvs.get<JourneyIndexItem[]>(indexKey(projectId));
  return Array.isArray(list) ? list : [];
}

async function saveProjectJourneyIndex(
  projectId: string,
  items: JourneyIndexItem[]
): Promise<void> {
  await kvs.set(indexKey(projectId), items);
}

export async function getJourneyRecord(
  projectId: string,
  journeyId: string
): Promise<JourneyRecord | null> {
  const journey = await kvs.get<JourneyRecord>(journeyKey(projectId, journeyId));
  return journey ?? null;
}

export async function getJourneyCellsDoc(
  projectId: string,
  journeyId: string
): Promise<JourneyCellsDoc> {
  const doc = await kvs.get<JourneyCellsDoc>(cellsKey(projectId, journeyId));
  if (doc && typeof doc === 'object' && doc.cells) {
    return doc;
  }
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    cells: {}
  };
}

export async function createJourneyRecord(params: {
  projectId: string;
  projectKey: string;
  name: string;
  description: string;
  steps: JourneyStep[];
  initialCells?: Record<string, StoredCellRecord>;
}): Promise<{ journey: JourneyRecord; cellsDoc: JourneyCellsDoc }> {
  const now = new Date().toISOString();
  const id = generateId('jrn');

  const journey: JourneyRecord = {
    id,
    projectId: params.projectId,
    projectKey: params.projectKey,
    name: params.name,
    description: params.description,
    steps: params.steps,
    methods: DEFAULT_TESTING_METHODS,
    version: 1,
    createdAt: now,
    updatedAt: now
  };

  const cellsDoc: JourneyCellsDoc = {
    version: 1,
    updatedAt: now,
    cells: params.initialCells ?? {}
  };

  await kvs.set(journeyKey(params.projectId, id), journey);
  await kvs.set(cellsKey(params.projectId, id), cellsDoc);

  const existingIndex = await getProjectJourneyIndex(params.projectId);
  const nextIndex: JourneyIndexItem[] = [
    {
      id: journey.id,
      name: journey.name,
      description: journey.description,
      stepCount: journey.steps.length,
      updatedAt: now
    },
    ...existingIndex.filter((item) => item.id !== journey.id)
  ];
  await saveProjectJourneyIndex(params.projectId, nextIndex);

  return { journey, cellsDoc };
}

export async function updateJourneyRecord(params: {
  projectId: string;
  journeyId: string;
  expectedVersion: number;
  name: string;
  description: string;
  steps: JourneyStep[];
}): Promise<
  | { ok: true; journey: JourneyRecord }
  | { ok: false; conflict?: boolean; error: string }
> {
  const existing = await getJourneyRecord(params.projectId, params.journeyId);
  if (!existing) {
    return { ok: false, error: 'Journey not found. It may have been deleted.' };
  }

  if (existing.version !== params.expectedVersion) {
    return {
      ok: false,
      conflict: true,
      error:
        'This journey was updated by another session. Click Refresh to load the latest version before saving.'
    };
  }

  const now = new Date().toISOString();
  const updated: JourneyRecord = {
    ...existing,
    name: params.name,
    description: params.description,
    steps: params.steps,
    version: existing.version + 1,
    updatedAt: now
  };

  await kvs.set(journeyKey(params.projectId, params.journeyId), updated);

  // Clean up orphaned cell records for removed steps
  const validStepIds = new Set(params.steps.map((s) => s.id));
  const cellsDoc = await getJourneyCellsDoc(params.projectId, params.journeyId);
  const cleanedCells: Record<string, StoredCellRecord> = {};
  let removedAny = false;
  for (const [cellId, cell] of Object.entries(cellsDoc.cells)) {
    const stepId = cellId.split(':')[0];
    if (validStepIds.has(stepId)) {
      cleanedCells[cellId] = cell;
    } else {
      removedAny = true;
    }
  }
  if (removedAny) {
    await kvs.set(cellsKey(params.projectId, params.journeyId), {
      version: cellsDoc.version + 1,
      updatedAt: now,
      cells: cleanedCells
    });
  }

  const existingIndex = await getProjectJourneyIndex(params.projectId);
  const nextIndex = existingIndex.map((item) =>
    item.id === updated.id
      ? {
          id: updated.id,
          name: updated.name,
          description: updated.description,
          stepCount: updated.steps.length,
          updatedAt: now
        }
      : item
  );
  await saveProjectJourneyIndex(params.projectId, nextIndex);

  return { ok: true, journey: updated };
}

export async function deleteJourneyRecord(
  projectId: string,
  journeyId: string
): Promise<void> {
  await kvs.delete(journeyKey(projectId, journeyId));
  await kvs.delete(cellsKey(projectId, journeyId));

  const existingIndex = await getProjectJourneyIndex(projectId);
  await saveProjectJourneyIndex(
    projectId,
    existingIndex.filter((item) => item.id !== journeyId)
  );
}

export async function saveCellToJourney(params: {
  projectId: string;
  journeyId: string;
  expectedCellsVersion: number;
  cellKey: string;
  record: StoredCellRecord;
}): Promise<
  | { ok: true; cellsDoc: JourneyCellsDoc }
  | { ok: false; conflict?: boolean; error: string }
> {
  const existing = await getJourneyCellsDoc(params.projectId, params.journeyId);
  if (existing.version !== params.expectedCellsVersion) {
    return {
      ok: false,
      conflict: true,
      error:
        'Test records for this journey were updated elsewhere. Click Refresh to load the latest state before saving.'
    };
  }

  const now = new Date().toISOString();
  const nextDoc: JourneyCellsDoc = {
    version: existing.version + 1,
    updatedAt: now,
    cells: {
      ...existing.cells,
      [params.cellKey]: params.record
    }
  };

  await kvs.set(cellsKey(params.projectId, params.journeyId), nextDoc);
  return { ok: true, cellsDoc: nextDoc };
}

export interface SampleJourneyTemplate {
  id: 'checkout' | 'onboarding';
  name: string;
  description: string;
  stepTitles: string[];
}

export const SAMPLE_JOURNEY_TEMPLATES: Record<'checkout' | 'onboarding', SampleJourneyTemplate> = {
  checkout: {
    id: 'checkout',
    name: 'Checkout Flow (Sample)',
    description:
      'Synthetic demo journey for tracking human accessibility checks across product selection, address entry, payment, and confirmation. Link your own Jira issues to test Open and Retest workflows.',
    stepTitles: [
      'Choose product and add to cart',
      'Enter shipping address',
      'Select payment method',
      'Review and confirm order'
    ]
  },
  onboarding: {
    id: 'onboarding',
    name: 'Account Sign-Up & Profile Setup (Sample)',
    description:
      'Synthetic demo journey covering account creation, verification feedback, and initial workspace preferences.',
    stepTitles: [
      'Create account form and validation errors',
      'Confirm email verification notice',
      'Configure accessibility and notification preferences'
    ]
  }
};
