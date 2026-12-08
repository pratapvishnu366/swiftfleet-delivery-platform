import React from 'react';
import { ORDER_STATUS_META, VERIFICATION_META } from '../../utils/format';

export function OrderStatusBadge({ status }) {
  const meta = ORDER_STATUS_META[status] || {
    label: status || 'Unknown',
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    dot: 'bg-slate-400',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${meta.bg} ${meta.text}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}

export function VerificationBadge({ status }) {
  const meta = VERIFICATION_META[status] || {
    label: status || 'Pending',
    bg: 'bg-slate-100',
    text: 'text-slate-700',
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${meta.bg} ${meta.text}`}
    >
      {meta.label}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  const styles = {
    standard: 'bg-slate-100 text-slate-700',
    express: 'bg-blue-50 text-blue-700',
    urgent: 'bg-orange-100 text-orange-700',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold uppercase tracking-wide ${
        styles[priority] || styles.standard
      }`}
    >
      {priority || 'standard'}
    </span>
  );
}
