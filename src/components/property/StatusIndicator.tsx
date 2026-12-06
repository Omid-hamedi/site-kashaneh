import React from 'react';
import { statusLabel, toPersianDigits } from '../../lib/formatters';
import { cn } from '../../lib/utils';
import type { PropertyStatus } from '../../types/kashaneh';

interface StatusIndicatorProps {
  status: PropertyStatus;
  countdownDays?: number;
}

export function StatusIndicator({ status, countdownDays }: StatusIndicatorProps) {
  const styles: Record<PropertyStatus, { dot: string; text: string; bg: string }> = {
    active: {
      dot: 'bg-emerald-600 dark:bg-emerald-400',
      text: 'text-emerald-800 dark:text-emerald-300',
      bg: 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-900/60',
    },
    inactive: {
      dot: 'bg-slate-400 dark:bg-slate-500',
      text: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 border-slate-200 dark:bg-slate-800/50 dark:border-slate-700',
    },
    sold: {
      dot: 'bg-rose-600 dark:bg-rose-400',
      text: 'text-rose-800 dark:text-rose-300',
      bg: 'bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:border-rose-900/60',
    },
    rented: {
      dot: 'bg-rose-600 dark:bg-rose-400',
      text: 'text-rose-800 dark:text-rose-300',
      bg: 'bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:border-rose-900/60',
    },
    pending_deletion: {
      dot: 'bg-orange-500 dark:bg-orange-400',
      text: 'text-orange-800 dark:text-orange-300',
      bg: 'bg-orange-50 border-orange-200 dark:bg-orange-950/40 dark:border-orange-900/60',
    },
    archived: {
      dot: 'bg-slate-400 dark:bg-slate-500',
      text: 'text-slate-600 dark:text-slate-400',
      bg: 'bg-slate-100 border-slate-200 dark:bg-slate-900 dark:border-slate-800',
    },
  };

  const current = styles[status] ?? styles.inactive;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-xs font-semibold',
        current.bg,
        current.text
      )}
    >
      <span className={cn('h-2 w-2 rounded-xs shrink-0', current.dot)} aria-hidden="true" />
      <span>
        {statusLabel(status)}
        {status === 'pending_deletion' && countdownDays
          ? ` (${toPersianDigits(countdownDays)} روز باقی مانده)`
          : ''}
      </span>
    </span>
  );
}
