import React from 'react';
import { cn } from '../../lib/utils';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, hint, id, type, inputMode, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    const resolvedInputMode =
      inputMode ?? (type === 'tel' ? 'tel' : type === 'number' ? 'numeric' : undefined);

    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          type={type}
          inputMode={resolvedInputMode}
          aria-invalid={Boolean(error)}
          className={cn(
            'h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors',
            'border-slate-200 focus:border-[#C59B27] focus:outline-none',
            'dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-[#D4AF37]',
            error && 'border-rose-500 focus:border-rose-500 dark:border-rose-500',
            'disabled:cursor-not-allowed disabled:opacity-60',
            className
          )}
          {...props}
        />
        {error && <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
        {!error && hint && (
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p>
        )}
      </div>
    );
  }
);
Input.displayName = 'Input';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, label, error, id, children, ...props }, ref) => {
    const generatedId = React.useId();
    const selectId = id ?? generatedId;

    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={selectId}
            className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            {label}
          </label>
        )}
        <select
          ref={ref}
          id={selectId}
          aria-invalid={Boolean(error)}
          className={cn(
            'h-11 w-full rounded-xl border bg-white px-3 text-sm text-slate-900 transition-colors',
            'border-slate-200 focus:border-[#C59B27] focus:outline-none',
            'dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-100 dark:focus:border-[#D4AF37]',
            error && 'border-rose-500',
            className
          )}
          {...props}
        >
          {children}
        </select>
        {error && <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      </div>
    );
  }
);
Select.displayName = 'Select';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, error, id, ...props }, ref) => {
    const generatedId = React.useId();
    const areaId = id ?? generatedId;

    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={areaId}
            className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={areaId}
          aria-invalid={Boolean(error)}
          className={cn(
            'w-full rounded-xl border bg-white p-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors',
            'border-slate-200 focus:border-[#C59B27] focus:outline-none',
            'dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-[#D4AF37]',
            error && 'border-rose-500',
            className
          )}
          {...props}
        />
        {error && <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      </div>
    );
  }
);
Textarea.displayName = 'Textarea';

import {
  formatCommaSeparatedDigits,
  numberToPersianWords,
  toEnglishDigits,
  toPersianDigits,
} from '../../lib/formatters';

export interface FormattedPriceInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  label?: string;
  error?: string;
  hint?: string;
  value: string | number | null | undefined;
  onValueChange: (numericValue: string) => void;
  unitWord?: string;
  showWords?: boolean;
  compact?: boolean;
}

export const FormattedPriceInput = React.forwardRef<HTMLInputElement, FormattedPriceInputProps>(
  (
    {
      className,
      label,
      error,
      hint,
      id,
      value,
      onValueChange,
      unitWord = 'تومان',
      showWords = true,
      compact = false,
      placeholder = '۰',
      ...props
    },
    ref
  ) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    const internalRef = React.useRef<HTMLInputElement | null>(null);

    const setCombinedRef = React.useCallback(
      (node: HTMLInputElement | null) => {
        internalRef.current = node;
        if (typeof ref === 'function') {
          ref(node);
        } else if (ref) {
          ref.current = node;
        }
      },
      [ref]
    );

    const rawDigits = React.useMemo(() => {
      if (value === null || value === undefined || value === '') return '';
      const cleaned = toEnglishDigits(String(value)).replace(/[^\d]/g, '');
      if (!cleaned) return '';
      return cleaned.replace(/^0+(?=\d)/, '');
    }, [value]);

    const displayValue = React.useMemo(() => {
      if (!rawDigits) return '';
      return toPersianDigits(formatCommaSeparatedDigits(rawDigits));
    }, [rawDigits]);

    const numericAmount = rawDigits ? Number(rawDigits) : 0;
    const persianWords =
      showWords && numericAmount > 0 ? numberToPersianWords(rawDigits) : '';

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const inputEl = e.target;
      const rawInput = inputEl.value;
      const selStart = inputEl.selectionStart ?? rawInput.length;
      const digitsBeforeCursor = toEnglishDigits(rawInput.slice(0, selStart)).replace(/[^\d]/g, '').length;

      const asciiDigits = toEnglishDigits(rawInput).replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
      onValueChange(asciiDigits);

      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          const el = internalRef.current;
          if (!el) return;
          const nextFormatted = asciiDigits ? toPersianDigits(formatCommaSeparatedDigits(asciiDigits)) : '';
          if (digitsBeforeCursor <= 0) {
            el.setSelectionRange(0, 0);
            return;
          }
          let count = 0;
          let targetPos = nextFormatted.length;
          for (let i = 0; i < nextFormatted.length; i += 1) {
            if (/[\d۰-۹]/.test(nextFormatted[i])) {
              count += 1;
              if (count === digitsBeforeCursor) {
                targetPos = i + 1;
                break;
              }
            }
          }
          el.setSelectionRange(targetPos, targetPos);
        });
      }
    };

    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            {label}
          </label>
        )}
        <input
          ref={setCombinedRef}
          id={inputId}
          type="text"
          inputMode="numeric"
          dir="ltr"
          aria-invalid={Boolean(error)}
          value={displayValue}
          onChange={handleChange}
          placeholder={placeholder}
          className={cn(
            compact ? 'h-9 rounded-lg px-2.5 text-xs' : 'h-11 rounded-xl px-3.5 text-sm',
            'w-full border bg-white text-left font-medium tabular-nums text-slate-900 placeholder:text-slate-400 transition-colors',
            'border-slate-200 focus:border-[#C59B27] focus:outline-none',
            'dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-[#D4AF37]',
            error && 'border-rose-500 focus:border-rose-500 dark:border-rose-500',
            'disabled:cursor-not-allowed disabled:opacity-60',
            className
          )}
          {...props}
        />
        {error && <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
        {!error && persianWords && (
          <p
            className={cn(
              'mt-1 leading-5 font-medium text-emerald-700 dark:text-emerald-400',
              compact ? 'text-[10px]' : 'text-[11px]'
            )}
          >
            {persianWords} {unitWord}
          </p>
        )}
        {!error && !persianWords && hint && (
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p>
        )}
      </div>
    );
  }
);
FormattedPriceInput.displayName = 'FormattedPriceInput';
