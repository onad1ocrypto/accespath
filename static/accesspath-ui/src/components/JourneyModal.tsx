import React, { useEffect, useRef, useState } from 'react';
import type { JourneyRecord, JourneyStep } from '../types';

interface JourneyModalProps {
  mode: 'create' | 'edit';
  initialJourney?: JourneyRecord | null;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    description: string;
    steps: JourneyStep[];
  }) => Promise<void>;
}

interface EditableStep {
  id: string;
  title: string;
}

export function JourneyModal({
  mode,
  initialJourney,
  saving,
  error,
  onClose,
  onSubmit
}: JourneyModalProps): React.ReactElement {
  const [name, setName] = useState(
    mode === 'edit' && initialJourney ? initialJourney.name : ''
  );
  const [description, setDescription] = useState(
    mode === 'edit' && initialJourney ? initialJourney.description : ''
  );
  const [steps, setSteps] = useState<EditableStep[]>(() => {
    if (mode === 'edit' && initialJourney && initialJourney.steps.length > 0) {
      return initialJourney.steps.map((s) => ({ id: s.id, title: s.title }));
    }
    return [
      { id: '', title: '' },
      { id: '', title: '' }
    ];
  });
  const [localError, setLocalError] = useState<string | null>(null);

  const modalRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameInputRef.current?.focus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onClose();
        return;
      }

      if (e.key === 'Tab' && modalRef.current) {
        const focusable = modalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, saving]);

  function handleStepChange(index: number, value: string) {
    setSteps((prev) => prev.map((item, i) => (i === index ? { ...item, title: value } : item)));
  }

  function handleAddStep() {
    setSteps((prev) => [...prev, { id: '', title: '' }]);
  }

  function handleMoveStep(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= steps.length) return;
    setSteps((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  }

  function handleRemoveStep(index: number) {
    if (steps.length <= 1) return;
    setSteps((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setLocalError('Please enter a journey name.');
      nameInputRef.current?.focus();
      return;
    }

    const cleanedSteps = steps
      .map((s) => ({ id: s.id, title: s.title.trim() }))
      .filter((s) => s.title.length > 0);

    if (cleanedSteps.length === 0) {
      setLocalError('Add at least one non-empty step to this journey.');
      return;
    }

    await onSubmit({
      name: trimmedName,
      description: description.trim(),
      steps: cleanedSteps
    });
  }

  const displayedError = localError || error;

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) {
          onClose();
        }
      }}
    >
      <div
        ref={modalRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="journey-modal-title"
      >
        <div className="modal-header">
          <h2 id="journey-modal-title">
            {mode === 'create' ? 'Create Accessibility Journey' : 'Edit Journey & Steps'}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            disabled={saving}
            aria-label="Close dialog"
          >
            ✕ Close
          </button>
        </div>

        <form onSubmit={(e) => void handleFormSubmit(e)} className="modal-body">
          {displayedError && (
            <div className="alert alert-error" role="alert">
              {displayedError}
            </div>
          )}

          <div className="form-group">
            <label htmlFor="journey-name-input">Journey name (required)</label>
            <input
              ref={nameInputRef}
              id="journey-name-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Checkout flow"
              maxLength={120}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="journey-desc-input">Description (optional)</label>
            <textarea
              id="journey-desc-input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Briefly describe the user goal and scope of this journey."
              maxLength={500}
              rows={2}
            />
          </div>

          <fieldset className="steps-fieldset">
            <legend>Ordered journey steps</legend>
            <p className="hint" style={{ marginTop: 0, marginBottom: 10 }}>
              Arrange steps in the order a person experiences them. Removing an existing step also
              removes its saved test records for that step.
            </p>

            <ol className="step-editor-list">
              {steps.map((step, index) => (
                <li key={step.id || `new-${index}`} className="step-editor-row">
                  <span className="step-index" aria-hidden="true">
                    {index + 1}.
                  </span>
                  <label className="sr-only" htmlFor={`step-input-${index}`}>
                    Step {index + 1} title
                  </label>
                  <input
                    id={`step-input-${index}`}
                    type="text"
                    value={step.title}
                    onChange={(e) => handleStepChange(index, e.target.value)}
                    placeholder={`Step ${index + 1} (e.g. Enter shipping address)`}
                    maxLength={160}
                  />
                  <div className="step-row-controls">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleMoveStep(index, -1)}
                      disabled={index === 0 || saving}
                      aria-label={`Move step ${index + 1} up`}
                      title="Move up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleMoveStep(index, 1)}
                      disabled={index === steps.length - 1 || saving}
                      aria-label={`Move step ${index + 1} down`}
                      title="Move down"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleRemoveStep(index)}
                      disabled={steps.length <= 1 || saving}
                      aria-label={`Remove step ${index + 1}`}
                      title="Remove step"
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ol>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleAddStep}
              disabled={steps.length >= 30 || saving}
            >
              + Add Step
            </button>
          </fieldset>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving
                ? 'Saving…'
                : mode === 'create'
                  ? 'Create Journey'
                  : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
