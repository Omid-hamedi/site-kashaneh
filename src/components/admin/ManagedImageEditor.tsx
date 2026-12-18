import React, { useMemo, useRef, useState } from 'react';
import {
  Crop,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { Input, Select } from '../ui/FormControls';
import { kashanehApi } from '../../services/kashanehApi';
import type { ManagedImageConfig } from '../../types/kashaneh';
import { toEnglishDigits } from '../../lib/formatters';

interface ManagedImageEditorProps {
  title: string;
  description?: string;
  value?: ManagedImageConfig;
  imageUrl: string;
  onChange: (next: ManagedImageConfig) => void;
  defaultAspectRatio?: string;
  previewHeightClass?: string;
  compact?: boolean;
}

const ASPECT_OPTIONS = [
  { value: 'auto', label: 'خودکار (اصلی)' },
  { value: '16/9', label: 'عریض (۱۶:۹)' },
  { value: '4/3', label: 'کلاسیک (۴:۳)' },
  { value: '1/1', label: 'مربعی (۱:۱)' },
  { value: '3/4', label: 'عمودی (۳:۴)' },
];

const POSITION_OPTIONS = [
  { value: '50% 50%', label: 'مرکز' },
  { value: '50% 15%', label: 'بالا (چهره)' },
  { value: '50% 85%', label: 'پایین' },
  { value: '15% 50%', label: 'چپ' },
  { value: '85% 50%', label: 'راست' },
];

function sanitizeInt(raw: string): number | null {
  const digits = toEnglishDigits(raw).replace(/[^\d]/g, '');
  if (!digits) return null;
  const n = Number(digits);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(2400, Math.max(40, Math.round(n)));
}

export function ManagedImageEditor({
  title,
  description,
  value,
  imageUrl,
  onChange,
  defaultAspectRatio = '4/3',
  previewHeightClass = 'h-48',
  compact = false,
}: ManagedImageEditorProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [cropping, setCropping] = useState(false);
  const [error, setError] = useState('');
  const [cropOpen, setCropOpen] = useState(false);

  const current: ManagedImageConfig = useMemo(
    () => ({
      url: imageUrl || value?.url || '',
      width: value?.width ?? null,
      height: value?.height ?? null,
      objectFit: value?.objectFit || 'cover',
      objectPosition: value?.objectPosition || '50% 50%',
      cropX: typeof value?.cropX === 'number' ? value.cropX : 50,
      cropY: typeof value?.cropY === 'number' ? value.cropY : 50,
      zoom: typeof value?.zoom === 'number' ? value.zoom : 1,
      aspectRatio: value?.aspectRatio || defaultAspectRatio,
      alt: value?.alt || '',
    }),
    [imageUrl, value, defaultAspectRatio]
  );

  const emit = (patch: Partial<ManagedImageConfig>) => {
    onChange({
      ...current,
      ...patch,
    });
  };

  const handleFileUpload = async (file: File) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setError('فرمت تصویر مجاز نیست. فقط JPG، PNG یا WebP مجاز است.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('حجم تصویر نباید بیشتر از ۱۰ مگابایت باشد.');
      return;
    }
    setError('');
    setUploading(true);
    try {
      const uploadedAsset = await kashanehApi.uploadMediaFile(file, {
        scope: 'cms',
        title: title || file.name,
        alt: current.alt || title || file.name,
      });
      emit({
        url: uploadedAsset.url,
        cropX: 50,
        cropY: 50,
        zoom: 1,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در آپلود تصویر.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleApplyCanvasCrop = async () => {
    if (!current.url) return;
    setError('');
    setCropping(true);
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('امکان خواندن تصویر برای برش وجود ندارد.'));
        img.src = current.url;
      });

      const naturalW = img.naturalWidth || 800;
      const naturalH = img.naturalHeight || 600;
      const zoom = Math.max(1, Math.min(3, current.zoom || 1));
      const posX = Math.max(0, Math.min(100, current.cropX ?? 50)) / 100;
      const posY = Math.max(0, Math.min(100, current.cropY ?? 50)) / 100;

      let targetRatio = naturalW / naturalH;
      if (current.aspectRatio && current.aspectRatio !== 'auto' && current.aspectRatio.includes('/')) {
        const [rw, rh] = current.aspectRatio.split('/').map(Number);
        if (rw > 0 && rh > 0) targetRatio = rw / rh;
      }

      let cropW = naturalW / zoom;
      let cropH = cropW / targetRatio;
      if (cropH > naturalH / zoom) {
        cropH = naturalH / zoom;
        cropW = cropH * targetRatio;
      }

      const maxX = Math.max(0, naturalW - cropW);
      const maxY = Math.max(0, naturalH - cropH);
      const sx = maxX * posX;
      const sy = maxY * posY;

      const outW = Math.min(1600, Math.max(200, current.width || Math.round(cropW)));
      const outH = current.height || Math.round(outW / targetRatio);

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('مرورگر امکان پردازش برش تصویر را ندارد.');
      ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, outW, outH);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/webp', 0.9)
      );
      if (!blob) throw new Error('خطا در ساخت فایل برش خورده.');
      const croppedFile = new File([blob], `cropped-${Date.now()}.webp`, { type: 'image/webp' });
      const croppedAsset = await kashanehApi.uploadMediaFile(croppedFile, {
        scope: 'cms',
        title: title || croppedFile.name,
        alt: current.alt || title || croppedFile.name,
      });

      emit({
        url: croppedAsset.url,
        cropX: 50,
        cropY: 50,
        zoom: 1,
        objectPosition: '50% 50%',
      });
      setCropOpen(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} (تنظیمات کادربندی همچنان ذخیره می شود)`
          : 'خطا در برش تصویر.'
      );
    } finally {
      setCropping(false);
    }
  };

  const previewPosition = `${current.cropX ?? 50}% ${current.cropY ?? 50}%`;
  const previewScale = Math.max(1, Math.min(3, current.zoom || 1));

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-900/50">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="flex items-center gap-1.5 text-sm font-bold text-[#0B1F3A] dark:text-white">
            <ImageIcon className="h-4 w-4 text-[#C59B27]" />
            <span>{title}</span>
          </h4>
          {description && (
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFileUpload(f);
            }}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0B1F3A] px-3 text-xs font-semibold text-white hover:bg-[#142d52] disabled:opacity-60"
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            <span>{current.url ? 'جایگزینی تصویر' : 'آپلود تصویر'}</span>
          </button>

          {current.url && (
            <>
              <button
                type="button"
                onClick={() => setCropOpen((v) => !v)}
                className={`inline-flex h-9 items-center gap-1 rounded-xl border px-3 text-xs font-semibold transition ${
                  cropOpen
                    ? 'border-[#C59B27] bg-[#C59B27]/15 text-[#0B1F3A] dark:text-[#D4AF37]'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <Crop className="h-3.5 w-3.5" />
                <span>برش تصویر</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  emit({
                    url: '',
                    width: null,
                    height: null,
                    cropX: 50,
                    cropY: 50,
                    zoom: 1,
                    objectPosition: '50% 50%',
                  })
                }
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>حذف</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Live Preview */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950">
        {current.url ? (
          <div
            className={`relative w-full overflow-hidden bg-slate-100 dark:bg-slate-900 ${previewHeightClass}`}
          >
            <img
              src={current.url}
              alt={current.alt || title}
              className="h-full w-full transition-transform duration-150"
              style={{
                objectFit: current.objectFit || 'cover',
                objectPosition: cropOpen ? previewPosition : current.objectPosition || previewPosition,
                transform: previewScale > 1 ? `scale(${previewScale})` : undefined,
                transformOrigin: previewPosition,
              }}
            />
            <span className="pointer-events-none absolute right-2 bottom-2 rounded-lg bg-[#0B1F3A]/80 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur">
              پیش نمایش زنده قبل از ذخیره
            </span>
          </div>
        ) : (
          <div className={`flex flex-col items-center justify-center gap-1.5 text-slate-400 ${previewHeightClass}`}>
            <ImageIcon className="h-8 w-8 opacity-60" />
            <span className="text-xs">هنوز تصویری انتخاب نشده است.</span>
          </div>
        )}
      </div>

      {/* URL Input + Display Settings */}
      <div className={`grid gap-3 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-4'}`}>
        <div className={compact ? 'sm:col-span-2' : 'sm:col-span-2 lg:col-span-4'}>
          <Input
            label="آدرس مستقیم تصویر (اختیاری)"
            dir="ltr"
            className="text-left text-xs"
            value={current.url}
            onChange={(e) => emit({ url: e.target.value })}
            placeholder="https://... یا آپلود مستقیم از دکمه بالا"
          />
        </div>

        <Input
          label="عرض نمایشی (پیکسل)"
          type="text"
          inputMode="numeric"
          dir="ltr"
          className="text-left text-xs"
          value={current.width ? String(current.width) : ''}
          onChange={(e) => emit({ width: sanitizeInt(e.target.value) })}
          placeholder="خودکار"
        />

        <Input
          label="ارتفاع نمایشی (پیکسل)"
          type="text"
          inputMode="numeric"
          dir="ltr"
          className="text-left text-xs"
          value={current.height ? String(current.height) : ''}
          onChange={(e) => emit({ height: sanitizeInt(e.target.value) })}
          placeholder="خودکار"
        />

        <Select
          label="نحوه نمایش (Object Fit)"
          value={current.objectFit || 'cover'}
          onChange={(e) =>
            emit({ objectFit: e.target.value as 'cover' | 'contain' | 'fill' })
          }
        >
          <option value="cover">پر کردن کادر (Cover)</option>
          <option value="contain">نمایش کامل (Contain)</option>
          <option value="fill">کشیده در کادر (Fill)</option>
        </Select>

        <Select
          label="تمرکز کادر"
          value={current.objectPosition || '50% 50%'}
          onChange={(e) => {
            const val = e.target.value;
            const parts = val.split(' ').map((p) => Number(p.replace('%', '')));
            emit({
              objectPosition: val,
              cropX: Number.isFinite(parts[0]) ? parts[0] : 50,
              cropY: Number.isFinite(parts[1]) ? parts[1] : 50,
            });
          }}
        >
          {POSITION_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </Select>
      </div>

      {/* Crop Panel */}
      {cropOpen && current.url && (
        <div className="space-y-3 rounded-xl border border-[#C59B27]/40 bg-white p-3.5 text-xs dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-[#0B1F3A] dark:text-white">
              <Maximize2 className="h-3.5 w-3.5 text-[#C59B27]" />
              تنظیمات برش و کادربندی تصویر
            </span>
            <button
              type="button"
              onClick={() =>
                emit({
                  cropX: 50,
                  cropY: 50,
                  zoom: 1,
                  objectPosition: '50% 50%',
                  aspectRatio: defaultAspectRatio,
                })
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              <RotateCcw className="h-3 w-3" />
              بازنشانی
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="نسبت برش"
              value={current.aspectRatio || 'auto'}
              onChange={(e) => emit({ aspectRatio: e.target.value })}
            >
              {ASPECT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>

            <label className="space-y-1.5">
              <span className="block font-medium text-slate-700 dark:text-slate-300">
                بزرگنمایی برش: {previewScale.toFixed(2)}x
              </span>
              <input
                type="range"
                min={1}
                max={2.5}
                step={0.05}
                value={previewScale}
                onChange={(e) => emit({ zoom: Number(e.target.value) })}
                className="w-full accent-[#C59B27]"
              />
            </label>

            <label className="space-y-1.5">
              <span className="block font-medium text-slate-700 dark:text-slate-300">
                موقعیت افقی: {Math.round(current.cropX ?? 50)}%
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={current.cropX ?? 50}
                onChange={(e) => {
                  const cx = Number(e.target.value);
                  emit({ cropX: cx, objectPosition: `${cx}% ${current.cropY ?? 50}%` });
                }}
                className="w-full accent-[#C59B27]"
              />
            </label>

            <label className="space-y-1.5">
              <span className="block font-medium text-slate-700 dark:text-slate-300">
                موقعیت عمودی: {Math.round(current.cropY ?? 50)}%
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={current.cropY ?? 50}
                onChange={(e) => {
                  const cy = Number(e.target.value);
                  emit({ cropY: cy, objectPosition: `${current.cropX ?? 50}% ${cy}%` });
                }}
                className="w-full accent-[#C59B27]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCropOpen(false)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              اعمال کادربندی نمایشی
            </button>
            <button
              type="button"
              disabled={cropping}
              onClick={() => void handleApplyCanvasCrop()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C59B27] px-3 py-1.5 font-bold text-[#0B1F3A] hover:bg-[#D4AF37] disabled:opacity-60"
            >
              {cropping && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>برش واقعی و ذخیره فایل</span>
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}
