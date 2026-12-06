import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  Inbox,
  Plus,
  Star,
  TrendingUp,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { StatusIndicator } from '../../components/property/StatusIndicator';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import {
  dealTypeLabel,
  formatDateFa,
  formatDateTimeFa,
  formatNumberFa,
  formatToman,
  toPersianDigits,
} from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { AdminOverviewStats, Property, SystemLog } from '../../types/kashaneh';

export function AdminOverviewPage() {
  const { hasPermission } = useAuth();
  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [recent, setRecent] = useState<Property[]>([]);
  const [activities, setActivities] = useState<SystemLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const canManageProperties = hasPermission('properties');
  const canViewRequests = hasPermission('requests');
  const canViewReports = hasPermission('reports');
  const canViewLogs = hasPermission('settings');

  const loadOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const [overviewRes, propsRes, logsRes] = await Promise.all([
        kashanehApi.getAdminOverview(),
        canManageProperties
          ? kashanehApi
              .listProperties({ includeAllStatuses: true, pageSize: 6, sort: 'newest' })
              .catch(() => ({ results: [] as Property[] }))
          : Promise.resolve({ results: [] as Property[] }),
        canViewLogs ? kashanehApi.listLogs().catch(() => []) : Promise.resolve([] as SystemLog[]),
      ]);
      setStats(overviewRes);
      setRecent(propsRes.results);
      setActivities(logsRes.slice(0, 6));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری داشبورد');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, [canManageProperties, canViewLogs]);

  const maxMonthlyViews = stats
    ? Math.max(...stats.monthlySeries.map((item) => item.views), 1)
    : 1;

  const formatPriceSummary = (item: Property) => {
    if (item.dealType === 'sale' || item.dealType === 'presale' || item.dealType === 'partnership') {
      return formatToman(item.price);
    }
    return formatToman(item.deposit);
  };

  return (
    <AdminLayout
      title="داشبورد مدیریت کاشانه"
      breadcrumb="داشبورد"
      actions={
        canManageProperties ? (
          <Link to="/admin/properties/new">
            <Button size="sm">
              <Plus className="h-4 w-4" />
              ثبت ملک جدید
            </Button>
          </Link>
        ) : undefined
      }
    >
      <SeoHead
        title="داشبورد مدیریت | املاک کاشانه"
        description="آمار کلی املاک، وضعیت فایل ها، درخواست های مشتری و آخرین فعالیت های پنل مدیریت کاشانه."
      />

      {loading && <TableSkeleton rows={6} />}
      {!loading && error && <ErrorState description={error} onRetry={loadOverview} />}

      {!loading && !error && stats && (
        <div className="space-y-6">
          {stats.isSampleData && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
              توجه: ارقام و سری های زمانی نمایش داده شده در حالت پیش نمایش فرانت اند بر اساس داده
              نمونه محاسبه شده اند و با اتصال به سرور واقعی بروزرسانی می شوند.
            </div>
          )}

          {/* Primary KPI Row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                <span className="text-xs font-medium">کل املاک ثبت شده</span>
                <Building2 className="h-4 w-4 text-[#C59B27]" />
              </div>
              <p className="mt-3 text-2xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
                {formatNumberFa(stats.totalProperties)}
              </p>
              <p className="mt-1 text-xs text-emerald-700 tabular-nums dark:text-emerald-400">
                {formatNumberFa(stats.activeProperties)} فایل فعال در سایت
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                <span className="text-xs font-medium">فروش و رهن و اجاره</span>
                <TrendingUp className="h-4 w-4 text-[#C59B27]" />
              </div>
              <p className="mt-3 text-2xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
                {formatNumberFa(stats.saleCount)} فروش
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {formatNumberFa(stats.rentMortgageCount)} فایل رهن و اجاره
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                <span className="text-xs font-medium">برگزیده و واگذارشده</span>
                <Star className="h-4 w-4 text-[#C59B27]" />
              </div>
              <p className="mt-3 text-2xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
                {formatNumberFa(stats.featuredCount)} ویژه
              </p>
              <p className="mt-1 text-xs text-rose-700 tabular-nums dark:text-rose-400">
                {formatNumberFa(stats.soldCount)} فروخته شده · {formatNumberFa(stats.rentedCount)}{' '}
                اجاره رفته
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                <span className="text-xs font-medium">مجموع بازدید املاک</span>
                <Eye className="h-4 w-4 text-[#C59B27]" />
              </div>
              <p className="mt-3 text-2xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
                {formatNumberFa(stats.totalViews)}
              </p>
              <p className="mt-1 text-xs text-amber-700 tabular-nums dark:text-amber-400">
                {formatNumberFa(stats.pendingDeletionCount)} فایل در انتظار حذف
              </p>
            </div>

            {canViewRequests ? (
              <Link
                to="/admin/customer-requests"
                className="rounded-2xl border border-[#C59B27]/40 bg-[#C59B27]/10 p-5 transition-colors hover:bg-[#C59B27]/15 dark:bg-[#C59B27]/10"
              >
                <div className="flex items-center justify-between text-[#0B1F3A] dark:text-[#D4AF37]">
                  <span className="text-xs font-bold">درخواست های ثبت آگهی مشتری</span>
                  <Inbox className="h-4 w-4" />
                </div>
                <p className="mt-3 text-2xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
                  {formatNumberFa(stats.pendingRequestsCount)} در صف
                </p>
                <p className="mt-1 text-xs font-semibold text-[#C59B27]">
                  مشاهده و هماهنگی با مالکان
                </p>
              </Link>
            ) : (
              <div className="rounded-2xl border border-[#C59B27]/30 bg-[#C59B27]/10 p-5 dark:bg-[#C59B27]/10">
                <div className="flex items-center justify-between text-[#0B1F3A] dark:text-[#D4AF37]">
                  <span className="text-xs font-bold">درخواست های ثبت آگهی مشتری</span>
                  <Inbox className="h-4 w-4" />
                </div>
                <p className="mt-3 text-2xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
                  {formatNumberFa(stats.pendingRequestsCount)} در صف
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  در انتظار بررسی کارشناس مجاز
                </p>
              </div>
            )}
          </div>

          {/* Charts + Category Distribution */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                    روند بازدید ماهانه املاک (شمسی)
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    آمار بازدید ثبت شده صفحات ملک بر اساس ماه های شمسی
                  </p>
                </div>
                {canViewReports && (
                  <Link
                    to="/admin/reports"
                    className="text-xs font-semibold text-[#C59B27] hover:underline"
                  >
                    گزارش کامل آمار
                  </Link>
                )}
              </div>

              <div className="mt-6 grid h-52 grid-cols-6 items-end gap-3 pt-4">
                {stats.monthlySeries.map((point) => {
                  const heightPct = Math.max(12, Math.round((point.views / maxMonthlyViews) * 100));
                  return (
                    <div
                      key={point.month}
                      className="flex h-full flex-col items-center justify-end gap-2"
                    >
                      <span className="text-[11px] font-medium text-slate-600 tabular-nums dark:text-slate-400">
                        {formatNumberFa(point.views)}
                      </span>
                      <div className="flex w-full max-w-[44px] flex-1 items-end rounded-xl bg-slate-100 p-1 dark:bg-[#060F1D]">
                        <div
                          className="w-full rounded-lg bg-[#0B1F3A] transition-all duration-300 dark:bg-[#C59B27]"
                          style={{ height: `${heightPct}%` }}
                          title={`${point.month}: ${formatNumberFa(point.views)} بازدید`}
                        />
                      </div>
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {point.month}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5 dark:border-slate-800 dark:bg-[#0B172A]">
              <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                توزیع شش گانه انواع ملک
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                سهم هر نوع کاربری از کل فایل های سامانه
              </p>

              <div className="mt-5 space-y-3.5">
                {stats.categoryDistribution.map((cat) => (
                  <div key={cat.label}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {cat.label}
                      </span>
                      <span className="text-slate-500 tabular-nums dark:text-slate-400">
                        {formatNumberFa(cat.count)} ملک ({formatNumberFa(cat.percentage)}٪)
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
          </div>

          {/* Latest Properties + Recent Activities */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white lg:col-span-8 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
                <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                  آخرین فایل های ملکی
                </h2>
                {canManageProperties && (
                  <Link
                    to="/admin/properties"
                    className="text-xs font-semibold text-[#C59B27] hover:underline"
                  >
                    مدیریت همه فایل ها
                  </Link>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-medium">کد</th>
                      <th className="px-4 py-3 font-medium">عنوان ملک</th>
                      <th className="px-4 py-3 font-medium">معامله</th>
                      <th className="px-4 py-3 font-medium">مبلغ</th>
                      <th className="px-4 py-3 font-medium">وضعیت</th>
                      <th className="px-4 py-3 font-medium">تاریخ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {recent.map((item) => (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-[#11223D]/40"
                      >
                        <td className="px-4 py-3 text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                          {toPersianDigits(item.code)}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                          <Link
                            to={`/admin/properties/${item.id}`}
                            className="hover:text-[#C59B27]"
                          >
                            {item.title}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                          {dealTypeLabel(item.dealType)}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                          {formatPriceSummary(item)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusIndicator
                            status={item.status}
                            countdownDays={item.deletionCountdownDays}
                          />
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          {formatDateFa(item.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-4 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[#C59B27]" />
                  <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                    آخرین فعالیت ها
                  </h2>
                </div>
                {canViewLogs && (
                  <Link
                    to="/admin/logs"
                    className="text-xs font-semibold text-[#C59B27] hover:underline"
                  >
                    لاگ کامل
                  </Link>
                )}
              </div>

              <div className="mt-4 space-y-3">
                {activities.map((act) => (
                  <div
                    key={act.id}
                    className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-[#060F1D]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0B1F3A] dark:text-white">
                        {act.action}
                      </span>
                      {act.level === 'warning' ? (
                        <Clock className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      )}
                    </div>
                    <p className="mt-1 text-slate-600 dark:text-slate-400">{act.details}</p>
                    <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                      {formatDateTimeFa(act.timestamp)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
