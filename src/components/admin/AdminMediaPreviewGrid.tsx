import React from 'react';
import { ArrowDown, ArrowUp, Film } from 'lucide-react';
import { SafeImage } from '../ui/SafeImage';
import { toPersianDigits } from '../../lib/formatters';

export interface PreviewSelectableMediaItem {
  id: string;
  title?: string;
  altText?: string;
  url: string;
  thumbnailUrl?: string;
  mediaType: 'image' | 'video' | string;
  isPrimary?: boolean;
}

interface AdminMediaPreviewGridProps {
  items: PreviewSelectableMediaItem[];
  selectedIds: string[];
  onToggle: (mediaId: string) => void;
  onMove?: (mediaId: string, delta: -1 | 1) => void;
  maxHeightClass?: string;
  columnsClass?: string;
}

/**
 * Responsive, bounded-height media selection and preview grid for admin modals and panels.
 * Keeps long image/video lists scrollable within a defined container so surrounding
 * headers, upload buttons, and footer actions never clip off-screen.
 */
export function AdminMediaPreviewGrid({
  items,
  selectedIds,
  onToggle,
  onMove,
  maxHeightClass = 'max-h-[300px] sm:max-h-[340px]',
  columnsClass = 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4',
}: AdminMediaPreviewGridProps) {
  if (!items || items.length === 0) return null;

  return (
    <div
      className={`grid gap-2.5 overflow-y-auto overscroll-contain rounded-xl border border-slate-200/80 bg-white/70 p-2.5 dark:border-slate-800 dark:bg-[#0B172A]/60 ${columnsClass} ${maxHeightClass}`}
    >
      {items.map((media) => {
        const selIdx = selectedIds.indexOf(media.id);
        const isChecked = selIdx >= 0;
        return (
          <div
            key={media.id}
            className={`flex flex-col rounded-lg border p-1.5 transition ${
              isChecked
                ? 'border-[#C59B27] bg-white shadow-xs dark:bg-[#0B172A]'
                : 'border-slate-200 bg-slate-100/70 opacity-75 hover:opacity-100 dark:border-slate-800 dark:bg-[#0B172A]/40'
            }`}
          >
            <div className="relative aspect-[4/3] overflow-hidden rounded bg-slate-950">
              {media.mediaType === 'video' ? (
                media.url ? (
                  <video
                    src={media.url}
                    preload="metadata"
                    muted
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-white">
                    <Film className="h-5 w-5 text-[#C59B27]" />
                  </div>
                )
              ) : (
                <SafeImage
                  src={media.thumbnailUrl || media.url}
                  alt={media.altText || media.title || 'رسانه ملک'}
                />
              )}
              {media.mediaType === 'video' && (
                <span className="absolute top-1 left-1 inline-flex items-center gap-0.5 rounded bg-slate-950/80 px-1.5 py-0.5 text-[9px] font-bold text-[#E2C265]">
                  <Film className="h-2.5 w-2.5" />
                  ویدئو
                </span>
              )}
              {media.isPrimary && (
                <span className="absolute top-1 right-1 rounded bg-[#C59B27] px-1.5 py-0.5 text-[9px] font-bold text-[#060F1D]">
                  اصلی
                </span>
              )}
              {isChecked && (
                <span className="absolute bottom-1 left-1 rounded bg-[#0B1F3A]/90 px-1.5 py-0.5 text-[9px] font-bold text-white tabular-nums">
                  #{toPersianDigits(selIdx + 1)}
                </span>
              )}
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-1">
              <label className="flex cursor-pointer items-center gap-1 text-[10px] font-semibold text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => onToggle(media.id)}
                  className="h-3.5 w-3.5 accent-[#C59B27]"
                />
                <span>پیوست</span>
              </label>
              {isChecked && onMove && (
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={selIdx === 0}
                    aria-label="جابجایی به جلو"
                    onClick={() => onMove(media.id, -1)}
                    className="cursor-pointer rounded border border-slate-200 p-0.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <ArrowUp className="h-2.5 w-2.5" />
                  </button>
                  <button
                    type="button"
                    disabled={selIdx === selectedIds.length - 1}
                    aria-label="جابجایی به عقب"
                    onClick={() => onMove(media.id, 1)}
                    className="cursor-pointer rounded border border-slate-200 p-0.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <ArrowDown className="h-2.5 w-2.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
