import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import { StatusIndicator } from '../../components/property/StatusIndicator';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Select } from '../../components/ui/FormControls';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  ALL_DEAL_TYPES,
  ORDERED_CATEGORIES,
  categoryLabel,
  dealTypeLabel,
  formatDateFa,
  formatNumberFa,
  formatToman,
  statusLabel,
  toPersianDigits,
} from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { DealType, Property, PropertyCategorySlug, PropertyStatus } from '../../types/kashaneh';

export function AdminPropertiesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [items, setItems] = useState<Property[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState<PropertyStatus>('active');
  const [q, setQ] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<PropertyCategorySlug | 'all'>('all');
  const [dealFilter, setDealFilter] = useState<DealType | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<PropertyStatus | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Property | null>(null);
  const [deleting, setDeleting] = useState(false);

  const actorName = user?.fullName ?? 'مدیر سیستم';

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await kashanehApi.listProperties({
        q: q || undefined,
        category: categoryFilter,
        dealType: dealFilter,
        includeAllStatuses: true,
        pageSize: 100,
      });
      const statusFiltered =
        statusFilter === 'all'
          ? res.results
          : res.results.filter((p) => p.status === statusFilter);
      setItems(statusFiltered);
      setSelectedIds([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت فهرست املاک');
    } finally {
      setLoading(false);
    }
  }, [q, categoryFilter, dealFilter, statusFilter]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === items.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map((i) => i.id));
    }
  };

  const handleBulkStatus = async () => {
    if (selectedIds.length === 0) return;
    try {
      await kashanehApi.bulkUpdatePropertyStatus(selectedIds, bulkStatus, actorName);
      showToast(
        'تغییر گروهی وضعیت انجام شد',
        `${formatNumberFa(selectedIds.length)} فایل به وضعیت ${statusLabel(bulkStatus)} تغییر یافت.`,
        'success'
      );
      await loadList();
    } catch (err) {
      showToast('خطا', err instanceof Error ? err.message : 'تغییر گروهی وضعیت انجام نشد.', 'error');
    }
  };

  const handleStatusChange = async (property: Property, nextStatus: PropertyStatus) => {
    try {
      const updated = await kashanehApi.saveProperty(
        {
          ...property,
          status: nextStatus,
          deletionCountdownDays: nextStatus === 'pending_deletion' ? 7 : undefined,
        },
        actorName
      );
      setItems((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      showToast(
        'وضعیت ملک تغییر یافت',
        nextStatus === 'sold' || nextStatus === 'rented'
          ? `${updated.code} به وضعیت واگذارشده (بدون حذف خودکار) تغییر یافت.`
          : `${updated.code} -> ${statusLabel(nextStatus)}`,
        'success'
      );
    } catch (err) {
      showToast('خطا', err instanceof Error ? err.message : 'تغییر وضعیت انجام نشد.', 'error');
      void loadList();
    }
  };

  const handleCancelPendingDeletion = async (property: Property) => {
    try {
      const updated = await kashanehApi.cancelPendingDeletion(property.id, actorName);
      setItems((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      showToast('حذف زمان بندی شده لغو شد', `ملک ${updated.code} به حالت فعال بازگشت.`, 'success');
    } catch (err) {
      showToast('خطا', err instanceof Error ? err.message : 'عملیات ناموفق بود.', 'error');
    }
  };

  const handleToggleFeatured = async (property: Property) => {
    try {
      const updated = await kashanehApi.saveProperty(
        { ...property, isFeatured: !property.isFeatured },
        actorName
      );
      setItems((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      showToast(
        updated.isFeatured ? 'ملک به ویژه ها اضافه شد' : 'ملک از ویژه ها خارج شد',
        updated.code,
        'info'
      );
    } catch (err) {
      showToast('خطا', err instanceof Error ? err.message : 'بروزرسانی وضعیت ویژه ناموفق بود.', 'error');
      void loadList();
    }
  };

  const handleDuplicate = async (property: Property) => {
    try {
      const copy = await kashanehApi.duplicateProperty(property.id, actorName);
      showToast('رونوشت ملک ایجاد شد', `کد جدید: ${copy.code}`, 'success');
      await loadList();
    } catch (err) {
      showToast('خطا', err instanceof Error ? err.message : 'ایجاد رونوشت ناموفق بود.', 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await kashanehApi.deleteProperty(deleteTarget.id, actorName);
      setItems((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      showToast('ملک حذف شد', deleteTarget.title, 'info');
      setDeleteTarget(null);
    } catch (err) {
      showToast('خطا در حذف ملک', err instanceof Error ? err.message : 'عملیات ناموفق بود.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const formatPriceSummary = (item: Property) => {
    if (item.dealType === 'sale' || item.dealType === 'presale' || item.dealType === 'partnership') {
      return item.price > 0 ? formatToman(item.price) : 'توافقی';
    }
    return formatToman(item.deposit);
  };

  return (
    <AdminLayout
      title="مدیریت املاک و فایل ها"
      breadcrumb="مدیریت املاک"
      actions={
        <div className="flex items-center gap-2">
          <Link to="/admin/pricing">
            <Button variant="outline" size="sm">
              ویرایش سریع قیمت ها
            </Button>
          </Link>
          <Link to="/admin/properties/new">
            <Button size="sm">
              <Plus className="h-4 w-4" />
              ثبت ملک جدید
            </Button>
          </Link>
        </div>
      }
    >
      <SeoHead
        title="مدیریت املاک و فایل ها | پنل کاشانه"
        description="مدیریت فایل های ملکی سامانه کاشانه."
      />

      <div className="space-y-5">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#0B172A] dark:text-slate-400">
          راهنمای وضعیت ها: <strong className="text-emerald-700 dark:text-emerald-400">سبز</strong>{' '}
          (موجود و فعال) · <strong className="text-rose-700 dark:text-rose-400">قرمز</strong>{' '}
          (فروخته شده یا اجاره رفته، بدون حذف خودکار پرونده) ·{' '}
          <strong className="text-orange-700 dark:text-orange-400">نارنجی</strong> (در انتظار حذف با
          امکان لغو حذف).
        </div>

        {/* Bulk Actions */}
        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#C59B27]/40 bg-[#C59B27]/10 px-3 py-2">
            <span className="text-xs font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
              {formatNumberFa(selectedIds.length)} مورد انتخاب شده:
            </span>
            <select
              aria-label="عملیات گروهی وضعیت"
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value as PropertyStatus)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-[#060F1D]"
            >
              <option value="active">فعال</option>
              <option value="inactive">غیرفعال</option>
              <option value="sold">فروخته شده</option>
              <option value="rented">اجاره رفته</option>
              <option value="pending_deletion">در انتظار حذف</option>
            </select>
            <Button size="sm" onClick={handleBulkStatus}>
              اعمال گروهی
            </Button>
          </div>
        )}

        {/* Toolbar */}
        <AdminSection
          title="جستجو و فیلتر املاک"
          description="فیلتر سریع بر اساس کد ملک، عنوان، نوع کاربری، معامله و وضعیت"
          icon={<Search className="h-4 w-4" />}
          variant="slate"
          persistKey="properties_filters"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-5">
              <Search className="pointer-events-none absolute top-3.5 right-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="جستجو با عنوان، کد ملک (APT, HAY, MAG...) یا محله..."
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pr-10 pl-4 text-sm text-slate-900 focus:border-[#0B1F3A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100"
              />
            </div>
            <div className="md:col-span-2">
              <Select
                aria-label="فیلتر نوع ملک"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as PropertyCategorySlug | 'all')}
              >
                <option value="all">همه انواع ملک</option>
                {ORDERED_CATEGORIES.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="md:col-span-2">
              <Select
                aria-label="فیلتر نوع معامله"
                value={dealFilter}
                onChange={(e) => setDealFilter(e.target.value as DealType | 'all')}
              >
                <option value="all">همه معاملات</option>
                {ALL_DEAL_TYPES.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="md:col-span-3">
              <Select
                aria-label="فیلتر وضعیت"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as PropertyStatus | 'all')}
              >
                <option value="all">همه وضعیت ها</option>
                <option value="active">موجود و فعال (سبز)</option>
                <option value="inactive">غیرفعال</option>
                <option value="sold">فروخته شده (قرمز)</option>
                <option value="rented">اجاره رفته (قرمز)</option>
                <option value="pending_deletion">در انتظار حذف (نارنجی)</option>
              </Select>
            </div>
          </div>
        </AdminSection>

        {/* Table */}
        <AdminSection
          title={`فهرست پرونده های ملکی (${formatNumberFa(items.length)})`}
          icon={<Edit3 className="h-4 w-4" />}
          variant="default"
          persistKey="properties_table"
          bodyClassName="p-0"
        >
          {loading && <TableSkeleton rows={6} />}
          {!loading && error && <ErrorState description={error} onRetry={loadList} />}
          {!loading && !error && items.length === 0 && (
            <EmptyState
              title="ملکی برای نمایش وجود ندارد"
              description="با تغییر فیلترها یا ثبت ملک جدید فهرست را تکمیل کنید."
              actionLabel="ثبت ملک جدید"
              onAction={() => navigate('/admin/properties/new')}
            />
          )}

          {!loading && !error && items.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label="انتخاب همه"
                        checked={selectedIds.length === items.length && items.length > 0}
                        onChange={toggleSelectAll}
                        className="h-4 w-4 rounded accent-[#0B1F3A] dark:accent-[#C59B27]"
                      />
                    </th>
                    <th className="px-4 py-3 font-medium">کد</th>
                    <th className="px-4 py-3 font-medium">عنوان و محدوده</th>
                    <th className="px-4 py-3 font-medium">معامله و قیمت</th>
                    <th className="px-4 py-3 font-medium">مسئول و تاریخ ها</th>
                    <th className="px-4 py-3 font-medium">وضعیت</th>
                    <th className="px-4 py-3 font-medium">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {items.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-[#11223D]/40">
                      <td className="px-4 py-3.5">
                        <input
                          type="checkbox"
                          aria-label={`انتخاب ${item.code}`}
                          checked={selectedIds.includes(item.id)}
                          onChange={() => toggleSelect(item.id)}
                          className="h-4 w-4 rounded accent-[#0B1F3A] dark:accent-[#C59B27]"
                        />
                      </td>
                      <td className="px-4 py-3.5 text-xs font-bold text-[#0B1F3A] tabular-nums dark:text-[#D4AF37]">
                        {toPersianDigits(item.code)}
                      </td>
                      <td className="px-4 py-3.5">
                        <Link
                          to={`/admin/properties/${item.id}`}
                          className="font-medium text-slate-900 hover:text-[#C59B27] dark:text-slate-100"
                        >
                          {item.title}
                        </Link>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {item.city}، {item.district} · {categoryLabel(item.category)} ·{' '}
                          {formatNumberFa(item.images.length)} تصویر
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {dealTypeLabel(item.dealType)}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-slate-900 tabular-nums dark:text-white">
                          {formatPriceSummary(item)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        <p className="font-semibold text-slate-700 dark:text-slate-200">
                          {item.assigneeName ?? item.advisor.name}
                        </p>
                        <p className="mt-0.5">ثبت: {formatDateFa(item.createdAt)}</p>
                        {item.expiresAt && <p>انقضا: {formatDateFa(item.expiresAt)}</p>}
                      </td>
                      <td className="space-y-1.5 px-4 py-3.5">
                        <StatusIndicator
                          status={item.status}
                          countdownDays={item.deletionCountdownDays}
                        />
                        <div className="flex items-center gap-1.5">
                          <select
                            aria-label={`تغییر وضعیت ${item.code}`}
                            value={item.status === 'archived' ? 'inactive' : item.status}
                            onChange={(e) =>
                              handleStatusChange(item, e.target.value as PropertyStatus)
                            }
                            className="block h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100"
                          >
                            <option value="active">فعال</option>
                            <option value="inactive">غیرفعال</option>
                            <option value="sold">فروخته شده</option>
                            <option value="rented">اجاره رفته</option>
                            <option value="pending_deletion">در انتظار حذف</option>
                          </select>
                          {item.status === 'pending_deletion' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleCancelPendingDeletion(item)}
                              title="لغو حذف زمان بندی شده"
                              className="h-8 px-2 text-[11px]"
                            >
                              <RotateCcw className="h-3 w-3" />
                              لغو حذف
                            </Button>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1">
                          <Link
                            to={`/admin/properties/${item.id}`}
                            aria-label="مشاهده جزئیات مدیریتی"
                            title="جزئیات مدیریتی"
                            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-[#0B1F3A] dark:hover:bg-[#11223D] dark:hover:text-[#D4AF37]"
                          >
                            <Eye className="h-4 w-4" />
                          </Link>
                          <Link
                            to={`/admin/properties/${item.id}/edit`}
                            aria-label="ویرایش ملک"
                            title="ویرایش"
                            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-[#0B1F3A] dark:hover:bg-[#11223D] dark:hover:text-[#D4AF37]"
                          >
                            <Edit3 className="h-4 w-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleToggleFeatured(item)}
                            aria-label="تغییر وضعیت ویژه"
                            title="ملک ویژه"
                            className={`cursor-pointer rounded-lg p-2 ${
                              item.isFeatured
                                ? 'text-[#C59B27]'
                                : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-[#11223D]'
                            }`}
                          >
                            <Star className={`h-4 w-4 ${item.isFeatured ? 'fill-current' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(item)}
                            aria-label="رونوشت از ملک"
                            title="ایجاد رونوشت"
                            className="cursor-pointer rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-[#11223D] dark:hover:text-white"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                          <Link
                            to={`/properties/${item.id}`}
                            aria-label="مشاهده در سایت"
                            title="صفحه عمومی"
                            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-[#11223D] dark:hover:text-white"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            aria-label="حذف ملک"
                            title="حذف"
                            className="cursor-pointer rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminSection>
      </div>

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="تایید حذف ملک"
        description="آیا از حذف این ملک اطمینان دارید؟ می توانید به جای حذف قطعی، وضعیت آن را به غیرفعال، فروخته شده، اجاره رفته یا در انتظار حذف تغییر دهید."
      >
        {deleteTarget && (
          <div>
            <p className="rounded-xl bg-slate-50 p-3 text-sm font-medium text-slate-800 dark:bg-[#060F1D] dark:text-slate-200">
              {deleteTarget.code} — {deleteTarget.title}
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <Button variant="outline" onClick={() => setDeleteTarget(null)}>
                انصراف
              </Button>
              <Button variant="danger" isLoading={deleting} onClick={confirmDelete}>
                حذف قطعی ملک
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </AdminLayout>
  );
}
