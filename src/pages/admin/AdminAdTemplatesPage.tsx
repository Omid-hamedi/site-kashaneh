import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Eye,
  History,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Dialog, Switch } from '../../components/ui/Dialog';
import { Input, Select, Textarea } from '../../components/ui/FormControls';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useToast } from '../../contexts/ToastContext';
import { categoryLabel, dealTypeLabel, formatDateTimeFa, toPersianDigits } from '../../lib/formatters';
import { cn } from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  AdTemplate,
  AdTemplateAuditLogItem,
  AdTemplateDealScope,
  AdTemplateDealType,
  AdTemplateFieldCatalogItem,
  AdTemplateFieldConfig,
  AdTemplatePreviewResult,
  AdTemplateWritePayload,
  DealType,
  Property,
  PropertyCategorySlug,
} from '../../types/kashaneh';

const CATEGORY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'عمومی / همه دسته بندی ها' },
  { value: 'apartment', label: 'آپارتمان' },
  { value: 'courtyard', label: 'حیاط / ویلایی' },
  { value: 'villa_garden', label: 'باغ و ویلا' },
  { value: 'land', label: 'زمین و کلنگی' },
  { value: 'shop', label: 'مغازه و تجاری' },
  { value: 'industrial', label: 'سوله و کارخانه' },
];

const DEAL_TYPE_OPTIONS: Array<{ value: AdTemplateDealType; label: string }> = [
  { value: 'sale_presale', label: 'فروش و پیش فروش' },
  { value: 'sale', label: 'فقط فروش' },
  { value: 'presale', label: 'فقط پیش فروش' },
  { value: 'rent_mortgage', label: 'رهن و اجاره' },
  { value: 'rent', label: 'فقط اجاره' },
  { value: 'mortgage', label: 'فقط رهن کامل' },
  { value: 'all', label: 'همه انواع معامله' },
];

const DEAL_SCOPE_OPTIONS: Array<{ value: AdTemplateDealScope; label: string }> = [
  { value: 'all', label: 'همه معاملات' },
  { value: 'sale_only', label: 'فقط فروش و پیش فروش' },
  { value: 'rent_only', label: 'فقط رهن و اجاره' },
  { value: 'mortgage_only', label: 'فقط رهن کامل' },
];

function dealTypeBadgeText(dealType: string): string {
  const match = DEAL_TYPE_OPTIONS.find((item) => item.value === dealType);
  return match ? match.label : dealTypeLabel(dealType as DealType);
}

function categoryBadgeText(categorySlug: string): string {
  if (!categorySlug) return 'همه دسته ها';
  const match = CATEGORY_OPTIONS.find((item) => item.value === categorySlug);
  return match ? match.label : categoryLabel(categorySlug as PropertyCategorySlug);
}

interface EditorState {
  mode: 'edit' | 'create';
  id?: string;
  key: string;
  name: string;
  description: string;
  categorySlug: string;
  dealType: AdTemplateDealType;
  isActive: boolean;
  isDefault: boolean;
  isSystemCore: boolean;
  headerText: string;
  footerText: string;
  dividerText: string;
  includeContactInfo: boolean;
  includeSocialLinks: boolean;
  includeSiteUrl: boolean;
  sortOrder: number;
  fieldsConfig: AdTemplateFieldConfig[];
}

function templateToEditor(tmpl: AdTemplate): EditorState {
  return {
    mode: 'edit',
    id: tmpl.id,
    key: tmpl.key,
    name: tmpl.name,
    description: tmpl.description,
    categorySlug: tmpl.categorySlug,
    dealType: tmpl.dealType,
    isActive: tmpl.isActive,
    isDefault: tmpl.isDefault,
    isSystemCore: tmpl.isSystemCore,
    headerText: tmpl.headerText,
    footerText: tmpl.footerText,
    dividerText: tmpl.dividerText || '------------------------',
    includeContactInfo: tmpl.includeContactInfo,
    includeSocialLinks: tmpl.includeSocialLinks,
    includeSiteUrl: tmpl.includeSiteUrl,
    sortOrder: tmpl.sortOrder,
    fieldsConfig: tmpl.fieldsConfig.map((f) => ({ ...f })),
  };
}

function emptyEditor(): EditorState {
  return {
    mode: 'create',
    key: '',
    name: '',
    description: '',
    categorySlug: 'apartment',
    dealType: 'sale_presale',
    isActive: true,
    isDefault: false,
    isSystemCore: false,
    headerText: 'معرفی فایل جدید | املاک کاشانه',
    footerText: '',
    dividerText: '------------------------',
    includeContactInfo: true,
    includeSocialLinks: true,
    includeSiteUrl: true,
    sortOrder: 120,
    fieldsConfig: [
      {
        id: 'code',
        fieldKey: 'code',
        label: 'کد ملک',
        enabled: true,
        showLabel: true,
        prefixText: '',
        suffixText: '',
        staticValue: '',
        dealScope: 'all',
        booleanTrueText: 'دارد',
        booleanFalseText: 'ندارد',
        sourceType: 'auto',
      },
      {
        id: 'location',
        fieldKey: 'location',
        label: 'محدوده',
        enabled: true,
        showLabel: true,
        prefixText: '',
        suffixText: '',
        staticValue: '',
        dealScope: 'all',
        booleanTrueText: 'دارد',
        booleanFalseText: 'ندارد',
        sourceType: 'auto',
      },
      {
        id: 'area',
        fieldKey: 'area',
        label: 'متراژ',
        enabled: true,
        showLabel: true,
        prefixText: '',
        suffixText: 'متر مربع',
        staticValue: '',
        dealScope: 'all',
        booleanTrueText: 'دارد',
        booleanFalseText: 'ندارد',
        sourceType: 'auto',
      },
      {
        id: 'price',
        fieldKey: 'price',
        label: 'قیمت کل',
        enabled: true,
        showLabel: true,
        prefixText: '',
        suffixText: 'تومان',
        staticValue: '',
        dealScope: 'sale_only',
        booleanTrueText: 'دارد',
        booleanFalseText: 'ندارد',
        sourceType: 'auto',
      },
      {
        id: 'office_address',
        fieldKey: 'office_address',
        label: 'آدرس دفتر',
        enabled: true,
        showLabel: true,
        prefixText: '',
        suffixText: '',
        staticValue: '',
        dealScope: 'all',
        booleanTrueText: 'دارد',
        booleanFalseText: 'ندارد',
        sourceType: 'auto',
      },
    ],
  };
}

export function AdminAdTemplatesPage() {
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'templates' | 'history'>('templates');
  const [templates, setTemplates] = useState<AdTemplate[]>([]);
  const [fieldCatalog, setFieldCatalog] = useState<AdTemplateFieldCatalogItem[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [historyLogs, setHistoryLogs] = useState<AdTemplateAuditLogItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterDeal, setFilterDeal] = useState<string>('all');
  const [filterActiveOnly, setFilterActiveOnly] = useState(false);

  const [editor, setEditor] = useState<EditorState | null>(null);
  const [saving, setSaving] = useState(false);
  const [settingDefaultId, setSettingDefaultId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdTemplate | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [fieldToAdd, setFieldToAdd] = useState<string>('bedrooms');

  // Preview state
  const [previewPropertyId, setPreviewPropertyId] = useState<string>('');
  const [previewSampleDeal, setPreviewSampleDeal] = useState<string>('auto');
  const [previewIncludePrice, setPreviewIncludePrice] = useState(true);
  const [previewResult, setPreviewResult] = useState<AdTemplatePreviewResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [copiedPreview, setCopiedPreview] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tmplRes, propsRes] = await Promise.all([
        kashanehApi.listAdTemplates(),
        kashanehApi.listProperties({ pageSize: 50, includeAllStatuses: true }),
      ]);
      setTemplates(tmplRes.results);
      setFieldCatalog(tmplRes.fieldCatalog);
      setProperties(propsRes.results);

      if (tmplRes.results.length > 0) {
        setEditor((prev) => {
          if (prev?.mode === 'create') return prev;
          const match = prev?.id
            ? tmplRes.results.find((t) => t.id === prev.id)
            : tmplRes.results[0];
          return templateToEditor(match || tmplRes.results[0]);
        });
      }
      if (propsRes.results.length > 0) {
        setPreviewPropertyId((prev) => prev || propsRes.results[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری قالب های آگهی');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const logs = await kashanehApi.listAdTemplateHistory();
      setHistoryLogs(logs);
    } catch {
      setHistoryLogs([]);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (activeTab === 'history') {
      void loadHistory();
    }
  }, [activeTab, loadHistory]);

  const filteredTemplates = useMemo(() => {
    return templates.filter((t) => {
      if (filterActiveOnly && !t.isActive) return false;
      if (filterCategory !== 'all' && t.categorySlug !== filterCategory) return false;
      if (filterDeal !== 'all' && t.dealType !== filterDeal) return false;
      return true;
    });
  }, [templates, filterActiveOnly, filterCategory, filterDeal]);

  const runPreview = useCallback(async (currentEditor: EditorState | null, propId: string, sampleDeal: string, includePrice: boolean) => {
    if (!currentEditor) return;
    setPreviewLoading(true);
    try {
      const overridePayload: Partial<AdTemplateWritePayload> = {
        name: currentEditor.name || 'پیش نمایش قالب',
        categorySlug: currentEditor.categorySlug,
        dealType: currentEditor.dealType,
        headerText: currentEditor.headerText,
        footerText: currentEditor.footerText,
        dividerText: currentEditor.dividerText,
        includeContactInfo: currentEditor.includeContactInfo,
        includeSocialLinks: currentEditor.includeSocialLinks,
        includeSiteUrl: currentEditor.includeSiteUrl,
        fieldsConfig: currentEditor.fieldsConfig,
      };
      const effectiveSampleDeal =
        sampleDeal && sampleDeal !== 'auto'
          ? sampleDeal
          : currentEditor.dealType === 'mortgage'
          ? 'mortgage'
          : currentEditor.dealType === 'rent' || currentEditor.dealType === 'rent_mortgage'
          ? 'rent'
          : undefined;
      const result = await kashanehApi.previewAdTemplate({
        propertyId: propId || undefined,
        templateOverride: overridePayload,
        includePrice,
        sampleDealType: effectiveSampleDeal,
      });
      setPreviewResult(result);
    } catch (err) {
      showToast(
        'خطا در پیش نمایش',
        err instanceof Error ? err.message : 'امکان تولید پیش نمایش وجود ندارد.',
        'error'
      );
    } finally {
      setPreviewLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!editor) return;
    const timer = window.setTimeout(() => {
      void runPreview(editor, previewPropertyId, previewSampleDeal, previewIncludePrice);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [editor, previewPropertyId, previewSampleDeal, previewIncludePrice, runPreview]);

  const handleSave = async () => {
    if (!editor) return;
    if (!editor.name.trim()) {
      showToast('عنوان الزامی است', 'نام قالب آگهی را وارد کنید.', 'error');
      return;
    }
    if (editor.fieldsConfig.length === 0) {
      showToast('فیلدهای قالب خالی است', 'حداقل یک فیلد برای قالب انتخاب کنید.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload: AdTemplateWritePayload = {
        ...(editor.key.trim() ? { key: editor.key.trim() } : {}),
        name: editor.name.trim(),
        description: editor.description.trim(),
        categorySlug: editor.categorySlug,
        dealType: editor.dealType,
        isActive: editor.isActive,
        isDefault: editor.isDefault,
        headerText: editor.headerText,
        footerText: editor.footerText,
        dividerText: editor.dividerText || '------------------------',
        includeContactInfo: editor.includeContactInfo,
        includeSocialLinks: editor.includeSocialLinks,
        includeSiteUrl: editor.includeSiteUrl,
        sortOrder: Number(editor.sortOrder) || 100,
        fieldsConfig: editor.fieldsConfig,
      };

      if (editor.mode === 'create') {
        const created = await kashanehApi.createAdTemplate(payload);
        showToast('قالب ایجاد شد', `قالب «${created.name}» با موفقیت ذخیره شد.`, 'success');
        await loadAll();
        setEditor(templateToEditor(created));
      } else if (editor.id) {
        const updated = await kashanehApi.updateAdTemplate(editor.id, payload);
        showToast('قالب بروزرسانی شد', `تغییرات قالب «${updated.name}» اعمال گردید.`, 'success');
        await loadAll();
        setEditor(templateToEditor(updated));
      }
    } catch (err) {
      showToast(
        'خطا در ذخیره قالب',
        err instanceof Error ? err.message : 'ذخیره تغییرات با خطا مواجه شد.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (tmpl: AdTemplate) => {
    setSettingDefaultId(tmpl.id);
    try {
      const updated = await kashanehApi.setDefaultAdTemplate(tmpl.id);
      showToast('قالب پیش فرض تنظیم شد', `«${updated.name}» به عنوان قالب پیش فرض ثبت شد.`, 'success');
      await loadAll();
    } catch (err) {
      showToast(
        'خطا در تنظیم پیش فرض',
        err instanceof Error ? err.message : 'تغییر قالب پیش فرض انجام نشد.',
        'error'
      );
    } finally {
      setSettingDefaultId(null);
    }
  };

  const handleDuplicate = (tmpl: AdTemplate) => {
    setEditor({
      ...templateToEditor(tmpl),
      mode: 'create',
      id: undefined,
      key: `${tmpl.key}_copy`,
      name: `کپی ${tmpl.name}`,
      isDefault: false,
      isSystemCore: false,
      sortOrder: tmpl.sortOrder + 5,
    });
    showToast('آماده تکثیر قالب', 'مشخصات و فیلدها کپی شد؛ پس از ویرایش ذخیره کنید.', 'info');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await kashanehApi.deleteAdTemplate(deleteTarget.id);
      showToast('قالب حذف شد', `قالب «${deleteTarget.name}» حذف گردید.`, 'info');
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      showToast(
        'خطا در حذف قالب',
        err instanceof Error ? err.message : 'حذف قالب امکان پذیر نیست.',
        'error'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleAddField = (explicitKey?: string) => {
    if (!editor) return;
    const key = explicitKey || fieldToAdd;
    if (!key) return;
    const catalogMeta = fieldCatalog.find((c) => c.fieldKey === key);
    const uniqueId = `${key}_${Date.now().toString(36).slice(-4)}`;
    const nextField: AdTemplateFieldConfig = {
      id: uniqueId,
      fieldKey: key,
      label: catalogMeta?.defaultLabel || (key === 'divider' ? 'خط جداکننده' : key === 'static' ? 'متن سفارشی' : key),
      enabled: true,
      showLabel: key !== 'divider' && key !== 'contact_links' && key !== 'static',
      prefixText: '',
      suffixText: catalogMeta?.defaultSuffix || '',
      staticValue: key === 'divider' ? editor.dividerText || '------------------------' : '',
      dealScope: catalogMeta?.dealScope || 'all',
      booleanTrueText: key === 'car_accessible_alley' ? 'ماشین رو' : key === 'habitable' ? 'قابل سکونت است' : 'دارد',
      booleanFalseText: key === 'car_accessible_alley' ? 'ماشین نرو' : key === 'habitable' ? 'قابل سکونت نیست' : 'ندارد',
      sourceType: key === 'static' || key === 'divider' ? 'static' : 'auto',
    };
    setEditor({
      ...editor,
      fieldsConfig: [...editor.fieldsConfig, nextField],
    });
  };

  const updateFieldAt = (index: number, patch: Partial<AdTemplateFieldConfig>) => {
    if (!editor) return;
    const next = editor.fieldsConfig.map((item, idx) => (idx === index ? { ...item, ...patch } : item));
    setEditor({ ...editor, fieldsConfig: next });
  };

  const moveField = (index: number, dir: -1 | 1) => {
    if (!editor) return;
    const target = index + dir;
    if (target < 0 || target >= editor.fieldsConfig.length) return;
    const next = [...editor.fieldsConfig];
    const [removed] = next.splice(index, 1);
    next.splice(target, 0, removed);
    setEditor({ ...editor, fieldsConfig: next });
  };

  const removeFieldAt = (index: number) => {
    if (!editor) return;
    const next = editor.fieldsConfig.filter((_, idx) => idx !== index);
    setEditor({ ...editor, fieldsConfig: next });
  };

  const handleCopyPreview = async () => {
    if (!previewResult?.renderedText) return;
    try {
      await navigator.clipboard.writeText(previewResult.renderedText);
      setCopiedPreview(true);
      showToast('کپی شد', 'متن پیش نمایش آگهی در کلیپ بورد ذخیره شد.', 'success');
      window.setTimeout(() => setCopiedPreview(false), 2000);
    } catch {
      showToast('کپی ناموفق', 'دسترسی به کلیپ بورد در مرورگر مسدود است.', 'error');
    }
  };

  return (
    <AdminLayout
      title="آگهی ها و قالب های انتشار"
      breadcrumb="مدیریت مرکزی قالب آگهی"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadAll()}
            disabled={loading}
          >
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            بروزرسانی
          </Button>
          <Button
            variant="gold"
            size="sm"
            onClick={() => {
              setActiveTab('templates');
              setEditor(emptyEditor());
            }}
          >
            <Plus className="h-4 w-4" />
            ایجاد قالب جدید
          </Button>
        </div>
      }
    >
      <SeoHead
        title="آگهی ها و قالب های انتشار | پنل کاشانه"
        description="مدیریت متمرکز قالب های آگهی ملک برای تلگرام، روبیکا و چت بات هوشمند کاشانه."
      />

      {/* Tabs */}
      <div className="mb-6 flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab('templates')}
          className={cn(
            'inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition',
            activeTab === 'templates'
              ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
              : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-[#0B172A] dark:text-slate-300 dark:hover:bg-[#11223D]'
          )}
        >
          <Sparkles className="h-4 w-4" />
          قالب ها و سازنده فیلد ({toPersianDigits(templates.length)})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={cn(
            'inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition',
            activeTab === 'history'
              ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
              : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-[#0B172A] dark:text-slate-300 dark:hover:bg-[#11223D]'
          )}
        >
          <History className="h-4 w-4" />
          تاریخچه تغییرات و انتشار چت بات
        </button>
      </div>

      {loading && <TableSkeleton rows={6} />}
      {!loading && error && <ErrorState description={error} onRetry={() => void loadAll()} />}

      {!loading && !error && activeTab === 'templates' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left column: Templates list + Filters */}
          <div className="space-y-4 xl:col-span-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0B172A]">
              <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                فهرست قالب های آگهی
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-1">
                <Select
                  label="فیلتر دسته بندی"
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                >
                  <option value="all">همه دسته بندی ها</option>
                  {CATEGORY_OPTIONS.filter((c) => c.value).map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </Select>
                <Select
                  label="فیلتر نوع معامله"
                  value={filterDeal}
                  onChange={(e) => setFilterDeal(e.target.value)}
                >
                  <option value="all">همه معاملات</option>
                  {DEAL_TYPE_OPTIONS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="mt-3">
                <Switch
                  checked={filterActiveOnly}
                  onChange={setFilterActiveOnly}
                  label="فقط قالب های فعال"
                />
              </div>

              <div className="mt-4 max-h-[640px] space-y-2.5 overflow-y-auto pl-1">
                {filteredTemplates.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">
                    قالبی با فیلتر فعلی یافت نشد.
                  </p>
                ) : (
                  filteredTemplates.map((tmpl) => {
                    const isSelected = editor?.mode === 'edit' && editor.id === tmpl.id;
                    return (
                      <div
                        key={tmpl.id}
                        className={cn(
                          'rounded-xl border p-3 transition',
                          isSelected
                            ? 'border-[#C59B27] bg-amber-50/60 dark:border-[#D4AF37] dark:bg-[#13294B]'
                            : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-slate-800 dark:bg-[#060F1D]'
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setEditor(templateToEditor(tmpl))}
                            className="flex-1 cursor-pointer text-right"
                          >
                            <p className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                              {tmpl.name}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-slate-500" dir="ltr">
                              {tmpl.key}
                            </p>
                          </button>
                          <Badge variant={tmpl.isActive ? 'success' : 'neutral'}>
                            {tmpl.isActive ? 'فعال' : 'غیرفعال'}
                          </Badge>
                        </div>

                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <Badge variant="navy">{categoryBadgeText(tmpl.categorySlug)}</Badge>
                          <Badge variant="gold">{dealTypeBadgeText(tmpl.dealType)}</Badge>
                          {tmpl.isDefault && <Badge variant="success">پیش فرض</Badge>}
                          {tmpl.isSystemCore && <Badge variant="neutral">پایه سیستم</Badge>}
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-2.5 dark:border-slate-800">
                          <Button
                            size="sm"
                            variant={isSelected ? 'gold' : 'outline'}
                            onClick={() => setEditor(templateToEditor(tmpl))}
                          >
                            ویرایش
                          </Button>
                          {!tmpl.isDefault && (
                            <Button
                              size="sm"
                              variant="outline"
                              isLoading={settingDefaultId === tmpl.id}
                              onClick={() => void handleSetDefault(tmpl)}
                            >
                              <Star className="h-3.5 w-3.5" />
                              پیش فرض
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDuplicate(tmpl)}
                          >
                            تکثیر
                          </Button>
                          {!tmpl.isSystemCore && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-rose-600 hover:bg-rose-50 dark:text-rose-400"
                              onClick={() => setDeleteTarget(tmpl)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Right column: Editor + Live Preview */}
          <div className="space-y-6 xl:col-span-8">
            {editor ? (
              <>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                    <div>
                      <h2 className="text-base font-extrabold text-[#0B1F3A] dark:text-white">
                        {editor.mode === 'create'
                          ? 'ایجاد قالب آگهی جدید'
                          : `ویرایش قالب: ${editor.name}`}
                      </h2>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        تغییرات این قالب به صورت متمرکز در انتشار ربات تلگرام، ربات روبیکا و پیش نویس آگهی چت بات اعمال می شود.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {editor.mode === 'create' && templates.length > 0 && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEditor(templateToEditor(templates[0]))}
                        >
                          انصراف
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="gold"
                        isLoading={saving}
                        onClick={() => void handleSave()}
                      >
                        <Save className="h-4 w-4" />
                        ذخیره قالب
                      </Button>
                    </div>
                  </div>

                  {/* Metadata Inputs */}
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label="نام فارسی قالب"
                      value={editor.name}
                      onChange={(e) => setEditor({ ...editor, name: e.target.value })}
                      placeholder="مثلا: فروش آپارتمان ویژه ولیعصر"
                    />
                    <Input
                      label="شناسه یکتا (انگلیسی)"
                      dir="ltr"
                      value={editor.key}
                      disabled={editor.isSystemCore && editor.mode === 'edit'}
                      onChange={(e) => setEditor({ ...editor, key: e.target.value })}
                      placeholder="custom_apartment_vip"
                      hint={editor.isSystemCore ? 'شناسه قالب پایه سیستم ثابت است' : 'اختیاری (در صورت خالی بودن خودکار ساخته می شود)'}
                    />
                    <Select
                      label="دسته بندی ملک"
                      value={editor.categorySlug}
                      onChange={(e) => setEditor({ ...editor, categorySlug: e.target.value })}
                    >
                      {CATEGORY_OPTIONS.map((c) => (
                        <option key={c.value || 'all'} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </Select>
                    <Select
                      label="نوع معامله هدف"
                      value={editor.dealType}
                      onChange={(e) =>
                        setEditor({ ...editor, dealType: e.target.value as AdTemplateDealType })
                      }
                    >
                      {DEAL_TYPE_OPTIONS.map((d) => (
                        <option key={d.value} value={d.value}>
                          {d.label}
                        </option>
                      ))}
                    </Select>
                    <Input
                      label="تیتر بالای آگهی (Header)"
                      value={editor.headerText}
                      onChange={(e) => setEditor({ ...editor, headerText: e.target.value })}
                    />
                    <Input
                      label="خط جداکننده پیش فرض"
                      dir="ltr"
                      value={editor.dividerText}
                      onChange={(e) => setEditor({ ...editor, dividerText: e.target.value })}
                    />
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Textarea
                      label="توضیحات مدیریتی قالب"
                      rows={2}
                      value={editor.description}
                      onChange={(e) => setEditor({ ...editor, description: e.target.value })}
                    />
                    <Textarea
                      label="پاورقی اختصاصی انتهای آگهی (Footer)"
                      rows={2}
                      value={editor.footerText}
                      onChange={(e) => setEditor({ ...editor, footerText: e.target.value })}
                    />
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-2 lg:grid-cols-3 dark:border-slate-800 dark:bg-[#060F1D]">
                    <Switch
                      checked={editor.isActive}
                      onChange={(v) => setEditor({ ...editor, isActive: v })}
                      label="قالب فعال باشد"
                    />
                    <Switch
                      checked={editor.isDefault}
                      onChange={(v) => setEditor({ ...editor, isDefault: v })}
                      label="قالب پیش فرض این دسته"
                    />
                    <Switch
                      checked={editor.includeContactInfo}
                      onChange={(v) => setEditor({ ...editor, includeContactInfo: v })}
                      label="درج تلفن و آدرس دفتر"
                    />
                    <Switch
                      checked={editor.includeSocialLinks}
                      onChange={(v) => setEditor({ ...editor, includeSocialLinks: v })}
                      label="درج لینک شبکه های اجتماعی"
                    />
                    <Switch
                      checked={editor.includeSiteUrl}
                      onChange={(v) => setEditor({ ...editor, includeSiteUrl: v })}
                      label="درج لینک مشاهده در سایت"
                    />
                    <Input
                      label="اولویت مرتب سازی"
                      type="number"
                      value={editor.sortOrder}
                      onChange={(e) =>
                        setEditor({ ...editor, sortOrder: Number(e.target.value) || 100 })
                      }
                    />
                  </div>

                  {/* Field Builder */}
                  <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                          چیدمان، برچسب و تنظیم فیلدهای آگهی ({toPersianDigits(editor.fieldsConfig.length)})
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500">
                          ترتیب نمایش، فعال بودن، پیشوند/پسوند و محدوده نوع معامله هر فیلد را مشخص کنید.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={fieldToAdd}
                          onChange={(e) => setFieldToAdd(e.target.value)}
                          className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800 dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100"
                        >
                          {fieldCatalog.map((item) => (
                            <option key={item.fieldKey} value={item.fieldKey}>
                              {item.defaultLabel} ({item.fieldKey})
                            </option>
                          ))}
                        </select>
                        <Button size="sm" variant="outline" onClick={() => handleAddField()}>
                          <Plus className="h-3.5 w-3.5" />
                          افزودن فیلد
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => handleAddField('static')}>
                          متن ثابت
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => handleAddField('divider')}>
                          جداکننده
                        </Button>
                      </div>
                    </div>

                    <div className="mt-4 space-y-2.5">
                      {editor.fieldsConfig.map((field, idx) => {
                        const catalogMeta = fieldCatalog.find((c) => c.fieldKey === field.fieldKey);
                        const isBoolean =
                          catalogMeta?.kind === 'boolean' ||
                          ['has_elevator', 'has_parking', 'car_accessible_alley', 'habitable'].includes(
                            field.fieldKey
                          );
                        const isStatic = field.fieldKey === 'static' || field.fieldKey === 'divider';

                        return (
                          <div
                            key={`${field.id}-${idx}`}
                            className={cn(
                              'rounded-xl border p-3 transition',
                              field.enabled
                                ? 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-[#060F1D]'
                                : 'border-dashed border-slate-200 bg-slate-50/30 opacity-65 dark:border-slate-800 dark:bg-[#060F1D]/40'
                            )}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-lg bg-[#0B1F3A] px-1.5 text-[11px] font-bold text-white tabular-nums dark:bg-[#C59B27] dark:text-[#060F1D]">
                                  {toPersianDigits(idx + 1)}
                                </span>
                                <span className="font-mono text-xs font-bold text-slate-600 dark:text-slate-300" dir="ltr">
                                  {field.fieldKey}
                                </span>
                                <Switch
                                  checked={field.enabled}
                                  onChange={(v) => updateFieldAt(idx, { enabled: v })}
                                  label={field.enabled ? 'فعال' : 'غیرفعال'}
                                />
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => moveField(idx, -1)}
                                  aria-label="انتقال به بالا"
                                  className="cursor-pointer rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-white disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === editor.fieldsConfig.length - 1}
                                  onClick={() => moveField(idx, 1)}
                                  aria-label="انتقال به پایین"
                                  className="cursor-pointer rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-white disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeFieldAt(idx)}
                                  aria-label="حذف فیلد"
                                  className="cursor-pointer rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                              <Input
                                label="عنوان نمایشی فیلد"
                                value={field.label}
                                onChange={(e) => updateFieldAt(idx, { label: e.target.value })}
                              />
                              <Select
                                label="محدوده نوع معامله"
                                value={field.dealScope}
                                onChange={(e) =>
                                  updateFieldAt(idx, {
                                    dealScope: e.target.value as AdTemplateDealScope,
                                  })
                                }
                              >
                                {DEAL_SCOPE_OPTIONS.map((s) => (
                                  <option key={s.value} value={s.value}>
                                    {s.label}
                                  </option>
                                ))}
                              </Select>
                              <Input
                                label="پیشوند متن"
                                value={field.prefixText}
                                onChange={(e) => updateFieldAt(idx, { prefixText: e.target.value })}
                              />
                              <Input
                                label="پسوند واحد (مثلا متر مربع)"
                                value={field.suffixText}
                                onChange={(e) => updateFieldAt(idx, { suffixText: e.target.value })}
                              />
                            </div>

                            <div className="mt-2.5 flex flex-wrap items-center gap-4">
                              <Switch
                                checked={field.showLabel}
                                onChange={(v) => updateFieldAt(idx, { showLabel: v })}
                                label="نمایش عنوان فیلد قبل از مقدار"
                              />
                            </div>

                            {isStatic && (
                              <div className="mt-2.5">
                                <Input
                                  label={field.fieldKey === 'divider' ? 'کاراکتر خط جداکننده' : 'متن ثابت دلخواه'}
                                  value={field.staticValue}
                                  onChange={(e) => updateFieldAt(idx, { staticValue: e.target.value })}
                                />
                              </div>
                            )}

                            {isBoolean && (
                              <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                <Input
                                  label="متن در حالت بله / دارد"
                                  value={field.booleanTrueText}
                                  onChange={(e) =>
                                    updateFieldAt(idx, { booleanTrueText: e.target.value })
                                  }
                                />
                                <Input
                                  label="متن در حالت خیر / ندارد"
                                  value={field.booleanFalseText}
                                  onChange={(e) =>
                                    updateFieldAt(idx, { booleanFalseText: e.target.value })
                                  }
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Live Preview Panel */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0B172A]">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <Eye className="h-5 w-5 text-[#C59B27]" />
                      <div>
                        <h3 className="text-sm font-extrabold text-[#0B1F3A] dark:text-white">
                          پیش نمایش زنده خروجی نهایی آگهی
                        </h3>
                        <p className="text-xs text-slate-500">
                          حذف خودکار فیلدهای غیرمرتبط با نوع معامله و جلوگیری از نشت اطلاعات محرمانه در لحظه بررسی می شود.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void runPreview(editor, previewPropertyId, previewSampleDeal, previewIncludePrice)
                        }
                        isLoading={previewLoading}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        بروزرسانی پیش نمایش
                      </Button>
                      <Button
                        size="sm"
                        variant="gold"
                        disabled={!previewResult?.renderedText}
                        onClick={() => void handleCopyPreview()}
                      >
                        {copiedPreview ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedPreview ? 'کپی شد' : 'کپی متن آگهی'}
                      </Button>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Select
                      label="ملک مبنای پیش نمایش"
                      value={previewPropertyId}
                      onChange={(e) => setPreviewPropertyId(e.target.value)}
                    >
                      <option value="">ملک نمونه پیش فرض</option>
                      {properties.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} - {p.title}
                        </option>
                      ))}
                    </Select>
                    <Select
                      label="حالت تست نوع معامله"
                      value={previewSampleDeal}
                      onChange={(e) => setPreviewSampleDeal(e.target.value)}
                    >
                      <option value="auto">مطابق قالب یا ملک</option>
                      <option value="sale">فروش</option>
                      <option value="presale">پیش فروش</option>
                      <option value="rent">رهن و اجاره</option>
                      <option value="mortgage">رهن کامل</option>
                    </Select>
                    <div className="flex items-end pb-2">
                      <Switch
                        checked={previewIncludePrice}
                        onChange={setPreviewIncludePrice}
                        label="نمایش قیمت در آگهی"
                      />
                    </div>
                  </div>

                  <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]">
                    {previewResult ? (
                      <>
                        <pre className="whitespace-pre-wrap font-sans text-xs leading-7 text-slate-800 dark:text-slate-100">
                          {previewResult.renderedText}
                        </pre>
                        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-3 text-[11px] text-slate-500 dark:border-slate-800">
                          <span>حالت معامله رندر شده: {dealTypeLabel(previewResult.dealMode as DealType)}</span>
                          <span>فیلدهای درج شده: {toPersianDigits(previewResult.usedFields.length)}</span>
                          {previewResult.skippedFields.length > 0 && (
                            <span>
                              فیلدهای رد شده (خالی یا نامتناسب): {previewResult.skippedFields.join('، ')}
                            </span>
                          )}
                        </div>
                      </>
                    ) : (
                      <p className="py-8 text-center text-xs text-slate-500">
                        در حال آماده سازی پیش نمایش...
                      </p>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#0B172A]">
                یک قالب را از ستون سمت راست برای ویرایش انتخاب کنید یا قالب جدید بسازید.
              </div>
            )}
          </div>
        </div>
      )}

      {!loading && !error && activeTab === 'history' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                گزارش ممیزی قالب ها و انتشار از چت بات
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                تمام تغییرات قالب آگهی، ساخت و ویرایش پیش نویس چت بات و انتشارهای تاییدشده ثبت می شوند.
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={() => void loadHistory()} isLoading={loadingHistory}>
              <RefreshCw className="h-3.5 w-3.5" />
              بروزرسانی
            </Button>
          </div>
          {loadingHistory ? (
            <div className="p-5">
              <TableSkeleton rows={5} />
            </div>
          ) : historyLogs.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">
              هنوز رویدادی برای تاریخچه قالب های آگهی ثبت نشده است.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#060F1D]">
                  <tr>
                    <th className="px-4 py-3">عملیات</th>
                    <th className="px-4 py-3">قالب</th>
                    <th className="px-4 py-3">منبع</th>
                    <th className="px-4 py-3">انجام دهنده</th>
                    <th className="px-4 py-3">شرح</th>
                    <th className="px-4 py-3">زمان</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {historyLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-3 font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                        {log.action}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{log.templateName || '-'}</p>
                        {log.templateKey && (
                          <p className="font-mono text-[10px] text-slate-400" dir="ltr">
                            {log.templateKey}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={log.source === 'chatbot' ? 'gold' : 'navy'}>
                          {log.source === 'chatbot' ? 'چت بات' : 'پنل مدیریت'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">{log.actorLabel || '-'}</td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{log.details}</td>
                      <td className="px-4 py-3 text-slate-500 tabular-nums">
                        {formatDateTimeFa(log.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="تایید حذف قالب آگهی"
        description={
          deleteTarget
            ? `آیا از حذف قالب «${deleteTarget.name}» اطمینان دارید؟ این عملیات قابل بازگشت نیست.`
            : undefined
        }
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" size="sm" disabled={deleting} onClick={() => setDeleteTarget(null)}>
            انصراف
          </Button>
          <Button
            size="sm"
            className="bg-rose-600 text-white hover:bg-rose-700"
            isLoading={deleting}
            onClick={() => void handleConfirmDelete()}
          >
            تایید و حذف
          </Button>
        </div>
      </Dialog>
    </AdminLayout>
  );
}
