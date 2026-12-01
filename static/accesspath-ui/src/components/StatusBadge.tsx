import React from 'react';
import { STATUS_META, type CellDisplayState } from '../types';

interface StatusBadgeProps {
  state: CellDisplayState;
  compact?: boolean;
}

export function StatusBadge({ state, compact = false }: StatusBadgeProps): React.ReactElement {
  const meta = STATUS_META[state];
  return (
    <span className={`${meta.badgeClass}${compact ? ' badge-compact' : ''}`}>
      <span className="badge-icon" aria-hidden="true">
        {meta.icon}
      </span>
      <span>{meta.label}</span>
    </span>
  );
}
