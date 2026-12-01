import React, { useEffect, useState } from 'react';
import { invoke, router } from '@forge/bridge';
import {
  formatShortTimestamp,
  type AccessibleJiraIssue,
  type EvaluatedCell,
  type EvidenceLink,
  type JourneyStep,
  type LiveJiraIssue,
  type ManualOutcome,
  type TestingMethod
} from '../types';
import { StatusBadge } from './StatusBadge';

interface CellDetailsPanelProps {
  step: JourneyStep;
  stepNumber: number;
  method: TestingMethod;
  evaluatedCell: EvaluatedCell;
  liveIssues: Record<string, LiveJiraIssue>;
  canEdit: boolean;
  saving: boolean;
  saveError: string | null;
  saveSuccess: string | null;
  onSaveCell: (params: {
    manualOutcome: ManualOutcome;
    confirmHumanTest: boolean;
    testScope: string;
    notes: string;
    evidenceLinks: EvidenceLink[];
    linkedIssueKeys: string[];
  }) => Promise<void>;
}

const ISSUE_KEY_REGEX = /^[A-Z][A-Z0-9_]+-\d+$/;

export function CellDetailsPanel({
  step,
  stepNumber,
  method,
  evaluatedCell,
  liveIssues,
  canEdit,
  saving,
  saveError,
  saveSuccess,
  onSaveCell
}: CellDetailsPanelProps): React.ReactElement {
  const { record } = evaluatedCell;

  const [manualOutcome, setManualOutcome] = useState<ManualOutcome>(record.manualOutcome);
  const [testScope, setTestScope] = useState(record.testScope);
  const [notes, setNotes] = useState(record.notes);
  const [evidenceLinks, setEvidenceLinks] = useState<EvidenceLink[]>(record.evidenceLinks);
  const [linkedIssueKeys, setLinkedIssueKeys] = useState<string[]>(record.linkedIssueKeys);

  // Add evidence form
  const [newEvidenceLabel, setNewEvidenceLabel] = useState('');
  const [newEvidenceUrl, setNewEvidenceUrl] = useState('');
  const [evidenceError, setEvidenceError] = useState<string | null>(null);

  // Add Jira issue UI
  const [issueKeyInput, setIssueKeyInput] = useState('');
  const [issueInputError, setIssueInputError] = useState<string | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchingIssues, setSearchingIssues] = useState(false);
  const [searchResults, setSearchResults] = useState<AccessibleJiraIssue[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Sync draft form whenever user selects a different cell or fresh server data arrives
  useEffect(() => {
    setManualOutcome(record.manualOutcome);
    setTestScope(record.testScope);
    setNotes(record.notes);
    setEvidenceLinks(record.evidenceLinks);
    setLinkedIssueKeys(record.linkedIssueKeys);
    setEvidenceError(null);
    setIssueInputError(null);
  }, [evaluatedCell.cellKey, record.updatedAt, record.manualOutcome, record.linkedIssueKeys.join(',')]);

  async function runIssueSearch(query: string) {
    setSearchingIssues(true);
    setSearchError(null);
    try {
      const res = await invoke<{
        ok: boolean;
        issues: AccessibleJiraIssue[];
        error?: string;
      }>('searchProjectIssues', { query });
      if (!res.ok) {
        setSearchError(res.error ?? 'Could not search Jira issues.');
        setSearchResults([]);
      } else {
        setSearchResults(res.issues ?? []);
      }
    } catch {
      setSearchError('Unable to reach Jira issue search.');
    } finally {
      setSearchingIssues(false);
    }
  }

  function handleOpenPicker() {
    const next = !showPicker;
    setShowPicker(next);
    if (next && searchResults.length === 0) {
      void runIssueSearch('');
    }
  }

  function handleAddIssueKey(rawKey: string) {
    setIssueInputError(null);
    const cleaned = rawKey.trim().toUpperCase();
    if (!cleaned) return;
    if (!ISSUE_KEY_REGEX.test(cleaned)) {
      setIssueInputError('Use a valid Jira issue key format, such as CLSD-5.');
      return;
    }
    if (linkedIssueKeys.includes(cleaned)) {
      setIssueInputError(`${cleaned} is already linked to this cell.`);
      return;
    }
    setLinkedIssueKeys((prev) => [...prev, cleaned]);
    setIssueKeyInput('');
  }

  function handleRemoveIssueKey(key: string) {
    setLinkedIssueKeys((prev) => prev.filter((k) => k !== key));
  }

  function handleAddEvidence() {
    setEvidenceError(null);
    const urlStr = newEvidenceUrl.trim();
    if (!urlStr) {
      setEvidenceError('Enter an https:// URL for the evidence link.');
      return;
    }
    try {
      const parsed = new URL(urlStr);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        setEvidenceError('Only http:// and https:// links are allowed.');
        return;
      }
      setEvidenceLinks((prev) => [
        ...prev,
        {
          label: newEvidenceLabel.trim() || parsed.hostname,
          url: parsed.toString()
        }
      ]);
      setNewEvidenceLabel('');
      setNewEvidenceUrl('');
    } catch {
      setEvidenceError('Enter a valid URL starting with https://');
    }
  }

  function handleRemoveEvidence(index: number) {
    setEvidenceLinks((prev) => prev.filter((_, i) => i !== index));
  }

  function openExternalOrJira(pathOrUrl: string) {
    void router.open(pathOrUrl);
  }

  async function submitSave(outcomeOverride?: ManualOutcome, confirmRetest = false) {
    await onSaveCell({
      manualOutcome: outcomeOverride ?? manualOutcome,
      confirmHumanTest: confirmRetest,
      testScope,
      notes,
      evidenceLinks,
      linkedIssueKeys
    });
  }

  const isRetestNeeded = evaluatedCell.displayState === 'RETEST_NEEDED';

  return (
    <aside className="details-panel" aria-labelledby="details-panel-heading">
      <div className="details-header">
        <p className="details-eyebrow">
          Step {stepNumber} · {method.label}
        </p>
        <h2 id="details-panel-heading" className="details-title">
          {step.title}
        </h2>
        <p className="details-method-desc">{method.description}</p>
      </div>

      <div className="status-explanation-card">
        <div className="status-explanation-top">
          <StatusBadge state={evaluatedCell.displayState} />
          <span className="timestamp-text">
            Last human test: {formatShortTimestamp(record.testedAt)}
          </span>
        </div>

        <ul className="reason-list">
          {evaluatedCell.reasons.map((reason, idx) => (
            <li key={idx}>{reason}</li>
          ))}
        </ul>

        {isRetestNeeded && canEdit && (
          <div className="retest-callout" role="region" aria-label="Human retest verification">
            <p>
              <strong>Human retest required:</strong> A Jira issue moved to Done, which never
              automatically marks this step Passed. After retesting with {method.label.toLowerCase()},
              record your verified outcome:
            </p>
            <div className="actions" style={{ marginTop: 8 }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={saving}
                onClick={() => void submitSave('PASSED', true)}
              >
                ✓ Confirm Human Retest — Passed
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={saving}
                onClick={() => void submitSave('FAILED', true)}
              >
                ✕ Still Failing
              </button>
            </div>
          </div>
        )}
      </div>

      {saveError && (
        <div className="alert alert-error" role="alert">
          {saveError}
        </div>
      )}
      {saveSuccess && (
        <div className="alert alert-success" role="status" aria-live="polite">
          {saveSuccess}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitSave(manualOutcome, false);
        }}
        className="details-form"
      >
        <fieldset className="outcome-fieldset" disabled={!canEdit || saving}>
          <legend>Human-recorded test outcome</legend>
          <div className="outcome-options">
            {(
              [
                { value: 'NOT_TESTED', label: '○ Not tested' },
                { value: 'PASSED', label: '✓ Passed' },
                { value: 'FAILED', label: '✕ Failed' }
              ] as const
            ).map((opt) => (
              <label
                key={opt.value}
                className={`outcome-option${manualOutcome === opt.value ? ' is-selected' : ''}`}
              >
                <input
                  type="radio"
                  name="manualOutcome"
                  value={opt.value}
                  checked={manualOutcome === opt.value}
                  onChange={() => setManualOutcome(opt.value)}
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
          <p className="hint">
            Passed means a person tested this specific step and method under the stated scope. If an
            open or inaccessible Jira issue is linked, that state overrides Passed.
          </p>
        </fieldset>

        <div className="form-group">
          <label htmlFor="cell-scope-input">Test scope &amp; assistive setup</label>
          <input
            id="cell-scope-input"
            type="text"
            value={testScope}
            onChange={(e) => setTestScope(e.target.value)}
            placeholder="e.g. NVDA 2026 + Chrome on Windows, 200% zoom"
            maxLength={200}
            disabled={!canEdit || saving}
          />
          <p className="hint">State what browser, OS, zoom level, or screen reader was actually tested.</p>
        </div>

        <div className="form-group">
          <label htmlFor="cell-notes-input">Observation notes &amp; limitations</label>
          <textarea
            id="cell-notes-input"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Record what worked, what blocked the user, and any untested edge cases."
            maxLength={2000}
            rows={3}
            disabled={!canEdit || saving}
          />
          <p className="hint">
            Visible to anyone who can browse this Jira project. Avoid private customer data.
          </p>
        </div>

        <section className="sub-section" aria-labelledby="linked-issues-heading">
          <div className="sub-section-header">
            <h3 id="linked-issues-heading">Linked Jira Issues ({linkedIssueKeys.length})</h3>
            {canEdit && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleOpenPicker}
                disabled={saving}
              >
                {showPicker ? 'Hide Project Issues' : 'Browse Project Issues'}
              </button>
            )}
          </div>

          {linkedIssueKeys.length === 0 ? (
            <p className="muted-empty">No Jira issues linked to this cell.</p>
          ) : (
            <ul className="linked-issue-list">
              {linkedIssueKeys.map((key) => {
                const live = liveIssues[key];
                const isUnsavedNew = !live;
                return (
                  <li key={key} className="linked-issue-item">
                    <div className="linked-issue-main">
                      {live && live.accessible ? (
                        <>
                          <div className="linked-issue-top">
                            <button
                              type="button"
                              className="issue-key-link"
                              onClick={() => openExternalOrJira(live.browsePath)}
                            >
                              {live.key} ↗
                            </button>
                            <span
                              className={
                                live.statusCategoryKey === 'done'
                                  ? 'jira-cat-pill jira-cat-done'
                                  : 'jira-cat-pill jira-cat-open'
                              }
                            >
                              {live.statusName} ({live.statusCategoryName})
                            </span>
                          </div>
                          <p className="linked-issue-summary">{live.summary}</p>
                        </>
                      ) : isUnsavedNew ? (
                        <div className="linked-issue-top">
                          <span className="issue-key-plain">{key}</span>
                          <span className="jira-cat-pill jira-cat-neutral">
                            Pending save — status loads on save
                          </span>
                        </div>
                      ) : (
                        <>
                          <div className="linked-issue-top">
                            <span className="issue-key-plain">{key}</span>
                            <span className="jira-cat-pill jira-cat-unavailable">
                              ? Access unavailable
                            </span>
                          </div>
                          <p className="linked-issue-summary">{live.message}</p>
                        </>
                      )}
                    </div>

                    {canEdit && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleRemoveIssueKey(key)}
                        disabled={saving}
                        aria-label={`Unlink issue ${key}`}
                      >
                        Unlink
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {canEdit && (
            <div className="inline-add-row">
              <label htmlFor="link-issue-key-input" className="sr-only">
                Jira issue key to link
              </label>
              <input
                id="link-issue-key-input"
                type="text"
                value={issueKeyInput}
                onChange={(e) => setIssueKeyInput(e.target.value)}
                placeholder="Type issue key (e.g. CLSD-5)"
                disabled={saving}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddIssueKey(issueKeyInput);
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleAddIssueKey(issueKeyInput)}
                disabled={saving || !issueKeyInput.trim()}
              >
                + Link Key
              </button>
            </div>
          )}

          {issueInputError && (
            <p className="field-error" role="alert">
              {issueInputError}
            </p>
          )}

          {canEdit && showPicker && (
            <div className="issue-picker">
              <div className="inline-add-row" style={{ marginTop: 0 }}>
                <label htmlFor="picker-search-input" className="sr-only">
                  Search project Jira issues
                </label>
                <input
                  id="picker-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter issues by summary or key…"
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={searchingIssues}
                  onClick={() => void runIssueSearch(searchQuery)}
                >
                  {searchingIssues ? 'Searching…' : 'Search'}
                </button>
              </div>

              {searchError && (
                <p className="field-error" role="alert">
                  {searchError}
                </p>
              )}

              {!searchingIssues && searchResults.length === 0 && !searchError && (
                <p className="muted-empty" style={{ marginTop: 8 }}>
                  No matching accessible issues found.
                </p>
              )}

              {searchResults.length > 0 && (
                <ul className="picker-list">
                  {searchResults.map((issue) => {
                    const alreadyLinked = linkedIssueKeys.includes(issue.key);
                    return (
                      <li key={issue.key} className="picker-item">
                        <div className="picker-item-text">
                          <strong>{issue.key}</strong> · {issue.summary}
                          <span className="picker-status"> ({issue.statusName})</span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={alreadyLinked || saving}
                          onClick={() => handleAddIssueKey(issue.key)}
                        >
                          {alreadyLinked ? 'Linked' : '+ Link'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </section>

        <section className="sub-section" aria-labelledby="evidence-heading">
          <h3 id="evidence-heading">Evidence Links ({evidenceLinks.length})</h3>
          {evidenceLinks.length === 0 ? (
            <p className="muted-empty">No evidence links added yet.</p>
          ) : (
            <ul className="evidence-list">
              {evidenceLinks.map((item, index) => (
                <li key={`${item.url}-${index}`} className="evidence-item">
                  <button
                    type="button"
                    className="issue-key-link"
                    onClick={() => openExternalOrJira(item.url)}
                  >
                    {item.label} ↗
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleRemoveEvidence(index)}
                      disabled={saving}
                      aria-label={`Remove evidence link ${item.label}`}
                    >
                      Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {canEdit && (
            <div className="evidence-add-grid">
              <div>
                <label htmlFor="evidence-label-input" className="sr-only">
                  Evidence label
                </label>
                <input
                  id="evidence-label-input"
                  type="text"
                  value={newEvidenceLabel}
                  onChange={(e) => setNewEvidenceLabel(e.target.value)}
                  placeholder="Label (e.g. Screen reader clip)"
                  maxLength={120}
                  disabled={saving}
                />
              </div>
              <div>
                <label htmlFor="evidence-url-input" className="sr-only">
                  Evidence URL
                </label>
                <input
                  id="evidence-url-input"
                  type="url"
                  value={newEvidenceUrl}
                  onChange={(e) => setNewEvidenceUrl(e.target.value)}
                  placeholder="https://…"
                  disabled={saving}
                />
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleAddEvidence}
                disabled={saving || !newEvidenceUrl.trim()}
              >
                + Add Link
              </button>
            </div>
          )}

          {evidenceError && (
            <p className="field-error" role="alert">
              {evidenceError}
            </p>
          )}
        </section>

        {canEdit && (
          <div className="details-save-bar">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save Cell Changes'}
            </button>
            {manualOutcome === 'PASSED' && evaluatedCell.displayState === 'PASSED' && (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={saving}
                onClick={() => void submitSave('PASSED', true)}
              >
                Record Fresh Human Retest
              </button>
            )}
          </div>
        )}
      </form>
    </aside>
  );
}
