import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  KeyRound,
  Lock,
  MapPin,
  Moon,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { InteractiveLocationMap } from '../../components/property/InteractiveLocationMap';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { formatDateTimeFa, toPersianDigits } from '../../lib/formatters';
import { ApiRequestError } from '../../services/httpClient';
import { kashanehApi } from '../../services/kashanehApi';
import type { SharedConfidentialMapPayload } from '../../types/kashaneh';

type ViewPhase =
  | 'loading'
  | 'ready'
  | 'needs_passcode'
  | 'needs_admin_auth'
  | 'forbidden'
  | 'error';

export function SharedConfidentialMapPage() {
  const { token = '' } = useParams<{ token: string }>();
  const { canAccessAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [phase, setPhase] = useState<ViewPhase>('loading');
  const [payload, setPayload] = useState<SharedConfidentialMapPayload | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [passcode, setPasscode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [passcodeError, setPasscodeError] = useState<string | null>(null);
  const [copiedCoords, setCopiedCoords] = useState(false);

  const loadShare = useCallback(async () => {
    if (!token.trim()) {
      setPhase('error');
      setErrorMsg('نشانی لینک اشتراک گذاری معتبر نیست.');
      return;
    }
    setPhase('loading');
    setErrorMsg('');
    setPasscodeError(null);
    try {
      const data = await kashanehApi.getSharedConfidentialMap(token);
      setPayload(data);
      setPhase('ready');
    } catch (err) {
      if (err instanceof ApiRequestError) {
        const fields = err.fieldErrors || {};
        if (err.status === 401 && fields.requiresPasscode === 'true') {
          setPhase('needs_passcode');
          return;
        }
        if (err.status === 401 && fields.requiresAdminAuth === 'true') {
          setPhase('needs_admin_auth');
          setErrorMsg(err.message);
          return;
        }
        if (err.status === 403) {
          setPhase('forbidden');
          setErrorMsg(err.message);
          return;
        }
        setPhase('error');
        setErrorMsg(err.message);
        return;
      }
      setPhase('error');
      setErrorMsg('امکان بررسی لینک اشتراک گذاری نقشه در حال حاضر وجود ندارد.');
    }
  }, [token]);

  useEffect(() => {
    void loadShare();
  }, [loadShare]);

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasscodeError(null);
    const clean = passcode.trim();
    if (!clean) {
      setPasscodeError('لطفا کد دسترسی را وارد کنید.');
      return;
    }
    setVerifying(true);
    try {
      const data = await kashanehApi.verifySharedConfidentialMapPasscode(token, clean);
      setPayload(data);
      setPhase('ready');
    } catch (err) {
      if (err instanceof ApiRequestError) {
        if (err.status === 404 || err.status === 410) {
          setPhase('error');
          setErrorMsg(err.message);
          return;
        }
        setPasscodeError(err.message);
      } else {
        setPasscodeError('خطا در بررسی کد دسترسی. لطفا دوباره تلاش کنید.');
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleCopyCoords = async () => {
    if (!payload?.map.locationSelected || payload.map.latitude === null || payload.map.longitude === null) {
      return;
    }
    const text = `${payload.map.latitude.toFixed(6)}, ${payload.map.longitude.toFixed(6)}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCoords(true);
      window.setTimeout(() => setCopiedCoords(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-slate-900 dark:bg-[#060F1D] dark:text-slate-100">
      <SeoHead
        title="نمایش امن نقشه محرمانه | املاک کاشانه"
        description="نمای اختصاصی و محافظت شده موقعیت نقشه و اطلاعات ثبتی پرونده ملک در سامانه کاشانه."
        noIndex
      />

      <header className="border-b border-slate-200 bg-white/95 px-4 py-3.5 dark:border-slate-800 dark:bg-[#0B172A]/95">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B1F3A] text-[#D4AF37]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold text-[#0B1F3A] dark:text-white">
                نمای امن نقشه محرمانه پرونده
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                املاک کاشانه · دسترسی کنترل شده و ثبت در گزارش امنیت
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'حالت روشن' : 'حالت تاریک'}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#060F1D] dark:text-[#D4AF37]"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link
              to={canAccessAdmin ? '/admin/confidential' : '/'}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-[#0B1F3A] hover:bg-slate-50 dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-200"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              {canAccessAdmin ? 'پنل اطلاعات محرمانه' : 'بازگشت به سایت'}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        {phase === 'loading' && (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center dark:border-slate-800 dark:bg-[#0B172A]">
            <RefreshCw className="h-6 w-6 animate-spin text-[#C59B27]" />
            <p className="text-sm font-bold text-[#0B1F3A] dark:text-white">
              در حال اعتبارسنجی لینک اشتراک گذاری نقشه...
            </p>
          </div>
        )}

        {phase === 'needs_passcode' && (
          <div className="mx-auto max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="border-b border-slate-200 bg-[#0B1F3A] px-6 py-5 text-white dark:border-slate-800">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#C59B27]/20 text-[#D4AF37]">
                <KeyRound className="h-5 w-5" />
              </div>
              <h1 className="mt-3 text-base font-extrabold">تایید کد دسترسی نقشه محرمانه</h1>
              <p className="mt-1 text-xs leading-6 text-slate-200">
                این لینک با کد دسترسی محافظت شده است. اطلاعات نقشه تنها پس از تایید کد نمایش داده می شوند.
              </p>
            </div>

            <form onSubmit={handlePasscodeSubmit} className="space-y-4 p-6">
              {passcodeError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{passcodeError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="share-passcode-input"
                  className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  کد دسترسی لینک
                </label>
                <input
                  id="share-passcode-input"
                  type="password"
                  dir="ltr"
                  autoFocus
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="کد دسترسی دریافتی را وارد کنید"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-sm text-slate-900 focus:border-[#0B1F3A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100"
                />
              </div>

              <Button type="submit" size="lg" className="w-full" isLoading={verifying}>
                <Lock className="h-4 w-4" />
                تایید و مشاهده نقشه پرونده
              </Button>
            </form>
          </div>
        )}

        {(phase === 'needs_admin_auth' || phase === 'forbidden') && (
          <div className="mx-auto max-w-lg rounded-2xl border border-amber-200 bg-white p-6 text-center dark:border-amber-900/50 dark:bg-[#0B172A]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-base font-extrabold text-[#0B1F3A] dark:text-white">
              {phase === 'forbidden' ? 'عدم مجوز دسترسی به نقشه محرمانه' : 'دسترسی نیازمند نشست مدیریتی مجاز'}
            </h1>
            <p className="mt-2 text-xs leading-6 text-slate-600 dark:text-slate-300">
              {errorMsg || 'برای مشاهده این لینک باید با حساب کاربری مدیر یا کارشناس مجاز وارد سیستم شده باشید.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <Link
                to="/admin/login"
                className="inline-flex h-10 items-center justify-center rounded-xl bg-[#0B1F3A] px-4 text-xs font-bold text-white hover:bg-[#13294B] dark:bg-[#C59B27] dark:text-[#060F1D]"
              >
                ورود به پنل مدیریت
              </Link>
              <Link
                to="/"
                className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                بازگشت به وب سایت
              </Link>
            </div>
          </div>
        )}

        {phase === 'error' && (
          <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-white p-6 text-center dark:border-rose-900/50 dark:bg-[#0B172A]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-base font-extrabold text-[#0B1F3A] dark:text-white">
              امکان نمایش لینک اشتراک وجود ندارد
            </h1>
            <p className="mt-2 text-xs leading-6 text-slate-600 dark:text-slate-300">
              {errorMsg || 'این لینک نامعتبر، منقضی یا توسط مدیر غیرفعال شده است.'}
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <Button variant="outline" size="sm" onClick={() => void loadShare()}>
                تلاش مجدد
              </Button>
              <Link
                to="/"
                className="inline-flex h-9 items-center justify-center rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                صفحه اصلی
              </Link>
            </div>
          </div>
        )}

        {phase === 'ready' && payload && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-[#0B1F3A] px-2 py-0.5 font-mono text-xs font-bold text-[#D4AF37] tabular-nums">
                    {toPersianDigits(payload.property.code)}
                  </span>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {payload.property.province} · {payload.property.city}
                    {payload.property.district ? ` · ${payload.property.district}` : ''}
                  </span>
                </div>
                <h1 className="text-base font-extrabold text-[#0B1F3A] dark:text-white">
                  {payload.property.title}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {payload.expiresAt && (
                  <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-600 tabular-nums dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-300">
                    اعتبار تا: {formatDateTimeFa(payload.expiresAt)}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
                  <Lock className="h-3 w-3" />
                  فقط نقشه و اطلاعات ثبتی پرونده
                </span>
              </div>
            </div>

            <InteractiveLocationMap
              province={payload.property.province}
              city={payload.property.city}
              district={payload.property.district}
              address={payload.map.mapAddress || `${payload.property.city}، ${payload.property.district}`}
              coordinates={
                payload.map.locationSelected &&
                payload.map.latitude !== null &&
                payload.map.longitude !== null
                  ? { lat: payload.map.latitude, lng: payload.map.longitude }
                  : null
              }
              locationSelected={payload.map.locationSelected}
              approximateMode={false}
              pickerMode={false}
              searchable={false}
              locked={true}
              enableBoundaryOverlay={true}
              boundaryPolygon={payload.map.parcelPolygon ?? []}
              secondaryMarkers={payload.map.secondaryMarkers ?? []}
              polygonLabel="محدوده ثبتی پلاک"
              focusLabel={`موقعیت ثبت شده پرونده ${toPersianDigits(payload.property.code)}`}
              mapHeightClass="h-72 sm:h-80 md:h-96"
            />

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0B1F3A] dark:text-white">
                  <MapPin className="h-4 w-4 text-[#C59B27]" />
                  <span>مشخصات مکانی و ثبتی مجاز برای مشاهده</span>
                </div>
                {payload.map.locationSelected && payload.map.latitude !== null && payload.map.longitude !== null && (
                  <Button variant="outline" size="sm" onClick={() => void handleCopyCoords()}>
                    {copiedCoords ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedCoords ? 'مختصات کپی شد' : 'کپی مختصات'}
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
                  <p className="text-[11px] text-slate-500">پلاک ثبتی / آدرس</p>
                  <p className="mt-1 font-bold text-[#0B1F3A] tabular-nums dark:text-white">
                    {payload.map.plaqueNumber ? toPersianDigits(payload.map.plaqueNumber) : 'ثبت نشده'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
                  <p className="text-[11px] text-slate-500">بخش / حوزه ثبتی</p>
                  <p className="mt-1 font-bold text-[#0B1F3A] tabular-nums dark:text-white">
                    {payload.map.registrySection ? toPersianDigits(payload.map.registrySection) : 'ثبت نشده'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
                  <p className="text-[11px] text-slate-500">کد پستی</p>
                  <p dir="ltr" className="mt-1 text-right font-mono font-bold text-[#0B1F3A] tabular-nums dark:text-white">
                    {payload.map.postalCode || '-'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
                  <p className="text-[11px] text-slate-500">مختصات جغرافیایی</p>
                  <p dir="ltr" className="mt-1 text-right font-mono font-bold text-[#0B1F3A] tabular-nums dark:text-white">
                    {payload.map.locationSelected &&
                    payload.map.latitude !== null &&
                    payload.map.longitude !== null
                      ? `${toPersianDigits(payload.map.latitude.toFixed(6))}, ${toPersianDigits(payload.map.longitude.toFixed(6))}`
                      : 'ثبت نشده'}
                  </p>
                </div>
              </div>

              {(payload.map.mapAddress || payload.map.mapNotes) && (
                <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                  {payload.map.mapAddress && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
                      <p className="text-[11px] text-slate-500">نشانی مکانی ثبت شده روی نقشه</p>
                      <p className="mt-1 leading-6 font-medium text-slate-800 dark:text-slate-100">
                        {payload.map.mapAddress}
                      </p>
                    </div>
                  )}
                  {payload.map.mapNotes && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
                      <p className="text-[11px] text-slate-500">توضیحات دسترسی و مسیر نقشه</p>
                      <p className="mt-1 leading-6 font-medium text-slate-800 dark:text-slate-100">
                        {payload.map.mapNotes}
                      </p>
                    </div>
                  )}
                </div>
              )}

              <p className="mt-4 text-[11px] text-slate-500 dark:text-slate-400">
                نکته امنیتی: اطلاعات هویتی مالک، شماره تماس و سوابق مذاکره در این لینک نمایش داده نمی شوند.
              </p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
