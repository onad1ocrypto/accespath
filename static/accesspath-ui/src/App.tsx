import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { invoke } from '@forge/bridge';
import { CellDetailsPanel } from './components/CellDetailsPanel';
import { JourneyModal } from './components/JourneyModal';
import { StatusBadge } from './components/StatusBadge';
import {
  STATUS_META,
  formatShortTimestamp,
  type CellDisplayState,
  type EvidenceLink,
  type JourneyIndexItem,
  type JourneyStep,
  type JourneyViewData,
  type ManualOutcome,
  type ProjectContextInfo,
  type ProjectPermissions,
  type TestingMethodId
} from './types';

interface OverviewResponse {
  ok: boolean;
  project?: ProjectContextInfo;
  permissions?: ProjectPermissions;
  journeys?: JourneyIndexItem[];
  error?: string;
}

interface JourneyViewResponse extends Partial<JourneyViewData> {
  ok: boolean;
  journeys?: JourneyIndexItem[];
  conflict?: boolean;
  error?: string;
}

const SUMMARY_ORDER: CellDisplayState[] = [
  'PASSED',
  'ISSUE_OPEN',
  'RETEST_NEEDED',
  'FAILED',
  'NOT_TESTED',
  'ACCESS_UNAVAILABLE'
];

export default function App(): React.ReactElement {
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [project, setProject] = useState<ProjectContextInfo | null>(null);
  const [permissions, setPermissions] = useState<ProjectPermissions | null>(null);
  const [journeys, setJourneys] = useState<JourneyIndexItem[]>([]);

  const [selectedJourneyId, setSelectedJourneyId] = useState<string | null>(null);
  const [loadingJourney, setLoadingJourney] = useState(false);
  const [journeyError, setJourneyError] = useState<string | null>(null);
  const [journeyView, setJourneyView] = useState<JourneyViewData | null>(null);

  const [selectedCell, setSelectedCell] = useState<{
    stepId: string;
    methodId: TestingMethodId;
  } | null>(null);
  const [statusFilter, setStatusFilter] = useState<CellDisplayState | 'ALL'>('ALL');

  // Modal state
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [savingJourney, setSavingJourney] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Delete inline confirmation
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deletingJourney, setDeletingJourney] = useState(false);

  // Cell save state
  const [savingCell, setSavingCell] = useState(false);
  const [cellSaveError, setCellSaveError] = useState<string | null>(null);
  const [cellSaveSuccess, setCellSaveSuccess] = useState<string | null>(null);

  // Sample creation state
  const [loadingSample, setLoadingSample] = useState(false);

  // Polite screen-reader live announcement
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const newJourneyBtnRef = useRef<HTMLButtonElement>(null);
  const editJourneyBtnRef = useRef<HTMLButtonElement>(null);
  const detailsContainerRef = useRef<HTMLDivElement>(null);
  const cellBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const selectFirstValidCell = useCallback((view: JourneyViewData | null) => {
    if (!view || view.journey.steps.length === 0 || view.journey.methods.length === 0) {
      setSelectedCell(null);
      return;
    }
    setSelectedCell((prev) => {
      if (
        prev &&
        view.journey.steps.some((s) => s.id === prev.stepId) &&
        view.journey.methods.some((m) => m.id === prev.methodId)
      ) {
        return prev;
      }
      return {
        stepId: view.journey.steps[0].id,
        methodId: view.journey.methods[0].id
      };
    });
  }, []);

  const loadJourneyById = useCallback(
    async (journeyId: string) => {
      setLoadingJourney(true);
      setJourneyError(null);
      setCellSaveError(null);
      setCellSaveSuccess(null);
      try {
        const res = await invoke<JourneyViewResponse>('getJourneyView', { journeyId });
        if (!res.ok || !res.journey || !res.evaluatedCells || !res.summary || !res.liveIssues) {
          setJourneyError(res.error ?? 'Could not load journey details.');
          setJourneyView(null);
          setSelectedCell(null);
        } else {
          const data: JourneyViewData = {
            journey: res.journey,
            cellsVersion: res.cellsVersion ?? 1,
            evaluatedCells: res.evaluatedCells,
            liveIssues: res.liveIssues,
            summary: res.summary,
            lastRefreshedAt: res.lastRefreshedAt ?? new Date().toISOString()
          };
          setJourneyView(data);
          selectFirstValidCell(data);
          setLiveAnnouncement(
            `Loaded journey ${data.journey.name} with ${data.summary.total} checks: ${data.summary.PASSED} passed, ${data.summary.ISSUE_OPEN} issue open, ${data.summary.RETEST_NEEDED} retest needed.`
          );
        }
      } catch {
        setJourneyError('Unable to reach Forge backend while loading journey.');
      } finally {
        setLoadingJourney(false);
      }
    },
    [selectFirstValidCell]
  );

  const loadOverview = useCallback(
    async (preferredJourneyId?: string | null) => {
      setLoadingOverview(true);
      setOverviewError(null);
      try {
        const res = await invoke<OverviewResponse>('getProjectOverview');
        if (!res.ok) {
          setProject(res.project ?? null);
          setPermissions(res.permissions ?? null);
          setJourneys([]);
          setJourneyView(null);
          setOverviewError(res.error ?? 'Unable to load AccessPath for this project.');
        } else {
          const list = res.journeys ?? [];
          setProject(res.project ?? null);
          setPermissions(res.permissions ?? null);
          setJourneys(list);

          const nextId =
            preferredJourneyId && list.some((j) => j.id === preferredJourneyId)
              ? preferredJourneyId
              : list[0]?.id ?? null;

          setSelectedJourneyId(nextId);
          if (nextId) {
            await loadJourneyById(nextId);
          } else {
            setJourneyView(null);
            setSelectedCell(null);
          }
        }
      } catch {
        setOverviewError('Unable to reach Forge backend resolver.');
      } finally {
        setLoadingOverview(false);
      }
    },
    [loadJourneyById]
  );

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  function applyMutationViewResponse(res: JourneyViewResponse) {
    if (res.journeys) {
      setJourneys(res.journeys);
    }
    if (res.journey && res.evaluatedCells && res.summary && res.liveIssues) {
      const data: JourneyViewData = {
        journey: res.journey,
        cellsVersion: res.cellsVersion ?? 1,
        evaluatedCells: res.evaluatedCells,
        liveIssues: res.liveIssues,
        summary: res.summary,
        lastRefreshedAt: res.lastRefreshedAt ?? new Date().toISOString()
      };
      setSelectedJourneyId(res.journey.id);
      setJourneyView(data);
      selectFirstValidCell(data);
    }
  }

  async function handleJourneySubmit(formData: {
    name: string;
    description: string;
    steps: JourneyStep[];
  }) {
    setSavingJourney(true);
    setModalError(null);
    try {
      const res =
        modalMode === 'edit' && journeyView
          ? await invoke<JourneyViewResponse>('updateJourney', {
              journeyId: journeyView.journey.id,
              expectedVersion: journeyView.journey.version,
              ...formData
            })
          : await invoke<JourneyViewResponse>('createJourney', formData);

      if (!res.ok) {
        setModalError(res.error ?? 'Could not save journey.');
        return;
      }

      applyMutationViewResponse(res);
      const returnFocusTo = modalMode === 'edit' ? editJourneyBtnRef : newJourneyBtnRef;
      setModalMode(null);
      setStatusFilter('ALL');
      setTimeout(() => returnFocusTo.current?.focus(), 0);
    } catch {
      setModalError('Unexpected error while saving journey.');
    } finally {
      setSavingJourney(false);
    }
  }

  async function handleLoadSample(templateId: 'checkout' | 'onboarding') {
    setLoadingSample(true);
    setJourneyError(null);
    try {
      const res = await invoke<JourneyViewResponse>('loadSampleJourney', { templateId });
      if (!res.ok) {
        setJourneyError(res.error ?? 'Could not load sample journey.');
        return;
      }
      applyMutationViewResponse(res);
      setStatusFilter('ALL');
    } catch {
      setJourneyError('Unexpected error while creating sample journey.');
    } finally {
      setLoadingSample(false);
    }
  }

  async function handleDeleteJourney() {
    if (!journeyView) return;
    setDeletingJourney(true);
    setJourneyError(null);
    try {
      const res = await invoke<{ ok: boolean; journeys?: JourneyIndexItem[]; error?: string }>(
        'deleteJourney',
        { journeyId: journeyView.journey.id }
      );
      if (!res.ok) {
        setJourneyError(res.error ?? 'Could not delete journey.');
        return;
      }
      const nextList = res.journeys ?? [];
      setJourneys(nextList);
      setConfirmingDelete(false);
      const nextId = nextList[0]?.id ?? null;
      setSelectedJourneyId(nextId);
      if (nextId) {
        await loadJourneyById(nextId);
      } else {
        setJourneyView(null);
        setSelectedCell(null);
      }
    } catch {
      setJourneyError('Unexpected error while deleting journey.');
    } finally {
      setDeletingJourney(false);
    }
  }

  async function handleSaveCell(params: {
    manualOutcome: ManualOutcome;
    confirmHumanTest: boolean;
    testScope: string;
    notes: string;
    evidenceLinks: EvidenceLink[];
    linkedIssueKeys: string[];
  }) {
    if (!journeyView || !selectedCell) return;
    setSavingCell(true);
    setCellSaveError(null);
    setCellSaveSuccess(null);
    try {
      const res = await invoke<JourneyViewResponse>('saveCellRecord', {
        journeyId: journeyView.journey.id,
        expectedCellsVersion: journeyView.cellsVersion,
        stepId: selectedCell.stepId,
        methodId: selectedCell.methodId,
        ...params
      });
      if (!res.ok) {
        setCellSaveError(res.error ?? 'Could not save cell record.');
        return;
      }
      applyMutationViewResponse(res);
      setCellSaveSuccess(
        params.confirmHumanTest
          ? 'Human retest verified and saved.'
          : 'Cell test record and Jira links saved.'
      );
    } catch {
      setCellSaveError('Unexpected error while saving cell record.');
    } finally {
      setSavingCell(false);
    }
  }

  const activeDetails = useMemo(() => {
    if (!journeyView || !selectedCell) return null;
    const stepIndex = journeyView.journey.steps.findIndex((s) => s.id === selectedCell.stepId);
    const step = journeyView.journey.steps[stepIndex];
    const method = journeyView.journey.methods.find((m) => m.id === selectedCell.methodId);
    const cellKey = `${selectedCell.stepId}:${selectedCell.methodId}`;
    const evaluatedCell = journeyView.evaluatedCells[cellKey];
    if (!step || !method || !evaluatedCell) return null;
    return { step, stepNumber: stepIndex + 1, method, evaluatedCell };
  }, [journeyView, selectedCell]);

  const canEdit = permissions?.canEdit === true;

  function handleMatrixCellKeyDown(
    e: React.KeyboardEvent<HTMLButtonElement>,
    rowIdx: number,
    colIdx: number
  ) {
    if (!journeyView) return;
    const rows = journeyView.journey.steps;
    const cols = journeyView.journey.methods;
    let nextRow = rowIdx;
    let nextCol = colIdx;

    if (e.key === 'ArrowRight') nextCol = Math.min(cols.length - 1, colIdx + 1);
    else if (e.key === 'ArrowLeft') nextCol = Math.max(0, colIdx - 1);
    else if (e.key === 'ArrowDown') nextRow = Math.min(rows.length - 1, rowIdx + 1);
    else if (e.key === 'ArrowUp') nextRow = Math.max(0, rowIdx - 1);
    else return;

    if (nextRow === rowIdx && nextCol === colIdx) return;
    e.preventDefault();
    const targetStep = rows[nextRow];
    const targetMethod = cols[nextCol];
    const targetKey = `${targetStep.id}:${targetMethod.id}`;
    setSelectedCell({ stepId: targetStep.id, methodId: targetMethod.id });
    setCellSaveError(null);
    setCellSaveSuccess(null);
    cellBtnRefs.current[targetKey]?.focus();
  }

  return (
    <div className="app-shell">
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>
      <header className="top-bar">
        <div className="top-bar-left">
          <div className="brand-row">
            <h1>AccessPath</h1>
            {project && (
              <span className="meta-chip" aria-label={`Jira project ${project.projectKey}`}>
                Project: {project.projectKey || project.projectId}
              </span>
            )}
            {permissions && (
              <span className={canEdit ? 'meta-chip chip-edit' : 'meta-chip chip-readonly'}>
                {canEdit ? 'Editor access' : 'Read-only access'}
              </span>
            )}
          </div>
          <p className="top-subtitle">
            Track human-performed accessibility testing across key user journeys and Jira issues.
          </p>
        </div>

        <div className="top-bar-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={loadingOverview || loadingJourney}
            onClick={() => {
              if (selectedJourneyId) {
                void loadJourneyById(selectedJourneyId);
              } else {
                void loadOverview();
              }
            }}
          >
            {loadingJourney || loadingOverview ? 'Refreshing…' : '↻ Refresh Jira Status'}
          </button>

          {canEdit && (
            <button
              ref={newJourneyBtnRef}
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setModalError(null);
                setModalMode('create');
              }}
            >
              + New Journey
            </button>
          )}
        </div>
      </header>

      <div className="boundary-bar" role="note">
        <strong>How AccessPath works:</strong> Results reflect human testing only — not automated
        scans or WCAG compliance certification. A Jira issue moving to Done never marks a step
        Passed until a person retests it.
      </div>

      {!loadingOverview && permissions && !canEdit && !overviewError && (
        <div className="alert alert-info" role="status">
          You have Browse Projects access only in this Jira project. You can inspect matrices and
          accessible Jira issues, while editing requires Edit Issues permission.
        </div>
      )}

      {loadingOverview && (
        <div className="state-card" role="status" aria-live="polite">
          Loading AccessPath journeys and verifying Jira permissions…
        </div>
      )}

      {!loadingOverview && overviewError && (
        <div className="alert alert-error" role="alert">
          {overviewError}
        </div>
      )}

      {!loadingOverview && !overviewError && journeys.length === 0 && (
        <main className="empty-state-card">
          <h2>Start tracking accessibility by user journey</h2>
          <p>
            Individual bug tickets make it hard to tell whether a critical flow — like checkout or
            sign-up — actually works for keyboard, screen-reader, and zoom users. Create a journey
            for this project or start with a synthetic sample template.
          </p>
          {canEdit ? (
            <div className="actions" style={{ justifyContent: 'center', marginTop: 18 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setModalError(null);
                  setModalMode('create');
                }}
              >
                + Create Your First Journey
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={loadingSample}
                onClick={() => void handleLoadSample('checkout')}
              >
                {loadingSample ? 'Creating…' : 'Load Checkout Sample'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={loadingSample}
                onClick={() => void handleLoadSample('onboarding')}
              >
                {loadingSample ? 'Creating…' : 'Load Sign-Up Sample'}
              </button>
            </div>
          ) : (
            <p className="hint" style={{ marginTop: 12 }}>
              Ask a project member with Edit Issues permission to create the first journey.
            </p>
          )}
        </main>
      )}

      {!loadingOverview && !overviewError && journeys.length > 0 && (
        <main>
          <section className="journey-toolbar" aria-label="Journey selection and actions">
            <div className="journey-selector-group">
              <label htmlFor="journey-select" className="toolbar-label">
                Active journey
              </label>
              <select
                id="journey-select"
                className="journey-select"
                value={selectedJourneyId ?? ''}
                disabled={loadingJourney}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedJourneyId(id);
                  setStatusFilter('ALL');
                  setConfirmingDelete(false);
                  void loadJourneyById(id);
                }}
              >
                {journeys.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.stepCount} {item.stepCount === 1 ? 'step' : 'steps'})
                  </option>
                ))}
              </select>
            </div>

            {journeyView && (
              <div className="journey-toolbar-actions">
                <span className="refresh-meta">
                  Jira synced: {formatShortTimestamp(journeyView.lastRefreshedAt)}
                </span>

                {canEdit && (
                  <>
                    <button
                      ref={editJourneyBtnRef}
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setModalError(null);
                        setModalMode('edit');
                      }}
                    >
                      Edit Journey &amp; Steps
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setConfirmingDelete((v) => !v)}
                    >
                      Delete
                    </button>
                  </>
                )}
              </div>
            )}
          </section>

          {confirmingDelete && journeyView && (
            <div className="delete-confirm-bar" role="alertdialog" aria-label="Confirm delete journey">
              <span>
                Delete journey <strong>{journeyView.journey.name}</strong> and all of its stored
                test records? Linked Jira issues will not be changed.
              </span>
              <div className="actions" style={{ marginTop: 0 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={deletingJourney}
                  onClick={() => setConfirmingDelete(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={deletingJourney}
                  onClick={() => void handleDeleteJourney()}
                >
                  {deletingJourney ? 'Deleting…' : 'Confirm Delete'}
                </button>
              </div>
            </div>
          )}

          {journeyError && (
            <div className="alert alert-error" role="alert">
              {journeyError}
            </div>
          )}

          {loadingJourney && !journeyView && (
            <div className="state-card" role="status" aria-live="polite">
              Loading journey matrix and live Jira issue statuses…
            </div>
          )}

          {journeyView && (
            <>
              {journeyView.journey.description && (
                <p className="journey-description">{journeyView.journey.description}</p>
              )}

              <section className="summary-strip" aria-label="Test state summary counts">
                <button
                  type="button"
                  className={`summary-card${statusFilter === 'ALL' ? ' is-active' : ''}`}
                  aria-pressed={statusFilter === 'ALL'}
                  onClick={() => setStatusFilter('ALL')}
                >
                  <span className="summary-count">{journeyView.summary.total}</span>
                  <span className="summary-label">All checks</span>
                </button>

                {SUMMARY_ORDER.map((stateKey) => {
                  const meta = STATUS_META[stateKey];
                  const count = journeyView.summary[stateKey];
                  const isActive = statusFilter === stateKey;
                  return (
                    <button
                      key={stateKey}
                      type="button"
                      className={`summary-card summary-${stateKey.toLowerCase()}${
                        isActive ? ' is-active' : ''
                      }`}
                      aria-pressed={isActive}
                      onClick={() => setStatusFilter(isActive ? 'ALL' : stateKey)}
                    >
                      <span className="summary-count">{count}</span>
                      <span className="summary-label">
                        <span aria-hidden="true">{meta.icon}</span> {meta.label}
                      </span>
                    </button>
                  );
                })}
              </section>

              <div className="workspace-split">
                <section className="matrix-section" aria-labelledby="matrix-heading">
                  <div className="matrix-header-row">
                    <div>
                      <h2 id="matrix-heading">Journey × Assistive Method Matrix</h2>
                      <p className="matrix-hint">
                        Use Tab or Arrow keys to navigate cells. Select a cell to inspect or record
                        results.
                      </p>
                    </div>
                    <div className="actions">
                      {activeDetails && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm jump-details-btn"
                          onClick={() => {
                            detailsContainerRef.current?.focus();
                            detailsContainerRef.current?.scrollIntoView({ behavior: 'auto' });
                          }}
                        >
                          Jump to Cell Details ↓
                        </button>
                      )}
                      {statusFilter !== 'ALL' && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setStatusFilter('ALL');
                            setLiveAnnouncement('Cleared status filter. Showing all cells.');
                          }}
                        >
                          Clear filter ({STATUS_META[statusFilter].label})
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="table-scroll" tabIndex={0} aria-label="Scrollable accessibility matrix">
                    <table className="matrix-table">
                      <caption className="sr-only">
                        Accessibility test status for {journeyView.journey.name} by journey step and
                        testing method. Select any cell to inspect or record results.
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col" className="step-col-header">
                            Journey Step
                          </th>
                          {journeyView.journey.methods.map((method) => (
                            <th key={method.id} scope="col" className="method-col-header">
                              <span className="method-header-title">{method.label}</span>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {journeyView.journey.steps.map((step, idx) => (
                          <tr key={step.id}>
                            <th scope="row" className="step-row-header">
                              <span className="step-num">{idx + 1}.</span>
                              <span className="step-title-text">{step.title}</span>
                            </th>

                            {journeyView.journey.methods.map((method, colIdx) => {
                              const cellKey = `${step.id}:${method.id}`;
                              const cell = journeyView.evaluatedCells[cellKey];
                              const isSelected =
                                selectedCell?.stepId === step.id &&
                                selectedCell?.methodId === method.id;
                              const isDimmed =
                                statusFilter !== 'ALL' && cell.displayState !== statusFilter;
                              const meta = STATUS_META[cell.displayState];
                              const issueCount = cell.record.linkedIssueKeys.length;

                              return (
                                <td key={cellKey} className="matrix-td">
                                  <button
                                    ref={(el) => {
                                      cellBtnRefs.current[cellKey] = el;
                                    }}
                                    type="button"
                                    className={`${meta.cellClass}${
                                      isSelected ? ' is-selected' : ''
                                    }${isDimmed ? ' is-dimmed' : ''}`}
                                    aria-pressed={isSelected}
                                    aria-label={`Step ${idx + 1}: ${step.title}, ${method.label} — ${
                                      meta.label
                                    }${
                                      issueCount > 0
                                        ? `, ${issueCount} linked Jira ${
                                            issueCount === 1 ? 'issue' : 'issues'
                                          }`
                                        : ''
                                    }`}
                                    onKeyDown={(e) => handleMatrixCellKeyDown(e, idx, colIdx)}
                                    onClick={() => {
                                      setSelectedCell({ stepId: step.id, methodId: method.id });
                                      setCellSaveError(null);
                                      setCellSaveSuccess(null);
                                    }}
                                  >
                                    <StatusBadge state={cell.displayState} compact />
                                    <span className="cell-submeta">
                                      {issueCount > 0
                                        ? `${issueCount} ${issueCount === 1 ? 'issue' : 'issues'}`
                                        : cell.record.testScope
                                          ? cell.record.testScope
                                          : 'Select to inspect'}
                                    </span>
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                {activeDetails && (
                  <div ref={detailsContainerRef} tabIndex={-1} className="details-anchor">
                    <CellDetailsPanel
                      step={activeDetails.step}
                      stepNumber={activeDetails.stepNumber}
                      method={activeDetails.method}
                      evaluatedCell={activeDetails.evaluatedCell}
                      liveIssues={journeyView.liveIssues}
                      canEdit={canEdit}
                      saving={savingCell}
                      saveError={cellSaveError}
                      saveSuccess={cellSaveSuccess}
                      onSaveCell={handleSaveCell}
                    />
                  </div>
                )}
              </div>
            </>
          )}
        </main>
      )}

      {modalMode && (
        <JourneyModal
          mode={modalMode}
          initialJourney={modalMode === 'edit' ? journeyView?.journey : null}
          saving={savingJourney}
          error={modalError}
          onClose={() => {
            const returnFocusTo = modalMode === 'edit' ? editJourneyBtnRef : newJourneyBtnRef;
            setModalMode(null);
            setModalError(null);
            setTimeout(() => returnFocusTo.current?.focus(), 0);
          }}
          onSubmit={handleJourneySubmit}
        />
      )}
    </div>
  );
}
