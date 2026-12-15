import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Select } from '../../components/ui/FormControls';
import { JalaliDatePicker } from '../../components/ui/JalaliDatePicker';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { formatDateTimeFa, formatNumberFa } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { UserLoginEvent, UserLoginEventSummary } from '../../types/kashaneh';

function eventLabel(eventType: string): string {
  switch (eventType) {
    case 'login':
      return 'ورود کاربر';
    case 'register':
      return 'ثبت نام';
    case 'logout':
      return 'خروج کاربر';
    case 'failed_login':
      return 'ورود ناموفق';
    default:
      return eventType;
  }
}

function eventBadgeVariant(
  eventType: string,
  status: string
): 'success' | 'danger' | 'navy' | 'warning' {
  if (status === 'failed' || eventType === 'failed_login') return 'danger';
  if (eventType === 'register') return 'navy';
  if (eventType === 'logout') return 'warning';
  return 'success';
}

export function AdminUserLoginsPage() {
  const [events, setEvents] = useState<UserLoginEvent[]>([]);
  const [summary, setSummary] = useState<UserLoginEventSummary>({
    totalEvents: 0,
    successfulLogins: 0,
    uniqueUsers: 0,
    todayEvents: 0,
  });
  const [search, setSearch] = useState('');
  const [eventType, setEventType] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await kashanehApi.listUserLoginEvents({
        search: search.trim() || undefined,
        date: dateFilter || undefined,
        eventType,
      });
      setEvents(res.results);
      setSummary(res.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت گزارش ورود کاربران');
    } finally {
      setLoading(false);
    }
  }, [search, dateFilter, eventType]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  return (
    <AdminLayout
      title="گزارش ورود و خروج کاربران"
      breadcrumb="ورود کاربران"
      actions={
        <Button size="sm" variant="outline" onClick={() => void loadEvents()}>
          <RefreshCw className="h-4 w-4" />
          بروزرسانی
        </Button>
      }
    >
      <SeoHead
        title="ورود کاربران | پنل مدیریت کاشانه"
        description="مشاهده تاریخچه ورود، ثبت نام و خروج کاربران سامانه املاک کاشانه با رعایت کامل حریم خصوصی و امنیت."
      />

      <div className="space-y-5">
        {/* Privacy Notice */}
        <div className="flex items-start gap-3 rounded-2xl border border-[#C59B27]/35 bg-[#C59B27]/10 p-4 text-xs text-[#0B1F3A] dark:text-[#E2C265]">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#C59B27]" />
          <p className="leading-6">
            این بخش صرفا برای پایش امنیتی ورود کاربران عادی طراحی شده است. هیچ رمز عبور، کد تایید پیامکی یا توکن محرمانه ای در این گزارش ذخیره یا نمایش داده نمی شود.
          </p>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0B172A]">
            <p className="text-xs text-slate-500">کل رویدادهای ثبت شده</p>
            <p className="mt-2 text-2xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
              {formatNumberFa(summary.totalEvents)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0B172A]">
            <p className="text-xs text-slate-500">ورودهای موفق</p>
            <p className="mt-2 text-2xl font-extrabold text-emerald-700 tabular-nums dark:text-emerald-400">
              {formatNumberFa(summary.successfulLogins)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0B172A]">
            <p className="text-xs text-slate-500">کاربران یکتا</p>
            <p className="mt-2 text-2xl font-extrabold text-[#C59B27] tabular-nums">
              {formatNumberFa(summary.uniqueUsers)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0B172A]">
            <p className="text-xs text-slate-500">رویدادهای امروز</p>
            <p className="mt-2 text-2xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-slate-100">
              {formatNumberFa(summary.todayEvents)}
            </p>
          </div>
        </div>

        {/* Filter Controls */}
        <AdminSection
          title="جستجو و فیلتر رویدادهای ورود"
          icon={<Search className="h-4 w-4" />}
          variant="slate"
          persistKey="user_logins_filters"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="relative sm:col-span-5">
              <Search className="pointer-events-none absolute top-3.5 right-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="جستجو با نام کاربر یا شماره تلفن..."
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pr-10 pl-4 text-sm text-slate-900 focus:border-[#0B1F3A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-3">
              <Select
                aria-label="فیلتر نوع رویداد"
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
              >
                <option value="all">همه رویدادها</option>
                <option value="login">ورود موفق</option>
                <option value="register">ثبت نام جدید</option>
                <option value="logout">خروج کاربر</option>
                <option value="failed_login">تلاش ناموفق</option>
              </Select>
            </div>

            <div className="flex items-center gap-2 sm:col-span-4">
              <div className="flex-1">
                <JalaliDatePicker
                  value={dateFilter}
                  onChange={(iso) => setDateFilter(iso)}
                  placeholder="فیلتر تاریخ (شمسی)"
                />
              </div>
              {dateFilter && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setDateFilter('')}
                >
                  حذف تاریخ
                </Button>
              )}
            </div>
          </div>
        </AdminSection>

        {/* Events Table */}
        <AdminSection
          title="تاریخچه ورود و خروج کاربران"
          icon={<Users className="h-4 w-4" />}
          badge={<Badge variant="gold">{formatNumberFa(events.length)} رویداد</Badge>}
          variant="default"
          persistKey="user_logins_table"
          bodyClassName="p-0 sm:p-0"
        >
          {loading && <TableSkeleton rows={6} />}
          {!loading && error && <ErrorState description={error} onRetry={loadEvents} />}
          {!loading && !error && events.length === 0 && (
            <EmptyState
              title="رویداد ورودی یافت نشد"
              description="با تغییر فیلترهای جستجو یا ثبت ورود توسط کاربران، اطلاعات این بخش تکمیل می شود."
            />
          )}

          {!loading && !error && events.length > 0 && (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-right text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3 font-medium">کاربر</th>
                      <th className="px-4 py-3 font-medium">شماره تماس</th>
                      <th className="px-4 py-3 font-medium">رویداد و روش</th>
                      <th className="px-4 py-3 font-medium">وضعیت</th>
                      <th className="px-4 py-3 font-medium">نشانی IP (پوشیده)</th>
                      <th className="px-4 py-3 font-medium">دستگاه / مرورگر</th>
                      <th className="px-4 py-3 font-medium">تاریخ و ساعت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {events.map((evt) => (
                      <tr key={evt.id} className="hover:bg-slate-50/70 dark:hover:bg-[#11223D]/40">
                        <td className="px-4 py-3.5 font-semibold text-[#0B1F3A] dark:text-white">
                          <span className="inline-flex items-center gap-2">
                            <Users className="h-3.5 w-3.5 text-[#C59B27]" />
                            {evt.userName}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-medium text-slate-700 tabular-nums dark:text-slate-300">
                          <span dir="ltr">{evt.phone || '—'}</span>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <div className="flex flex-col gap-1">
                            <Badge variant={eventBadgeVariant(evt.eventType, evt.status)}>
                              {eventLabel(evt.eventType)}
                            </Badge>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              {evt.methodLabel}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          {evt.status === 'failed' ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                              <XCircle className="h-3.5 w-3.5" />
                              ناموفق
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              موفق
                            </span>
                          )}
                        </td>
                        <td
                          className="px-4 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300"
                          dir="ltr"
                        >
                          {evt.ipMasked || '—'}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                          {evt.deviceLabel || 'مرورگر وب'}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          {formatDateTimeFa(evt.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
                {events.map((evt) => (
                  <div key={evt.id} className="space-y-2 p-4 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#0B1F3A] dark:text-white">
                        {evt.eventType === 'register' ? (
                          <UserPlus className="h-3.5 w-3.5 text-[#C59B27]" />
                        ) : evt.eventType === 'logout' ? (
                          <LogOut className="h-3.5 w-3.5 text-amber-500" />
                        ) : (
                          <LogIn className="h-3.5 w-3.5 text-emerald-600" />
                        )}
                        {evt.userName}
                      </span>
                      <Badge variant={eventBadgeVariant(evt.eventType, evt.status)}>
                        {eventLabel(evt.eventType)}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                      <span dir="ltr" className="font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                        {evt.phone || '—'}
                      </span>
                      <span>{evt.methodLabel}</span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>{evt.deviceLabel} · {evt.ipMasked}</span>
                      <span className="tabular-nums">{formatDateTimeFa(evt.createdAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
          </AdminSection>
      </div>
    </AdminLayout>
  );
}
