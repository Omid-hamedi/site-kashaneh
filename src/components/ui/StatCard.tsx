import React from 'react';
import { cn } from '../../lib/utils';

interface StatCardProps {
  label: string;
  value: string | number;
  note?: string;
  icon?: React.ReactNode;
  tone?: 'default' | 'emerald' | 'rose' | 'amber' | 'gold';
  className?: string;
}

export function StatCard({
  label,
  value,
  note,
  icon,
  tone = 'default',
  className,
}: StatCardProps) {
  const noteColors = {
    default: 'text-slate-500 dark:text-slate-400',
    emerald: 'text-emerald-700 dark:text-emerald-400',
    rose: 'text-rose-700 dark:text-rose-400',
    amber: 'text-amber-700 dark:text-amber-400',
    gold: 'text-[#B4881E] dark:text-[#D4AF37]',
  }[tone];

  return (
    <div
      className={cn(
        'rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]',
        className
      )}
    >
      <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
        <span className="text-xs font-medium">{label}</span>
        {icon}
      </div>
      <p className="mt-3 text-2xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
        {value}
      </p>
      {note && <p className={cn('mt-1 text-xs tabular-nums', noteColors)}>{note}</p>}
    </div>
  );
}
