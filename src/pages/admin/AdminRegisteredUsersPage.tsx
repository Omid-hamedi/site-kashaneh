import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldOff,
  Users,
  X,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/FormControls';
import { useToast } from '../../contexts/ToastContext';
import { formatDateTimeFa, formatNumberFa, toPersianDigits } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { RegisteredCustomerItem, RegisteredCustomerSummary } from '../../types/kashaneh';

const EMPTY_SUMMARY: RegisteredCustomerSummary = {
  total: 0,
  verifiedCount: 0,
  unverifiedCount: 0,
  activeCount: 0,
  inactiveCount: 0,
};

export function AdminRegisteredUsersPage() {
  const { showToast } = useToast();
  const [users, setUsers] = useState<RegisteredCustomerItem[]>([]);
  const [summary, setSummary] = useState<RegisteredCustomerSummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [verifiedFilter, setVerifiedFilter] = useState<'all' | 'verified' | 'unverified'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [selectedUser, setSelectedUser] = useState<RegisteredCustomerItem | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await kashanehApi.listRegisteredUsers({
        search,
        verified: verifiedFilter,
        status: statusFilter,
      });
      setUsers(Array.isArray(data.results) ? data.results : []);
      setSummary(data.summary || EMPTY_SUMMARY);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در دریافت لیست کاربران.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, verifiedFilter, statusFilter]);

  const handleToggleActive = async (user: RegisteredCustomerItem) => {
    setTogglingId(user.id);
    try {
      const updated = await kashanehApi.updateRegisteredUserStatus(user.id, !user.isActive);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      if (selectedUser?.id === updated.id) setSelectedUser(updated);
      setSummary((prev) => ({
        ...prev,
        activeCount: updated.isActive ? prev.activeCount + 1 : Math.max(0, prev.activeCount - 1),
        inactiveCount: updated.isActive ? Math.max(0, prev.inactiveCount - 1) : prev.inactiveCount + 1,
      }));
      showToast(
        updated.isActive ? 'حساب کاربر فعال شد.' : 'حساب کاربر غیرفعال و نشست های فعال آن بسته شد.',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر وضعیت کاربر.', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <AdminLayout title="کاربران ثبت نام شده" breadcrumb="کاربران ثبت نام شده">
      <SeoHead
        title="کاربران ثبت نام شده | پنل کاشانه"
        description="مدیریت حساب های ثبت نام شده، وضعیت تایید شماره موبایل و فعال یا غیرفعال سازی کاربران."
      />
      <div className="space-y-6" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0E1E38]">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-extrabold text-[#0B1F3A] dark:text-white">
            <Users className="h-5 w-5 text-[#C59B27]" />
            <span>کاربران ثبت نام شده</span>
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            مدیریت حساب های ثبت نام شده، وضعیت تایید شماره موبایل و فعال یا غیرفعال سازی دسترسی کاربران.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>بروزرسانی</span>
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0E1E38]">
          <div className="text-xs text-slate-500 dark:text-slate-400">کل کاربران</div>
          <div className="mt-1 text-2xl font-extrabold text-[#0B1F3A] dark:text-white">
            {formatNumberFa(summary.total)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0E1E38]">
          <div className="text-xs text-slate-500 dark:text-slate-400">شماره تایید شده</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {formatNumberFa(summary.verifiedCount)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0E1E38]">
          <div className="text-xs text-slate-500 dark:text-slate-400">حساب فعال</div>
          <div className="mt-1 text-2xl font-extrabold text-[#0B1F3A] dark:text-[#D4AF37]">
            {formatNumberFa(summary.activeCount)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0E1E38]">
          <div className="text-xs text-slate-500 dark:text-slate-400">غیرفعال</div>
          <div className="mt-1 text-2xl font-extrabold text-rose-600 dark:text-rose-400">
            {formatNumberFa(summary.inactiveCount)}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 md:grid-cols-4 dark:border-slate-800 dark:bg-[#0E1E38]">
        <div className="md:col-span-2 relative">
          <Input
            label="جستجو بر اساس نام یا شماره موبایل"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="نام، نام خانوادگی یا ۰۹..."
          />
          <Search className="pointer-events-none absolute left-3 top-[38px] h-4 w-4 text-slate-400" />
        </div>
        <Select
          label="وضعیت تایید شماره"
          value={verifiedFilter}
          onChange={(e) => setVerifiedFilter(e.target.value as 'all' | 'verified' | 'unverified')}
        >
          <option value="all">همه</option>
          <option value="verified">تایید شده</option>
          <option value="unverified">تایید نشده</option>
        </Select>
        <Select
          label="وضعیت حساب"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
        >
          <option value="all">همه</option>
          <option value="active">فعال</option>
          <option value="inactive">غیرفعال</option>
        </Select>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0E1E38]">
        {loading ? (
          <div className="flex h-40 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#C59B27]" />
          </div>
        ) : users.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            کاربری با فیلترهای انتخاب شده یافت نشد.
          </div>
        ) : (
          <table className="w-full min-w-[760px] text-right text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3 font-bold">نام</th>
                <th className="px-4 py-3 font-bold">نام خانوادگی</th>
                <th className="px-4 py-3 font-bold">شماره تلفن</th>
                <th className="px-4 py-3 font-bold">وضعیت تایید</th>
                <th className="px-4 py-3 font-bold">تاریخ ثبت نام</th>
                <th className="px-4 py-3 font-bold">وضعیت حساب</th>
                <th className="px-4 py-3 font-bold text-center">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-semibold text-[#0B1F3A] dark:text-white">{u.firstName}</td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-200">{u.lastName}</td>
                  <td className="px-4 py-3 font-mono tabular-nums" dir="ltr">
                    {toPersianDigits(u.phone)}
                  </td>
                  <td className="px-4 py-3">
                    {u.isPhoneVerified ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        تایید شده
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5 font-semibold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                        تایید نشده
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {formatDateTimeFa(u.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-lg px-2 py-0.5 font-semibold ${
                        u.isActive
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                      }`}
                    >
                      {u.isActive ? 'فعال' : 'غیرفعال'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedUser(u)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>جزئیات</span>
                      </button>
                      <button
                        type="button"
                        disabled={togglingId === u.id}
                        onClick={() => void handleToggleActive(u)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold transition disabled:opacity-60 ${
                          u.isActive
                            ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'
                        }`}
                      >
                        {togglingId === u.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : u.isActive ? (
                          <ShieldOff className="h-3.5 w-3.5" />
                        ) : (
                          <ShieldCheck className="h-3.5 w-3.5" />
                        )}
                        <span>{u.isActive ? 'غیرفعال سازی' : 'فعال سازی'}</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Detail Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#0E1E38]">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0B1F3A] dark:text-white">
                جزئیات حساب کاربر
              </h3>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              {[
                ['شناسه کاربری', selectedUser.id],
                ['نام کامل', selectedUser.fullName],
                ['شماره موبایل', toPersianDigits(selectedUser.phone)],
                ['تایید پیامکی', selectedUser.isPhoneVerified ? 'تایید شده' : 'تایید نشده'],
                ['وضعیت حساب', selectedUser.isActive ? 'فعال' : 'غیرفعال'],
                ['تاریخ ثبت نام', formatDateTimeFa(selectedUser.createdAt)],
                [
                  'آخرین ورود',
                  selectedUser.lastLoginAt ? formatDateTimeFa(selectedUser.lastLoginAt) : 'ثبت نشده',
                ],
              ].map(([label, val]) => (
                <div
                  key={label}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-900/60"
                >
                  <span className="text-slate-500 dark:text-slate-400">{label}</span>
                  <span className="font-bold text-[#0B1F3A] dark:text-white">{val}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setSelectedUser(null)}>
                بستن
              </Button>
              <Button
                size="sm"
                variant={selectedUser.isActive ? 'danger' : 'primary'}
                disabled={togglingId === selectedUser.id}
                onClick={() => void handleToggleActive(selectedUser)}
              >
                {selectedUser.isActive ? 'غیرفعال سازی حساب' : 'فعال سازی حساب'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
    </AdminLayout>
  );
}
