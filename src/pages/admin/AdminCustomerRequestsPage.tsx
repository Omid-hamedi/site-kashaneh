import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Filter, Inbox, Search } from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Select } from '../../components/ui/FormControls';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import {
  categoryLabel,
  customerRequestDealTypeLabel,
  customerRequestStatusLabel,
  formatDateFa,
  formatNumberFa,
  formatToman,
} from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { CustomerAdRequest, CustomerRequestStatus } from '../../types/kashaneh';

function statusBadgeVariant(
  status: CustomerRequestStatus
): 'success' | 'warning' | 'danger' | 'navy' | 'neutral' {
  switch (status) {
    case 'approved':
    case 'converted':
      return 'success';
    case 'coordinating':
    case 'needs_info':
      return 'warning';
    case 'rejected':
      return 'danger';
    case 'pending_review':
    default:
      return 'navy';
  }
}

export function AdminCustomerRequestsPage() {
  const [items, setItems] = useState<CustomerAdRequest[]>([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState<CustomerRequestStatus | 'all'>('all');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const pageSize = 8;

  const loadRequests = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await kashanehApi.listAdminCustomerRequests();
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت درخواست های مشتری');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRequests();
  }, []);

  const filtered = items.filter((req) => {
    const matchesStatus = statusFilter === 'all' || req.status === statusFilter;
    const needle = q.trim().toLowerCase();
    const matchesQ =
      !needle ||
      req.trackingCode.toLowerCase().includes(needle) ||
      req.requesterName.toLowerCase().includes(needle) ||
      req.requesterPhone.includes(needle) ||
      req.city.toLowerCase().includes(needle) ||
      (req.district ?? '').toLowerCase().includes(needle);
    return matchesStatus && matchesQ;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const pendingCount = items.filter(
    (r) => r.status === 'pending_review' || r.status === 'coordinating'
  ).length;
  const approvedCount = items.filter((r) => r.status === 'approved').length;
  const convertedCount = items.filter((r) => r.status === 'converted').length;

  return (
    <AdminLayout title="مدیریت درخواست های ثبت آگهی مشتری" breadcrumb="درخواست های مشتری">
      <SeoHead
        title="درخواست های ثبت آگهی مشتری | پنل کاشانه"
        description="بررسی، هماهنگی، تایید یا رد و تبدیل درخواست های ثبت ملک مشتریان به آگهی رسمی."
      />

      <div className="space-y-5">
        {/* KPI Strip */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0B172A]">
            <p className="text-xs text-slate-500">کل درخواست ها</p>
            <p className="mt-2 text-2xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
              {formatNumberFa(items.length)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0B172A]">
            <p className="text-xs text-slate-500">در انتظار بررسی و هماهنگی</p>
            <p className="mt-2 text-2xl font-extrabold text-amber-700 tabular-nums dark:text-amber-400">
              {formatNumberFa(pendingCount)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0B172A]">
            <p className="text-xs text-slate-500">تایید شده</p>
            <p className="mt-2 text-2xl font-extrabold text-emerald-700 tabular-nums dark:text-emerald-400">
              {formatNumberFa(approvedCount)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0B172A]">
            <p className="text-xs text-slate-500">تبدیل شده به آگهی</p>
            <p className="mt-2 text-2xl font-extrabold text-[#C59B27] tabular-nums">
              {formatNumberFa(convertedCount)}
            </p>
          </div>
        </div>

        {/* Filters */}
        <AdminSection
          title="جستجو و فیلتر درخواست های مشتریان"
          description="فیلتر بر اساس کد پیگیری، نام مالک، شماره تماس، محله و وضعیت بررسی."
          icon={<Filter className="h-4 w-4" />}
          persistKey="customer_req_filters"
          variant="slate"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="relative sm:col-span-8">
              <Search className="pointer-events-none absolute top-3.5 right-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder="جستجو با کد پیگیری، نام مالک، شماره تماس یا محله..."
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pr-10 pl-4 text-sm text-slate-900 focus:border-[#0B1F3A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100"
              />
            </div>
            <div className="sm:col-span-4">
              <Select
                aria-label="فیلتر وضعیت درخواست"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as CustomerRequestStatus | 'all');
                  setPage(1);
                }}
              >
                <option value="all">همه وضعیت ها</option>
                <option value="pending_review">در انتظار بررسی</option>
                <option value="coordinating">در حال هماهنگی</option>
                <option value="needs_info">نیازمند تکمیل اطلاعات</option>
                <option value="approved">تایید شده</option>
                <option value="rejected">رد شده</option>
                <option value="converted">تبدیل شده به آگهی</option>
              </Select>
            </div>
          </div>
        </AdminSection>

        {/* Table */}
        <AdminSection
          title="فهرست درخواست های ثبت آگهی مشتری"
          description="بررسی مشخصات پیشنهادی، مبلغ و تبدیل سریع به فایل رسمی ملک."
          icon={<Inbox className="h-4 w-4" />}
          badge={
            <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums dark:bg-slate-800 dark:text-slate-200">
              {formatNumberFa(filtered.length)} درخواست
            </span>
          }
          persistKey="customer_req_table"
          variant="default"
          bodyClassName="p-0 sm:p-0"
        >
          {loading && <TableSkeleton rows={6} />}
          {!loading && error && <ErrorState description={error} onRetry={loadRequests} />}
          {!loading && !error && paginated.length === 0 && (
            <EmptyState
              title="درخواستی یافت نشد"
              description="با تغییر فیلترها می توانید تمامی درخواست های ثبت شده توسط مالکان را مشاهده کنید."
            />
          )}

          {!loading && !error && paginated.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">کد پیگیری</th>
                    <th className="px-4 py-3 font-medium">درخواست دهنده</th>
                    <th className="px-4 py-3 font-medium">مشخصات ملک</th>
                    <th className="px-4 py-3 font-medium">مبلغ پیشنهادی</th>
                    <th className="px-4 py-3 font-medium">وضعیت</th>
                    <th className="px-4 py-3 font-medium">تاریخ ثبت</th>
                    <th className="px-4 py-3 font-medium">بررسی</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {paginated.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50/70 dark:hover:bg-[#11223D]/40">
                      <td className="px-4 py-3.5 text-xs font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                        <span className="inline-flex items-center gap-1.5 font-mono">
                          <Inbox className="h-3.5 w-3.5 text-[#C59B27]" />
                          {req.trackingCode}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {req.requesterName}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 tabular-nums" dir="ltr">
                          {req.requesterPhone}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          {categoryLabel(req.category)} · {customerRequestDealTypeLabel(req.dealType)}
                        </p>
                        <p className="mt-0.5 text-slate-500">
                          {req.city}
                          {req.district ? `، ${req.district}` : ''} ·{' '}
                          {formatNumberFa(req.images.length)} تصویر
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                        <p>
                          {req.proposedPrice
                            ? formatToman(req.proposedPrice)
                            : req.deposit
                            ? `رهن ${formatToman(req.deposit)}`
                            : 'توافقی / ثبت نشده'}
                        </p>
                        {req.proposedPricePerMeter ? (
                          <p className="mt-0.5 text-[11px] font-normal text-slate-500">
                            متری {formatToman(req.proposedPricePerMeter)}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant={statusBadgeVariant(req.status)}>
                          {customerRequestStatusLabel(req.status)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500 tabular-nums">
                        {formatDateFa(req.createdAt)}
                      </td>
                      <td className="px-4 py-3.5">
                        <Link to={`/admin/customer-requests/${req.id}`}>
                          <Button size="sm" variant="outline">
                            <Eye className="h-3.5 w-3.5" />
                            بررسی و اقدام
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminSection>

        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2">
            {Array.from({ length: totalPages }).map((_, idx) => {
              const pNum = idx + 1;
              return (
                <button
                  key={pNum}
                  type="button"
                  onClick={() => setPage(pNum)}
                  className={`h-9 w-9 cursor-pointer rounded-xl text-xs font-bold tabular-nums ${
                    pNum === safePage
                      ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                      : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-200'
                  }`}
                >
                  {formatNumberFa(pNum)}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
