import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpLeft,
  BookOpen,
  Megaphone,
  Sparkles,
  X,
} from 'lucide-react';
import { useSiteExperience } from '../../contexts/SiteExperienceContext';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  AnnouncementAppearanceTheme,
  AnnouncementMessage,
  AnnouncementType,
} from '../../types/kashaneh';

interface ThemePalette {
  wrapper: string;
  topBar: string;
  iconBox: string;
  badge: string;
  cta: string;
  closeBtn: string;
  titleText: string;
  bodyText: string;
}

function resolveEffectiveThemeKey(
  messageType: AnnouncementType,
  appearanceTheme: AnnouncementAppearanceTheme
): Exclude<AnnouncementAppearanceTheme, 'auto'> {
  if (appearanceTheme !== 'auto') return appearanceTheme;
  switch (messageType) {
    case 'warning':
      return 'amber';
    case 'tutorial':
      return 'sky';
    case 'site_update':
      return 'emerald';
    case 'announcement':
    default:
      return 'navy';
  }
}

function getThemePalette(
  messageType: AnnouncementType,
  appearanceTheme: AnnouncementAppearanceTheme
): ThemePalette {
  const key = resolveEffectiveThemeKey(messageType, appearanceTheme);
  switch (key) {
    case 'gold':
      return {
        wrapper:
          'border border-[#C59B27]/45 bg-[#FFFBEB] dark:border-[#C59B27]/40 dark:bg-[#2B220B]',
        topBar:
          'border-b border-[#C59B27]/40 bg-[#C59B27] text-[#0B1F3A]',
        iconBox: 'bg-[#C59B27]/15 text-[#9A7411] dark:text-[#F6D365]',
        badge: 'bg-[#C59B27]/20 text-[#8A670B] dark:text-[#F6D365]',
        cta: 'bg-[#0B1F3A] text-white hover:bg-[#132E54] dark:bg-[#C59B27] dark:text-[#0B1F3A] dark:hover:bg-[#D4AE38]',
        closeBtn: 'text-[#8A670B] hover:bg-[#C59B27]/20 dark:text-[#F6D365]',
        titleText: 'text-[#0B1F3A] dark:text-[#FFF8E1]',
        bodyText: 'text-slate-700 dark:text-amber-100/90',
      };
    case 'emerald':
      return {
        wrapper:
          'border border-emerald-200 bg-emerald-50/90 dark:border-emerald-800/70 dark:bg-emerald-950/60',
        topBar:
          'border-b border-emerald-700/40 bg-emerald-700 text-white',
        iconBox: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
        badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/80 dark:text-emerald-200',
        cta: 'bg-emerald-700 text-white hover:bg-emerald-800',
        closeBtn: 'text-emerald-700 hover:bg-emerald-200/70 dark:text-emerald-200 dark:hover:bg-emerald-800/60',
        titleText: 'text-emerald-950 dark:text-emerald-50',
        bodyText: 'text-emerald-900/85 dark:text-emerald-100/85',
      };
    case 'amber':
      return {
        wrapper:
          'border border-amber-300 bg-amber-50/95 dark:border-amber-700/70 dark:bg-amber-950/60',
        topBar:
          'border-b border-amber-600/40 bg-amber-500 text-slate-950',
        iconBox: 'bg-amber-500/20 text-amber-800 dark:text-amber-300',
        badge: 'bg-amber-200/80 text-amber-900 dark:bg-amber-900/80 dark:text-amber-200',
        cta: 'bg-amber-600 text-white hover:bg-amber-700',
        closeBtn: 'text-amber-900 hover:bg-amber-200/80 dark:text-amber-200 dark:hover:bg-amber-800/60',
        titleText: 'text-amber-950 dark:text-amber-50',
        bodyText: 'text-amber-900/90 dark:text-amber-100/90',
      };
    case 'rose':
      return {
        wrapper:
          'border border-rose-200 bg-rose-50/95 dark:border-rose-800/70 dark:bg-rose-950/60',
        topBar:
          'border-b border-rose-700/40 bg-rose-700 text-white',
        iconBox: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
        badge: 'bg-rose-100 text-rose-800 dark:bg-rose-900/80 dark:text-rose-200',
        cta: 'bg-rose-700 text-white hover:bg-rose-800',
        closeBtn: 'text-rose-700 hover:bg-rose-200/70 dark:text-rose-200 dark:hover:bg-rose-800/60',
        titleText: 'text-rose-950 dark:text-rose-50',
        bodyText: 'text-rose-900/85 dark:text-rose-100/85',
      };
    case 'sky':
      return {
        wrapper:
          'border border-sky-200 bg-sky-50/90 dark:border-sky-800/70 dark:bg-sky-950/60',
        topBar:
          'border-b border-sky-700/40 bg-sky-700 text-white',
        iconBox: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
        badge: 'bg-sky-100 text-sky-800 dark:bg-sky-900/80 dark:text-sky-200',
        cta: 'bg-sky-700 text-white hover:bg-sky-800',
        closeBtn: 'text-sky-700 hover:bg-sky-200/70 dark:text-sky-200 dark:hover:bg-sky-800/60',
        titleText: 'text-sky-950 dark:text-sky-50',
        bodyText: 'text-sky-900/85 dark:text-sky-100/85',
      };
    case 'navy':
    default:
      return {
        wrapper:
          'border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900',
        topBar:
          'border-b border-[#C59B27]/35 bg-[#0B1F3A] text-white',
        iconBox: 'bg-[#0B1F3A]/10 text-[#0B1F3A] dark:bg-[#C59B27]/15 dark:text-[#C59B27]',
        badge: 'bg-slate-100 text-[#0B1F3A] dark:bg-slate-800 dark:text-[#F6D365]',
        cta: 'bg-[#0B1F3A] text-white hover:bg-[#132E54] dark:bg-[#C59B27] dark:text-[#0B1F3A] dark:hover:bg-[#D4AE38]',
        closeBtn: 'text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
        titleText: 'text-slate-900 dark:text-white',
        bodyText: 'text-slate-600 dark:text-slate-300',
      };
  }
}

function getTypeLabel(type: AnnouncementType): string {
  switch (type) {
    case 'tutorial':
      return 'آموزش';
    case 'warning':
      return 'هشدار مهم';
    case 'site_update':
      return 'به روزرسانی';
    case 'announcement':
    default:
      return 'اطلاعیه';
  }
}

function TypeIcon({ type, className }: { type: AnnouncementType; className?: string }) {
  switch (type) {
    case 'tutorial':
      return <BookOpen className={className} />;
    case 'warning':
      return <AlertTriangle className={className} />;
    case 'site_update':
      return <Sparkles className={className} />;
    case 'announcement':
    default:
      return <Megaphone className={className} />;
  }
}

function SafeCtaAction({
  label,
  url,
  className,
  onClick,
}: {
  label: string;
  url: string;
  className: string;
  onClick?: React.MouseEventHandler<HTMLAnchorElement>;
}) {
  if (!label || !url) return null;
  const trimmed = url.trim();
  const isInternal = trimmed.startsWith('/') && !trimmed.startsWith('//');
  if (isInternal) {
    return (
      <Link
        to={trimmed}
        onClick={onClick}
        className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${className}`}
      >
        <span>{label}</span>
        <ArrowUpLeft className="h-3.5 w-3.5" />
      </Link>
    );
  }
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return (
      <a
        href={trimmed}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onClick}
        className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${className}`}
      >
        <span>{label}</span>
        <ArrowUpLeft className="h-3.5 w-3.5" />
      </a>
    );
  }
  return null;
}

export function AnnouncementSurface({
  message,
  onClose,
  isPreview = false,
}: {
  message: AnnouncementMessage;
  onClose?: () => void;
  isPreview?: boolean;
}) {
  const palette = getThemePalette(message.messageType, message.appearanceTheme);
  const typeLabel = getTypeLabel(message.messageType);
  const handlePreviewLinkClick = isPreview
    ? (ev: React.MouseEvent<HTMLAnchorElement>) => ev.preventDefault()
    : undefined;

  if (message.displayMode === 'top_bar') {
    return (
      <div
        role="region"
        aria-label={message.title}
        className={`w-full px-3 py-2.5 text-xs sm:text-sm ${palette.topBar}`}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15">
              <TypeIcon type={message.messageType} className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <span className="ml-2 inline-block rounded px-1.5 py-0.5 text-[11px] font-bold bg-white/20">
                {typeLabel}
              </span>
              <span className="font-bold">{message.title}</span>
              <span className="mx-1.5 opacity-60">|</span>
              <span className="opacity-95">{message.body}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <SafeCtaAction
              label={message.ctaLabel}
              url={message.ctaUrl}
              className="bg-white/95 text-[#0B1F3A] hover:bg-white"
              onClick={handlePreviewLinkClick}
            />
            {message.dismissible && onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="بستن اطلاعیه"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/15 transition hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (message.displayMode === 'floating_modal') {
    return (
      <div
        role="dialog"
        aria-modal={!isPreview}
        aria-label={message.title}
        className={`w-full overflow-hidden rounded-2xl shadow-xl ${palette.wrapper} ${
          isPreview ? '' : 'max-w-lg animate-in fade-in zoom-in-95 duration-200'
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200/70 px-5 py-4 dark:border-slate-700/70">
          <div className="flex items-center gap-3">
            <span
              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${palette.iconBox}`}
            >
              <TypeIcon type={message.messageType} className="h-5 w-5" />
            </span>
            <div>
              <span
                className={`mb-1 inline-block rounded-md px-2 py-0.5 text-[11px] font-bold ${palette.badge}`}
              >
                {typeLabel}
              </span>
              <h3 className={`text-base font-extrabold leading-snug ${palette.titleText}`}>
                {message.title}
              </h3>
            </div>
          </div>
          {message.dismissible && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن پنجره پیام"
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${palette.closeBtn}`}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="px-5 py-4">
          <p className={`whitespace-pre-line text-sm leading-7 ${palette.bodyText}`}>
            {message.body}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
            {message.dismissible && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                متوجه شدم
              </button>
            )}
            <SafeCtaAction
              label={message.ctaLabel}
              url={message.ctaUrl}
              className={palette.cta}
            />
          </div>
        </div>
      </div>
    );
  }

  // inline_card and tutorial_box
  const isTutorialStyle = message.displayMode === 'tutorial_box';
  return (
    <div
      role="region"
      aria-label={message.title}
      className={`w-full rounded-xl p-4 shadow-xs transition ${palette.wrapper}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span
            className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${palette.iconBox}`}
          >
            <TypeIcon type={message.messageType} className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${palette.badge}`}
              >
                {isTutorialStyle ? 'راهنمای استفاده' : typeLabel}
              </span>
              <h4 className={`text-sm font-extrabold sm:text-base ${palette.titleText}`}>
                {message.title}
              </h4>
            </div>
            <p className={`whitespace-pre-line text-xs leading-6 sm:text-sm ${palette.bodyText}`}>
              {message.body}
            </p>
            {message.ctaLabel && message.ctaUrl && (
              <div className="mt-3">
                <SafeCtaAction
                  label={message.ctaLabel}
                  url={message.ctaUrl}
                  className={palette.cta}
                />
              </div>
            )}
          </div>
        </div>

        {message.dismissible && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پیام"
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${palette.closeBtn}`}
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}

export function AnnouncementHost({
  pageKey,
  slot,
  containerClassName = '',
}: {
  pageKey: string;
  slot: 'top_bar' | 'inline' | 'modal';
  containerClassName?: string;
}) {
  const { usePageMessages } = useSiteExperience();
  const { messages, dismissMessage } = usePageMessages(pageKey);
  const trackedViewsRef = useRef<Set<string>>(new Set());

  const slotMessages = messages.filter((m) => {
    if (slot === 'top_bar') return m.displayMode === 'top_bar';
    if (slot === 'modal') return m.displayMode === 'floating_modal';
    return m.displayMode === 'inline_card' || m.displayMode === 'tutorial_box';
  });

  // Track view once per version per render cycle
  useEffect(() => {
    for (const msg of slotMessages) {
      const token = `${msg.id}:v${msg.version}`;
      if (!trackedViewsRef.current.has(token)) {
        trackedViewsRef.current.add(token);
        void kashanehApi.trackMessageView(msg.id).catch(() => {
          // ignore non-blocking view tracking error
        });
      }
    }
  }, [slotMessages]);

  const modalMsg = slot === 'modal' ? slotMessages[0] : undefined;

  useEffect(() => {
    if (!modalMsg || !modalMsg.dismissible) return undefined;
    const handleEsc = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        void dismissMessage(modalMsg);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [modalMsg, dismissMessage]);

  if (slotMessages.length === 0) return null;

  if (slot === 'modal' && modalMsg) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        onClick={(ev) => {
          if (ev.target === ev.currentTarget && modalMsg.dismissible) {
            void dismissMessage(modalMsg);
          }
        }}
      >
        <AnnouncementSurface
          message={modalMsg}
          onClose={() => void dismissMessage(modalMsg)}
        />
      </div>
    );
  }

  if (slot === 'top_bar') {
    return (
      <div className={`w-full ${containerClassName}`}>
        {slotMessages.slice(0, 2).map((msg) => (
          <AnnouncementSurface
            key={`${msg.id}-v${msg.version}`}
            message={msg}
            onClose={() => void dismissMessage(msg)}
          />
        ))}
      </div>
    );
  }

  return (
    <div className={`space-y-3 ${containerClassName}`}>
      {slotMessages.map((msg) => (
        <AnnouncementSurface
          key={`${msg.id}-v${msg.version}`}
          message={msg}
          onClose={() => void dismissMessage(msg)}
        />
      ))}
    </div>
  );
}
