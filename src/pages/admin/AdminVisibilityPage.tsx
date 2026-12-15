import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Eye,
  EyeOff,
  Layers,
  Monitor,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Dialog, Switch } from '../../components/ui/Dialog';
import { Input, Select } from '../../components/ui/FormControls';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useSiteExperience } from '../../contexts/SiteExperienceContext';
import { useToast } from '../../contexts/ToastContext';
import { formatNumberFa } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { UiVisibilityCategoryOption, UiVisibilityRule } from '../../types/kashaneh';

const FALLBACK_CATEGORIES: UiVisibilityCategoryOption[] = [
  { key: 'nav_menu', label: 'منو و ناوبری اصلی' },
  { key: 'nav_submenu', label: 'زیرمنو و لینک ها' },
  { key: 'homepage_section', label: 'بخش ها و کارت های صفحه اصلی' },
  { key: 'action_button', label: 'دکمه ها و ابزارک های اقدام' },
  { key: 'ui_icon', label: 'آیکون ها و نشانگرها' },
  { key: 'optional_feature', label: 'صفحات و امکانات جانبی' },
  { key: 'admin_section', label: 'بخش های پنل مدیریت' },
];

export function AdminVisibilityPage() {
  const { showToast } = useToast();
  const { refreshVisibility } = useSiteExperience();

  const [rules, setRules] = useState<UiVisibilityRule[]>([]);
  const [categories, setCategories] = useState<UiVisibilityCategoryOption[]>(FALLBACK_CATEGORIES);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'hidden' | 'visible'>('all');

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [resetAllOpen, setResetAllOpen] = useState(false);
  const [resettingAll, setResettingAll] = useState(false);

  const loadRules = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await kashanehApi.listAdminVisibilityRules();
      setRules(res.results);
      if (res.categories.length > 0) {
        setCategories(res.categories);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت تنظیمات نمایش بخش ها');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  const categoryLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.key, c.label);
    }
    return map;
  }, [categories]);

  const titleByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of rules) {
      map.set(r.sectionKey, r.title);
    }
    return map;
  }, [rules]);

  const filteredRules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rules.filter((r) => {
      if (
        q &&
        !r.title.toLowerCase().includes(q) &&
        !r.locationLabel.toLowerCase().includes(q) &&
        !r.sectionKey.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (categoryFilter && r.category !== categoryFilter) return false;
      if (statusFilter === 'hidden' && r.desktopVisible && r.mobileVisible) return false;
      if (statusFilter === 'visible' && (!r.desktopVisible || !r.mobileVisible)) return false;
      return true;
    });
  }, [rules, search, categoryFilter, statusFilter]);

  const stats = useMemo(() => {
    const total = rules.length;
    const desktopVisibleCount = rules.filter((r) => r.desktopVisible).length;
    const mobileVisibleCount = rules.filter((r) => r.mobileVisible).length;
    const restrictedCount = rules.filter((r) => !r.desktopVisible || !r.mobileVisible).length;
    return { total, desktopVisibleCount, mobileVisibleCount, restrictedCount };
  }, [rules]);

  const handleToggleDevice = async (
    rule: UiVisibilityRule,
    device: 'desktop' | 'mobile',
    nextValue: boolean
  ) => {
    if (rule.isProtectedForPrimaryAdmin) {
      showToast('این بخش برای جلوگیری از قفل شدن دسترسی مدیر اصلی همیشه فعال می ماند.', 'error');
      return;
    }

    const patch =
      device === 'desktop' ? { desktopVisible: nextValue } : { mobileVisible: nextValue };

    setBusyKey(rule.sectionKey);
    // Optimistic state update
    setRules((prev) =>
      prev.map((item) =>
        item.sectionKey === rule.sectionKey ? { ...item, ...patch } : item
      )
    );

    try {
      const updated = await kashanehApi.updateAdminVisibilityRule(rule.sectionKey, patch);
      setRules((prev) =>
        prev.map((item) => (item.sectionKey === updated.sectionKey ? updated : item))
      );
      await refreshVisibility();
      showToast(
        `${rule.title} در ${device === 'desktop' ? 'دسکتاپ' : 'موبایل'} ${
          nextValue ? 'نمایان' : 'پنهان'
        } شد.`,
        'success'
      );
    } catch (err) {
      // Revert on failure
      setRules((prev) =>
        prev.map((item) => (item.sectionKey === rule.sectionKey ? rule : item))
      );
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره وضعیت نمایش', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleResetSingle = async (rule: UiVisibilityRule) => {
    setBusyKey(rule.sectionKey);
    try {
      const nextList = await kashanehApi.resetAdminVisibility(rule.sectionKey);
      setRules(nextList);
      await refreshVisibility();
      showToast(`تنظیمات نمایش «${rule.title}» به حالت پیش فرض بازگشت.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بازگردانی به پیش فرض', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleResetAll = async () => {
    setResettingAll(true);
    try {
      const nextList = await kashanehApi.resetAdminVisibility();
      setRules(nextList);
      await refreshVisibility();
      setResetAllOpen(false);
      showToast('نمایش تمام بخش های سایت و پنل به حالت پیش فرض بازگردانده شد.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بازگردانی همه بخش ها', 'error');
    } finally {
      setResettingAll(false);
    }
  };

  return (
    <AdminLayout
      title="مدیریت نمایش و پنهان کردن بخش ها"
      breadcrumb="پنهان کردن"
    >
      <SeoHead
        title="مدیریت نمایش و پنهان کردن بخش ها"
        description="کنترل مستقل نمایش بخش های سایت و پنل مدیریت در دسکتاپ و موبایل"
      />

      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-[#C59B27]">
              <Layers className="h-4 w-4" />
              <span>مدیریت تفکیک شده نمایش رابط کاربری</span>
            </div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
              پنهان کردن و کنترل نمایش بخش ها
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              کنترل مستقل نمایش منوها، زیرمنوها، بخش های صفحه اصلی، دکمه ها و بخش های پنل مدیریت در دسکتاپ و موبایل.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="secondary"
              onClick={() => void loadRules()}
              disabled={loading}
              className="gap-1.5"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span>بروزرسانی</span>
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setResetAllOpen(true)}
              className="gap-1.5"
            >
              <RotateCcw className="h-4 w-4" />
              <span>بازگردانی همه به پیش فرض</span>
            </Button>
          </div>
        </div>

        {/* Non-destructive & Security Notice */}
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 text-xs leading-6 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-100">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-300" />
            <div>
              <strong className="block text-sm font-bold">
                تضمین حفظ داده ها، امنیت API و عدم قفل شدن مدیر اصلی
              </strong>
              <p className="mt-0.5 opacity-90">
                پنهان کردن هر بخش فقط نمایش آن را در رابط کاربری دسکتاپ یا موبایل مخفی می کند؛ هیچ رکورد، ملک یا تنظیمی حذف نمی شود، قابلیت های سمت سرور غیرفعال نمی گردند و دسترسی مدیر اصلی به بخش «پنهان کردن» و بخش های پنهان شده پنل همواره محفوظ می ماند.
              </p>
            </div>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <span className="text-xs text-slate-500 dark:text-slate-400">کل بخش های قابل مدیریت</span>
            <p className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
              {formatNumberFa(stats.total)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>نمایش در دسکتاپ</span>
              <Monitor className="h-4 w-4 text-[#0B1F3A] dark:text-[#C59B27]" />
            </div>
            <p className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
              {formatNumberFa(stats.desktopVisibleCount)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>نمایش در موبایل</span>
              <Smartphone className="h-4 w-4 text-sky-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
              {formatNumberFa(stats.mobileVisibleCount)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>بخش های پنهان شده</span>
              <EyeOff className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold tabular-nums text-amber-700 dark:text-amber-400">
              {formatNumberFa(stats.restrictedCount)}
            </p>
          </div>
        </div>

        {/* Filters */}
        <AdminSection
          title="فیلتر و جستجوی بخش های رابط کاربری"
          icon={<Search className="h-4 w-4" />}
          variant="slate"
          persistKey="visibility_filters"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute right-3 top-3.5 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="جستجو بر اساس نام بخش، موقعیت یا کلید..."
                className="pr-9"
              />
            </div>

            <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="">همه دسته بندی های رابط کاربری</option>
              {categories.map((cat) => (
                <option key={cat.key} value={cat.key}>
                  {cat.label}
                </option>
              ))}
            </Select>

            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'hidden' | 'visible')}
            >
              <option value="all">همه وضعیت ها (نمایان و پنهان)</option>
              <option value="hidden">فقط بخش های پنهان شده</option>
              <option value="visible">فقط بخش های کاملا قابل مشاهده</option>
            </Select>
          </div>
        </AdminSection>

        {/* Rules List */}
        <AdminSection
          title="فهرست قوانین نمایش در دسکتاپ و موبایل"
          description="کنترل مستقل دیده شدن هر بخش بدون حذف یا تغییر اطلاعات"
          icon={<Layers className="h-4 w-4" />}
          badge={<Badge variant="gold">{formatNumberFa(filteredRules.length)} مورد</Badge>}
          variant="default"
          persistKey="visibility_rules_list"
        >
        {loading ? (
          <TableSkeleton rows={6} />
        ) : error ? (
          <ErrorState description={error} onRetry={() => void loadRules()} />
        ) : filteredRules.length === 0 ? (
          <EmptyState
            title="بخشی با این مشخصات پیدا نشد"
            description="عبارت جستجو یا فیلتر دسته بندی را تغییر دهید."
          />
        ) : (
          <div className="space-y-3">
            {filteredRules.map((rule) => {
              const isBusy = busyKey === rule.sectionKey;
              const isModifiedFromDefault =
                rule.desktopVisible !== rule.defaultDesktopVisible ||
                rule.mobileVisible !== rule.defaultMobileVisible;
              const bothHidden = !rule.desktopVisible && !rule.mobileVisible;
              const statusBadge = rule.isProtectedForPrimaryAdmin
                ? { label: 'محافظت شده (همیشه فعال)', variant: 'success' as const }
                : bothHidden
                ? { label: 'پنهان در همه دستگاه ها', variant: 'danger' as const }
                : !rule.desktopVisible || !rule.mobileVisible
                ? { label: 'محدودسازی دستگاهی', variant: 'warning' as const }
                : { label: 'قابل مشاهده', variant: 'success' as const };

              return (
                <div
                  key={rule.sectionKey}
                  className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
                        <Badge variant="neutral">
                          {categoryLabelMap.get(rule.category) || rule.category}
                        </Badge>
                        {rule.parentKey && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            زیرمجموعه: {titleByKey.get(rule.parentKey) || rule.parentKey}
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm font-extrabold text-slate-900 sm:text-base dark:text-white">
                        {rule.title}
                      </h3>
                      <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">
                        {rule.description}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>
                          موقعیت: <strong className="text-slate-700 dark:text-slate-200">{rule.locationLabel}</strong>
                        </span>
                        {rule.routePath && (
                          <span dir="ltr" className="font-mono text-slate-500">
                            {rule.routePath}
                          </span>
                        )}
                        <span dir="ltr" className="font-mono text-slate-400">
                          {rule.sectionKey}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 lg:border-t-0 lg:pt-0 dark:border-slate-800">
                      <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-800">
                        <Monitor className="h-4 w-4 text-slate-500" />
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          دسکتاپ
                        </span>
                        <Switch
                          checked={rule.desktopVisible}
                          disabled={isBusy || rule.isProtectedForPrimaryAdmin}
                          onChange={(val) => void handleToggleDevice(rule, 'desktop', val)}
                        />
                      </div>

                      <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-800">
                        <Smartphone className="h-4 w-4 text-slate-500" />
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          موبایل
                        </span>
                        <Switch
                          checked={rule.mobileVisible}
                          disabled={isBusy || rule.isProtectedForPrimaryAdmin}
                          onChange={(val) => void handleToggleDevice(rule, 'mobile', val)}
                        />
                      </div>

                      {isModifiedFromDefault && !rule.isProtectedForPrimaryAdmin && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => void handleResetSingle(rule)}
                          className="gap-1"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>پیش فرض</span>
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        </AdminSection>
      </div>

      {/* Reset All Dialog */}
      <Dialog
        open={resetAllOpen}
        onClose={() => setResetAllOpen(false)}
        title="بازگردانی همه بخش ها به حالت پیش فرض"
        description="تمام بخش های سایت و پنل مدیریت دوباره در دسکتاپ و موبایل مطابق تنظیمات پیش فرض قابل مشاهده می شوند."
      >
        <div className="flex justify-end gap-2.5 pt-3">
          <Button type="button" variant="secondary" onClick={() => setResetAllOpen(false)}>
            انصراف
          </Button>
          <Button
            type="button"
            disabled={resettingAll}
            onClick={() => void handleResetAll()}
          >
            {resettingAll ? 'در حال بازگردانی...' : 'تایید و بازگردانی'}
          </Button>
        </div>
      </Dialog>
    </AdminLayout>
  );
}
