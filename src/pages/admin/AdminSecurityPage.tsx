import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Laptop, LogOut, ShieldCheck } from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDateTimeFa } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { AdminSecuritySession, SystemLog } from '../../types/kashaneh';

export function AdminSecurityPage() {
  const { isPrimaryAdmin } = useAuth();
  const { showToast } = useToast();
  const [sessions, setSessions] = useState<AdminSecuritySession[]>([]);
  const [authLogs, setAuthLogs] = useState<SystemLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSecurity = async () => {
    if (!isPrimaryAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [sessList, logs] = await Promise.all([
        kashanehApi.listAdminSecuritySessions(),
        kashanehApi.listLogs().catch(() => []),
      ]);
      setSessions(sessList);
      setAuthLogs(logs.filter((l) => l.module === 'auth'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت اطلاعات امنیتی');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSecurity();
  }, [isPrimaryAdmin]);

  const handleTerminate = async (id: string) => {
    if (!isPrimaryAdmin) return;
    try {
      const updated = await kashanehApi.terminateAdminSessionUi(id);
      setSessions(updated);
      showToast('نشست مدیریت لغو شد', 'توکن دسترسی این نشست بلافاصله باطل گردید.', 'info');
    } catch (err) {
      showToast('خطا در لغو نشست', err instanceof Error ? err.message : 'دوباره تلاش کنید.', 'error');
    }
  };

  return (
    <AdminLayout
      title="امنیت حساب ها و نشست های مدیریتی"
      breadcrumb="امنیت مدیران"
      actions={
        <Link to="/admin/users">
          <Button variant="outline" size="sm">
            <ArrowRight className="h-4 w-4" />
            مدیریت حساب های مدیران
          </Button>
        </Link>
      }
    >
      <SeoHead
        title="امنیت و نشست های مدیران | پنل کاشانه"
        description="پایش نشست های فعال مدیریتی و رویدادهای ورود و خروج در پنل مدیریت کاشانه."
      />

      {loading && <TableSkeleton rows={5} />}
      {!loading && error && <ErrorState description={error} onRetry={loadSecurity} />}

      {!loading && !error && (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#C59B27]/35 bg-[#C59B27]/10 px-4 py-3 text-xs text-[#0B1F3A] dark:text-slate-200">
            نشست های فعال پنل مدیریت مستقیما از سرور احراز هویت دریافت می شوند و مدیر اصلی می تواند
            هر نشست را به صورت فوری لغو کند.
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="flex items-center gap-2 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <ShieldCheck className="h-4 w-4 text-[#C59B27]" />
              <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                نشست های فعال و اخیر مدیران
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#060F1D]">
                  <tr>
                    <th className="px-5 py-3">مدیر / اپراتور</th>
                    <th className="px-5 py-3">دستگاه و مرورگر</th>
                    <th className="px-5 py-3">آی پی (پوشانده شده)</th>
                    <th className="px-5 py-3">آخرین فعالیت</th>
                    <th className="px-5 py-3">وضعیت</th>
                    <th className="px-5 py-3">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sessions.map((s) => (
                    <tr key={s.id}>
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#0B1F3A] dark:text-white">{s.adminName}</p>
                        <p className="font-mono text-[11px] text-slate-500" dir="ltr">
                          @{s.username}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                          <Laptop className="h-3.5 w-3.5 text-[#C59B27]" />
                          {s.deviceLabel}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-slate-500" dir="ltr">
                        {s.ipMasked}
                      </td>
                      <td className="px-5 py-3.5 text-slate-500 tabular-nums">
                        {formatDateTimeFa(s.lastActiveAt)}
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge variant={s.status === 'active' ? 'success' : 'neutral'}>
                          {s.status === 'active' ? 'فعال' : 'خاتمه یافته'}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5">
                        {s.status === 'active' && isPrimaryAdmin && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleTerminate(s.id)}
                          >
                            <LogOut className="h-3.5 w-3.5" />
                            خاتمه نشست
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {sessions.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                        نشست مدیریتی ثبت نشده است.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                گزارش رویدادهای امنیتی و ورود
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#060F1D]">
                  <tr>
                    <th className="px-5 py-3">زمان</th>
                    <th className="px-5 py-3">عامل</th>
                    <th className="px-5 py-3">رویداد</th>
                    <th className="px-5 py-3">جزئیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {authLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-5 py-3 text-slate-500 tabular-nums">
                        {formatDateTimeFa(log.timestamp)}
                      </td>
                      <td className="px-5 py-3 font-medium" dir="ltr">
                        {log.actor}
                      </td>
                      <td className="px-5 py-3 font-semibold text-[#0B1F3A] dark:text-white">
                        {log.action}
                      </td>
                      <td className="px-5 py-3 text-slate-500">{log.details}</td>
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
