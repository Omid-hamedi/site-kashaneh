import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Database,
  History,
  Play,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Switch } from '../../components/ui/Dialog';
import { Select } from '../../components/ui/FormControls';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDateTimeFa, formatNumberFa } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  LogCleanupInterval,
  LogCleanupRunRecord,
  LogCleanupSummary,
} from '../../types/kashaneh';

const INTERVAL_LABELS: Record<LogCleanupInterval, string> = {
  weekly: 'هفتگی (لاگ های قدیمی تر از ۷ روز)',
  monthly: 'ماهانه (لاگ های قدیمی تر از ۱ ماه تقویمی)',
  yearly: 'سالانه (لاگ های قدیمی تر از ۱ سال تقویمی)',
};

const INTERVAL_SHORT_LABELS: Record<LogCleanupInterval, string> = {
  weekly: 'هفتگی',
  monthly: 'ماهانه',
  yearly: 'سالانه',
};

export function AdminLogCleanupPage() {
  const { isPrimaryAdmin } = useAuth();
  const { showToast } = useToast();

  const [summary, setSummary] = useState<LogCleanupSummary | null>(null);
  const [intervalDraft, setIntervalDraft] = useState<LogCleanupInterval>('monthly');
  const [autoEnabledDraft, setAutoEnabledDraft] = useState(false);
  const [batchSizeDraft, setBatchSizeDraft] = useState(500);
  const [protectSecurityDraft, setProtectSecurityDraft] = useState(true);
  const [securityMonthsDraft, setSecurityMonthsDraft] = useState(12);
  const [lastRunResult, setLastRunResult] = useState<LogCleanupRunRecord | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async (intervalOverride?: LogCleanupInterval) => {
    setLoading(true);
    setError(null);
    try {
      const data = await kashanehApi.getLogCleanupSummary(intervalOverride);
      setSummary(data);
      if (!intervalOverride) {
        setIntervalDraft(data.settings.interval);
      }
      setAutoEnabledDraft(data.settings.autoCleanupEnabled);
      setBatchSizeDraft(data.settings.batchSize);
      setProtectSecurityDraft(data.settings.protectSecurityLogs);
      setSecurityMonthsDraft(data.settings.securityLogsRetentionMonths);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت وضعیت پاک سازی لاگ ها');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const handleIntervalChange = async (next: LogCleanupInterval) => {
    setIntervalDraft(next);
    try {
      const preview = await kashanehApi.getLogCleanupSummary(next);
      setSummary(preview);
    } catch {
      // keep previous summary
    }
  };

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      const updated = await kashanehApi.updateLogCleanupSettings({
        autoCleanupEnabled: autoEnabledDraft,
        interval: intervalDraft,
        batchSize: batchSizeDraft,
        protectSecurityLogs: protectSecurityDraft,
        securityLogsRetentionMonths: securityMonthsDraft,
      });
      setSummary(updated);
      showToast(
        'تنظیمات پاک سازی ذخیره شد',
        autoEnabledDraft
          ? `پاک سازی خودکار با بازه ${INTERVAL_SHORT_LABELS[intervalDraft]} فعال گردید.`
          : 'تنظیمات ذخیره شد (پاک سازی خودکار غیرفعال است).',
        'success'
      );
    } catch (err) {
      showToast(
        'خطا در ذخیره تنظیمات',
        err instanceof Error ? err.message : 'ذخیره تنظیمات انجام نشد.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRunNow = async () => {
    setConfirmOpen(false);
    setRunning(true);
    try {
      const res = await kashanehApi.runLogCleanup({
        interval: intervalDraft,
        includeSecurityLogs: !protectSecurityDraft && isPrimaryAdmin,
      });
      setSummary(res.summary);
      setLastRunResult(res.run);
      if (res.run.status === 'success') {
        showToast(
          'پاک سازی لاگ ها با موفقیت انجام شد',
          `${formatNumberFa(res.run.totalDeleted)} رکورد قدیمی تر از بازه انتخابی حذف گردید.`,
          'success'
        );
      } else {
        showToast(
          'پاک سازی با هشدار همراه بود',
          res.run.errorDetails || 'برخی رکوردها پاک سازی نشدند.',
          'error'
        );
      }
    } catch (err) {
      showToast(
        'خطا در اجرای پاک سازی',
        err instanceof Error ? err.message : 'اجرای پاک سازی ناموفق بود.',
        'error'
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <AdminLayout
      title="مدیریت و پاک سازی لاگ ها"
      breadcrumb="سیستم و امنیت / مدیریت و پاک سازی لاگ ها"
      actions={
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => void loadSummary(intervalDraft)}
            disabled={loading || running}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            بروزرسانی آمار
          </Button>
          <Button
            size="sm"
            onClick={() => void handleSaveSettings()}
            disabled={saving || loading}
          >
            <Save className="h-4 w-4" />
            {saving ? 'در حال ذخیره...' : 'ذخیره تنظیمات'}
          </Button>
        </div>
      }
    >
      <SeoHead
        title="مدیریت و پاک سازی لاگ ها | پنل کاشانه"
        description="تنظیم زمان بندی خودکار و پاک سازی ایمن لاگ های عملیاتی پایگاه داده بدون دستکاری اطلاعات حیاتی."
        noIndex
      />

      {loading && !summary && <TableSkeleton rows={6} />}
      {!loading && error && !summary && <ErrorState description={error} onRetry={() => void loadSummary()} />}

      {summary && (
        <div className="space-y-6">
          {/* KPI Summary Row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>کل رکوردهای لاگ</span>
                <Database className="h-4 w-4 text-[#0B1F3A] dark:text-[#C59B27]" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
                {formatNumberFa(summary.totalLogsCount)}
              </p>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs dark:border-amber-900/40 dark:bg-amber-950/20">
              <div className="flex items-center justify-between text-xs text-amber-800 dark:text-amber-300">
                <span>واجد شرایط حذف ({INTERVAL_SHORT_LABELS[intervalDraft]})</span>
                <Trash2 className="h-4 w-4" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-amber-900 tabular-nums dark:text-amber-200">
                {formatNumberFa(summary.eligibleCount)}
              </p>
              <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-400">
                قبل از {formatDateTimeFa(summary.cutoffDate)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>آخرین اجرای پاک سازی</span>
                <History className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-sm font-bold text-[#0B1F3A] dark:text-white">
                {summary.settings.lastRunAt
                  ? formatDateTimeFa(summary.settings.lastRunAt)
                  : 'هنوز اجرا نشده'}
              </p>
              {summary.settings.lastRunAt && (
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  حذف شده: {formatNumberFa(summary.settings.lastDeletedCount)} رکورد
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>اجرای زمان بندی شده بعدی</span>
                <Clock className="h-4 w-4 text-[#C59B27]" />
              </div>
              <p className="mt-2 text-sm font-bold text-[#0B1F3A] dark:text-white">
                {summary.settings.autoCleanupEnabled && summary.settings.nextScheduledRunAt
                  ? formatDateTimeFa(summary.settings.nextScheduledRunAt)
                  : 'خودکار غیرفعال است'}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                موتور زمان بندی: {summary.schedulerEngine === 'celery-beat' ? 'Celery Beat' : 'زمان بند داخلی سرور'}
              </p>
            </div>
          </div>

          {/* Post-run Feedback Banner */}
          {lastRunResult && (
            <div
              className={`flex flex-wrap items-start justify-between gap-3 rounded-2xl border p-4 text-xs ${
                lastRunResult.status === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200'
                  : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {lastRunResult.status === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                )}
                <div>
                  <p className="font-bold">
                    گزارش آخرین اجرای دستی ({INTERVAL_SHORT_LABELS[lastRunResult.interval]}):{' '}
                    {formatNumberFa(lastRunResult.totalDeleted)} رکورد حذف شد
                  </p>
                  <p className="mt-0.5 opacity-85">
                    مدت اجرا: {formatNumberFa(lastRunResult.durationMs)} میلی ثانیه | زمان ثبت:{' '}
                    {formatDateTimeFa(lastRunResult.createdAt)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLastRunResult(null)}
                className="text-[11px] font-semibold underline"
              >
                بستن
              </button>
            </div>
          )}

          {/* Cleanup Settings & Manual Trigger */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <AdminSection
              title="تنظیمات دوره پاک سازی و اجرای خودکار"
              description="انتخاب بازه زمانی بر اساس تاریخ ایجاد واقعی هر رکورد لاگ"
              icon={<Calendar className="h-4 w-4" />}
              variant="default"
              persistKey="log_cleanup_settings"
              className="lg:col-span-7"
              bodyClassName="space-y-4"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                    بازه نگهداری لاگ های عملیاتی
                  </label>
                  <Select
                    value={intervalDraft}
                    onChange={(e) => void handleIntervalChange(e.target.value as LogCleanupInterval)}
                  >
                    <option value="weekly">{INTERVAL_LABELS.weekly}</option>
                    <option value="monthly">{INTERVAL_LABELS.monthly}</option>
                    <option value="yearly">{INTERVAL_LABELS.yearly}</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                    حجم هر دسته حذف (Batch Size)
                  </label>
                  <input
                    type="number"
                    min={50}
                    max={2000}
                    step={50}
                    value={batchSizeDraft}
                    onChange={(e) => setBatchSizeDraft(Math.min(2000, Math.max(50, Number(e.target.value) || 500)))}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#060F1D] dark:text-white"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#060F1D]/60">
                <Switch
                  checked={autoEnabledDraft}
                  onChange={setAutoEnabledDraft}
                  label="فعال سازی پاک سازی خودکار زمان بندی شده"
                />
                <p className="mt-1.5 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                  در حالت فعال، سامانه به صورت خودکار و بدون ایجاد وقفه در عملکرد سایت، فقط لاگ های قدیمی تر از بازه انتخابی را در دسته های ایمن حذف می کند.
                </p>
              </div>

              {/* Separate Security Logs Policy */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 dark:border-amber-900/40 dark:bg-amber-950/20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>سیاست نگهداری مجزا برای لاگ های امنیتی و ورود کاربران</span>
                  </div>
                  {!isPrimaryAdmin && <Badge variant="neutral">فقط مدیر اصلی</Badge>}
                </div>
                <div className="mt-2.5 space-y-2.5">
                  <Switch
                    checked={protectSecurityDraft}
                    onChange={(val) => {
                      if (!isPrimaryAdmin) {
                        showToast('محدودیت دسترسی', 'تغییر سیاست امنیتی فقط توسط مدیر اصلی مجاز است.', 'error');
                        return;
                      }
                      setProtectSecurityDraft(val);
                    }}
                    label="محافظت کامل از لاگ های امنیتی (عدم حذف خودکار)"
                  />
                  <div className="flex flex-wrap items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
                    <span>حداقل مدت نگهداری امنیتی (ماه):</span>
                    <input
                      type="number"
                      min={3}
                      max={60}
                      disabled={!isPrimaryAdmin}
                      value={securityMonthsDraft}
                      onChange={(e) => setSecurityMonthsDraft(Math.min(60, Math.max(3, Number(e.target.value) || 12)))}
                      className="h-8 w-20 rounded-lg border border-amber-300 bg-white px-2 text-center text-xs text-slate-900 disabled:opacity-60 dark:border-amber-800 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <Button
                  variant="outline"
                  onClick={() => void handleSaveSettings()}
                  disabled={saving}
                >
                  <Save className="h-4 w-4" />
                  {saving ? 'در حال ذخیره...' : 'ذخیره تنظیمات'}
                </Button>

                <Button
                  variant="danger"
                  onClick={() => setConfirmOpen(true)}
                  disabled={running}
                >
                  <Play className="h-4 w-4" />
                  {running
                    ? 'در حال پاک سازی...'
                    : `اجرای دستی پاک سازی (${formatNumberFa(summary.eligibleCount)} رکورد)`}
                </Button>
              </div>
            </AdminSection>

            {/* Protected Entities Card */}
            <AdminSection
              title="داده های محافظت شده (هرگز حذف نمی شوند)"
              description="این جداول و اسناد تحت هیچ شرایطی توسط سیستم پاک سازی لاگ حذف نمی شوند."
              icon={<ShieldCheck className="h-4 w-4 text-emerald-600" />}
              variant="jade"
              persistKey="log_cleanup_protected"
              className="lg:col-span-5"
            >
              <ul className="space-y-2">
                {summary.protectedEntities.map((item) => (
                  <li
                    key={item.key}
                    className="flex items-start gap-2 rounded-xl border border-emerald-200/80 bg-white/80 p-2.5 text-xs dark:border-emerald-900/40 dark:bg-[#060F1D]/60"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <div className="min-w-0">
                      <p className="font-bold text-[#0B1F3A] dark:text-white">{item.label}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{item.reason}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </AdminSection>
          </div>

          {/* Per-table breakdown */}
          <AdminSection
            title="وضعیت تفکیکی دسته های لاگ پایگاه داده"
            icon={<Database className="h-4 w-4" />}
            variant="slate"
            persistKey="log_cleanup_breakdown"
            bodyClassName="p-0"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#060F1D]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">نام دسته لاگ</th>
                    <th className="px-4 py-3 font-semibold">تعداد کل</th>
                    <th className="px-4 py-3 font-semibold">واجد شرایط حذف</th>
                    <th className="px-4 py-3 font-semibold">وضعیت سیاست</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {summary.operationalCategories.map((cat) => (
                    <tr key={cat.key}>
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-100">{cat.label}</td>
                      <td className="px-4 py-3 tabular-nums">{formatNumberFa(cat.total)}</td>
                      <td className="px-4 py-3 font-bold text-amber-700 tabular-nums dark:text-amber-400">
                        {formatNumberFa(cat.eligible)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="gold">قابل پاک سازی ({INTERVAL_SHORT_LABELS[intervalDraft]})</Badge>
                      </td>
                    </tr>
                  ))}
                  {summary.securityCategories.map((cat) => (
                    <tr key={cat.key} className="bg-amber-50/30 dark:bg-amber-950/10">
                      <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-100">{cat.label}</td>
                      <td className="px-4 py-3 tabular-nums">{formatNumberFa(cat.total)}</td>
                      <td className="px-4 py-3 font-bold tabular-nums">{formatNumberFa(cat.eligible)}</td>
                      <td className="px-4 py-3">
                        <Badge variant={cat.protected ? 'success' : 'danger'}>
                          {cat.protected
                            ? 'محافظت شده (حذف نمی شود)'
                            : `نگهداری ${formatNumberFa(cat.retentionMonths)} ماه`}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AdminSection>

          {/* Persistent Execution History */}
          <AdminSection
            title="گزارش دائمی اجراهای پاک سازی"
            description="این تاریخچه برای ممیزی نگهداری می شود و هرگز توسط پاک سازی عادی حذف نمی شود."
            icon={<History className="h-4 w-4" />}
            variant="default"
            persistKey="log_cleanup_runs"
            bodyClassName="p-0"
          >
            {summary.recentRuns.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="هنوز گزارشی ثبت نشده است"
                  description="پس از اولین اجرای دستی یا خودکار پاک سازی، جزئیات کامل آن در اینجا ثبت خواهد شد."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#060F1D]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">زمان اجرا</th>
                      <th className="px-4 py-3 font-semibold">نوع اجرا</th>
                      <th className="px-4 py-3 font-semibold">بازه</th>
                      <th className="px-4 py-3 font-semibold">عامل</th>
                      <th className="px-4 py-3 font-semibold">تعداد حذف</th>
                      <th className="px-4 py-3 font-semibold">مدت</th>
                      <th className="px-4 py-3 font-semibold">وضعیت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {summary.recentRuns.map((run) => (
                      <tr key={run.id}>
                        <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300">
                          {formatDateTimeFa(run.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          {run.triggerType === 'scheduled' ? 'خودکار' : 'دستی'}
                        </td>
                        <td className="px-4 py-3">{INTERVAL_SHORT_LABELS[run.interval] || run.interval}</td>
                        <td className="px-4 py-3">{run.actorLabel || run.actorUsername}</td>
                        <td className="px-4 py-3 font-bold tabular-nums">{formatNumberFa(run.totalDeleted)}</td>
                        <td className="px-4 py-3 tabular-nums text-slate-500">
                          {formatNumberFa(run.durationMs)} ms
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant={
                              run.status === 'success'
                                ? 'success'
                                : run.status === 'partial'
                                  ? 'gold'
                                  : 'danger'
                            }
                          >
                            {run.status === 'success'
                              ? 'موفق'
                              : run.status === 'partial'
                                ? 'موفق نسبی'
                                : 'خطا'}
                          </Badge>
                          {run.errorDetails && (
                            <p className="mt-1 text-[10px] text-rose-600">{run.errorDetails}</p>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </AdminSection>
        </div>
      )}

      {/* Confirm Manual Cleanup Modal */}
      {confirmOpen && summary && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#0B172A]">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-[#0B1F3A] dark:text-white">
                  تایید اجرای دستی پاک سازی لاگ ها
                </h2>
                <p className="mt-1.5 text-xs leading-6 text-slate-600 dark:text-slate-300">
                  در این عملیات، فقط لاگ های عملیاتی قدیمی تر از{' '}
                  <strong>{INTERVAL_SHORT_LABELS[intervalDraft]}</strong> (مجموعا{' '}
                  <strong>{formatNumberFa(summary.eligibleCount)} رکورد</strong>) حذف می شوند.
                  حساب های کاربری، املاک، اطلاعات محرمانه و تاریخچه این عملیات هرگز حذف نخواهند شد.
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setConfirmOpen(false)}>
                انصراف
              </Button>
              <Button variant="danger" size="sm" onClick={() => void handleRunNow()}>
                تایید و شروع پاک سازی
              </Button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
