import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowUpLeft,
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { formatNumberFa } from '../../lib/formatters';
import { cn } from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';
import type { AndroidAppDownloadConfig } from '../../types/kashaneh';

function AndroidLogoIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M17.6 9.48l1.84-3.18c.16-.31.04-.69-.26-.85-.29-.15-.65-.06-.83.22l-1.88 3.24a11.43 11.43 0 0 0-8.94 0L5.65 5.67c-.19-.28-.54-.37-.83-.22-.3.16-.42.54-.26.85l1.84 3.18C4.83 10.35 3.74 11.83 3.53 13.6h16.94c-.21-1.77-1.3-3.25-2.87-4.12zM8.5 12a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8zm7 0a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8zM4.5 14.8v4.3c0 .66.54 1.2 1.2 1.2H7v2.2c0 .66.54 1.2 1.2 1.2s1.2-.54 1.2-1.2v-2.2h5.2v2.2c0 .66.54 1.2 1.2 1.2s1.2-.54 1.2-1.2v-2.2h1.3c.66 0 1.2-.54 1.2-1.2v-4.3H4.5z" />
    </svg>
  );
}

function CafeBazaarLogoIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={className}
      fill="none"
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="9" fill="#0FA958" />
      <path
        d="M11 11.5C11 8.74 13.24 6.5 16 6.5C18.76 6.5 21 8.74 21 11.5"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M7.5 12.2C7.5 11.37 8.17 10.7 9 10.7H23C23.83 10.7 24.5 11.37 24.5 12.2L23.4 22.8C23.28 24.05 22.23 25 20.97 25H11.03C9.77 25 8.72 24.05 8.6 22.8L7.5 12.2Z"
        fill="#FFFFFF"
        fillOpacity="0.18"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M13 16.3C13.6 17.7 14.7 18.4 16 18.4C17.3 18.4 18.4 17.7 19 16.3"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function AndroidAppDownloadWidget() {
  const [modalOpen, setModalOpen] = useState(false);
  const [config, setConfig] = useState<AndroidAppDownloadConfig | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAppConfig = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await kashanehApi.getAndroidAppConfig();
      setConfig(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'خطا در دریافت اطلاعات دانلود اپلیکیشن Android'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    void loadAppConfig();
    void kashanehApi.trackAndroidAppAction('modal_open').catch(() => {
      // Ignore analytics error silently so UI stays responsive
    });
  }, [modalOpen, loadAppConfig]);

  const handleTrackDirect = () => {
    void kashanehApi
      .trackAndroidAppAction('direct_download')
      .then((stats) => {
        setConfig((prev) => (prev ? { ...prev, stats } : prev));
      })
      .catch(() => {
        // Tracking failure must not block download link
      });
  };

  const handleTrackBazaar = () => {
    void kashanehApi
      .trackAndroidAppAction('bazaar_redirect')
      .then((stats) => {
        setConfig((prev) => (prev ? { ...prev, stats } : prev));
      })
      .catch(() => {
        // Tracking failure must not block store navigation
      });
  };

  return (
    <>
      {/* Floating Circular Android Download Button — Bottom Right on Homepage */}
      <div className="no-print group fixed bottom-5 right-5 z-40">
        <div
          role="tooltip"
          className="pointer-events-none absolute bottom-full right-0 mb-2.5 whitespace-nowrap rounded-xl border border-[#C59B27]/50 bg-[#0B1F3A] px-3 py-1.5 text-xs font-semibold text-white opacity-0 shadow-lg transition-all duration-200 group-hover:opacity-100 group-focus-within:opacity-100"
        >
          دانلود اپلیکیشن کاشانه
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          aria-label="دانلود اپلیکیشن کاشانه"
          title="دانلود اپلیکیشن کاشانه"
          className="flex h-14 w-14 cursor-pointer items-center justify-center rounded-full border-2 border-[#C59B27] bg-[#0B1F3A] text-[#A4C639] shadow-xl transition-all duration-200 hover:-translate-y-0.5 hover:scale-105 hover:border-[#D4AF37] hover:bg-[#112A4C] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27] focus-visible:ring-offset-2"
        >
          <AndroidLogoIcon className="h-7 w-7" />
        </button>
      </div>

      {/* Responsive RTL Android Download Dialog */}
      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="دانلود اپلیکیشن املاک کاشانه"
        description="دسترسی سریع به فایل های ملکی، فیلتر هوشمند و مشاهده وضعیت آگهی ها در نسخه رسمی Android"
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4">
          {loading && (
            <div className="space-y-3 py-2" aria-busy="true">
              <div className="h-14 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
              <div className="h-20 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
              <div className="h-20 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
            </div>
          )}

          {!loading && error && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
                <div className="flex-1">
                  <p className="font-semibold">دریافت اطلاعات دانلود با خطا مواجه شد</p>
                  <p className="mt-1 text-xs leading-6">{error}</p>
                </div>
              </div>
              <div className="mt-3 flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void loadAppConfig()}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  تلاش مجدد
                </Button>
              </div>
            </div>
          )}

          {!loading && !error && config && (
            <>
              {/* App Version & Release Information */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/90 p-4 dark:border-slate-800 dark:bg-[#0B172A]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B1F3A] text-[#D4AF37]">
                      <Smartphone className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                        {config.appTitle || 'اپلیکیشن املاک کاشانه'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        سیستم عامل Android
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      نسخه:{' '}
                      <span dir="ltr" className="font-mono font-semibold">
                        {config.versionName || 'در حال آماده سازی'}
                      </span>
                    </span>
                    {config.fileSizeLabel && (
                      <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                        حجم: <span dir="ltr">{config.fileSizeLabel}</span>
                      </span>
                    )}
                  </div>
                </div>

                {config.releaseNotes && (
                  <p className="mt-3 border-t border-slate-200 pt-2.5 text-xs leading-6 text-slate-600 dark:border-slate-800 dark:text-slate-300">
                    {config.releaseNotes}
                  </p>
                )}

                {config.sha256Checksum && (
                  <div className="mt-3 flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[11px] text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span className="shrink-0 font-semibold">SHA-256:</span>
                    <span dir="ltr" className="truncate font-mono">
                      {config.sha256Checksum}
                    </span>
                  </div>
                )}
              </div>

              {/* Download Methods */}
              <div className="space-y-3">
                {/* Option 1: Direct APK Download */}
                {config.direct.available ? (
                  <a
                    href={config.direct.url}
                    download
                    rel="noopener noreferrer"
                    onClick={handleTrackDirect}
                    className="group flex items-center justify-between gap-4 rounded-2xl border border-[#0B1F3A]/20 bg-[#0B1F3A] p-4 text-white transition-all duration-200 hover:-translate-y-0.5 hover:border-[#C59B27] hover:bg-[#112A4C]"
                  >
                    <div className="flex items-center gap-3.5">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#C59B27] text-[#060F1D] transition-transform group-hover:scale-105">
                        <Download className="h-6 w-6" />
                      </span>
                      <div>
                        <p className="text-sm font-bold sm:text-base">
                          دانلود مستقیم نسخه Android
                        </p>
                        <p className="mt-1 text-xs text-slate-200">
                          دریافت و نصب مستقیم اپلیکیشن کاشانه
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-[#D4AF37]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      دریافت APK
                    </span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className={cn(
                      'flex w-full cursor-not-allowed items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-right opacity-80 dark:border-slate-800 dark:bg-slate-900/60'
                    )}
                  >
                    <div className="flex items-center gap-3.5">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        <Download className="h-6 w-6" />
                      </span>
                      <div>
                        <p className="text-sm font-bold text-slate-800 sm:text-base dark:text-slate-200">
                          دانلود مستقیم نسخه Android
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          دریافت و نصب مستقیم اپلیکیشن کاشانه
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 rounded-xl border border-amber-300/60 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300">
                      {config.direct.statusLabel || 'به زودی'}
                    </span>
                  </button>
                )}

                {/* Option 2: Cafe Bazaar Store */}
                {config.bazaar.available ? (
                  <a
                    href={config.bazaar.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleTrackBazaar}
                    className="group flex items-center justify-between gap-4 rounded-2xl border border-emerald-600/30 bg-white p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-600 hover:shadow-sm dark:border-emerald-800/50 dark:bg-[#0B172A]"
                  >
                    <div className="flex items-center gap-3.5">
                      <CafeBazaarLogoIcon className="h-12 w-12 shrink-0 transition-transform group-hover:scale-105" />
                      <div>
                        <p className="text-sm font-bold text-slate-900 sm:text-base dark:text-white">
                          دانلود از کافه بازار
                        </p>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                          دریافت اپلیکیشن از فروشگاه کافه بازار
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                      مشاهده صفحه
                      <ArrowUpLeft className="h-3.5 w-3.5" />
                    </span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="flex w-full cursor-not-allowed items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-right opacity-80 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <div className="flex items-center gap-3.5">
                      <CafeBazaarLogoIcon className="h-12 w-12 shrink-0 opacity-75" />
                      <div>
                        <p className="text-sm font-bold text-slate-800 sm:text-base dark:text-slate-200">
                          دانلود از کافه بازار
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          دریافت اپلیکیشن از فروشگاه کافه بازار
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 rounded-xl border border-amber-300/60 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300">
                      {config.bazaar.statusLabel || 'به زودی'}
                    </span>
                  </button>
                )}
              </div>

              {!config.direct.available && !config.bazaar.available && (
                <p className="text-center text-xs leading-6 text-slate-500 dark:text-slate-400">
                  لینک فایل APK و صفحه کافه بازار پس از انتشار نهایی از بخش تنظیمات پنل مدیریت فعال خواهند شد.
                </p>
              )}

              {(config.stats.directDownloadClicks > 0 ||
                config.stats.bazaarRedirectClicks > 0) && (
                <p className="text-center text-[11px] text-slate-400 tabular-nums">
                  مجموع دریافت های ثبت شده:{' '}
                  {formatNumberFa(
                    config.stats.directDownloadClicks + config.stats.bazaarRedirectClicks
                  )}
                </p>
              )}
            </>
          )}
        </div>
      </Dialog>
    </>
  );
}
