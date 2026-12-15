import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  FolderPlus,
  GripVertical,
  LayoutGrid,
  Pin,
  PinOff,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { ADMIN_NAV, AdminLayout, type AdminNavItem } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import { PanelBackgroundColorCard } from '../../components/admin/PanelBackgroundColorCard';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Switch } from '../../components/ui/Dialog';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatNumberFa } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { AdminPanelPreferences, PanelLayoutGroup } from '../../types/kashaneh';

function applyOrder(items: AdminNavItem[], order: string[]): AdminNavItem[] {
  if (order.length === 0) return items;
  const rank = new Map<string, number>();
  order.forEach((key, idx) => rank.set(key, idx));
  return [...items].sort((a, b) => {
    const ra = rank.get(a.to) ?? rank.get(a.id) ?? 9999;
    const rb = rank.get(b.to) ?? rank.get(b.id) ?? 9999;
    if (ra !== rb) return ra - rb;
    return items.indexOf(a) - items.indexOf(b);
  });
}

export function AdminPanelLayoutPage() {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Only drawers permitted for the signed-in admin
  const permittedDrawers = useMemo(
    () => ADMIN_NAV.filter((item) => hasPermission(item.permission)),
    [hasPermission]
  );

  const [orderedIds, setOrderedIds] = useState<string[]>([]);
  const [pinnedDrawers, setPinnedDrawers] = useState<string[]>([]);
  const [hiddenSections, setHiddenSections] = useState<string[]>([]);
  const [groups, setGroups] = useState<PanelLayoutGroup[]>([]);
  const [drawerGroups, setDrawerGroups] = useState<Record<string, string>>({});
  const [panelBackgroundColor, setPanelBackgroundColor] = useState<string>('');
  const [newGroupTitle, setNewGroupTitle] = useState('');
  const [draggedTo, setDraggedTo] = useState<string | null>(null);

  const hydrateFromPrefs = (prefs: AdminPanelPreferences) => {
    const ordered = applyOrder(permittedDrawers, prefs.layoutConfig.order ?? []);
    setOrderedIds(ordered.map((x) => x.to));
    const permittedKeys = new Set(permittedDrawers.flatMap((x) => [x.to, x.id]));
    setPinnedDrawers((prefs.pinnedDrawers ?? []).filter((k) => permittedKeys.has(k)));
    setHiddenSections(
      (prefs.layoutConfig.hiddenSections ?? []).filter(
        (k) => k !== '/admin/panel-layout' && k !== 'panel_layout'
      )
    );
    setGroups(prefs.layoutConfig.groups ?? []);
    setDrawerGroups(prefs.layoutConfig.drawerGroups ?? {});
    setPanelBackgroundColor(prefs.layoutConfig.panelBackgroundColor ?? '');
  };

  const loadPrefs = async () => {
    setLoading(true);
    setError(null);
    try {
      const prefs = await kashanehApi.getPanelPreferences();
      hydrateFromPrefs(prefs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت تنظیمات چیدمان پنل');
      hydrateFromPrefs({
        pinnedDrawers: [],
        layoutConfig: { order: [], hiddenSections: [], groups: [], drawerGroups: {} },
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPrefs();
  }, [permittedDrawers.length]);

  const orderedItems = useMemo(() => {
    const map = new Map(permittedDrawers.map((d) => [d.to, d]));
    const list: AdminNavItem[] = [];
    for (const to of orderedIds) {
      const item = map.get(to);
      if (item) {
        list.push(item);
        map.delete(to);
      }
    }
    for (const remaining of map.values()) {
      list.push(remaining);
    }
    return list;
  }, [orderedIds, permittedDrawers]);

  const moveItem = (fromTo: string, direction: -1 | 1) => {
    const idx = orderedItems.findIndex((i) => i.to === fromTo);
    if (idx < 0) return;
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= orderedItems.length) return;
    const next = [...orderedItems];
    const [moved] = next.splice(idx, 1);
    next.splice(nextIdx, 0, moved);
    setOrderedIds(next.map((i) => i.to));
  };

  const handleDropOn = (targetTo: string) => {
    if (!draggedTo || draggedTo === targetTo) {
      setDraggedTo(null);
      return;
    }
    const fromIdx = orderedItems.findIndex((i) => i.to === draggedTo);
    const toIdx = orderedItems.findIndex((i) => i.to === targetTo);
    if (fromIdx < 0 || toIdx < 0) {
      setDraggedTo(null);
      return;
    }
    const next = [...orderedItems];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setOrderedIds(next.map((i) => i.to));
    setDraggedTo(null);
  };

  const togglePin = (item: AdminNavItem) => {
    setPinnedDrawers((prev) =>
      prev.includes(item.to) || prev.includes(item.id)
        ? prev.filter((x) => x !== item.to && x !== item.id)
        : [...prev, item.to]
    );
  };

  const toggleHidden = (item: AdminNavItem, visible: boolean) => {
    if (item.to === '/admin/panel-layout') return;
    setHiddenSections((prev) => {
      if (visible) {
        return prev.filter((x) => x !== item.to && x !== item.id);
      }
      return prev.includes(item.to) ? prev : [...prev, item.to];
    });
  };

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newGroupTitle.trim();
    if (!title) {
      showToast('عنوان گروه خالی است', 'نام گروه سفارشی را وارد کنید.', 'error');
      return;
    }
    const id = `grp_${Date.now().toString(36)}`;
    setGroups((prev) => [...prev, { id, title }]);
    setNewGroupTitle('');
  };

  const handleRenameGroup = (groupId: string, title: string) => {
    setGroups((prev) => prev.map((g) => (g.id === groupId ? { ...g, title } : g)));
  };

  const handleDeleteGroup = (groupId: string) => {
    setGroups((prev) => prev.filter((g) => g.id !== groupId));
    setDrawerGroups((prev) => {
      const next = { ...prev };
      for (const [k, v] of Object.entries(next)) {
        if (v === groupId) delete next[k];
      }
      return next;
    });
  };

  const handleAssignDrawerGroup = (drawerTo: string, groupId: string) => {
    setDrawerGroups((prev) => {
      const next = { ...prev };
      if (!groupId) {
        delete next[drawerTo];
      } else {
        next[drawerTo] = groupId;
      }
      return next;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const cleanGroups = groups
        .map((g) => ({ ...g, title: g.title.trim() }))
        .filter((g) => g.title.length > 0);
      const validGroupIds = new Set(cleanGroups.map((g) => g.id));
      const cleanDrawerGroups: Record<string, string> = {};
      for (const [key, gid] of Object.entries(drawerGroups)) {
        if (validGroupIds.has(gid)) cleanDrawerGroups[key] = gid;
      }
      const updated = await kashanehApi.updatePanelPreferences({
        pinnedDrawers,
        layoutConfig: {
          order: orderedItems.map((i) => i.to),
          hiddenSections: hiddenSections.filter((s) => s !== '/admin/panel-layout'),
          groups: cleanGroups,
          drawerGroups: cleanDrawerGroups,
          panelBackgroundColor,
        },
      });
      hydrateFromPrefs(updated);
      showToast('چیدمان شخصی ذخیره شد', 'سایدبار پنل مدیریت بلافاصله بروزرسانی شد.', 'success');
    } catch (err) {
      showToast(
        'خطا در ذخیره چیدمان',
        err instanceof Error ? err.message : 'ذخیره تنظیمات انجام نشد.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      const reset = await kashanehApi.resetPanelPreferences();
      hydrateFromPrefs(reset);
      showToast(
        'چیدمان به حالت پیش فرض بازگشت',
        'ترتیب، گروه ها و سنجاق های پیش فرض بازیابی شدند.',
        'info'
      );
    } catch (err) {
      showToast(
        'خطا در بازگردانی',
        err instanceof Error ? err.message : 'بازگردانی انجام نشد.',
        'error'
      );
    } finally {
      setResetting(false);
    }
  };

  return (
    <AdminLayout
      title="مدیریت چیدمان و شخصی سازی پنل"
      breadcrumb="مدیریت چیدمان پنل"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={resetting}
            onClick={handleReset}
          >
            <RotateCcw className="h-4 w-4" />
            بازگردانی به حالت پیش فرض
          </Button>
          <Button type="button" size="sm" isLoading={saving} onClick={handleSave}>
            <Save className="h-4 w-4" />
            ذخیره چیدمان شخصی
          </Button>
        </div>
      }
    >
      <SeoHead
        title="مدیریت چیدمان پنل | پنل کاشانه"
        description="شخصی سازی ترتیب کشوها، سنجاق کردن بخش های پرکاربرد، ایجاد گروه بندی سفارشی و کنترل نمایش سایدبار برای حساب فعلی."
      />

      {loading && <TableSkeleton rows={6} />}
      {!loading && error && <ErrorState description={error} onRetry={loadPrefs} />}

      {!loading && (
        <div className="space-y-6">
          <PanelBackgroundColorCard persistKey="panel_layout_background_color" />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Custom Groups Manager */}
          <div className="space-y-4 lg:col-span-4">
            <AdminSection
              title="گروه های سفارشی منو"
              description="ساخت و مدیریت گروه های شخصی برای دسته بندی کشوهای مجاز"
              icon={<LayoutGrid className="h-4 w-4" />}
              variant="gold"
              persistKey="panel_layout_groups"
            >
              <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
                برای دسته بندی بخش های مجاز خود گروه های اختصاصی بسازید و کشوها را در هر گروه قرار
                دهید. این تنظیمات فقط مخصوص حساب شما است و هرگز دسترسی جدیدی ایجاد نمی کند.
              </p>

              <form onSubmit={handleCreateGroup} className="mt-4 flex gap-2">
                <input
                  type="text"
                  value={newGroupTitle}
                  onChange={(e) => setNewGroupTitle(e.target.value)}
                  placeholder="نام گروه جدید (مثلا: کارهای روزانه)"
                  className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-[#0B1F3A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100"
                />
                <Button type="submit" size="sm">
                  <FolderPlus className="h-4 w-4" />
                  افزودن
                </Button>
              </form>

              <div className="mt-4 space-y-2">
                {groups.length === 0 ? (
                  <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500 dark:bg-[#060F1D] dark:text-slate-400">
                    هنوز گروه سفارشی نساخته اید. همه کشوها در فهرست اصلی نمایش داده می شوند.
                  </p>
                ) : (
                  groups.map((grp) => (
                    <div
                      key={grp.id}
                      className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-[#060F1D]"
                    >
                      <input
                        type="text"
                        value={grp.title}
                        onChange={(e) => handleRenameGroup(grp.id, e.target.value)}
                        aria-label={`نام گروه ${grp.title}`}
                        className="h-8 min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 text-xs font-semibold text-slate-800 focus:border-[#C59B27] focus:bg-white focus:outline-none dark:text-slate-100 dark:focus:bg-[#0B172A]"
                      />
                      <button
                        type="button"
                        onClick={() => handleDeleteGroup(grp.id)}
                        aria-label={`حذف گروه ${grp.title}`}
                        className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </AdminSection>

            <AdminSection
              title="خلاصه وضعیت چیدمان شما"
              variant="cream"
              persistKey="panel_layout_summary"
            >
              <ul className="space-y-1.5 text-xs leading-6 text-[#0B1F3A] dark:text-slate-200">
                <li>تعداد بخش های مجاز قابل شخصی سازی: {formatNumberFa(orderedItems.length)} مورد</li>
                <li>بخش های سنجاق شده: {formatNumberFa(pinnedDrawers.length)} مورد</li>
                <li>بخش های پنهان شخصی: {formatNumberFa(hiddenSections.length)} مورد</li>
                <li>گروه های سفارشی فعال: {formatNumberFa(groups.length)} گروه</li>
              </ul>
            </AdminSection>
          </div>

          {/* Drag & Drop Reordering, Pinning, Visibility, and Group Assignment */}
          <div className="space-y-3 lg:col-span-8">
            <AdminSection
              title="ترتیب، سنجاق و نمایش بخش های مجاز سایدبار"
              description="کارت ها را با ماوس بکشید و رها کنید یا با دکمه های بالا و پایین مرتب نمایید."
              badge={<Badge variant="gold">ذخیره مستقل برای حساب فعلی</Badge>}
              icon={<LayoutGrid className="h-4 w-4" />}
              variant="default"
              persistKey="panel_layout_drawers"
            >

              <div className="space-y-2.5">
                {orderedItems.map((item, idx) => {
                  const Icon = item.icon;
                  const isPinned = pinnedDrawers.includes(item.to) || pinnedDrawers.includes(item.id);
                  const isHidden =
                    item.to !== '/admin/panel-layout' &&
                    (hiddenSections.includes(item.to) || hiddenSections.includes(item.id));
                  const isLayoutLocked = item.to === '/admin/panel-layout';
                  const currentGroupId = drawerGroups[item.to] ?? drawerGroups[item.id] ?? '';

                  return (
                    <div
                      key={item.to}
                      draggable
                      onDragStart={() => setDraggedTo(item.to)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDropOn(item.to)}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3 transition ${
                        draggedTo === item.to
                          ? 'border-[#C59B27] bg-[#C59B27]/10 opacity-75'
                          : isHidden
                            ? 'border-slate-200 bg-slate-50/70 opacity-75 dark:border-slate-800 dark:bg-[#060F1D]/60'
                            : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#060F1D]'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <span
                          title="کشیدن برای جابجایی"
                          className="cursor-grab text-slate-400 active:cursor-grabbing"
                        >
                          <GripVertical className="h-4 w-4" />
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveItem(item.to, -1)}
                            aria-label={`انتقال به بالا ${item.label}`}
                            className="cursor-pointer rounded-lg border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:hover:bg-[#11223D]"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === orderedItems.length - 1}
                            onClick={() => moveItem(item.to, 1)}
                            aria-label={`انتقال به پایین ${item.label}`}
                            className="cursor-pointer rounded-lg border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:hover:bg-[#11223D]"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0B1F3A]/10 text-[#0B1F3A] dark:bg-[#C59B27]/15 dark:text-[#D4AF37]">
                          <Icon className="h-4 w-4" />
                        </div>

                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {isLayoutLocked
                              ? 'همیشه نمایان (محافظت شده برای تغییر چیدمان)'
                              : isHidden
                                ? 'مخفی در سایدبار شخصی'
                                : 'نمایان در سایدبار'}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        {groups.length > 0 && (
                          <select
                            aria-label={`گروه ${item.label}`}
                            value={currentGroupId}
                            onChange={(e) => handleAssignDrawerGroup(item.to, e.target.value)}
                            className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-100"
                          >
                            <option value="">فهرست اصلی</option>
                            {groups.map((grp) => (
                              <option key={grp.id} value={grp.id}>
                                گروه: {grp.title}
                              </option>
                            ))}
                          </select>
                        )}

                        <button
                          type="button"
                          onClick={() => togglePin(item)}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                            isPinned
                              ? 'border-[#C59B27] bg-[#C59B27]/15 text-[#9A7410] dark:text-[#E2C265]'
                              : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-300'
                          }`}
                        >
                          {isPinned ? (
                            <>
                              <PinOff className="h-3.5 w-3.5" />
                              سنجاق شده
                            </>
                          ) : (
                            <>
                              <Pin className="h-3.5 w-3.5" />
                              سنجاق
                            </>
                          )}
                        </button>

                        <div className="flex items-center gap-1.5">
                          {isHidden ? (
                            <EyeOff className="h-4 w-4 text-slate-400" />
                          ) : (
                            <Eye className="h-4 w-4 text-emerald-600" />
                          )}
                          <Switch
                            checked={!isHidden}
                            disabled={isLayoutLocked}
                            onChange={(checked) => toggleHidden(item, checked)}
                            label={isHidden ? 'مخفی' : 'نمایش'}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                <Button
                  type="button"
                  variant="outline"
                  isLoading={resetting}
                  onClick={handleReset}
                >
                  <RotateCcw className="h-4 w-4" />
                  بازگردانی به حالت پیش فرض
                </Button>
                <Button type="button" isLoading={saving} onClick={handleSave}>
                  <Save className="h-4 w-4" />
                  ذخیره چیدمان شخصی
                </Button>
              </div>
            </AdminSection>
          </div>
        </div>
        </div>
      )}
    </AdminLayout>
  );
}
