import React, { useEffect, useRef, useState } from 'react';
import { Check, Palette, RotateCcw, Save } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { kashanehApi } from '../../services/kashanehApi';
import type { AdminPanelPreferences } from '../../types/kashaneh';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { AdminSection } from './AdminSection';

export interface PanelBgPreset {
  id: string;
  label: string;
  color: string;
  previewHex: string;
}

export const PANEL_BG_PRESETS: PanelBgPreset[] = [
  {
    id: 'default',
    label: 'پیش فرض سامانه',
    color: '',
    previewHex: '#F3F5F7',
  },
  {
    id: 'ice_slate',
    label: 'خاکستری یخی',
    color: '#EEF3F8',
    previewHex: '#EEF3F8',
  },
  {
    id: 'warm_paper',
    label: 'کرم کاغذی',
    color: '#F7F4EB',
    previewHex: '#F7F4EB',
  },
  {
    id: 'sage_mist',
    label: 'سبز مریم گلی',
    color: '#EDF5F0',
    previewHex: '#EDF5F0',
  },
  {
    id: 'cloud_blue',
    label: 'آبی ابر ملایم',
    color: '#EFF4FB',
    previewHex: '#EFF4FB',
  },
  {
    id: 'warm_sand',
    label: 'بژ ملایم',
    color: '#F5EFE6',
    previewHex: '#F5EFE6',
  },
  {
    id: 'soft_lilac',
    label: 'یاسی ملایم',
    color: '#F3F0F8',
    previewHex: '#F3F0F8',
  },
  {
    id: 'midnight_navy',
    label: 'سرمه ای شب',
    color: '#111C30',
    previewHex: '#111C30',
  },
];

export function normalizeHexColorInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  const match = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.exec(withHash);
  if (!match) return null;
  const body =
    match[1].length === 3
      ? match[1]
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : match[1];
  return `#${body.toUpperCase()}`;
}

function dispatchBgPreview(color: string | null) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('kashaneh:panel-bg-preview', { detail: { color } }));
}

export function PanelBackgroundColorCard({
  persistKey = 'panel_appearance_background_color',
  compact = false,
}: {
  persistKey?: string;
  compact?: boolean;
}) {
  const { showToast } = useToast();
  const [savedColor, setSavedColor] = useState<string>('');
  const [hexInput, setHexInput] = useState<string>('');
  const [hexError, setHexError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const debounceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    void kashanehApi
      .getPanelPreferences()
      .then((prefs) => {
        if (!active) return;
        const color = prefs.layoutConfig.panelBackgroundColor ?? '';
        setSavedColor(color);
        setHexInput(color);
      })
      .catch(() => {
        // Keep default when backend preferences are unavailable
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const handleExternalUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<AdminPanelPreferences>).detail;
      if (!detail) return;
      const nextColor = detail.layoutConfig.panelBackgroundColor ?? '';
      setSavedColor(nextColor);
      setHexInput(nextColor);
      setHexError(null);
    };

    window.addEventListener('kashaneh:panel-preferences-updated', handleExternalUpdate);
    return () => {
      active = false;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      dispatchBgPreview(null);
      window.removeEventListener('kashaneh:panel-preferences-updated', handleExternalUpdate);
    };
  }, []);

  const persistColor = async (nextColor: string, toastMessage?: string) => {
    setSaving(true);
    setHexError(null);
    try {
      const updated = await kashanehApi.updatePanelPreferences({
        layoutConfig: {
          panelBackgroundColor: nextColor,
        },
      });
      const persisted = updated.layoutConfig.panelBackgroundColor ?? '';
      setSavedColor(persisted);
      setHexInput(persisted);
      dispatchBgPreview(null);
      if (toastMessage) {
        showToast('رنگ پس زمینه پنل بروزرسانی شد', toastMessage, 'success');
      }
    } catch (err) {
      dispatchBgPreview(null);
      setHexInput(savedColor);
      const msg = err instanceof Error ? err.message : 'ذخیره رنگ پس زمینه انجام نشد.';
      setHexError(msg);
      showToast('خطا در ذخیره رنگ پس زمینه', msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSelectPreset = (preset: PanelBgPreset) => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setHexError(null);
    setHexInput(preset.color);
    dispatchBgPreview(preset.color);
    void persistColor(
      preset.color,
      preset.color
        ? `رنگ «${preset.label}» (${preset.color}) روی محیط مدیریت اعمال شد.`
        : 'رنگ پس زمینه پنل به حالت پیش فرض بازگردانی شد.'
    );
  };

  const handlePickerChange = (rawValue: string) => {
    const normalized = normalizeHexColorInput(rawValue);
    if (!normalized) return;
    setHexError(null);
    setHexInput(normalized);
    dispatchBgPreview(normalized);
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      void persistColor(normalized);
    }, 450);
  };

  const handleHexTextChange = (rawValue: string) => {
    setHexInput(rawValue);
    const trimmed = rawValue.trim();
    if (!trimmed) {
      setHexError(null);
      dispatchBgPreview('');
      return;
    }
    const normalized = normalizeHexColorInput(trimmed);
    if (!normalized) {
      setHexError('کد رنگ HEX باید با فرمت #RRGGBB باشد (مثال: #EEF3F8).');
      return;
    }
    setHexError(null);
    dispatchBgPreview(normalized);
  };

  const handleApplyHex = async () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const normalized = normalizeHexColorInput(hexInput);
    if (normalized === null) {
      setHexError('کد رنگ HEX معتبر نیست. لطفا مقداری مانند #F3F5F7 وارد کنید.');
      return;
    }
    await persistColor(
      normalized,
      normalized
        ? `رنگ دلخواه ${normalized} بدون بارگذاری مجدد صفحه ذخیره شد.`
        : 'رنگ پس زمینه پنل به حالت پیش فرض بازگردانی شد.'
    );
  };

  const handleResetDefault = () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setHexInput('');
    setHexError(null);
    dispatchBgPreview('');
    void persistColor('', 'رنگ پس زمینه محیط مدیریت به پیش فرض سامانه بازگشت.');
  };

  const pickerValue =
    normalizeHexColorInput(hexInput) || savedColor || '#F3F5F7';

  return (
    <AdminSection
      title="رنگ پس زمینه پنل"
      description="تنظیمات ظاهری پس زمینه اصلی محیط مدیریت — سایدبار، کارت ها، فرم ها، جدول ها و دکمه ها بدون تغییر باقی می مانند."
      icon={<Palette className="h-4 w-4" />}
      persistKey={persistKey}
      variant="gold"
      badge={
        savedColor ? (
          <Badge variant="gold" className="font-mono tabular-nums">
            <span dir="ltr">{savedColor}</span>
          </Badge>
        ) : (
          <Badge variant="neutral">پیش فرض سامانه</Badge>
        )
      }
      bodyClassName="space-y-4"
    >
      <div className="space-y-2.5">
        <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          رنگ های پیشنهادی آماده
        </p>
        <div
          className={
            compact
              ? 'grid grid-cols-2 gap-2 sm:grid-cols-4'
              : 'grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8'
          }
        >
          {PANEL_BG_PRESETS.map((preset) => {
            const isSelected = (savedColor || '').toUpperCase() === preset.color.toUpperCase();
            return (
              <button
                key={preset.id}
                type="button"
                disabled={loading || saving}
                onClick={() => handleSelectPreset(preset)}
                className={`group flex cursor-pointer items-center gap-2 rounded-xl border p-2 text-right transition ${
                  isSelected
                    ? 'border-[#C59B27] bg-[#C59B27]/10 ring-1 ring-[#C59B27]'
                    : 'border-slate-200 bg-slate-50 hover:border-slate-300 dark:border-slate-800 dark:bg-[#060F1D] dark:hover:border-slate-700'
                }`}
              >
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-300/80 shadow-2xs dark:border-slate-600"
                  style={{ backgroundColor: preset.previewHex }}
                >
                  {isSelected && (
                    <Check
                      className={`h-3.5 w-3.5 ${
                        preset.id === 'midnight_navy' ? 'text-white' : 'text-[#0B1F3A]'
                      }`}
                    />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                    {preset.label}
                  </span>
                  <span
                    dir="ltr"
                    className="block truncate font-mono text-[10px] text-slate-500 tabular-nums dark:text-slate-400"
                  >
                    {preset.color || 'Default'}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#060F1D]">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label
                htmlFor={`${persistKey}_picker`}
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                انتخاب رنگ دلخواه
              </label>
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-[#0B172A]">
                <input
                  id={`${persistKey}_picker`}
                  type="color"
                  disabled={loading}
                  value={pickerValue}
                  onChange={(e) => handlePickerChange(e.target.value)}
                  aria-label="انتخابگر رنگ پس زمینه پنل"
                  className="h-7 w-10 cursor-pointer rounded border-0 bg-transparent p-0"
                />
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Color Picker</span>
              </div>
            </div>

            <div className="min-w-[180px]">
              <label
                htmlFor={`${persistKey}_hex`}
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                کد رنگ HEX
              </label>
              <input
                id={`${persistKey}_hex`}
                type="text"
                dir="ltr"
                maxLength={7}
                disabled={loading}
                value={hexInput}
                onChange={(e) => handleHexTextChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleApplyHex();
                  }
                }}
                placeholder="#F3F5F7"
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 uppercase tabular-nums focus:border-[#0B1F3A] focus:outline-none dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-100"
              />
            </div>

            <Button
              type="button"
              size="sm"
              disabled={loading || Boolean(hexError)}
              isLoading={saving}
              onClick={() => void handleApplyHex()}
              className="h-10"
            >
              <Save className="h-3.5 w-3.5" />
              اعمال و ذخیره رنگ
            </Button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading || saving || (!savedColor && !hexInput.trim())}
            onClick={handleResetDefault}
            className="h-10"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            بازگشت به رنگ پیش فرض
          </Button>
        </div>

        {hexError && <p className="mt-2 text-xs font-medium text-rose-600">{hexError}</p>}
      </div>
    </AdminSection>
  );
}
