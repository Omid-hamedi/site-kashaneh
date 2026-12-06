import type { ReactNode } from 'react';

export type BadgeVariant = 'gold' | 'navy' | 'success' | 'warning' | 'danger' | 'neutral';

interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  gold: 'bg-amber-500/15 text-amber-800 border-amber-500/30 dark:bg-amber-400/15 dark:text-amber-200 dark:border-amber-400/30',
  navy: 'bg-slate-900/10 text-slate-900 border-slate-900/20 dark:bg-slate-100/10 dark:text-slate-100 dark:border-slate-100/20',
  success: 'bg-emerald-500/15 text-emerald-800 border-emerald-500/30 dark:bg-emerald-400/15 dark:text-emerald-200 dark:border-emerald-400/30',
  warning: 'bg-orange-500/15 text-orange-800 border-orange-500/30 dark:bg-orange-400/15 dark:text-orange-200 dark:border-orange-400/30',
  danger: 'bg-rose-500/15 text-rose-800 border-rose-500/30 dark:bg-rose-400/15 dark:text-rose-200 dark:border-rose-400/30',
  neutral: 'bg-slate-500/10 text-slate-700 border-slate-300 dark:bg-slate-700/40 dark:text-slate-200 dark:border-slate-600',
};

export function Badge({ children, variant = 'neutral', className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${VARIANT_CLASSES[variant]} ${className}`.trim()}
    >
      {children}
    </span>
  );
}
