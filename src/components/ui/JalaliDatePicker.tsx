import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  const today = useMemo(() => todayJalali(), []);
  const selected = useMemo(() => parseGregorianISOToJalali(value), [value]);

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState<number>(selected?.jy ?? today.jy);
  const [viewMonth, setViewMonth] = useState<number>(selected?.jm ?? today.jm);

  useEffect(() => {
    if (selected) {
      setViewYear(selected.jy);
      setViewMonth(selected.jm);
    }
  }, [selected?.jy, selected?.jm]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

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

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label ? (
        <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-slate-600">
          {label}
        </label>
      ) : null}

      <div className="relative flex items-center">
        <button
          id={id}
          type="button"
          disabled={disabled}
          onClick={() => !disabled && setOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-right text-sm text-[#0B1F3A] transition hover:border-[#C59B27] focus:border-[#0B1F3A] focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50"
        >
          <span className="flex items-center gap-2 truncate">
            <Calendar className="h-4 w-4 shrink-0 text-[#C59B27]" />
            <span className={value ? 'font-medium text-[#0B1F3A]' : 'text-slate-400'}>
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
            className="absolute left-2 inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      {open ? (
        <div
          dir="rtl"
          className="absolute right-0 top-full z-50 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl sm:w-80"
        >
          <div className="mb-3 flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="ماه قبل"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-[#0B1F3A]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            <div className="flex flex-1 items-center justify-center gap-1.5">
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                aria-label="انتخاب ماه شمسی"
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-[#0B1F3A] focus:border-[#0B1F3A] focus:outline-none"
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
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-[#0B1F3A] focus:border-[#0B1F3A] focus:outline-none"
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
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-[#0B1F3A]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>

          <div className="mb-1.5 grid grid-cols-7 gap-1 text-center">
            {JALALI_WEEKDAY_SHORT.map((wd) => (
              <div key={wd} className="py-1 text-[11px] font-bold text-slate-500">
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
                      ? 'bg-[#0B1F3A] font-bold text-white shadow-sm'
                      : isToday
                        ? 'border border-[#C59B27] bg-[#C59B27]/10 font-bold text-[#0B1F3A]'
                        : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {toPersianDigitsInline(day)}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
            <button
              type="button"
              onClick={handleSelectToday}
              className="rounded-lg bg-[#0B1F3A]/5 px-2.5 py-1 text-xs font-semibold text-[#0B1F3A] transition hover:bg-[#0B1F3A] hover:text-white"
            >
              امروز
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg px-2.5 py-1 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            >
              بستن
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default JalaliDatePicker;
