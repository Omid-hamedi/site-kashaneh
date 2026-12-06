import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Building2,
  CheckCircle2,
  Download,
  Eye,
  Inbox,
  TrendingUp,
  Users,
  XCircle,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { StatusIndicator } from '../../components/property/StatusIndicator';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { JalaliDatePicker } from '../../components/ui/JalaliDatePicker';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import {
  categoryLabel,
  dealTypeLabel,
  formatDateFa,
  formatNumberFa,
  statusLabel,
  toPersianDigits,
} from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { AdminOverviewStats, Property } from '../../types/kashaneh';

function shiftDaysIso(days: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function AdminReportsPage() {
  const [overview, setOverview] = useState<AdminOverviewStats | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsRes, propsRes] = await Promise.all([
        kashanehApi.getAdminOverview({
          startDate: dateFrom || undefined,
          endDate: dateTo || undefined,
        }),
        kashanehApi.listProperties({
          includeAllStatuses: true,
          pageSize: 200,
        }),
      ]);
      setOverview(statsRes);
      setProperties([...propsRes.results].sort((a, b) => b.viewsCount - a.viewsCount));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت آمار و گزارش ها');
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const filteredProperties = properties.filter((p) => {
    const d = p.createdAt.slice(0, 10);
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    return true;
  });

  const topVisited = [...filteredProperties].sort((a, b) => b.viewsCount - a.viewsCount).slice(0, 6);
  const monthlySeries = overview?.monthlySeries ?? [];
  const maxMonthlyVal = Math.max(
    ...monthlySeries.map((pt) => Math.max(pt.views, pt.listings)),
    1
  );

  const applyQuickPreset = (days: number | null) => {
    if (days === null) {
      setDateFrom('');
      setDateTo('');
      return;
    }
    setDateFrom(shiftDaysIso(days));
    setDateTo(shiftDaysIso(0));
  };

  const exportCsv = () => {
    const header = 'کد ملک,عنوان ملک,نوع ملک,نوع معامله,وضعیت,بازدید,تاریخ ثبت (شمسی)';
    const rows = filteredProperties.map(
      (p) =>
        `"${p.code}","${p.title}","${categoryLabel(p.category)}","${dealTypeLabel(
          p.dealType
        )}","${statusLabel(p.status)}",${p.viewsCount},"${formatDateFa(p.createdAt)}"`
    );
    const csv = '\uFEFF' + [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kashaneh-reports-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AdminLayout
      title="آمار و گزارش های عملکرد سامانه"
      breadcrumb="آمار و گزارش ها"
      actions={
        <Button
          size="sm"
          variant="outline"
          onClick={exportCsv}
          disabled={filteredProperties.length === 0}
        >
          <Download className="h-4 w-4" />
          خروجی CSV گزارش (شمسی)
        </Button>
      }
    >
      <SeoHead
        title="آمار و گزارش ها | پنل کاشانه"
        description="آمار دقیق املاک فعال و غیرفعال، کاربران ثبت نام شده، درخواست های آگهی و توزیع معاملات کاشانه با فیلتر تاریخ شمسی."
      />

      {loading && <TableSkeleton rows={6} />}
      {!loading && error && <ErrorState description={error} onRetry={loadReports} />}

      {!loading && !error && overview && (
        <div className="space-y-6">
          {/* Jalali Date Filter + Presets */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                فیلتر بازه زمانی گزارش بر اساس تقویم شمسی
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyQuickPreset(null)}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium ${
                    !dateFrom && !dateTo
                      ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-[#060F1D] dark:text-slate-300'
                  }`}
                >
                  همه زمان ها
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickPreset(7)}
                  className="cursor-pointer rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200 dark:bg-[#060F1D] dark:text-slate-300"
                >
                  ۷ روز اخیر
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickPreset(30)}
                  className="cursor-pointer rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200 dark:bg-[#060F1D] dark:text-slate-300"
                >
                  ۳۰ روز اخیر
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickPreset(90)}
                  className="cursor-pointer rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200 dark:bg-[#060F1D] dark:text-slate-300"
                >
                  ۹۰ روز اخیر
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <JalaliDatePicker
                label="از تاریخ (شمسی)"
                value={dateFrom}
                onChange={(iso) => setDateFrom(iso)}
              />
              <JalaliDatePicker
                label="تا تاریخ (شمسی)"
                value={dateTo}
                onChange={(iso) => setDateTo(iso)}
              />
              <div className="flex items-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setDateFrom('');
                    setDateTo('');
                  }}
                >
                  پاک کردن بازه تاریخ
                </Button>
              </div>
            </div>
          </div>

          {/* Real KPI Summary Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>کل املاک ثبت شده</span>
                <Building2 className="h-4 w-4 text-[#C59B27]" />
              </div>
              <p className="mt-2.5 text-2xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
                {formatNumberFa(overview.totalProperties)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>فایل های فعال</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2.5 text-2xl font-extrabold text-emerald-700 tabular-nums dark:text-emerald-400">
                {formatNumberFa(overview.activeProperties)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>غیرفعال و واگذارشده</span>
                <XCircle className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2.5 text-2xl font-extrabold text-amber-700 tabular-nums dark:text-amber-400">
                {formatNumberFa(overview.inactiveProperties)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>کاربران ثبت نام شده</span>
                <Users className="h-4 w-4 text-[#0B1F3A] dark:text-[#C59B27]" />
              </div>
              <p className="mt-2.5 text-2xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
                {formatNumberFa(overview.registeredUsersCount)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>کل درخواست های آگهی</span>
                <Inbox className="h-4 w-4 text-[#C59B27]" />
              </div>
              <p className="mt-2.5 text-2xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
                {formatNumberFa(overview.totalRequestsCount)}
              </p>
              <p className="mt-0.5 text-[11px] text-amber-600 tabular-nums dark:text-amber-400">
                {formatNumberFa(overview.pendingRequestsCount)} در صف بررسی
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>مجموع بازدیدها</span>
                <Eye className="h-4 w-4 text-[#C59B27]" />
              </div>
              <p className="mt-2.5 text-2xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
                {formatNumberFa(overview.totalViews)}
              </p>
            </div>
          </div>

          {/* Distributions & Jalali Trend Chart */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-6 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#C59B27]" />
                <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                  روند ثبت و بازدید ماهانه (تقویم شمسی)
                </h2>
              </div>
              {monthlySeries.length === 0 ? (
                <p className="mt-6 text-xs text-slate-500">
                  در بازه انتخاب شده داده ای برای رسم نمودار ثبت نشده است.
                </p>
              ) : (
                <div className="mt-6 flex h-52 items-end gap-3 overflow-x-auto pt-4">
                  {monthlySeries.map((point) => {
                    const heightPct = Math.max(12, Math.round((point.views / maxMonthlyVal) * 100));
                    return (
                      <div
                        key={point.month}
                        className="flex h-full min-w-[68px] flex-1 flex-col items-center justify-end gap-2"
                      >
                        <span className="text-[11px] font-semibold text-slate-600 tabular-nums dark:text-slate-300">
                          {formatNumberFa(point.listings)} ملک / {formatNumberFa(point.views)} بازدید
                        </span>
                        <div className="flex w-full max-w-[44px] flex-1 items-end rounded-xl bg-slate-100 p-1 dark:bg-[#060F1D]">
                          <div
                            className="w-full rounded-lg bg-[#0B1F3A] transition-all dark:bg-[#C59B27]"
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span className="text-center text-[11px] font-medium text-slate-700 dark:text-slate-300">
                          {point.month}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:col-span-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
                <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                  توزیع بر اساس نوع ملک
                </h2>
                <div className="mt-4 space-y-3">
                  {overview.categoryDistribution.map((cat) => (
                    <div key={cat.label}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {cat.label}
                        </span>
                        <span className="text-slate-500 tabular-nums dark:text-slate-400">
                          {formatNumberFa(cat.count)} ({formatNumberFa(cat.percentage)}٪)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#060F1D]">
                        <div
                          className="h-full rounded-full bg-[#C59B27]"
                          style={{ width: `${Math.max(4, cat.percentage)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-[#C59B27]" />
                  <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                    توزیع نوع معامله
                  </h2>
                </div>
                <div className="mt-4 space-y-3">
                  {(overview.dealDistribution ?? []).map((deal) => (
                    <div key={deal.dealType}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {deal.label}
                        </span>
                        <span className="text-slate-500 tabular-nums dark:text-slate-400">
                          {formatNumberFa(deal.count)} ({formatNumberFa(deal.percentage)}٪)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#060F1D]">
                        <div
                          className="h-full rounded-full bg-[#0B1F3A] dark:bg-[#C59B27]"
                          style={{ width: `${Math.max(4, deal.percentage)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Most Visited Ranking */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
            <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
              پربازدیدترین املاک در بازه انتخاب شده
            </h2>
            <div className="mt-4 space-y-3">
              {topVisited.length === 0 ? (
                <p className="text-xs text-slate-500">ملکی در این بازه زمانی یافت نشد.</p>
              ) : (
                topVisited.map((item, idx) => {
                  const max = topVisited[0]?.viewsCount || 1;
                  const pct = Math.max(8, Math.round((item.viewsCount / max) * 100));
                  return (
                    <div key={item.id}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {formatNumberFa(idx + 1)}. {toPersianDigits(item.code)} — {item.title}
                        </span>
                        <span className="font-bold text-[#C59B27] tabular-nums">
                          {formatNumberFa(item.viewsCount)} بازدید
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#060F1D]">
                        <div
                          className="h-full rounded-full bg-[#0B1F3A] dark:bg-[#C59B27]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Detailed Per-Property Visit Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                گزارش جزئی بازدید به تفکیک هر ملک
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#060F1D]">
                  <tr>
                    <th className="px-4 py-3">کد</th>
                    <th className="px-4 py-3">عنوان ملک</th>
                    <th className="px-4 py-3">کاربری</th>
                    <th className="px-4 py-3">معامله</th>
                    <th className="px-4 py-3">وضعیت</th>
                    <th className="px-4 py-3">تعداد بازدید</th>
                    <th className="px-4 py-3">تاریخ ثبت (شمسی)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredProperties.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-3 font-bold text-[#0B1F3A] tabular-nums dark:text-[#D4AF37]">
                        {toPersianDigits(item.code)}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                        {item.title}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                        {categoryLabel(item.category)}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                        {dealTypeLabel(item.dealType)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusIndicator
                          status={item.status}
                          countdownDays={item.deletionCountdownDays}
                        />
                      </td>
                      <td className="px-4 py-3 font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatNumberFa(item.viewsCount)}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-500">
                        {formatDateFa(item.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
