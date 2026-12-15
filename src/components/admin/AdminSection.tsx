import React, { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils';

export type AdminSectionVariant = 'default' | 'slate' | 'jade' | 'cream' | 'sky' | 'gold';

const CONTAINER_VARIANTS: Record<AdminSectionVariant, string> = {
  default: 'border-slate-200/90 bg-white dark:border-slate-800 dark:bg-[#0B172A]',
  slate: 'border-slate-200 bg-slate-50/75 dark:border-slate-800 dark:bg-[#091426]',
  jade: 'border-emerald-200/80 bg-white dark:border-emerald-900/40 dark:bg-[#0B172A]',
  cream: 'border-amber-200/80 bg-white dark:border-amber-900/40 dark:bg-[#0B172A]',
  gold: 'border-[#C59B27]/35 bg-white dark:border-[#C59B27]/30 dark:bg-[#0B172A]',
  sky: 'border-sky-200/80 bg-white dark:border-sky-900/40 dark:bg-[#0B172A]',
};

const HEADER_VARIANTS: Record<AdminSectionVariant, string> = {
  default: 'bg-white hover:bg-slate-50/80 dark:bg-[#0B172A] dark:hover:bg-[#10203A]/70',
  slate: 'bg-slate-100/70 hover:bg-slate-100 dark:bg-[#081222] dark:hover:bg-[#0E1C33]',
  jade: 'bg-emerald-50/55 hover:bg-emerald-50/85 dark:bg-emerald-950/20 dark:hover:bg-emerald-950/35',
  cream: 'bg-amber-50/60 hover:bg-amber-50/90 dark:bg-amber-950/20 dark:hover:bg-amber-950/35',
  gold: 'bg-[#C59B27]/[0.08] hover:bg-[#C59B27]/[0.13] dark:bg-[#C59B27]/10 dark:hover:bg-[#C59B27]/15',
  sky: 'bg-sky-50/60 hover:bg-sky-50/90 dark:bg-sky-950/20 dark:hover:bg-sky-950/35',
};

const ICON_VARIANTS: Record<AdminSectionVariant, string> = {
  default: 'bg-slate-100 text-[#0B1F3A] dark:bg-[#132642] dark:text-[#E2C265]',
  slate: 'bg-slate-200/80 text-slate-700 dark:bg-[#132642] dark:text-slate-200',
  jade: 'bg-emerald-100 text-[#0E6F5C] dark:bg-emerald-900/40 dark:text-emerald-300',
  cream: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  gold: 'bg-[#C59B27]/20 text-[#9B7716] dark:bg-[#C59B27]/25 dark:text-[#E2C265]',
  sky: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
};

export interface AdminSectionProps {
  id?: string;
  title: string;
  description?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  headerActions?: React.ReactNode;
  defaultOpen?: boolean;
  persistKey?: string;
  variant?: AdminSectionVariant;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

function readStoredOpenState(persistKey: string | undefined, defaultOpen: boolean): boolean {
  if (!persistKey || typeof window === 'undefined') return defaultOpen;
  try {
    const raw = window.localStorage.getItem(`kashaneh_admin_sec:${persistKey}`);
    if (raw === '0') return false;
    if (raw === '1') return true;
  } catch {
    // Ignore storage read errors in restricted contexts
  }
  return defaultOpen;
}

export function AdminSection({
  id,
  title,
  description,
  icon,
  badge,
  headerActions,
  defaultOpen = true,
  persistKey,
  variant = 'default',
  className,
  bodyClassName,
  children,
}: AdminSectionProps) {
  const [isOpen, setIsOpen] = useState<boolean>(() => readStoredOpenState(persistKey, defaultOpen));

  useEffect(() => {
    setIsOpen(readStoredOpenState(persistKey, defaultOpen));
  }, [persistKey, defaultOpen]);

  const handleToggle = () => {
    setIsOpen((prev) => {
      const next = !prev;
      if (persistKey && typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(`kashaneh_admin_sec:${persistKey}`, next ? '1' : '0');
        } catch {
          // Ignore quota/storage errors
        }
      }
      return next;
    });
  };

  return (
    <section
      id={id}
      className={cn(
        'overflow-hidden rounded-2xl border shadow-[0_1px_2px_rgba(11,31,58,0.04)] transition-colors',
        CONTAINER_VARIANTS[variant],
        className
      )}
    >
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5 transition-colors',
          HEADER_VARIANTS[variant]
        )}
      >
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={isOpen}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-right focus:outline-none"
        >
          {icon && (
            <span
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                ICON_VARIANTS[variant]
              )}
            >
              {icon}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-sm font-bold text-[#0B1F3A] sm:text-[15px] dark:text-white">
                {title}
              </h2>
              {badge}
            </div>
            {description && (
              <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
                {description}
              </p>
            )}
          </div>
          <span
            className={cn(
              'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-white/80 text-slate-500 transition-transform duration-200 dark:border-slate-700 dark:bg-[#060F1D]/80 dark:text-slate-300',
              !isOpen && 'rotate-180'
            )}
          >
            <ChevronDown className="h-4 w-4" />
          </span>
        </button>

        {headerActions && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">{headerActions}</div>
        )}
      </div>

      {isOpen && (
        <div
          className={cn(
            'border-t border-slate-200/75 p-4 sm:p-5 dark:border-slate-800/80',
            bodyClassName
          )}
        >
          {children}
        </div>
      )}
    </section>
  );
}
