import React, { useEffect, useState } from 'react';
import {
  formatCommaSeparatedDigits,
  formatNumberFa,
  formatToman,
  numberToPersianWords,
  parseNumericInput,
  toPersianDigits,
} from '../../lib/formatters';
import { cn } from '../../lib/utils';

interface DualRangeSliderProps {
  label: string;
  min: number;
  max: number;
  step: number;
  valueMin: number;
  valueMax: number;
  onChange: (nextMin: number, nextMax: number) => void;
  minLabel?: string;
  maxLabel?: string;
  unitLabel?: string;
  isCurrency?: boolean;
  isPlainNumber?: boolean;
  formatValue?: (val: number) => string;
  className?: string;
}

export function DualRangeSlider({
  label,
  min,
  max,
  step,
  valueMin,
  valueMax,
  onChange,
  minLabel = 'حداقل',
  maxLabel = 'حداکثر',
  unitLabel,
  isCurrency = false,
  isPlainNumber = false,
  formatValue,
  className,
}: DualRangeSliderProps) {
  const safeMax = Math.max(max, min + step);
  const hasOrderError = valueMin > valueMax;

  // Clamp visual thumb coordinates independently so typing never causes thumb overflow or broken bars
  const visualMin = Math.max(min, Math.min(safeMax, valueMin));
  const visualMax = Math.max(visualMin, Math.min(safeMax, valueMax));
  const minPct = ((visualMin - min) / (safeMax - min)) * 100;
  const maxPct = ((visualMax - min) / (safeMax - min)) * 100;

  const formatDisplayInput = (val: number): string => {
    if (!Number.isFinite(val)) return '';
    return isPlainNumber ? toPersianDigits(Math.round(val)) : formatNumberFa(val);
  };

  const formatPreview = (val: number): string => {
    if (formatValue) return formatValue(val);
    if (isCurrency) {
      return val <= 0 ? '۰ تومان' : formatToman(val);
    }
    if (unitLabel) {
      return `${formatDisplayInput(val)} ${unitLabel}`;
    }
    return formatDisplayInput(val);
  };

  const [focusedField, setFocusedField] = useState<'min' | 'max' | null>(null);
  const [minDraft, setMinDraft] = useState<string>(() => formatDisplayInput(valueMin));
  const [maxDraft, setMaxDraft] = useState<string>(() => formatDisplayInput(valueMax));

  useEffect(() => {
    if (focusedField !== 'min') {
      setMinDraft(formatDisplayInput(valueMin));
    }
  }, [valueMin, focusedField, isPlainNumber]);

  useEffect(() => {
    if (focusedField !== 'max') {
      setMaxDraft(formatDisplayInput(valueMax));
    }
  }, [valueMax, focusedField, isPlainNumber]);

  const handleMinTextChange = (raw: string) => {
    const parsed = parseNumericInput(raw);
    if (parsed !== null) {
      const bounded = Math.max(0, parsed);
      setMinDraft(
        isPlainNumber
          ? toPersianDigits(String(bounded))
          : toPersianDigits(formatCommaSeparatedDigits(bounded))
      );
      onChange(bounded, valueMax);
    } else {
      setMinDraft('');
    }
  };

  const handleMaxTextChange = (raw: string) => {
    const parsed = parseNumericInput(raw);
    if (parsed !== null) {
      const bounded = Math.max(0, parsed);
      setMaxDraft(
        isPlainNumber
          ? toPersianDigits(String(bounded))
          : toPersianDigits(formatCommaSeparatedDigits(bounded))
      );
      onChange(valueMin, bounded);
    } else {
      setMaxDraft('');
    }
  };

  const handleMinBlur = () => {
    setFocusedField(null);
    const parsed = parseNumericInput(minDraft);
    const finalMin = parsed === null ? min : Math.max(min, parsed);
    if (finalMin !== valueMin) {
      onChange(finalMin, valueMax);
    }
    setMinDraft(formatDisplayInput(finalMin));
  };

  const handleMaxBlur = () => {
    setFocusedField(null);
    const parsed = parseNumericInput(maxDraft);
    const finalMax = parsed === null ? safeMax : Math.min(safeMax * 5, Math.max(min, parsed));
    if (finalMax !== valueMax) {
      onChange(valueMin, finalMax);
    }
    setMaxDraft(formatDisplayInput(finalMax));
  };

  return (
    <div className={cn('min-w-0 space-y-3', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#0B1F3A] dark:text-slate-100">{label}</span>
        {unitLabel && (
          <span className="shrink-0 text-[11px] font-medium text-slate-400 dark:text-slate-500">
            ({unitLabel})
          </span>
        )}
      </div>

      {/* Strict Standard Order: 1. Minimum first, 2. Maximum second — full-width stacked inside sidebar so numbers NEVER overflow */}
      <div className="space-y-2.5">
        <div
          className={cn(
            'min-w-0 overflow-hidden rounded-xl border bg-slate-50/90 p-2.5 transition-colors dark:bg-[#060F1D]',
            hasOrderError
              ? 'border-rose-400 dark:border-rose-600'
              : 'border-slate-200 focus-within:border-[#C59B27] dark:border-slate-700'
          )}
        >
          <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
            <label
              htmlFor={`min-input-${label}`}
              className="font-semibold text-slate-600 dark:text-slate-300"
            >
              {minLabel}
            </label>
            <span className="truncate font-medium text-[#B4881E] tabular-nums dark:text-[#D4AF37]">
              {formatPreview(valueMin)}
            </span>
          </div>
          <div className="flex min-w-0 items-center gap-1.5">
            <input
              id={`min-input-${label}`}
              type="text"
              inputMode="numeric"
              dir="ltr"
              value={minDraft}
              onFocus={() => {
                setFocusedField('min');
                setMinDraft(formatDisplayInput(valueMin));
              }}
              onChange={(e) => handleMinTextChange(e.target.value)}
              onBlur={handleMinBlur}
              placeholder={String(min)}
              className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs font-bold text-[#0B1F3A] tabular-nums focus:border-[#0B1F3A] focus:outline-none dark:border-slate-700 dark:bg-[#0B172A] dark:text-white dark:focus:border-[#C59B27]"
            />
            {unitLabel && (
              <span className="shrink-0 text-[10px] font-medium text-slate-400">{unitLabel}</span>
            )}
          </div>
          {isCurrency && valueMin > 0 && (
            <p className="mt-1 truncate text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
              {numberToPersianWords(valueMin)} تومان
            </p>
          )}
        </div>

        <div
          className={cn(
            'min-w-0 overflow-hidden rounded-xl border bg-slate-50/90 p-2.5 transition-colors dark:bg-[#060F1D]',
            hasOrderError
              ? 'border-rose-400 dark:border-rose-600'
              : 'border-slate-200 focus-within:border-[#C59B27] dark:border-slate-700'
          )}
        >
          <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
            <label
              htmlFor={`max-input-${label}`}
              className="font-semibold text-slate-600 dark:text-slate-300"
            >
              {maxLabel}
            </label>
            <span className="truncate font-medium text-[#B4881E] tabular-nums dark:text-[#D4AF37]">
              {formatPreview(valueMax)}
            </span>
          </div>
          <div className="flex min-w-0 items-center gap-1.5">
            <input
              id={`max-input-${label}`}
              type="text"
              inputMode="numeric"
              dir="ltr"
              value={maxDraft}
              onFocus={() => {
                setFocusedField('max');
                setMaxDraft(formatDisplayInput(valueMax));
              }}
              onChange={(e) => handleMaxTextChange(e.target.value)}
              onBlur={handleMaxBlur}
              placeholder={String(safeMax)}
              className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs font-bold text-[#0B1F3A] tabular-nums focus:border-[#0B1F3A] focus:outline-none dark:border-slate-700 dark:bg-[#0B172A] dark:text-white dark:focus:border-[#C59B27]"
            />
            {unitLabel && (
              <span className="shrink-0 text-[10px] font-medium text-slate-400">{unitLabel}</span>
            )}
          </div>
          {isCurrency && valueMax > 0 && (
            <p className="mt-1 truncate text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
              {numberToPersianWords(valueMax)} تومان
            </p>
          )}
        </div>
      </div>

      {hasOrderError && (
        <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
          مقدار {minLabel} نمی تواند از مقدار {maxLabel} بیشتر باشد.
        </p>
      )}

      {/* RTL Dual-Thumb Slider: right side = minimum, left side = maximum */}
      <div className="space-y-1">
        <div dir="rtl" className="relative mx-1 flex h-7 items-center select-none">
          <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800" />
          <div
            className="absolute h-1.5 rounded-full bg-[#C59B27]"
            style={{
              right: `${minPct}%`,
              width: `${Math.max(0, maxPct - minPct)}%`,
            }}
          />
          <input
            type="range"
            dir="rtl"
            aria-label={minLabel}
            min={min}
            max={safeMax}
            step={step}
            value={visualMin}
            onChange={(e) => {
              const next = Number(e.target.value);
              const clamped = Math.min(next, visualMax);
              setFocusedField(null);
              onChange(clamped, Math.max(clamped, visualMax));
            }}
            className="dual-range-input pointer-events-none absolute inset-0 w-full appearance-none bg-transparent"
            style={{ zIndex: visualMin > safeMax - (safeMax - min) * 0.15 ? 5 : 3 }}
          />
          <input
            type="range"
            dir="rtl"
            aria-label={maxLabel}
            min={min}
            max={safeMax}
            step={step}
            value={visualMax}
            onChange={(e) => {
              const next = Number(e.target.value);
              const clamped = Math.max(next, visualMin);
              setFocusedField(null);
              onChange(Math.min(visualMin, clamped), clamped);
            }}
            className="dual-range-input pointer-events-none absolute inset-0 w-full appearance-none bg-transparent"
            style={{ zIndex: 4 }}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] text-slate-400">
          <span>کمترین</span>
          <span>بیشترین</span>
        </div>
      </div>
    </div>
  );
}
