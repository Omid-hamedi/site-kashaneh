import React, { useEffect, useState } from 'react';
import { Download, Filter, ListOrdered } from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Select } from '../../components/ui/FormControls';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { formatDateTimeFa } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { SystemLog } from '../../types/kashaneh';

const LEVEL_LABELS: Record<SystemLog['level'], string> = {
  info: 'اطلاعات',
  warning: 'هشدار',
  error: 'خطا',
};

const MODULE_LABELS: Record<SystemLog['module'], string> = {
  auth: 'احراز هویت',
  properties: 'املاک',
  confidential: 'اطلاعات محرمانه',
  coding: 'کدگذاری املاک',
  homepage: 'صفحه اصلی',
  communications: 'شبکه های اجتماعی',
  requests: 'ثبت درخواست مشتری',
  settings: 'تنظیمات',
};

export function AdminLogsPage() {
  const [logs, setLogs] = useState<SystemLog[]>([]);
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [moduleFilter, setModuleFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await kashanehApi.listLogs();
      setLogs(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت لاگ های سیستم');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLogs();
  }, []);

  const filtered = logs.filter(
    (log) =>
      (levelFilter === 'all' || log.level === levelFilter) &&
      (moduleFilter === 'all' || log.module === moduleFilter)
  );

  const exportCsv = () => {
    const header = 'زمان,سطح,بخش,عامل,عملیات,جزئیات';
    const rows = filtered.map(
      (l) =>
        `"${l.timestamp}","${LEVEL_LABELS[l.level]}","${MODULE_LABELS[l.module]}","${l.actor}","${l.action}","${l.details}"`
    );
    const csv = '\uFEFF' + [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kashaneh-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AdminLayout
      title="گزارش ها و لاگ سیستم"
      breadcrumb="لاگ سیستم"
      actions={
        <Button size="sm" variant="outline" onClick={exportCsv} disabled={filtered.length === 0}>
          <Download className="h-4 w-4" />
          خروجی CSV
        </Button>
      }
    >
      <SeoHead
        title="لاگ ها و گزارش های سیستم | پنل کاشانه"
        description="مشاهده رویدادهای سامانه و دریافت گزارش خروجی در کاشانه."
      />

      <div className="space-y-5">
        <AdminSection
          title="فیلتر رویدادها"
          icon={<Filter className="h-4 w-4" />}
          variant="slate"
          persistKey="logs_filters"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              aria-label="فیلتر سطح رویداد"
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
            >
              <option value="all">همه سطوح</option>
              <option value="info">اطلاعات</option>
              <option value="warning">هشدار</option>
              <option value="error">خطا</option>
            </Select>

            <Select
              aria-label="فیلتر ماژول"
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
            >
              <option value="all">همه بخش ها</option>
              <option value="auth">احراز هویت</option>
              <option value="properties">املاک</option>
              <option value="confidential">اطلاعات محرمانه</option>
              <option value="coding">کدگذاری املاک</option>
              <option value="homepage">صفحه اصلی</option>
              <option value="communications">شبکه های اجتماعی</option>
              <option value="requests">ثبت درخواست مشتری</option>
              <option value="settings">تنظیمات</option>
            </Select>
          </div>
        </AdminSection>

        <AdminSection
          title="فهرست رویدادهای ثبت شده"
          icon={<ListOrdered className="h-4 w-4" />}
          variant="default"
          persistKey="logs_table"
          bodyClassName="p-0"
        >
          {loading && <TableSkeleton rows={6} />}
          {!loading && error && <ErrorState description={error} onRetry={loadLogs} />}
          {!loading && !error && filtered.length === 0 && (
            <EmptyState
              title="رویدادی با این فیلتر یافت نشد"
              description="فیلترهای سطح یا بخش را تغییر دهید تا گزارش های ثبت شده نمایش داده شوند."
            />
          )}

          {!loading && !error && filtered.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">زمان ثبت</th>
                    <th className="px-4 py-3 font-medium">سطح</th>
                    <th className="px-4 py-3 font-medium">بخش</th>
                    <th className="px-4 py-3 font-medium">عامل</th>
                    <th className="px-4 py-3 font-medium">رویداد</th>
                    <th className="px-4 py-3 font-medium">جزئیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filtered.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {formatDateTimeFa(log.timestamp)}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold">
                        <span
                          className={
                            log.level === 'error'
                              ? 'text-rose-600 dark:text-rose-400'
                              : log.level === 'warning'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-teal-700 dark:text-teal-400'
                          }
                        >
                          {LEVEL_LABELS[log.level]}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                        {MODULE_LABELS[log.module]}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300" dir="ltr">
                        {log.actor}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-slate-900 dark:text-slate-100">
                        {log.action}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-400">
                        {log.details}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminSection>
      </div>
    </AdminLayout>
  );
}
