import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  Eye,
  Filter,
  History,
  MapPin,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
  Image as ImageIcon,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminMediaPreviewGrid } from '../../components/admin/AdminMediaPreviewGrid';
import { AdminSection } from '../../components/admin/AdminSection';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Dialog, Switch } from '../../components/ui/Dialog';
import { Input, Select, Textarea } from '../../components/ui/FormControls';
import { SafeImage } from '../../components/ui/SafeImage';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useToast } from '../../contexts/ToastContext';
import { categoryLabel, dealTypeLabel, formatDateTimeFa, toPersianDigits } from '../../lib/formatters';
import { cn } from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  AdPolishResult,
  AdTemplate,
  AdTemplateAuditLogItem,
  AdTemplateDealScope,
  AdTemplateDealType,
  AdTemplateFieldCatalogItem,
  AdTemplateFieldConfig,
  AdTemplateLocationDisplayMode,
  AdTemplateMediaOrder,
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
  { value: 'partnership', label: 'مشارکت در ساخت' },
  { value: 'all', label: 'همه انواع معامله' },
];

const PROPERTY_DEAL_FILTER_OPTIONS: Array<{ value: DealType | 'all'; label: string }> = [
  { value: 'all', label: 'همه معاملات' },
  { value: 'sale', label: 'فروش' },
  { value: 'presale', label: 'پیش فروش' },
  { value: 'rent', label: 'رهن و اجاره' },
  { value: 'mortgage', label: 'رهن کامل' },
  { value: 'partnership', label: 'مشارکت در ساخت' },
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

export function isDealCompatible(
  propertyDeal: DealType | string,
  templateDeal: AdTemplateDealType | string
): boolean {
  const pd = (propertyDeal || '').trim().toLowerCase();
  const td = (templateDeal || '').trim().toLowerCase();
  if (!td || td === 'all') return true;
  if (pd === td) return true;
  if ((pd === 'sale' || pd === 'presale') && td === 'sale_presale') return true;
  if (pd === 'presale' && td === 'sale') return true;
  if ((pd === 'rent' || pd === 'mortgage') && td === 'rent_mortgage') return true;
  return false;
}

export function isTemplateCompatibleWithProperty(
  tmpl: AdTemplate,
  prop: Property | null
): boolean {
  if (!prop) return true;
  const catMatch = !tmpl.categorySlug || tmpl.categorySlug === prop.category;
  const dealMatch = isDealCompatible(prop.dealType, tmpl.dealType);
  return catMatch && dealMatch;
}

function defaultTemplateDealForProperty(deal: DealType): AdTemplateDealType {
  if (deal === 'sale' || deal === 'presale') return 'sale_presale';
  if (deal === 'rent') return 'rent_mortgage';
  if (deal === 'mortgage') return 'rent_mortgage';
  if (deal === 'partnership') return 'partnership';
  return 'all';
}

function scoreTemplateForProperty(tmpl: AdTemplate, prop: Property): number {
  let score = tmpl.isActive ? 1000 : -1000;
  if (tmpl.categorySlug === prop.category) score += 250;
  else if (!tmpl.categorySlug) score += 40;

  if (tmpl.dealType === prop.dealType) score += 160;
  else if (isDealCompatible(prop.dealType, tmpl.dealType)) score += 110;

  const isKolangi =
    prop.category === 'land' &&
    `${prop.title} ${prop.description} ${prop.features.join(' ')}`.includes('کلنگی');
  if (isKolangi && tmpl.key === 'sale_kolangi') score += 120;

  if (tmpl.isDefault) score += 45;
  score -= Math.min(90, Math.round((tmpl.sortOrder || 100) / 10));
  return score;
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
  includeMedia: boolean;
  maxImages: number;
  includeVideo: boolean;
  mediaOrder: AdTemplateMediaOrder;
  locationDisplayMode: AdTemplateLocationDisplayMode;
  includeMapLink: boolean;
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
    includeMedia: tmpl.includeMedia ?? true,
    maxImages: tmpl.maxImages ?? 5,
    includeVideo: tmpl.includeVideo ?? false,
    mediaOrder: tmpl.mediaOrder ?? 'primary_first',
    locationDisplayMode: tmpl.locationDisplayMode ?? 'city_neighbourhood',
    includeMapLink: tmpl.includeMapLink ?? false,
    sortOrder: tmpl.sortOrder,
    fieldsConfig: tmpl.fieldsConfig.map((f) => ({ ...f })),
  };
}

function emptyEditor(overrides?: {
  categorySlug?: PropertyCategorySlug | string;
  dealType?: AdTemplateDealType;
  name?: string;
}): EditorState {
  const deal = overrides?.dealType ?? 'sale_presale';
  const isRentOrMortgage = deal === 'rent' || deal === 'rent_mortgage' || deal === 'mortgage';
  return {
    mode: 'create',
    key: '',
    name: overrides?.name ?? '',
    description: '',
    categorySlug: overrides?.categorySlug ?? 'apartment',
    dealType: deal,
    isActive: true,
    isDefault: false,
    isSystemCore: false,
    headerText: 'معرفی فایل جدید | املاک کاشانه',
    footerText: '',
    dividerText: '------------------------',
    includeContactInfo: true,
    includeSocialLinks: true,
    includeSiteUrl: true,
    includeMedia: true,
    maxImages: 5,
    includeVideo: false,
    mediaOrder: 'primary_first',
    locationDisplayMode: 'city_neighbourhood',
    includeMapLink: false,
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
      ...(isRentOrMortgage
        ? [
            {
              id: 'deposit',
              fieldKey: 'deposit',
              label: 'رهن',
              enabled: true,
              showLabel: true,
              prefixText: '',
              suffixText: 'تومان',
              staticValue: '',
              dealScope: 'rent_only' as AdTemplateDealScope,
              booleanTrueText: 'دارد',
              booleanFalseText: 'ندارد',
              sourceType: 'auto',
            },
            {
              id: 'monthly_rent',
              fieldKey: 'monthly_rent',
              label: 'اجاره',
              enabled: true,
              showLabel: true,
              prefixText: '',
              suffixText: 'تومان',
              staticValue: '',
              dealScope: 'rent_only' as AdTemplateDealScope,
              booleanTrueText: 'دارد',
              booleanFalseText: 'ندارد',
              sourceType: 'auto',
            },
            {
              id: 'full_mortgage',
              fieldKey: 'full_mortgage',
              label: 'رهن کامل',
              enabled: true,
              showLabel: true,
              prefixText: '',
              suffixText: 'تومان',
              staticValue: '',
              dealScope: 'mortgage_only' as AdTemplateDealScope,
              booleanTrueText: 'دارد',
              booleanFalseText: 'ندارد',
              sourceType: 'auto',
            },
          ]
        : [
            {
              id: 'price',
              fieldKey: 'price',
              label: 'قیمت کل',
              enabled: true,
              showLabel: true,
              prefixText: '',
              suffixText: 'تومان',
              staticValue: '',
              dealScope: 'sale_only' as AdTemplateDealScope,
              booleanTrueText: 'دارد',
              booleanFalseText: 'ندارد',
              sourceType: 'auto',
            },
          ]),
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
  const [showAllTemplates, setShowAllTemplates] = useState(false);

  const [editor, setEditor] = useState<EditorState | null>(null);
  const [saving, setSaving] = useState(false);
  const [settingDefaultId, setSettingDefaultId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdTemplate | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [fieldToAdd, setFieldToAdd] = useState<string>('bedrooms');

  // Preview state + Searchable Property Picker state
  const [previewPropertyId, setPreviewPropertyId] = useState<string>('');
  const [propertySearch, setPropertySearch] = useState<string>('');
  const [propertyFilterCategory, setPropertyFilterCategory] = useState<string>('all');
  const [propertyFilterDeal, setPropertyFilterDeal] = useState<string>('all');
  const [previewSampleDeal, setPreviewSampleDeal] = useState<string>('auto');
  const [previewIncludePrice, setPreviewIncludePrice] = useState(true);
  const [previewMediaIds, setPreviewMediaIds] = useState<string[] | null>(null);
  const [previewResult, setPreviewResult] = useState<AdTemplatePreviewResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [copiedPreview, setCopiedPreview] = useState(false);
  const [polishing, setPolishing] = useState(false);
  const [polishResult, setPolishResult] = useState<AdPolishResult | null>(null);
  const [editedPolishedText, setEditedPolishedText] = useState('');
  const [copiedPolished, setCopiedPolished] = useState(false);
  const [divarPolishing, setDivarPolishing] = useState(false);
  const [divarResult, setDivarResult] = useState<AdPolishResult | null>(null);
  const [editedDivarText, setEditedDivarText] = useState('');
  const [copiedDivar, setCopiedDivar] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const previewRequestSeq = useRef(0);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tmplRes, propsRes] = await Promise.all([
        kashanehApi.listAdTemplates(),
        kashanehApi.listProperties({ pageSize: 200, includeAllStatuses: true }),
      ]);
      setTemplates(tmplRes.results);
      setFieldCatalog(tmplRes.fieldCatalog);
      setProperties(propsRes.results);

      if (propsRes.results.length > 0) {
        const firstProp = propsRes.results[0];
        setPreviewPropertyId((prev) => prev || firstProp.id);

        if (tmplRes.results.length > 0) {
          setEditor((prev) => {
            if (prev?.mode === 'create') return prev;
            if (prev?.id) {
              const existing = tmplRes.results.find((t) => t.id === prev.id);
              if (existing) return templateToEditor(existing);
            }
            const compat = tmplRes.results
              .filter((t) => isTemplateCompatibleWithProperty(t, firstProp))
              .sort((a, b) => scoreTemplateForProperty(b, firstProp) - scoreTemplateForProperty(a, firstProp));
            return templateToEditor(compat[0] || tmplRes.results[0]);
          });
        }
      } else if (tmplRes.results.length > 0) {
        setEditor((prev) => {
          if (prev?.mode === 'create') return prev;
          const match = prev?.id ? tmplRes.results.find((t) => t.id === prev.id) : tmplRes.results[0];
          return templateToEditor(match || tmplRes.results[0]);
        });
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

  const selectedPreviewProperty = useMemo(
    () => properties.find((p) => p.id === previewPropertyId) ?? null,
    [properties, previewPropertyId]
  );

  const filteredPreviewProperties = useMemo(() => {
    const q = propertySearch.trim().toLowerCase();
    return properties.filter((p) => {
      if (propertyFilterCategory !== 'all' && p.category !== propertyFilterCategory) {
        return false;
      }
      if (propertyFilterDeal !== 'all' && p.dealType !== propertyFilterDeal) {
        return false;
      }
      if (q) {
        const hay = `${p.code} ${p.title} ${p.district} ${p.city}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [properties, propertySearch, propertyFilterCategory, propertyFilterDeal]);

  const compatibleTemplatesForProperty = useMemo(() => {
    if (!selectedPreviewProperty) return templates;
    return templates
      .filter((t) => isTemplateCompatibleWithProperty(t, selectedPreviewProperty))
      .sort(
        (a, b) =>
          scoreTemplateForProperty(b, selectedPreviewProperty) -
          scoreTemplateForProperty(a, selectedPreviewProperty)
      );
  }, [templates, selectedPreviewProperty]);

  const filteredTemplates = useMemo(() => {
    const useSmartScope = Boolean(selectedPreviewProperty) && !showAllTemplates;
    const base = useSmartScope ? compatibleTemplatesForProperty : templates;
    return base.filter((t) => {
      if (filterActiveOnly && !t.isActive) return false;
      if (filterCategory !== 'all' && t.categorySlug !== filterCategory) return false;
      if (filterDeal !== 'all' && t.dealType !== filterDeal) return false;
      return true;
    });
  }, [
    templates,
    compatibleTemplatesForProperty,
    selectedPreviewProperty,
    showAllTemplates,
    filterActiveOnly,
    filterCategory,
    filterDeal,
  ]);

  const noCompatibleMatch =
    Boolean(selectedPreviewProperty) &&
    compatibleTemplatesForProperty.filter((t) => (filterActiveOnly ? t.isActive : true)).length === 0;

  const isEditorIncompatibleWithProperty = useMemo(() => {
    if (!editor || !selectedPreviewProperty) return false;
    const catMatch = !editor.categorySlug || editor.categorySlug === selectedPreviewProperty.category;
    const dealMatch = isDealCompatible(selectedPreviewProperty.dealType, editor.dealType);
    return !(catMatch && dealMatch);
  }, [editor, selectedPreviewProperty]);

  const handleSelectPreviewProperty = (prop: Property | null) => {
    const nextPropId = prop ? prop.id : '';
    setPreviewPropertyId(nextPropId);
    setPreviewSampleDeal('auto');
    setPreviewMediaIds(null);
    setPolishResult(null);
    setEditedPolishedText('');
    if (!prop) return;

    const matching = templates
      .filter((t) => isTemplateCompatibleWithProperty(t, prop))
      .sort((a, b) => scoreTemplateForProperty(b, prop) - scoreTemplateForProperty(a, prop));

    if (matching.length > 0 && editor?.mode !== 'create') {
      const best = matching.find((t) => t.isActive) || matching[0];
      setEditor(templateToEditor(best));
      showToast(
        'انتخاب هوشمند قالب و ملک مبنا',
        `ملک ${prop.code} انتخاب شد و قالب متناسب «${best.name}» بارگذاری گردید.`,
        'info'
      );
    } else if (matching.length === 0) {
      showToast(
        'قالب منطبق یافت نشد',
        `برای ${categoryLabel(prop.category)} با معامله ${dealTypeLabel(prop.dealType)} قالب اختصاصی ثبت نشده است.`,
        'info'
      );
    }
  };

  const runPreview = useCallback(
    async (
      currentEditor: EditorState | null,
      propId: string,
      sampleDeal: string,
      includePrice: boolean,
      mediaIdsOverride: string[] | null
    ) => {
      if (!currentEditor) return;
      const reqId = ++previewRequestSeq.current;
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
          includeMedia: currentEditor.includeMedia,
          maxImages: currentEditor.maxImages,
          includeVideo: currentEditor.includeVideo,
          mediaOrder: currentEditor.mediaOrder,
          locationDisplayMode: currentEditor.locationDisplayMode,
          includeMapLink: currentEditor.includeMapLink,
          fieldsConfig: currentEditor.fieldsConfig,
        };

        const pickedProp = propId ? properties.find((p) => p.id === propId) : undefined;
        let effectiveSampleDeal: string | undefined;
        if (sampleDeal && sampleDeal !== 'auto') {
          effectiveSampleDeal = sampleDeal;
        } else if (pickedProp) {
          effectiveSampleDeal = pickedProp.dealType;
        } else {
          effectiveSampleDeal =
            currentEditor.dealType === 'mortgage'
              ? 'mortgage'
              : currentEditor.dealType === 'rent' || currentEditor.dealType === 'rent_mortgage'
              ? 'rent'
              : undefined;
        }

        const result = await kashanehApi.previewAdTemplate({
          propertyId: propId || undefined,
          templateOverride: overridePayload,
          includePrice,
          sampleDealType: effectiveSampleDeal,
          ...(mediaIdsOverride !== null ? { mediaIds: mediaIdsOverride } : {}),
        });
        if (reqId === previewRequestSeq.current) {
          setPreviewResult(result);
        }
      } catch (err) {
        if (reqId === previewRequestSeq.current) {
          showToast(
            'خطا در پیش نمایش',
            err instanceof Error ? err.message : 'امکان تولید پیش نمایش وجود ندارد.',
            'error'
          );
        }
      } finally {
        if (reqId === previewRequestSeq.current) {
          setPreviewLoading(false);
        }
      }
    },
    [properties, showToast]
  );

  useEffect(() => {
    if (!editor) return;
    const timer = window.setTimeout(() => {
      void runPreview(editor, previewPropertyId, previewSampleDeal, previewIncludePrice, previewMediaIds);
    }, 110);
    return () => window.clearTimeout(timer);
  }, [editor, previewPropertyId, previewSampleDeal, previewIncludePrice, previewMediaIds, runPreview]);

  const handleTogglePreviewMedia = (mediaId: string) => {
    const activeIds =
      previewMediaIds !== null
        ? previewMediaIds
        : (previewResult?.mediaItems ?? []).map((m) => m.id);
    if (activeIds.includes(mediaId)) {
      setPreviewMediaIds(activeIds.filter((id) => id !== mediaId));
    } else {
      setPreviewMediaIds([...activeIds, mediaId]);
    }
  };

  const handleMovePreviewMedia = (mediaId: string, dir: -1 | 1) => {
    const activeIds = [
      ...(previewMediaIds !== null
        ? previewMediaIds
        : (previewResult?.mediaItems ?? []).map((m) => m.id)),
    ];
    const idx = activeIds.indexOf(mediaId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= activeIds.length) return;
    const [removed] = activeIds.splice(idx, 1);
    activeIds.splice(target, 0, removed);
    setPreviewMediaIds(activeIds);
  };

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
        includeMedia: editor.includeMedia,
        maxImages: Math.max(0, Math.min(10, Number(editor.maxImages) || 0)),
        includeVideo: editor.includeVideo,
        mediaOrder: editor.mediaOrder,
        locationDisplayMode: editor.locationDisplayMode,
        includeMapLink: editor.includeMapLink,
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

  const handlePolishWithChatbot = async () => {
    if (!previewResult?.renderedText) return;
    setPolishing(true);
    try {
      const res = await kashanehApi.polishAdWithChatbot({
        renderedText: previewResult.renderedText,
        propertyId: selectedPreviewProperty?.id || previewPropertyId || undefined,
        propertyCode: previewResult.propertyCode || selectedPreviewProperty?.code || undefined,
      });
      setPolishResult(res);
      setEditedPolishedText(res.polishedText);
      showToast(
        'متن آگهی بهینه سازی شد',
        res.usedAiModel
          ? 'نسخه بهینه شده با چت بات هوشمند با حفظ کامل اعداد آماده شد.'
          : 'نسخه ساختارمند بدون تغییر اعداد آماده شد.',
        'success'
      );
    } catch (err) {
      showToast(
        'خطا در بهینه سازی آگهی',
        err instanceof Error ? err.message : 'ارتباط با سرویس چت بات هوشمند برقرار نشد.',
        'error'
      );
    } finally {
      setPolishing(false);
    }
  };

  const handleCopyPolished = async () => {
    if (!editedPolishedText.trim()) return;
    try {
      await navigator.clipboard.writeText(editedPolishedText.trim());
      setCopiedPolished(true);
      showToast('کپی شد', 'متن بهینه شده آگهی در کلیپ بورد ذخیره شد.', 'success');
      window.setTimeout(() => setCopiedPolished(false), 2000);
    } catch {
      showToast('کپی ناموفق', 'دسترسی به کلیپ بورد در مرورگر مسدود است.', 'error');
    }
  };

  const handleGenerateForDivar = async () => {
    if (!previewResult?.renderedText) return;
    setDivarPolishing(true);
    try {
      const res = await kashanehApi.polishAdWithChatbot({
        renderedText: previewResult.renderedText,
        propertyId: selectedPreviewProperty?.id || previewPropertyId || undefined,
        propertyCode: previewResult.propertyCode || selectedPreviewProperty?.code || undefined,
        targetPlatform: 'divar',
      });
      setDivarResult(res);
      setEditedDivarText(res.polishedText);
      showToast(
        'متن مخصوص دیوار آماده شد',
        res.usedAiModel
          ? 'خروجی اختصاصی مطابق استانداردهای انتشار در دیوار تولید شد.'
          : 'نسخه ساختارمند مخصوص دیوار آماده گردید.',
        'success'
      );
    } catch (err) {
      showToast(
        'خطا در تولید متن مخصوص دیوار',
        err instanceof Error ? err.message : 'ارتباط با سرویس چت بات برقرار نشد.',
        'error'
      );
    } finally {
      setDivarPolishing(false);
    }
  };

  const handleCopyDivar = async () => {
    if (!editedDivarText.trim()) return;
    try {
      await navigator.clipboard.writeText(editedDivarText.trim());
      setCopiedDivar(true);
      showToast('کپی شد', 'متن آگهی مخصوص دیوار در کلیپ بورد ذخیره شد.', 'success');
      window.setTimeout(() => setCopiedDivar(false), 2000);
    } catch {
      showToast('کپی ناموفق', 'دسترسی به کلیپ بورد در مرورگر مسدود است.', 'error');
    }
  };

  const handleDownloadMediaZip = async () => {
    const targetId = selectedPreviewProperty?.id || previewPropertyId;
    if (!targetId) {
      showToast('ملک مبنا انتخاب نشده است', 'ابتدا یک ملک مبنا را برای دانلود رسانه ها انتخاب کنید.', 'error');
      return;
    }
    if (previewMediaIds !== null && previewMediaIds.length === 0) {
      showToast('رسانه ای انتخاب نشده است', 'حداقل یک تصویر یا ویدئو را برای دانلود انتخاب کنید.', 'error');
      return;
    }
    setDownloadingZip(true);
    try {
      const res = await kashanehApi.downloadPropertyMediaZip(
        targetId,
        selectedPreviewProperty?.code || previewResult?.propertyCode || targetId,
        previewMediaIds ?? undefined,
      );
      const countText = res.fileCount ? ` (${toPersianDigits(res.fileCount)} فایل)` : '';
      showToast(
        'فایل ZIP آماده دانلود شد',
        `رسانه های ملک ${selectedPreviewProperty?.code || previewResult?.propertyCode || ''}${countText} با موفقیت دریافت شد.`,
        'success'
      );
    } catch (err) {
      showToast(
        'خطا در دانلود فایل ZIP',
        err instanceof Error ? err.message : 'دریافت آرشیو رسانه ها ناموفق بود.',
        'error'
      );
    } finally {
      setDownloadingZip(false);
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
              setEditor(
                selectedPreviewProperty
                  ? emptyEditor({
                      categorySlug: selectedPreviewProperty.category,
                      dealType: defaultTemplateDealForProperty(selectedPreviewProperty.dealType),
                      name: `${dealTypeLabel(selectedPreviewProperty.dealType)} ${categoryLabel(selectedPreviewProperty.category)}`,
                    })
                  : emptyEditor()
              );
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
        description="مدیریت متمرکز قالب های آگهی ملک با پیش نمایش زنده و انتخاب هوشمند قالب برای تلگرام، روبیکا و چت بات هوشمند کاشانه."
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
          قالب ها، سازنده فیلد و پیش نمایش زنده ({toPersianDigits(templates.length)})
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
        <div className="space-y-6">
          {/* Searchable Base Property Picker + Live Preview Panel (always visible at top for instant feedback) */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Searchable Base Property Selector */}
            <AdminSection
              title="جستجو و انتخاب ملک مبنای پیش نمایش"
              description="با انتخاب هر ملک، نوع ملک و نوع معامله به صورت خودکار تشخیص داده می شود و بهترین قالب منطبق پیشنهاد و انتخاب می گردد."
              icon={<Search className="h-4 w-4" />}
              variant="slate"
              persistKey="ad_tpl_base_property"
              className="xl:col-span-6"
              headerActions={
                previewPropertyId ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleSelectPreviewProperty(null)}
                  >
                    <X className="h-3.5 w-3.5" />
                    حالت نمونه پیش فرض
                  </Button>
                ) : undefined
              }
            >

              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <Input
                  label="جستجو بر اساس کد یا عنوان ملک"
                  placeholder="مثال: APT-1001 یا ولیعصر"
                  value={propertySearch}
                  onChange={(e) => setPropertySearch(e.target.value)}
                />
                <Select
                  label="فیلتر نوع ملک"
                  value={propertyFilterCategory}
                  onChange={(e) => setPropertyFilterCategory(e.target.value)}
                >
                  <option value="all">همه نوع املاک</option>
                  {CATEGORY_OPTIONS.filter((c) => c.value).map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </Select>
                <Select
                  label="فیلتر نوع معامله"
                  value={propertyFilterDeal}
                  onChange={(e) => setPropertyFilterDeal(e.target.value)}
                >
                  {PROPERTY_DEAL_FILTER_OPTIONS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </Select>
              </div>

              {/* Active Base Property Banner */}
              {selectedPreviewProperty ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C59B27]/50 bg-amber-50/70 px-3.5 py-2.5 dark:border-[#C59B27]/40 dark:bg-[#13294B]/70">
                  <div className="text-xs">
                    <span className="font-bold text-[#0B1F3A] dark:text-[#E2C265]">
                      ملک مبنای فعال: {selectedPreviewProperty.code} — {selectedPreviewProperty.title}
                    </span>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <Badge variant="navy">{categoryLabel(selectedPreviewProperty.category)}</Badge>
                      <Badge variant="gold">{dealTypeLabel(selectedPreviewProperty.dealType)}</Badge>
                      <Badge variant="neutral">{selectedPreviewProperty.district || selectedPreviewProperty.city}</Badge>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    {toPersianDigits(compatibleTemplatesForProperty.length)} قالب منطبق
                  </span>
                </div>
              ) : (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-300">
                  در حال نمایش پیش نمایش با ملک نمونه پیش فرض سیستم (برای فیلتر هوشمند، یک ملک از لیست زیر انتخاب کنید).
                </div>
              )}

              {/* Scrollable Search Results */}
              <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto pl-1">
                {filteredPreviewProperties.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">
                    هیچ ملکی با جستجو و فیلتر انتخاب شده یافت نشد.
                  </p>
                ) : (
                  filteredPreviewProperties.map((prop) => {
                    const isPicked = prop.id === previewPropertyId;
                    return (
                      <button
                        key={prop.id}
                        type="button"
                        onClick={() => handleSelectPreviewProperty(prop)}
                        className={cn(
                          'flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2 text-right transition',
                          isPicked
                            ? 'border-[#C59B27] bg-amber-50/90 dark:border-[#D4AF37] dark:bg-[#13294B]'
                            : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 dark:border-slate-800 dark:bg-[#060F1D]'
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-[#0B1F3A] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white dark:bg-[#C59B27] dark:text-[#060F1D]">
                              {prop.code}
                            </span>
                            <span className="truncate text-xs font-bold text-[#0B1F3A] dark:text-white">
                              {prop.title}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {categoryLabel(prop.category)} | {dealTypeLabel(prop.dealType)} | {prop.city}
                            {prop.district ? ` - ${prop.district}` : ''}
                          </p>
                        </div>
                        <span
                          className={cn(
                            'shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold',
                            isPicked
                              ? 'bg-[#C59B27] text-[#060F1D]'
                              : 'bg-white text-slate-600 dark:bg-[#0B172A] dark:text-slate-300'
                          )}
                        >
                          {isPicked ? 'انتخاب شده' : 'انتخاب'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </AdminSection>

            {/* Live Real-Time Preview Output */}
            <AdminSection
              title="پیش نمایش زنده خروجی نهایی آگهی"
              description="بروزرسانی آنی با تغییر قالب، فیلدها یا ملک مبنا و محافظت خودکار از اطلاعات محرمانه"
              icon={<Eye className="h-4 w-4" />}
              variant="gold"
              persistKey="ad_tpl_live_preview"
              className="xl:col-span-6"
              headerActions={
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void runPreview(
                        editor,
                        previewPropertyId,
                        previewSampleDeal,
                        previewIncludePrice,
                        previewMediaIds
                      )
                    }
                    isLoading={previewLoading}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    بروزرسانی
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!previewResult?.renderedText || polishing}
                    isLoading={polishing}
                    onClick={() => void handlePolishWithChatbot()}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#C59B27]" />
                    بهینه سازی با چت بات هوشمند
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!previewResult?.renderedText || divarPolishing}
                    isLoading={divarPolishing}
                    onClick={() => void handleGenerateForDivar()}
                    className="border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800/60 dark:text-rose-300 dark:hover:bg-rose-950/30"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                    مخصوص دیوار
                  </Button>
                </div>
              }
            >

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select
                  label="حالت تست نوع معامله"
                  value={previewSampleDeal}
                  onChange={(e) => setPreviewSampleDeal(e.target.value)}
                >
                  <option value="auto">خودکار (بر اساس ملک مبنای انتخابی)</option>
                  <option value="sale">فروش</option>
                  <option value="presale">پیش فروش</option>
                  <option value="rent">رهن و اجاره</option>
                  <option value="mortgage">رهن کامل</option>
                  <option value="partnership">مشارکت در ساخت</option>
                </Select>
                <div className="flex items-end pb-2">
                  <Switch
                    checked={previewIncludePrice}
                    onChange={setPreviewIncludePrice}
                    label="نمایش قیمت در آگهی"
                  />
                </div>
              </div>

              {isEditorIncompatibleWithProperty && selectedPreviewProperty && editor && (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    توجه: قالب در حال ویرایش («{editor.name || 'بدون نام'}» - {categoryBadgeText(editor.categorySlug)} /{' '}
                    {dealTypeBadgeText(editor.dealType)}) با نوع ملک یا معامله ملک مبنا ({selectedPreviewProperty.code}) هم خوانی کامل ندارد.
                  </span>
                </div>
              )}

              <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                  <span className="text-xs font-extrabold text-[#0B1F3A] dark:text-[#E2C265]">
                    متن نهایی آگهی
                  </span>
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
                {previewResult ? (
                  <>
                    <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-7 text-slate-800 dark:text-slate-100">
                      {previewResult.renderedText}
                    </pre>
                    <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800">
                      <span>
                        ملک مبنا: {previewResult.propertyCode || 'نمونه'} ({previewResult.propertyTitle || '-'})
                      </span>
                      <span>معامله رندر شده: {dealTypeLabel(previewResult.dealMode as DealType)}</span>
                      <span>فیلدهای درج شده: {toPersianDigits(previewResult.usedFields.length)}</span>
                      <span>
                        رسانه پیوست: {toPersianDigits(previewResult.mediaItems?.length ?? 0)} مورد
                      </span>
                      {previewResult.skippedFields.length > 0 && (
                        <span>
                          فیلدهای حذف شده (خالی یا نامتناسب): {previewResult.skippedFields.join('، ')}
                        </span>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="py-10 text-center text-xs text-slate-500">
                    در حال آماده سازی پیش نمایش زنده...
                  </p>
                )}
              </div>

              {polishResult && (
                <div className="mt-3 rounded-2xl border border-[#C59B27]/60 bg-amber-50/70 p-4 dark:border-[#C59B27]/40 dark:bg-[#102340]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Sparkles className="h-4 w-4 text-[#C59B27]" />
                      <span className="text-xs font-extrabold text-[#0B1F3A] dark:text-[#E2C265]">
                        خروجی بهینه سازی شده با چت بات هوشمند
                      </span>
                      <Badge variant={polishResult.usedAiModel ? 'success' : 'gold'}>
                        {polishResult.usedAiModel ? 'مدل هوش مصنوعی' : 'مرتب سازی ساختارمند'}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="gold" onClick={() => void handleCopyPolished()}>
                        {copiedPolished ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedPolished ? 'کپی شد' : 'کپی متن بهینه شده'}
                      </Button>
                      <button
                        type="button"
                        onClick={() => setPolishResult(null)}
                        aria-label="بستن متن بهینه شده"
                        className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-slate-200 dark:hover:bg-[#173054]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  {polishResult.notice && (
                    <p className="mt-2 rounded-xl border border-amber-200 bg-white/80 px-3 py-1.5 text-[11px] text-amber-800 dark:border-amber-800/40 dark:bg-[#0B172A] dark:text-amber-300">
                      {polishResult.notice}
                    </p>
                  )}
                  <Textarea
                    rows={8}
                    value={editedPolishedText}
                    onChange={(e) => setEditedPolishedText(e.target.value)}
                    className="mt-3 bg-white text-xs leading-7 dark:bg-[#060F1D]"
                  />
                </div>
              )}

              {divarResult && (
                <div className="mt-3 rounded-2xl border border-rose-300/80 bg-rose-50/70 p-4 dark:border-rose-800/50 dark:bg-[#19101c]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Sparkles className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                      <span className="text-xs font-extrabold text-rose-900 dark:text-rose-200">
                        خروجی اختصاصی مخصوص انتشار در دیوار
                      </span>
                      <Badge variant={divarResult.usedAiModel ? 'success' : 'gold'}>
                        {divarResult.usedAiModel ? 'پرامپت دیوار (هوش مصنوعی)' : 'قالب ساختارمند دیوار'}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="gold" onClick={() => void handleCopyDivar()}>
                        {copiedDivar ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedDivar ? 'کپی شد' : 'کپی متن دیوار'}
                      </Button>
                      <button
                        type="button"
                        onClick={() => setDivarResult(null)}
                        aria-label="بستن خروجی دیوار"
                        className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-rose-200/60 dark:hover:bg-rose-950/60"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  {divarResult.notice && (
                    <p className="mt-2 rounded-xl border border-rose-200 bg-white/80 px-3 py-1.5 text-[11px] text-rose-800 dark:border-rose-900/50 dark:bg-[#0B172A] dark:text-rose-300">
                      {divarResult.notice}
                    </p>
                  )}
                  <Textarea
                    rows={8}
                    value={editedDivarText}
                    onChange={(e) => setEditedDivarText(e.target.value)}
                    className="mt-3 bg-white text-xs leading-7 dark:bg-[#060F1D]"
                  />
                </div>
              )}

              {/* Property Archive Media Attachment Preview */}
              {previewResult && (previewResult.availableMedia?.length ?? 0) > 0 && (
                <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#060F1D]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#0B1F3A] dark:text-[#E2C265]">
                      <ImageIcon className="h-4 w-4 text-[#C59B27]" />
                      <span>
                        رسانه های پیوست از آرشیو ملک ({toPersianDigits(previewResult.mediaItems?.length ?? 0)} از{' '}
                        {toPersianDigits(previewResult.availableMedia?.length ?? 0)})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {(selectedPreviewProperty?.id || previewPropertyId) && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          isLoading={downloadingZip}
                          disabled={downloadingZip}
                          onClick={() => void handleDownloadMediaZip()}
                        >
                          <Download className="h-3.5 w-3.5 text-[#C59B27]" />
                          {previewMediaIds !== null ? 'دانلود رسانه های انتخاب شده (ZIP)' : 'دانلود همه رسانه ها (ZIP)'}
                        </Button>
                      )}
                      {previewMediaIds !== null && (
                        <button
                          type="button"
                          onClick={() => setPreviewMediaIds(null)}
                          className="cursor-pointer text-[11px] font-semibold text-[#C59B27] hover:underline"
                        >
                          بازگشت به انتخاب خودکار قالب
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="mt-2.5">
                    <AdminMediaPreviewGrid
                      items={previewResult.availableMedia ?? []}
                      selectedIds={
                        previewMediaIds !== null
                          ? previewMediaIds
                          : (previewResult.mediaItems ?? []).map((m) => m.id)
                      }
                      onToggle={handleTogglePreviewMedia}
                      onMove={handleMovePreviewMedia}
                      maxHeightClass="max-h-[280px] sm:max-h-[320px]"
                    />
                  </div>
                </div>
              )}
            </AdminSection>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Left column: Smart-filtered Templates list */}
            <div className="space-y-4 xl:col-span-4">
              <AdminSection
                title="فهرست قالب های آگهی"
                icon={<Sparkles className="h-4 w-4" />}
                badge={
                  selectedPreviewProperty ? (
                    <Badge variant={showAllTemplates ? 'neutral' : 'gold'}>
                      {showAllTemplates ? 'نمایش دستی همه' : 'فیلتر هوشمند فعال'}
                    </Badge>
                  ) : undefined
                }
                variant="default"
                persistKey="ad_tpl_list"
              >

                {selectedPreviewProperty && (
                  <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0B1F3A] dark:text-[#D4AF37]">
                      <Filter className="h-3.5 w-3.5" />
                      <span>
                        تطبیق خودکار با: {categoryLabel(selectedPreviewProperty.category)} -{' '}
                        {dealTypeLabel(selectedPreviewProperty.dealType)}
                      </span>
                    </div>
                    <Switch
                      checked={showAllTemplates}
                      onChange={setShowAllTemplates}
                      label="نمایش همه قالب ها (غیرمرتبط هم نمایش داده شوند)"
                    />
                  </div>
                )}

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

                {noCompatibleMatch && !showAllTemplates && selectedPreviewProperty && (
                  <div className="mt-3 space-y-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-200">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      <p>
                        هیچ قالبی متناسب با «{categoryLabel(selectedPreviewProperty.category)}» و معامله «
                        {dealTypeLabel(selectedPreviewProperty.dealType)}» یافت نشد.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => setShowAllTemplates(true)}>
                        نمایش همه قالب ها
                      </Button>
                      <Button
                        size="sm"
                        variant="gold"
                        onClick={() =>
                          setEditor(
                            emptyEditor({
                              categorySlug: selectedPreviewProperty.category,
                              dealType: defaultTemplateDealForProperty(selectedPreviewProperty.dealType),
                              name: `${dealTypeLabel(selectedPreviewProperty.dealType)} ${categoryLabel(selectedPreviewProperty.category)}`,
                            })
                          )
                        }
                      >
                        ساخت قالب متناسب
                      </Button>
                    </div>
                  </div>
                )}

                <div className="mt-4 max-h-[640px] space-y-2.5 overflow-y-auto pl-1">
                  {filteredTemplates.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-500">
                      قالبی با فیلتر فعلی یافت نشد.
                    </p>
                  ) : (
                    filteredTemplates.map((tmpl) => {
                      const isSelected = editor?.mode === 'edit' && editor.id === tmpl.id;
                      const isMatch = isTemplateCompatibleWithProperty(tmpl, selectedPreviewProperty);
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
                            {selectedPreviewProperty && !isMatch && (
                              <Badge variant="danger">نامرتبط با ملک مبنا</Badge>
                            )}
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
              </AdminSection>
            </div>

            {/* Right column: Template Editor + Field Builder */}
            <div className="space-y-6 xl:col-span-8">
              {editor ? (
                <AdminSection
                  title={
                    editor.mode === 'create'
                      ? 'ایجاد قالب آگهی جدید'
                      : `ویرایش قالب: ${editor.name}`
                  }
                  description="تغییرات این قالب به صورت متمرکز در انتشار ربات تلگرام، ربات روبیکا و پیش نویس آگهی چت بات اعمال می شود."
                  icon={<Save className="h-4 w-4" />}
                  variant="jade"
                  persistKey="ad_tpl_editor"
                  headerActions={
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
                  }
                >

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
                      hint={
                        editor.isSystemCore
                          ? 'شناسه قالب پایه سیستم ثابت است'
                          : 'اختیاری (در صورت خالی بودن خودکار ساخته می شود)'
                      }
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

                  {/* Property Media Attachment Policy Settings */}
                  <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]">
                    <div className="mb-3 flex items-center gap-2">
                      <ImageIcon className="h-4 w-4 text-[#C59B27]" />
                      <h3 className="text-xs font-extrabold text-[#0B1F3A] dark:text-white">
                        تنظیمات پیوست رسانه از آرشیو ملک
                      </h3>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="flex items-center">
                        <Switch
                          checked={editor.includeMedia}
                          onChange={(v) => setEditor({ ...editor, includeMedia: v })}
                          label="پیوست خودکار رسانه های ملک"
                        />
                      </div>
                      <Input
                        label="حداکثر تعداد تصویر"
                        type="number"
                        min={0}
                        max={10}
                        disabled={!editor.includeMedia}
                        value={editor.maxImages}
                        onChange={(e) =>
                          setEditor({
                            ...editor,
                            maxImages: Math.max(0, Math.min(10, Number(e.target.value) || 0)),
                          })
                        }
                      />
                      <div className="flex items-center">
                        <Switch
                          checked={editor.includeVideo}
                          disabled={!editor.includeMedia}
                          onChange={(v) => setEditor({ ...editor, includeVideo: v })}
                          label="پیوست ویدئوی ملک در صورت وجود"
                        />
                      </div>
                      <Select
                        label="ترتیب انتخاب رسانه ها"
                        disabled={!editor.includeMedia}
                        value={editor.mediaOrder}
                        onChange={(e) =>
                          setEditor({
                            ...editor,
                            mediaOrder: e.target.value as AdTemplateMediaOrder,
                          })
                        }
                      >
                        <option value="primary_first">ابتدا تصویر اصلی سپس گالری</option>
                        <option value="gallery_order">بر اساس ترتیب گالری ملک</option>
                        <option value="videos_first">ابتدا ویدئو سپس تصاویر</option>
                      </Select>
                    </div>
                  </div>

                  {/* Location Display Mode & OpenFreeMap Link Settings */}
                  <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#060F1D]">
                    <div className="mb-3 flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-[#C59B27]" />
                      <h3 className="text-xs font-extrabold text-[#0B1F3A] dark:text-white">
                        سیاست نمایش موقعیت مکانی و نقشه در متن آگهی
                      </h3>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Select
                        label="سطح نمایش موقعیت مکانی"
                        value={editor.locationDisplayMode}
                        onChange={(e) =>
                          setEditor({
                            ...editor,
                            locationDisplayMode: e.target.value as AdTemplateLocationDisplayMode,
                          })
                        }
                      >
                        <option value="none">بدون نمایش موقعیت مکانی</option>
                        <option value="city_neighbourhood">فقط شهر و محله (عمومی و امن)</option>
                        <option value="approximate">محدوده تقریبی و مختصات جابجا شده</option>
                        <option value="link_only">فقط لینک نقشه تقریبی</option>
                        <option value="exact_internal">موقعیت دقیق (صرفا خروجی داخلی مدیر)</option>
                      </Select>
                      <div className="flex items-center sm:pt-5">
                        <Switch
                          checked={editor.includeMapLink}
                          disabled={editor.locationDisplayMode === 'none'}
                          onChange={(v) => setEditor({ ...editor, includeMapLink: v })}
                          label="درج لینک مشاهده محدوده روی نقشه OpenStreetMap"
                        />
                      </div>
                    </div>
                    {editor.locationDisplayMode === 'exact_internal' && (
                      <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>
                          هشدار امنیتی: حالت «موقعیت دقیق» فقط برای استفاده داخلی مدیران مجاز است و سامانه به صورت خودکار از نشت آدرس و مختصات دقیق در کانال های عمومی، تلگرام و روبیکا جلوگیری می کند.
                        </span>
                      </div>
                    )}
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
                                <span
                                  className="font-mono text-xs font-bold text-slate-600 dark:text-slate-300"
                                  dir="ltr"
                                >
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
                </AdminSection>
              ) : (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#0B172A]">
                  یک قالب را از ستون سمت راست برای ویرایش انتخاب کنید یا قالب جدید بسازید.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {!loading && !error && activeTab === 'history' && (
        <AdminSection
          title="گزارش ممیزی قالب ها و انتشار از چت بات"
          description="تمام تغییرات قالب آگهی، ساخت و ویرایش پیش نویس چت بات و انتشارهای تاییدشده ثبت می شوند."
          icon={<History className="h-4 w-4" />}
          variant="slate"
          persistKey="ad_tpl_history"
          bodyClassName="p-0 sm:p-0"
          headerActions={
            <Button size="sm" variant="outline" onClick={() => void loadHistory()} isLoading={loadingHistory}>
              <RefreshCw className="h-3.5 w-3.5" />
              بروزرسانی
            </Button>
          }
        >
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
        </AdminSection>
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
