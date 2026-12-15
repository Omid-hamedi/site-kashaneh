import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  JALALI_MONTH_NAMES,
  JALALI_WEEKDAY_SHORT,
  formatJalaliDate,
  jalaliMonthDays,
  jalaliToGregorianISO,
  jalaliWeekdayIndex,
  parseGregorianISOToJalali,
  todayJalali,
  toPersianDigitsInline,
} from '../../lib/jalali';

interface JalaliDatePickerProps {
  value: string; // Gregorian ISO YYYY-MM-DD or ''
  onChange: (gregorianIso: string) => void;
  placeholder?: string;
  label?: string;
  id?: string;
  className?: string;
  disabled?: boolean;
  clearable?: boolean;
}

interface PopupCoords {
  top: number;
  left: number;
  width: number;
}

const ESTIMATED_POPUP_HEIGHT = 340;
const VIEWPORT_PADDING = 8;

export const JalaliDatePicker: React.FC<JalaliDatePickerProps> = ({
  value,
  onChange,
  placeholder = 'انتخاب تاریخ شمسی',
  label,
  id,
  className = '',
  disabled = false,
  clearable = true,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  const today = useMemo(() => todayJalali(), []);
  const selected = useMemo(() => parseGregorianISOToJalali(value), [value]);

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState<number>(selected?.jy ?? today.jy);
  const [viewMonth, setViewMonth] = useState<number>(selected?.jm ?? today.jm);
  const [coords, setCoords] = useState<PopupCoords>({ top: 0, left: 0, width: 304 });

  useEffect(() => {
    if (selected) {
      setViewYear(selected.jy);
      setViewMonth(selected.jm);
    }
  }, [selected?.jy, selected?.jm]);

  const updatePopupPosition = useCallback(() => {
    if (!triggerRef.current || typeof window === 'undefined') return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const desiredWidth = Math.min(320, Math.max(272, viewportW - VIEWPORT_PADDING * 2));
    const actualHeight = popupRef.current?.offsetHeight || ESTIMATED_POPUP_HEIGHT;

    const spaceBelow = viewportH - rect.bottom - VIEWPORT_PADDING;
    const spaceAbove = rect.top - VIEWPORT_PADDING;

    let top: number;
    if (spaceBelow >= actualHeight || spaceBelow >= spaceAbove) {
      top = Math.min(rect.bottom + 6, viewportH - actualHeight - VIEWPORT_PADDING);
    } else {
      top = Math.max(VIEWPORT_PADDING, rect.top - actualHeight - 6);
    }
    top = Math.max(VIEWPORT_PADDING, top);

    // Align right edge to trigger right edge (RTL friendly), clamped within viewport
    let left = rect.right - desiredWidth;
    if (left < VIEWPORT_PADDING) {
      left = Math.min(rect.left, viewportW - desiredWidth - VIEWPORT_PADDING);
    }
    if (left + desiredWidth > viewportW - VIEWPORT_PADDING) {
      left = viewportW - desiredWidth - VIEWPORT_PADDING;
    }
    left = Math.max(VIEWPORT_PADDING, left);

    setCoords({ top, left, width: desiredWidth });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePopupPosition();
  }, [open, viewYear, viewMonth, updatePopupPosition]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      const inContainer = containerRef.current?.contains(target);
      const inPopup = popupRef.current?.contains(target);
      if (!inContainer && !inPopup) {
        setOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const handleReposition = () => {
      updatePopupPosition();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [open, updatePopupPosition]);

  const daysInMonth = useMemo(() => jalaliMonthDays(viewYear, viewMonth), [viewYear, viewMonth]);
  const startWeekday = useMemo(() => jalaliWeekdayIndex(viewYear, viewMonth, 1), [viewYear, viewMonth]);

  const yearsRange = useMemo(() => {
    const start = today.jy - 15;
    const end = today.jy + 10;
    const arr: number[] = [];
    for (let y = end; y >= start; y -= 1) arr.push(y);
    return arr;
  }, [today.jy]);

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDay = (day: number) => {
    const iso = jalaliToGregorianISO(viewYear, viewMonth, day);
    onChange(iso);
    setOpen(false);
  };

  const handleSelectToday = () => {
    setViewYear(today.jy);
    setViewMonth(today.jm);
    onChange(jalaliToGregorianISO(today.jy, today.jm, today.jd));
    setOpen(false);
  };

  const cells: Array<number | null> = [];
  for (let i = 0; i < startWeekday; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);

  const popupContent =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={popupRef}
            dir="rtl"
            role="dialog"
            aria-label="تقویم شمسی"
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              zIndex: 9999,
            }}
            className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xl dark:border-slate-700 dark:bg-[#0B172A]"
          >
            <div className="mb-3 flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="ماه قبل"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-[#0B1F3A] dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              <div className="flex flex-1 items-center justify-center gap-1.5">
                <select
                  value={viewMonth}
                  onChange={(e) => setViewMonth(Number(e.target.value))}
                  aria-label="انتخاب ماه شمسی"
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-[#0B1F3A] focus:border-[#0B1F3A] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {JALALI_MONTH_NAMES.map((name, idx) => (
                    <option key={name} value={idx + 1}>
                      {name}
                    </option>
                  ))}
                </select>

                <select
                  value={viewYear}
                  onChange={(e) => setViewYear(Number(e.target.value))}
                  aria-label="انتخاب سال شمسی"
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-[#0B1F3A] focus:border-[#0B1F3A] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {yearsRange.map((y) => (
                    <option key={y} value={y}>
                      {toPersianDigitsInline(y)}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="ماه بعد"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-[#0B1F3A] dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-1.5 grid grid-cols-7 gap-1 text-center">
              {JALALI_WEEKDAY_SHORT.map((wd) => (
                <div key={wd} className="py-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {cells.map((day, index) => {
                if (!day) return <div key={`empty-${index}`} className="h-8" />;
                const isToday =
                  viewYear === today.jy && viewMonth === today.jm && day === today.jd;
                const isSelected =
                  selected &&
                  viewYear === selected.jy &&
                  viewMonth === selected.jm &&
                  day === selected.jd;

                return (
                  <button
                    key={`day-${day}`}
                    type="button"
                    onClick={() => handleSelectDay(day)}
                    className={`flex h-8 w-full items-center justify-center rounded-lg text-xs font-medium transition ${
                      isSelected
                        ? 'bg-[#0B1F3A] font-bold text-white shadow-sm dark:bg-[#C59B27] dark:text-[#061121]'
                        : isToday
                          ? 'border border-[#C59B27] bg-[#C59B27]/10 font-bold text-[#0B1F3A] dark:text-[#E2C265]'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    {toPersianDigitsInline(day)}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-slate-800">
              <button
                type="button"
                onClick={handleSelectToday}
                className="rounded-lg bg-[#0B1F3A]/5 px-2.5 py-1 text-xs font-semibold text-[#0B1F3A] transition hover:bg-[#0B1F3A] hover:text-white dark:bg-[#C59B27]/15 dark:text-[#E2C265] dark:hover:bg-[#C59B27] dark:hover:text-[#061121]"
              >
                امروز
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg px-2.5 py-1 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                بستن
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label ? (
        <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
          {label}
        </label>
      ) : null}

      <div className="relative flex items-center">
        <button
          ref={triggerRef}
          id={id}
          type="button"
          disabled={disabled}
          onClick={() => !disabled && setOpen((v) => !v)}
          className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-right text-sm text-[#0B1F3A] transition hover:border-[#C59B27] focus:border-[#0B1F3A] focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-[#C59B27]"
        >
          <span className="flex items-center gap-2 truncate pl-6">
            <Calendar className="h-4 w-4 shrink-0 text-[#C59B27]" />
            <span className={value ? 'font-medium text-[#0B1F3A] dark:text-white' : 'text-slate-400'}>
              {value ? `${formatJalaliDate(value, 'numeric')} (${formatJalaliDate(value, 'long')})` : placeholder}
            </span>
          </span>
        </button>

        {clearable && value && !disabled ? (
          <button
            type="button"
            title="پاک کردن تاریخ"
            aria-label="پاک کردن تاریخ"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            className="absolute left-2 inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      {popupContent}
    </div>
  );
};

export default JalaliDatePicker;
