import React from 'react';
import { Check, Layers } from 'lucide-react';
import { cn } from '../../lib/utils';

interface StylePalette {
  bg: string;
  park: string;
  water: string;
  roadMajor: string;
  roadMinor: string;
  building: string;
  label: string;
  pin: string;
  badgeBg: string;
  badgeText: string;
}

const STYLE_PALETTES: Record<string, StylePalette> = {
  liberty: {
    bg: '#f2efe9',
    park: '#cde8b5',
    water: '#a2d2ec',
    roadMajor: '#f7c873',
    roadMinor: '#ffffff',
    building: '#ded9ce',
    label: '#4e5559',
    pin: '#0B1F3A',
    badgeBg: 'bg-emerald-600/90',
    badgeText: 'text-white',
  },
  bright: {
    bg: '#f8f8f5',
    park: '#d5f0c0',
    water: '#89c7f0',
    roadMajor: '#f4d36e',
    roadMinor: '#ffffff',
    building: '#e5e3dc',
    label: '#2d3748',
    pin: '#C59B27',
    badgeBg: 'bg-amber-600/90',
    badgeText: 'text-white',
  },
  positron: {
    bg: '#f5f6f8',
    park: '#e7ece8',
    water: '#d2dee8',
    roadMajor: '#dfe3e8',
    roadMinor: '#ffffff',
    building: '#ebedf0',
    label: '#7a869a',
    pin: '#0B1F3A',
    badgeBg: 'bg-slate-600/90',
    badgeText: 'text-white',
  },
  dark: {
    bg: '#1c1f24',
    park: '#213028',
    water: '#132436',
    roadMajor: '#3c434d',
    roadMinor: '#2a2f37',
    building: '#262b33',
    label: '#9aa5b1',
    pin: '#D4AF37',
    badgeBg: 'bg-slate-800/95',
    badgeText: 'text-[#E2C265]',
  },
  fiord: {
    bg: '#2b3a4a',
    park: '#2c4a47',
    water: '#1e2c3b',
    roadMajor: '#4f6478',
    roadMinor: '#394b5e',
    building: '#344658',
    label: '#a7bdd1',
    pin: '#D4AF37',
    badgeBg: 'bg-sky-900/95',
    badgeText: 'text-sky-100',
  },
};

const CUSTOM_PALETTE: StylePalette = {
  bg: '#eef2f6',
  park: '#cce3d4',
  water: '#9ec5e6',
  roadMajor: '#d9b561',
  roadMinor: '#ffffff',
  building: '#d9e0e8',
  label: '#334155',
  pin: '#0B1F3A',
  badgeBg: 'bg-[#0B1F3A]/90',
  badgeText: 'text-white',
};

export interface MapStyleThumbnailProps {
  styleId: string;
  name: string;
  isActive?: boolean;
  isDefault?: boolean;
  isDisabled?: boolean;
  supports3d?: boolean;
  compact?: boolean;
  className?: string;
}

export function MapStyleThumbnail({
  styleId,
  name,
  isActive = false,
  isDefault = false,
  isDisabled = false,
  supports3d = false,
  compact = false,
  className,
}: MapStyleThumbnailProps) {
  const palette = STYLE_PALETTES[styleId] || CUSTOM_PALETTE;
  const uid = `ms-${styleId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-xl border transition select-none',
        compact ? 'h-16 w-full' : 'h-24 w-full',
        isActive
          ? 'border-[#C59B27] ring-2 ring-[#C59B27]/40'
          : 'border-slate-200 dark:border-slate-700',
        isDisabled && 'opacity-50 grayscale',
        className
      )}
      aria-label={`پیش نمایش استایل ${name}`}
    >
      <svg
        viewBox="0 0 240 120"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full block"
        role="img"
        aria-hidden="true"
      >
        <rect width="240" height="120" fill={palette.bg} />
        {/* Water band */}
        <path
          d="M0 90 Q60 72 118 92 T240 78 L240 120 L0 120 Z"
          fill={palette.water}
        />
        {/* Park area */}
        <path
          d="M148 8 L224 8 Q232 8 232 16 L232 54 Q190 66 154 44 Z"
          fill={palette.park}
        />
        <circle cx="38" cy="24" r="18" fill={palette.park} opacity="0.85" />
        {/* Building blocks */}
        <g fill={palette.building}>
          <rect x="64" y="14" width="22" height="16" rx="2" />
          <rect x="92" y="12" width="18" height="22" rx="2" />
          <rect x="116" y="16" width="20" height="18" rx="2" />
          <rect x="18" y="54" width="24" height="18" rx="2" />
          <rect x="68" y="48" width="26" height="20" rx="2" />
          <rect x="108" y="46" width="28" height="16" rx="2" />
          <rect x="166" y="60" width="22" height="14" rx="2" />
          <rect x="196" y="58" width="24" height="14" rx="2" />
        </g>
        {/* Minor streets */}
        <g stroke={palette.roadMinor} strokeWidth="3" fill="none" strokeLinecap="round">
          <path d="M0 40 L240 36" />
          <path d="M54 0 L50 120" />
          <path d="M104 0 L100 96" />
          <path d="M146 0 L152 120" />
          <path d="M190 48 L194 92" />
        </g>
        {/* Major arterial road */}
        <path
          d="M0 72 Q88 54 148 40 T240 24"
          stroke={palette.roadMajor}
          strokeWidth="6.5"
          fill="none"
          strokeLinecap="round"
        />
        <path
          d="M126 0 L122 120"
          stroke={palette.roadMajor}
          strokeWidth="4.5"
          fill="none"
        />
        {/* Subtle map pin */}
        <g transform="translate(114 34)" id={uid}>
          <circle cx="8" cy="8" r="10" fill={palette.pin} opacity="0.2" />
          <circle cx="8" cy="8" r="5" fill={palette.pin} stroke="#ffffff" strokeWidth="1.8" />
        </g>
        {/* Label bar hint */}
        <rect x="16" y="102" width="44" height="4" rx="2" fill={palette.label} opacity="0.35" />
        <rect x="172" y="100" width="52" height="4" rx="2" fill={palette.label} opacity="0.3" />
      </svg>

      {/* Top badges */}
      <div className="pointer-events-none absolute top-1.5 right-1.5 left-1.5 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          {supports3d && (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold shadow-xs',
                palette.badgeBg,
                palette.badgeText
              )}
            >
              <Layers className="h-2.5 w-2.5" />
              سه بعدی
            </span>
          )}
          {isDefault && (
            <span className="rounded bg-[#0B1F3A]/90 px-1.5 py-0.5 text-[9px] font-bold text-[#E2C265] shadow-xs">
              پیش فرض
            </span>
          )}
        </div>
        {isActive && (
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#C59B27] text-[#060F1D] shadow-sm">
            <Check className="h-3 w-3 stroke-[3]" />
          </span>
        )}
      </div>

      {isDisabled && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-900/35">
          <span className="rounded bg-slate-900/85 px-2 py-0.5 text-[10px] font-bold text-white">
            غیرفعال
          </span>
        </div>
      )}
    </div>
  );
}
