import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { ManagedImageEditor } from '../../components/admin/ManagedImageEditor';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Input, Select, Textarea } from '../../components/ui/FormControls';
import { useToast } from '../../contexts/ToastContext';
import { formatNumberFa } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { ActiveAreasConfig, LocationItem, ManagedImageConfig } from '../../types/kashaneh';

const EMPTY_CONFIG: ActiveAreasConfig = {
  sectionTitle: 'محدوده های دارای فایل فعال',
  sectionSubtitle: 'دسترسی سریع به فایل های ثبت شده در محله های پرمخاطب',
  displayCount: 4,
  cardLayout: 'grid-4',
  defaultImageUrl: '/assets/kashaneh-studio-bg.png',
  items: [],
};

export function AdminActiveAreasPage() {
  const { showToast } = useToast();
  const [config, setConfig] = useState<ActiveAreasConfig>(EMPTY_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);
  const [newDistrictInputs, setNewDistrictInputs] = useState<Record<string, string>>({});

  const load = async () => {
    setLoading(true);
    try {
      const data = await kashanehApi.getAdminActiveAreasConfig();
      setConfig({
        ...EMPTY_CONFIG,
        ...data,
        items: Array.isArray(data.items) ? data.items : [],
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در دریافت تنظیمات محدوده ها.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const normalizedItems = config.items.map((item, idx) => ({
        ...item,
        order: idx + 1,
      }));
      const saved = await kashanehApi.updateActiveAreasConfig({
        ...config,
        items: normalizedItems,
      });
      setConfig({
        ...EMPTY_CONFIG,
        ...saved,
        items: Array.isArray(saved.items) ? saved.items : [],
      });
      showToast('تنظیمات محدوده های دارای فایل فعال با موفقیت ذخیره شد.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات محدوده ها.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddArea = () => {
    const newSlug = `area-${Date.now()}`;
    const newItem: LocationItem = {
      slug: newSlug,
      name: 'محدوده جدید',
      city: 'تبریز',
      province: 'آذربایجان شرقی',
      description: 'فایل های فعال ثبت شده در این محدوده',
      propertyCount: 0,
      imageUrl: config.defaultImageUrl || '',
      isActive: true,
      order: config.items.length + 1,
      districts: [],
    };
    setConfig((prev) => ({
      ...prev,
      items: [...prev.items, newItem],
    }));
    setExpandedSlug(newSlug);
  };

  const updateItem = (slug: string, patch: Partial<LocationItem>) => {
    setConfig((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.slug === slug ? { ...item, ...patch } : item)),
    }));
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= config.items.length) return;
    setConfig((prev) => {
      const next = [...prev.items];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return {
        ...prev,
        items: next.map((item, idx) => ({ ...item, order: idx + 1 })),
      };
    });
  };

  const removeItem = (slug: string) => {
    setConfig((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.slug !== slug),
    }));
    if (expandedSlug === slug) setExpandedSlug(null);
  };

  const addDistrictTag = (slug: string) => {
    const raw = (newDistrictInputs[slug] || '').trim();
    if (!raw) return;
    const item = config.items.find((x) => x.slug === slug);
    if (!item) return;
    const current = Array.isArray(item.districts) ? item.districts : [];
    if (!current.includes(raw)) {
      updateItem(slug, { districts: [...current, raw] });
    }
    setNewDistrictInputs((prev) => ({ ...prev, [slug]: '' }));
  };

  return (
    <AdminLayout title="محدوده های دارای فایل فعال" breadcrumb="محدوده های دارای فایل فعال">
      <SeoHead
        title="محدوده های دارای فایل فعال | پنل کاشانه"
        description="مدیریت کامل محدوده های دارای فایل فعال صفحه اصلی، تصاویر، محله ها و ترتیب نمایش."
      />
      <div className="space-y-6" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0E1E38]">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-extrabold text-[#0B1F3A] dark:text-white">
            <MapPin className="h-5 w-5 text-[#C59B27]" />
            <span>مدیریت محدوده های دارای فایل فعال</span>
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            مدیریت کامل کارت های نمایش داده شده در صفحه اصلی، تصاویر، محله ها، ترتیب و تعداد فایل فعال زنده.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>بروزرسانی</span>
          </Button>
          <Button variant="outline" size="sm" onClick={handleAddArea}>
            <Plus className="h-4 w-4" />
            <span>افزودن محدوده جدید</span>
          </Button>
          <Button size="sm" onClick={() => void handleSave()} disabled={saving || loading}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>ذخیره تغییرات</span>
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex h-48 items-center justify-center rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0E1E38]">
          <Loader2 className="h-6 w-6 animate-spin text-[#C59B27]" />
        </div>
      ) : (
        <>
          {/* Section General Settings */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0E1E38]">
            <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-white">تنظیمات عمومی بخش در صفحه اصلی</h2>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <Input
                label="عنوان بخش"
                value={config.sectionTitle}
                onChange={(e) => setConfig((prev) => ({ ...prev, sectionTitle: e.target.value }))}
              />
              <Input
                label="زیرعنوان بخش"
                value={config.sectionSubtitle}
                onChange={(e) => setConfig((prev) => ({ ...prev, sectionSubtitle: e.target.value }))}
              />
              <Input
                label="تعداد نمایش در صفحه اصلی"
                type="text"
                inputMode="numeric"
                value={String(config.displayCount || 4)}
                onChange={(e) => {
                  const n = Number(e.target.value.replace(/[^\d]/g, ''));
                  setConfig((prev) => ({
                    ...prev,
                    displayCount: Number.isFinite(n) && n > 0 ? Math.min(24, n) : 1,
                  }));
                }}
              />
              <Select
                label="چیدمان کارت ها"
                value={config.cardLayout}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    cardLayout: e.target.value as 'grid-2' | 'grid-3' | 'grid-4',
                  }))
                }
              >
                <option value="grid-4">۴ ستونه (دسکتاپ)</option>
                <option value="grid-3">۳ ستونه (دسکتاپ)</option>
                <option value="grid-2">۲ ستونه (دسکتاپ)</option>
              </Select>
            </div>

            <ManagedImageEditor
              title="تصویر پیش فرض محدوده ها"
              description="در صورتی که برای محدوده ای تصویر اختصاصی انتخاب نشود، این تصویر نمایش داده می شود."
              imageUrl={config.defaultImageUrl || ''}
              onChange={(next: ManagedImageConfig) =>
                setConfig((prev) => ({ ...prev, defaultImageUrl: next.url }))
              }
              previewHeightClass="h-40"
              compact
            />
          </div>

          {/* Items List */}
          <div className="space-y-3">
            {config.items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[#0E1E38]">
                هنوز محدوده ای تعریف نشده است. روی دکمه «افزودن محدوده جدید» کلیک کنید.
              </div>
            ) : (
              config.items.map((item, idx) => {
                const isExpanded = expandedSlug === item.slug;
                return (
                  <div
                    key={item.slug}
                    className={`rounded-2xl border bg-white p-4 transition dark:bg-[#0E1E38] ${
                      item.isActive === false
                        ? 'border-slate-200 opacity-75 dark:border-slate-800'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="h-14 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-900">
                          {item.imageUrl || config.defaultImageUrl ? (
                            <img
                              src={item.imageUrl || config.defaultImageUrl}
                              alt={item.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-slate-400">
                              <MapPin className="h-5 w-5" />
                            </div>
                          )}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                              {item.name}
                            </span>
                            <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                              {formatNumberFa(item.propertyCount || 0)} فایل فعال
                            </span>
                            <span
                              className={`rounded-lg px-2 py-0.5 text-[10px] font-semibold ${
                                item.isActive === false
                                  ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                  : 'bg-[#C59B27]/15 text-[#9A781A] dark:text-[#D4AF37]'
                              }`}
                            >
                              {item.isActive === false ? 'مخفی' : 'فعال'}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {item.province} / {item.city} — {item.description || 'بدون توضیح'}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => moveItem(idx, -1)}
                          disabled={idx === 0}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
                          title="انتقال به بالا"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, 1)}
                          disabled={idx === config.items.length - 1}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
                          title="انتقال به پایین"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateItem(item.slug, { isActive: item.isActive === false })}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                          title={item.isActive === false ? 'فعال سازی' : 'مخفی کردن'}
                        >
                          {item.isActive === false ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4 text-emerald-600" />
                          )}
                        </button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setExpandedSlug(isExpanded ? null : item.slug)}
                        >
                          {isExpanded ? 'بستن ویرایش' : 'ویرایش و تصویر'}
                        </Button>
                        <button
                          type="button"
                          onClick={() => removeItem(item.slug)}
                          className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-400"
                          title="حذف محدوده"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-4 space-y-4 border-t border-slate-200 pt-4 dark:border-slate-800">
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                          <Input
                            label="نام محدوده / عنوان کارت"
                            value={item.name}
                            onChange={(e) => updateItem(item.slug, { name: e.target.value })}
                          />
                          <Input
                            label="استان"
                            value={item.province}
                            onChange={(e) => updateItem(item.slug, { province: e.target.value })}
                          />
                          <Input
                            label="شهر"
                            value={item.city}
                            onChange={(e) => updateItem(item.slug, { city: e.target.value })}
                          />
                          <Input
                            label="لینک جستجوی سفارشی (اختیاری)"
                            dir="ltr"
                            className="text-left text-xs"
                            value={item.linkQuery || ''}
                            onChange={(e) => updateItem(item.slug, { linkQuery: e.target.value })}
                            placeholder="?city=تبریز&district=ولیعصر"
                          />
                        </div>

                        <Textarea
                          label="توضیحات کوتاه کارت"
                          rows={2}
                          value={item.description}
                          onChange={(e) => updateItem(item.slug, { description: e.target.value })}
                        />

                        {/* Districts / Matching Tags */}
                        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900/60">
                          <div className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                            محله های مرتبط (برای شمارش دقیق فایل های فعال)
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {(item.districts || []).map((d) => (
                              <span
                                key={d}
                                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-slate-700 shadow-sm dark:bg-slate-800 dark:text-slate-200"
                              >
                                <span>{d}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateItem(item.slug, {
                                      districts: (item.districts || []).filter((x) => x !== d),
                                    })
                                  }
                                  className="text-rose-500 hover:text-rose-700"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={newDistrictInputs[item.slug] || ''}
                              onChange={(e) =>
                                setNewDistrictInputs((prev) => ({
                                  ...prev,
                                  [item.slug]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  addDistrictTag(item.slug);
                                }
                              }}
                              placeholder="افزودن نام محله جدید (مثلا پروین اعتصامی)..."
                              className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                            <Button
                              variant="outline"
                              size="sm"
                              type="button"
                              onClick={() => addDistrictTag(item.slug)}
                            >
                              افزودن
                            </Button>
                          </div>
                        </div>

                        <ManagedImageEditor
                          title={`تصویر کارت «${item.name}»`}
                          imageUrl={item.imageUrl || ''}
                          value={item.imageConfig}
                          onChange={(nextCfg: ManagedImageConfig) =>
                            updateItem(item.slug, {
                              imageUrl: nextCfg.url,
                              imageConfig: nextCfg,
                            })
                          }
                          previewHeightClass="h-44"
                        />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
    </AdminLayout>
  );
}
