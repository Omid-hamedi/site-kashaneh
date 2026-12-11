import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  Hash,
  Layers,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Dialog, Switch } from '../../components/ui/Dialog';
import { Input, Select, Textarea } from '../../components/ui/FormControls';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useToast } from '../../contexts/ToastContext';
import {
  formatDateTimeFa,
  formatNumberFa,
  formatPropertyCodeSample,
  toPersianDigits,
} from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  CodeHistoryEntry,
  CodingDependencyInfo,
  CodingTemplate,
  PropertyTypePrefixConfig,
} from '../../types/kashaneh';

type CodingTab = 'rules' | 'templates' | 'history';

const PATTERN_PRESETS = [
  { label: 'پیشوند + جداکننده + شماره (APT-1001)', value: '{PREFIX}{SEP}{SEQ}' },
  { label: 'پیشوند + سال شمسی + شماره (APT-1404-1001)', value: '{PREFIX}{SEP}{YEAR}{SEP}{SEQ}' },
  { label: 'پیشوند + شماره + پسوند (PRJ-101-A)', value: '{PREFIX}{SEP}{SEQ}{SEP}{SUFFIX}' },
  { label: 'پیشوند + سال + شماره + پسوند (PRJ-1404-101-A)', value: '{PREFIX}{SEP}{YEAR}{SEP}{SEQ}{SEP}{SUFFIX}' },
  { label: 'سال + پیشوند + شماره (1404-APT-1001)', value: '{YEAR}{SEP}{PREFIX}{SEP}{SEQ}' },
  { label: 'فشرده بدون جداکننده (VIP101)', value: '{PREFIX}{SEQ}' },
];

const SEPARATOR_OPTIONS = [
  { label: 'خط تیره (-)', value: '-' },
  { label: 'اسلش (/)', value: '/' },
  { label: 'زیرخط (_)', value: '_' },
  { label: 'نقطه (.)', value: '.' },
  { label: 'بدون جداکننده', value: '' },
];

const PATTERN_TOKENS = [
  { token: '{PREFIX}', label: 'پیشوند' },
  { token: '{YEAR}', label: 'سال شمسی' },
  { token: '{SEQ}', label: 'شمارنده' },
  { token: '{SUFFIX}', label: 'پسوند' },
  { token: '{SEP}', label: 'جداکننده' },
];

interface CodingFormState {
  prefix: string;
  category: string;
  title: string;
  digitsCount: string;
  nextSequence: string;
  separator: string;
  pattern: string;
  suffix: string;
  includeYear: boolean;
  description: string;
  isActive: boolean;
  templateId: string | null;
}

const EMPTY_CODING_FORM: CodingFormState = {
  prefix: '',
  category: '',
  title: '',
  digitsCount: '4',
  nextSequence: '1001',
  separator: '-',
  pattern: '{PREFIX}{SEP}{SEQ}',
  suffix: '',
  includeYear: false,
  description: '',
  isActive: true,
  templateId: null,
};

interface TemplateFormState {
  name: string;
  description: string;
  prefixSuggestion: string;
  categorySlug: string;
  titleSuggestion: string;
  separator: string;
  pattern: string;
  digitsCount: string;
  startSequence: string;
  suffix: string;
  includeYear: boolean;
  isActive: boolean;
}

const EMPTY_TEMPLATE_FORM: TemplateFormState = {
  name: '',
  description: '',
  prefixSuggestion: 'OFC',
  categorySlug: 'office',
  titleSuggestion: 'دفتر اداری',
  separator: '-',
  pattern: '{PREFIX}{SEP}{SEQ}',
  digitsCount: '4',
  startSequence: '1001',
  suffix: '',
  includeYear: false,
  isActive: true,
};

function separatorLabel(sep?: string): string {
  if (!sep) return 'بدون جداکننده';
  return `(${sep})`;
}

export function AdminCodingPage() {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<CodingTab>('rules');
  const [configs, setConfigs] = useState<PropertyTypePrefixConfig[]>([]);
  const [templates, setTemplates] = useState<CodingTemplate[]>([]);
  const [history, setHistory] = useState<CodeHistoryEntry[]>([]);
  const [ruleSearch, setRuleSearch] = useState('');
  const [templateSearch, setTemplateSearch] = useState('');
  const [codeSearch, setCodeSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Add Coding Modal + Ready Templates Picker
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addForm, setAddForm] = useState<CodingFormState>(EMPTY_CODING_FORM);
  const [selectedReadyTemplateId, setSelectedReadyTemplateId] = useState<string | null>(null);
  const [alsoSaveAsTemplate, setAlsoSaveAsTemplate] = useState(false);
  const [newTemplateNameFromAdd, setNewTemplateNameFromAdd] = useState('');
  const [addSubmitting, setAddSubmitting] = useState(false);

  // Edit Coding Modal
  const [editingRule, setEditingRule] = useState<PropertyTypePrefixConfig | null>(null);
  const [editForm, setEditForm] = useState<CodingFormState>(EMPTY_CODING_FORM);
  const [editSubmitting, setEditSubmitting] = useState(false);

  // Safe Delete Coding Modal
  const [deleteTarget, setDeleteTarget] = useState<PropertyTypePrefixConfig | null>(null);
  const [deleteDeps, setDeleteDeps] = useState<CodingDependencyInfo | null>(null);
  const [deleteDepsLoading, setDeleteDepsLoading] = useState(false);
  const [confirmSafeDetach, setConfirmSafeDetach] = useState(false);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  // Template CRUD Modals
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<CodingTemplate | null>(null);
  const [templateForm, setTemplateForm] = useState<TemplateFormState>(EMPTY_TEMPLATE_FORM);
  const [templateSubmitting, setTemplateSubmitting] = useState(false);
  const [deleteTemplateTarget, setDeleteTemplateTarget] = useState<CodingTemplate | null>(null);
  const [deleteTemplateSubmitting, setDeleteTemplateSubmitting] = useState(false);

  const loadCoding = async () => {
    setLoading(true);
    setError(null);
    try {
      const [cfgs, tmpls, hist] = await Promise.all([
        kashanehApi.listPrefixConfigs(),
        kashanehApi.listCodingTemplates(),
        kashanehApi.listCodeHistory(),
      ]);
      setConfigs(cfgs);
      setTemplates(tmpls);
      setHistory(hist);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری تنظیمات کدگذاری');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCoding();
  }, []);

  const addLivePreview = useMemo(
    () =>
      formatPropertyCodeSample({
        prefix: addForm.prefix || 'OFC',
        sequenceNumber: Number(addForm.nextSequence) || 1001,
        digitsCount: Number(addForm.digitsCount) || 4,
        separator: addForm.separator,
        pattern: addForm.pattern,
        suffix: addForm.suffix,
        includeYear: addForm.includeYear,
        categorySlug: addForm.category,
      }),
    [addForm]
  );

  const editLivePreview = useMemo(
    () =>
      formatPropertyCodeSample({
        prefix: editForm.prefix || 'PRO',
        sequenceNumber: Number(editForm.nextSequence) || 1001,
        digitsCount: Number(editForm.digitsCount) || 4,
        separator: editForm.separator,
        pattern: editForm.pattern,
        suffix: editForm.suffix,
        includeYear: editForm.includeYear,
        categorySlug: editForm.category,
      }),
    [editForm]
  );

  const templateLivePreview = useMemo(
    () =>
      formatPropertyCodeSample({
        prefix: templateForm.prefixSuggestion || 'OFC',
        sequenceNumber: Number(templateForm.startSequence) || 1001,
        digitsCount: Number(templateForm.digitsCount) || 4,
        separator: templateForm.separator,
        pattern: templateForm.pattern,
        suffix: templateForm.suffix,
        includeYear: templateForm.includeYear,
        categorySlug: templateForm.categorySlug,
      }),
    [templateForm]
  );

  const applyReadyTemplateToAddForm = (tmpl: CodingTemplate) => {
    setSelectedReadyTemplateId(tmpl.id);
    setAddForm((prev) => ({
      ...prev,
      prefix: prev.prefix.trim() ? prev.prefix : tmpl.prefixSuggestion,
      category: prev.category.trim() ? prev.category : tmpl.categorySlug || tmpl.prefixSuggestion.toLowerCase(),
      title: prev.title.trim() ? prev.title : tmpl.titleSuggestion,
      digitsCount: String(tmpl.digitsCount),
      nextSequence: String(tmpl.startSequence),
      separator: tmpl.separator,
      pattern: tmpl.pattern,
      suffix: tmpl.suffix,
      includeYear: tmpl.includeYear,
      description: prev.description.trim() ? prev.description : tmpl.description,
      templateId: tmpl.id,
    }));
  };

  const openAddCodingModal = (preselectedTemplate?: CodingTemplate) => {
    setAlsoSaveAsTemplate(false);
    setNewTemplateNameFromAdd('');
    if (preselectedTemplate) {
      setSelectedReadyTemplateId(preselectedTemplate.id);
      setAddForm({
        prefix: preselectedTemplate.prefixSuggestion,
        category: preselectedTemplate.categorySlug || preselectedTemplate.prefixSuggestion.toLowerCase(),
        title: preselectedTemplate.titleSuggestion,
        digitsCount: String(preselectedTemplate.digitsCount),
        nextSequence: String(preselectedTemplate.startSequence),
        separator: preselectedTemplate.separator,
        pattern: preselectedTemplate.pattern,
        suffix: preselectedTemplate.suffix,
        includeYear: preselectedTemplate.includeYear,
        description: preselectedTemplate.description,
        isActive: true,
        templateId: preselectedTemplate.id,
      });
    } else {
      setSelectedReadyTemplateId(null);
      setAddForm(EMPTY_CODING_FORM);
    }
    setAddModalOpen(true);
  };

  const openEditModal = (cfg: PropertyTypePrefixConfig) => {
    setEditingRule(cfg);
    setEditForm({
      prefix: cfg.prefix,
      category: String(cfg.category || ''),
      title: cfg.title,
      digitsCount: String(cfg.digitsCount),
      nextSequence: String(cfg.nextSequence),
      separator: cfg.separator ?? '-',
      pattern: cfg.pattern || '{PREFIX}{SEP}{SEQ}',
      suffix: cfg.suffix || '',
      includeYear: Boolean(cfg.includeYear),
      description: cfg.description || '',
      isActive: cfg.isActive,
      templateId: cfg.templateId ?? null,
    });
  };

  const openSafeDeleteModal = async (cfg: PropertyTypePrefixConfig) => {
    setDeleteTarget(cfg);
    setDeleteDeps(null);
    setConfirmSafeDetach(false);
    setDeleteDepsLoading(true);
    try {
      const deps = await kashanehApi.getPrefixDependencies(cfg.id || cfg.prefix);
      setDeleteDeps(deps);
    } catch (err) {
      showToast(
        'خطا در بررسی وابستگی',
        err instanceof Error ? err.message : 'بررسی ارتباط آگهی ها ناموفق بود.',
        'error'
      );
      setDeleteTarget(null);
    } finally {
      setDeleteDepsLoading(false);
    }
  };

  const handleQuickToggleActive = async (cfg: PropertyTypePrefixConfig, isActive: boolean) => {
    setTogglingId(cfg.id);
    try {
      const next = await kashanehApi.updatePrefixConfig(cfg.id || cfg.prefix, { isActive });
      setConfigs(next);
      showToast(
        isActive ? 'کدگذاری فعال شد' : 'کدگذاری غیرفعال شد',
        `${cfg.title} (${cfg.prefix})`,
        'success'
      );
    } catch (err) {
      showToast('خطا', err instanceof Error ? err.message : 'تغییر وضعیت ناموفق بود.', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPrefix = addForm.prefix.trim().toUpperCase();
    const cleanTitle = addForm.title.trim();
    if (!cleanPrefix || !cleanTitle) {
      showToast('اطلاعات ناقص', 'پیشوند انگلیسی و عنوان نوع ملک الزامی است.', 'error');
      return;
    }
    if (!/^[A-Z0-9]{2,12}$/.test(cleanPrefix)) {
      showToast('پیشوند نامعتبر', 'پیشوند باید بین ۲ تا ۱۲ حرف یا عدد انگلیسی باشد.', 'error');
      return;
    }
    if (alsoSaveAsTemplate && !newTemplateNameFromAdd.trim()) {
      showToast('نام قالب الزامی است', 'برای ذخیره ساختار به عنوان قالب، نام قالب را وارد کنید.', 'error');
      return;
    }

    setAddSubmitting(true);
    try {
      const digitsCount = Math.max(3, Math.min(8, Number(addForm.digitsCount) || 4));
      const nextSequence = Math.max(1, Number(addForm.nextSequence) || 1001);
      const cleanCategory =
        addForm.category.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') ||
        cleanPrefix.toLowerCase();

      const nextConfigs = await kashanehApi.addPrefixConfig({
        prefix: cleanPrefix,
        category: cleanCategory,
        title: cleanTitle,
        digitsCount,
        nextSequence,
        separator: addForm.separator,
        pattern: addForm.pattern,
        suffix: addForm.suffix.trim().toUpperCase(),
        includeYear: addForm.includeYear || addForm.pattern.includes('{YEAR}'),
        description: addForm.description.trim(),
        templateId: addForm.templateId,
        isActive: addForm.isActive,
      });
      setConfigs(nextConfigs);

      if (alsoSaveAsTemplate && newTemplateNameFromAdd.trim()) {
        try {
          const nextTemplates = await kashanehApi.createCodingTemplate({
            name: newTemplateNameFromAdd.trim(),
            description: addForm.description.trim(),
            prefixSuggestion: cleanPrefix,
            categorySlug: cleanCategory,
            titleSuggestion: cleanTitle,
            separator: addForm.separator,
            pattern: addForm.pattern,
            digitsCount,
            startSequence: nextSequence,
            suffix: addForm.suffix.trim().toUpperCase(),
            includeYear: addForm.includeYear || addForm.pattern.includes('{YEAR}'),
            isActive: true,
          });
          setTemplates(nextTemplates);
        } catch (tmplErr) {
          showToast(
            'کدگذاری ثبت شد اما ذخیره قالب انجام نشد',
            tmplErr instanceof Error ? tmplErr.message : 'قالب تکراری است.',
            'info'
          );
        }
      }

      setAddModalOpen(false);
      showToast(
        'کدگذاری جدید ثبت شد',
        `کدگذاری «${cleanTitle}» با پیش نمایش ${addLivePreview} افزوده شد.`,
        'success'
      );
    } catch (err) {
      showToast('خطا در ثبت کدگذاری', err instanceof Error ? err.message : 'ثبت ناموفق بود.', 'error');
    } finally {
      setAddSubmitting(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRule) return;
    const cleanPrefix = editForm.prefix.trim().toUpperCase();
    const cleanTitle = editForm.title.trim();
    if (!cleanPrefix || !cleanTitle) {
      showToast('اطلاعات ناقص', 'پیشوند انگلیسی و عنوان نوع ملک الزامی است.', 'error');
      return;
    }
    if (!/^[A-Z0-9]{2,12}$/.test(cleanPrefix)) {
      showToast('پیشوند نامعتبر', 'پیشوند باید بین ۲ تا ۱۲ حرف یا عدد انگلیسی باشد.', 'error');
      return;
    }

    setEditSubmitting(true);
    try {
      const next = await kashanehApi.updatePrefixConfig(editingRule.id || editingRule.prefix, {
        prefix: cleanPrefix,
        category: editForm.category.trim().toLowerCase(),
        title: cleanTitle,
        digitsCount: Math.max(3, Math.min(8, Number(editForm.digitsCount) || 4)),
        nextSequence: Math.max(1, Number(editForm.nextSequence) || 1),
        separator: editForm.separator,
        pattern: editForm.pattern,
        suffix: editForm.suffix.trim().toUpperCase(),
        includeYear: editForm.includeYear || editForm.pattern.includes('{YEAR}'),
        description: editForm.description.trim(),
        isActive: editForm.isActive,
      });
      setConfigs(next);
      setEditingRule(null);
      showToast(
        'تغییرات کدگذاری ذخیره شد',
        `${cleanTitle} (${editLivePreview}) در سامانه اعمال گردید.`,
        'success'
      );
    } catch (err) {
      showToast('خطا در ویرایش', err instanceof Error ? err.message : 'ذخیره ناموفق بود.', 'error');
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleDeactivateInsteadOfDelete = async () => {
    if (!deleteTarget) return;
    setDeleteSubmitting(true);
    try {
      const next = await kashanehApi.updatePrefixConfig(deleteTarget.id || deleteTarget.prefix, {
        isActive: false,
      });
      setConfigs(next);
      setDeleteTarget(null);
      showToast(
        'کدگذاری غیرفعال شد',
        `کدگذاری ${deleteTarget.prefix} بدون حذف و با حفظ کامل آگهی ها غیرفعال شد.`,
        'success'
      );
    } catch (err) {
      showToast('خطا', err instanceof Error ? err.message : 'عملیات ناموفق بود.', 'error');
    } finally {
      setDeleteSubmitting(false);
    }
  };

  const handleConfirmDeleteRule = async () => {
    if (!deleteTarget || !deleteDeps) return;
    if (deleteDeps.totalPropertiesCount > 0 && !confirmSafeDetach) {
      showToast(
        'جلوگیری از حذف ناخواسته',
        'این کدگذاری در آگهی ها استفاده شده است. برای حذف ایمن، تیک تایید حفظ کد آگهی ها را فعال کنید.',
        'error'
      );
      return;
    }

    setDeleteSubmitting(true);
    try {
      const res = await kashanehApi.deletePrefixConfig(deleteTarget.id || deleteTarget.prefix, {
        safeDetach: deleteDeps.totalPropertiesCount > 0 && confirmSafeDetach,
      });
      setConfigs(res.configs);
      setDeleteTarget(null);
      showToast(
        'کدگذاری حذف شد',
        res.preservedPropertiesCount > 0
          ? `کدگذاری حذف شد و کد ${formatNumberFa(res.preservedPropertiesCount)} آگهی موجود دست نخورده حفظ گردید.`
          : `کدگذاری ${deleteTarget.prefix} با موفقیت حذف شد.`,
        'success'
      );
    } catch (err) {
      showToast('خطا در حذف کدگذاری', err instanceof Error ? err.message : 'حذف ناموفق بود.', 'error');
    } finally {
      setDeleteSubmitting(false);
    }
  };

  const openCreateTemplateModal = () => {
    setEditingTemplate(null);
    setTemplateForm(EMPTY_TEMPLATE_FORM);
    setTemplateModalOpen(true);
  };

  const openEditTemplateModal = (tmpl: CodingTemplate) => {
    setEditingTemplate(tmpl);
    setTemplateForm({
      name: tmpl.name,
      description: tmpl.description,
      prefixSuggestion: tmpl.prefixSuggestion,
      categorySlug: tmpl.categorySlug,
      titleSuggestion: tmpl.titleSuggestion,
      separator: tmpl.separator,
      pattern: tmpl.pattern,
      digitsCount: String(tmpl.digitsCount),
      startSequence: String(tmpl.startSequence),
      suffix: tmpl.suffix,
      includeYear: tmpl.includeYear,
      isActive: tmpl.isActive,
    });
    setTemplateModalOpen(true);
  };

  const handleSaveTemplateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = templateForm.name.trim();
    if (!cleanName) {
      showToast('نام قالب الزامی است', 'لطفا یک نام مشخص برای قالب وارد کنید.', 'error');
      return;
    }
    const norm = cleanName.replace(/\s+/g, ' ').toLowerCase();
    const localDup = templates.some(
      (t) =>
        t.id !== editingTemplate?.id &&
        t.name.trim().replace(/\s+/g, ' ').toLowerCase() === norm
    );
    if (localDup) {
      showToast('قالب تکراری', 'قالبی با این نام قبلا ثبت شده است.', 'error');
      return;
    }

    setTemplateSubmitting(true);
    try {
      const payload = {
        name: cleanName,
        description: templateForm.description.trim(),
        prefixSuggestion: templateForm.prefixSuggestion.trim().toUpperCase() || 'OFC',
        categorySlug:
          templateForm.categorySlug.trim().toLowerCase() ||
          templateForm.prefixSuggestion.trim().toLowerCase() ||
          'office',
        titleSuggestion: templateForm.titleSuggestion.trim(),
        separator: templateForm.separator,
        pattern: templateForm.pattern,
        digitsCount: Math.max(3, Math.min(8, Number(templateForm.digitsCount) || 4)),
        startSequence: Math.max(1, Number(templateForm.startSequence) || 1001),
        suffix: templateForm.suffix.trim().toUpperCase(),
        includeYear: templateForm.includeYear || templateForm.pattern.includes('{YEAR}'),
        isActive: templateForm.isActive,
      };
      const next = editingTemplate
        ? await kashanehApi.updateCodingTemplate(editingTemplate.id, payload)
        : await kashanehApi.createCodingTemplate(payload);
      setTemplates(next);
      setTemplateModalOpen(false);
      showToast(
        editingTemplate ? 'قالب کدگذاری ویرایش شد' : 'قالب جدید ثبت شد',
        `${cleanName} (${templateLivePreview})`,
        'success'
      );
    } catch (err) {
      showToast(
        'خطا در ذخیره قالب',
        err instanceof Error ? err.message : 'ثبت قالب ناموفق بود.',
        'error'
      );
    } finally {
      setTemplateSubmitting(false);
    }
  };

  const handleConfirmDeleteTemplate = async () => {
    if (!deleteTemplateTarget) return;
    setDeleteTemplateSubmitting(true);
    try {
      const next = await kashanehApi.deleteCodingTemplate(deleteTemplateTarget.id);
      setTemplates(next);
      setDeleteTemplateTarget(null);
      showToast('قالب حذف شد', `قالب «${deleteTemplateTarget.name}» حذف گردید.`, 'success');
    } catch (err) {
      showToast('خطا در حذف قالب', err instanceof Error ? err.message : 'حذف ناموفق بود.', 'error');
    } finally {
      setDeleteTemplateSubmitting(false);
    }
  };

  const appendPatternToken = (
    current: string,
    token: string,
    setter: (next: string) => void
  ) => {
    if (current.includes(token) && token !== '{SEP}') return;
    const next = current ? `${current}${token}` : token;
    setter(next);
  };

  const filteredConfigs = useMemo(() => {
    const q = ruleSearch.trim().toLowerCase();
    if (!q) return configs;
    return configs.filter(
      (c) =>
        c.prefix.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        String(c.category).toLowerCase().includes(q) ||
        (c.pattern || '').toLowerCase().includes(q)
    );
  }, [configs, ruleSearch]);

  const filteredTemplates = useMemo(() => {
    const q = templateSearch.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.prefixSuggestion.toLowerCase().includes(q) ||
        t.titleSuggestion.toLowerCase().includes(q)
    );
  }, [templates, templateSearch]);

  const filteredHistory = useMemo(() => {
    const q = codeSearch.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (entry) =>
        entry.code.toLowerCase().includes(q) ||
        entry.prefix.toLowerCase().includes(q) ||
        entry.propertyTitle.toLowerCase().includes(q)
    );
  }, [history, codeSearch]);

  const activeTemplatesForAdd = useMemo(
    () => templates.filter((t) => t.isActive),
    [templates]
  );

  return (
    <AdminLayout
      title="کدگذاری ملک ها و مدیریت قالب ها"
      breadcrumb="کدگذاری ملک ها"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={openCreateTemplateModal}>
            <BookmarkPlus className="h-4 w-4" />
            قالب کدگذاری جدید
          </Button>
          <Button size="sm" onClick={() => openAddCodingModal()}>
            <Plus className="h-4 w-4" />
            افزودن کدگذاری جدید
          </Button>
        </div>
      }
    >
      <SeoHead
        title="کدگذاری ملک ها و قالب های آماده | پنل کاشانه"
        description="مدیریت پیشوندها، ویرایش ساختار کد، حذف ایمن، قالب های آماده کدگذاری و سابقه کدهای صادرشده املاک."
      />

      {/* Tabs Bar */}
      <div className="mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-[#0B172A]">
        <button
          type="button"
          onClick={() => setActiveTab('rules')}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors ${
            activeTab === 'rules'
              ? 'bg-[#0B1F3A] text-white shadow-xs dark:bg-[#C59B27] dark:text-[#0B1F3A]'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
          }`}
        >
          <Hash className="h-4 w-4" />
          قواعد کدگذاری املاک
          <span className="rounded-lg bg-white/20 px-1.5 py-0.5 text-[11px] tabular-nums">
            {formatNumberFa(configs.length)}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('templates')}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors ${
            activeTab === 'templates'
              ? 'bg-[#0B1F3A] text-white shadow-xs dark:bg-[#C59B27] dark:text-[#0B1F3A]'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
          }`}
        >
          <Layers className="h-4 w-4" />
          مدیریت قالب های کدگذاری
          <span className="rounded-lg bg-white/20 px-1.5 py-0.5 text-[11px] tabular-nums">
            {formatNumberFa(templates.length)}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors ${
            activeTab === 'history'
              ? 'bg-[#0B1F3A] text-white shadow-xs dark:bg-[#C59B27] dark:text-[#0B1F3A]'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
          }`}
        >
          <Eye className="h-4 w-4" />
          تاریخچه کدهای صادرشده
          <span className="rounded-lg bg-white/20 px-1.5 py-0.5 text-[11px] tabular-nums">
            {formatNumberFa(history.length)}
          </span>
        </button>
      </div>

      {loading && <TableSkeleton rows={6} />}
      {!loading && error && <ErrorState description={error} onRetry={loadCoding} />}

      {/* Tab 1: Registered Coding Rules */}
      {!loading && !error && activeTab === 'rules' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                فهرست کدگذاری های ثبت شده املاک
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                ویرایش ساختار، جداکننده، تعداد ارقام و مدیریت ایمن کدگذاری با حفظ لینک آگهی های فعلی
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-2.5 right-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={ruleSearch}
                onChange={(e) => setRuleSearch(e.target.value)}
                placeholder="جستجوی پیشوند، نوع ملک یا الگو..."
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pr-9 pl-3 text-xs focus:border-[#C59B27] focus:outline-none dark:border-slate-700 dark:bg-[#060F1D]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#060F1D]">
                <tr>
                  <th className="px-4 py-3">پیشوند</th>
                  <th className="px-4 py-3">نوع ملک و شناسه</th>
                  <th className="px-4 py-3">ساختار و اجزای کد</th>
                  <th className="px-4 py-3">شماره بعدی</th>
                  <th className="px-4 py-3">نمونه خروجی</th>
                  <th className="px-4 py-3">آگهی های مرتبط</th>
                  <th className="px-4 py-3">وضعیت</th>
                  <th className="px-4 py-3">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredConfigs.map((cfg) => {
                  const sampleCode =
                    cfg.sampleCode ||
                    formatPropertyCodeSample({
                      prefix: cfg.prefix,
                      sequenceNumber: cfg.nextSequence,
                      digitsCount: cfg.digitsCount,
                      separator: cfg.separator,
                      pattern: cfg.pattern,
                      suffix: cfg.suffix,
                      includeYear: cfg.includeYear,
                      categorySlug: String(cfg.category),
                    });
                  return (
                    <tr
                      key={cfg.id}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                    >
                      <td className="px-4 py-3.5 align-top">
                        <span
                          dir="ltr"
                          className="inline-flex rounded-lg border border-[#C59B27]/40 bg-[#C59B27]/10 px-2.5 py-1 font-mono text-xs font-extrabold text-[#0B1F3A] dark:text-[#D4AF37]"
                        >
                          {cfg.prefix}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {cfg.title}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-400" dir="ltr">
                          {cfg.category}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs">
                        <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300" dir="ltr">
                          {cfg.pattern || '{PREFIX}{SEP}{SEQ}'}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span>{formatNumberFa(cfg.digitsCount)} رقمی</span>
                          <span>| جداکننده: {separatorLabel(cfg.separator)}</span>
                          {cfg.includeYear && <span>| سال شمسی</span>}
                          {cfg.suffix && <span dir="ltr">| پسوند: {cfg.suffix}</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-top font-mono text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-200" dir="ltr">
                        {cfg.nextSequence}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <span
                          dir="ltr"
                          className="inline-flex rounded-lg bg-[#0B1F3A] px-2.5 py-1 font-mono text-xs font-bold text-[#D4AF37]"
                        >
                          {sampleCode}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs">
                        <span
                          className={`inline-flex rounded-lg px-2 py-1 font-semibold tabular-nums ${
                            (cfg.usageCount ?? 0) > 0
                              ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {formatNumberFa(cfg.usageCount ?? 0)} آگهی
                        </span>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <Switch
                          checked={cfg.isActive}
                          disabled={togglingId === cfg.id}
                          onChange={(checked) => void handleQuickToggleActive(cfg, checked)}
                          label={cfg.isActive ? 'فعال' : 'غیرفعال'}
                        />
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openEditModal(cfg)}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            ویرایش
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-800/60 dark:text-rose-300 dark:hover:bg-rose-950/30"
                            onClick={() => void openSafeDeleteModal(cfg)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            حذف
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredConfigs.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-6 py-10 text-center text-xs text-slate-500">
                      موردی مطابق جستجوی شما یافت نشد.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Template Management CRUD */}
      {!loading && !error && activeTab === 'templates' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-6 py-4 dark:border-slate-800 dark:bg-[#0B172A]">
            <div>
              <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                مدیریت قالب های آماده کدگذاری
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                قالب های آماده را بسازید، ویرایش یا حذف کنید و در بخش «افزودن کدگذاری» با یک کلیک استفاده نمایید.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute top-2.5 right-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={templateSearch}
                  onChange={(e) => setTemplateSearch(e.target.value)}
                  placeholder="جستجوی نام یا الگوی قالب..."
                  className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pr-9 pl-3 text-xs focus:border-[#C59B27] focus:outline-none dark:border-slate-700 dark:bg-[#060F1D]"
                />
              </div>
              <Button size="sm" onClick={openCreateTemplateModal}>
                <Plus className="h-4 w-4" />
                افزودن قالب
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredTemplates.map((tmpl) => (
              <div
                key={tmpl.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-[#0B172A]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                        {tmpl.name}
                      </h3>
                      <span className="mt-1 inline-block text-[11px] text-slate-400">
                        {tmpl.isSystemDefault ? 'قالب پیش فرض سامانه' : 'قالب اختصاصی مدیر'}
                        {!tmpl.isActive ? ' | غیرفعال' : ''}
                      </span>
                    </div>
                    <span
                      dir="ltr"
                      className="rounded-lg bg-[#0B1F3A] px-2.5 py-1 font-mono text-xs font-bold text-[#D4AF37]"
                    >
                      {tmpl.sampleCode ||
                        formatPropertyCodeSample({
                          prefix: tmpl.prefixSuggestion,
                          sequenceNumber: tmpl.startSequence,
                          digitsCount: tmpl.digitsCount,
                          separator: tmpl.separator,
                          pattern: tmpl.pattern,
                          suffix: tmpl.suffix,
                          includeYear: tmpl.includeYear,
                        })}
                    </span>
                  </div>
                  {tmpl.description && (
                    <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {tmpl.description}
                    </p>
                  )}
                  <div className="mt-3 space-y-1 rounded-xl bg-slate-50 p-3 text-[11px] text-slate-600 dark:bg-[#060F1D] dark:text-slate-300">
                    <div className="flex items-center justify-between gap-2">
                      <span>ساختار الگو:</span>
                      <span dir="ltr" className="font-mono font-semibold text-[#0B1F3A] dark:text-[#D4AF37]">
                        {tmpl.pattern}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span>پیشوند و عنوان پیشنهادی:</span>
                      <span>
                        {tmpl.titleSuggestion || 'اختیاری'} (<span dir="ltr">{tmpl.prefixSuggestion}</span>)
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span>ارقام / شروع / جداکننده:</span>
                      <span>
                        {formatNumberFa(tmpl.digitsCount)} رقمی | {formatNumberFa(tmpl.startSequence)} |{' '}
                        {separatorLabel(tmpl.separator)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <Button
                    size="sm"
                    onClick={() => openAddCodingModal(tmpl)}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    استفاده در کدگذاری
                  </Button>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openEditTemplateModal(tmpl)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      ویرایش
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-800/60 dark:text-rose-300 dark:hover:bg-rose-950/30"
                      onClick={() => setDeleteTemplateTarget(tmpl)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Issued Code History */}
      {!loading && !error && activeTab === 'history' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                جستجو و تاریخچه کدهای صادرشده
              </h2>
              <p className="text-xs text-slate-500">
                {formatNumberFa(filteredHistory.length)} رکورد کدگذاری ثبت شده (حفظ دائم تاریخچه)
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-2.5 right-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={codeSearch}
                onChange={(e) => setCodeSearch(e.target.value)}
                placeholder="جستجوی کد (مثلا APT-1042)..."
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pr-9 pl-3 text-xs focus:border-[#C59B27] focus:outline-none dark:border-slate-700 dark:bg-[#060F1D]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#060F1D]">
                <tr>
                  <th className="px-5 py-3">کد ملک</th>
                  <th className="px-5 py-3">پیشوند</th>
                  <th className="px-5 py-3">عنوان پرونده</th>
                  <th className="px-5 py-3">ایجادکننده</th>
                  <th className="px-5 py-3">زمان صدور</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredHistory.map((item) => (
                  <tr key={item.id}>
                    <td className="px-5 py-3 font-bold text-[#0B1F3A] tabular-nums dark:text-[#D4AF37]" dir="ltr">
                      {item.code}
                    </td>
                    <td className="px-5 py-3 font-mono">{item.prefix}</td>
                    <td className="px-5 py-3 font-medium text-slate-800 dark:text-slate-200">
                      {item.propertyTitle}
                    </td>
                    <td className="px-5 py-3 text-slate-600 dark:text-slate-400">
                      {item.createdBy}
                    </td>
                    <td className="px-5 py-3 text-slate-500 tabular-nums">
                      {formatDateTimeFa(item.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal 1: Add New Coding with Ready Templates Picker + Live Preview */}
      <Dialog
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="افزودن کدگذاری جدید"
        description="قالب آماده دلخواه را انتخاب کنید یا ساختار کد را به صورت دستی شخصی سازی نمایید."
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleAddSubmit} className="max-h-[75vh] space-y-5 overflow-y-auto pl-1">
          {/* Ready Templates Section */}
          <div className="rounded-2xl border border-[#C59B27]/35 bg-[#C59B27]/5 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                <Sparkles className="h-4 w-4 text-[#C59B27]" />
                قالب های آماده
              </div>
              <span className="text-[11px] text-slate-500">
                برای پر شدن خودکار ساختار، روی یکی از قالب ها کلیک کنید
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {activeTemplatesForAdd.map((tmpl) => {
                const selected = selectedReadyTemplateId === tmpl.id;
                const sample =
                  tmpl.sampleCode ||
                  formatPropertyCodeSample({
                    prefix: tmpl.prefixSuggestion,
                    sequenceNumber: tmpl.startSequence,
                    digitsCount: tmpl.digitsCount,
                    separator: tmpl.separator,
                    pattern: tmpl.pattern,
                    suffix: tmpl.suffix,
                    includeYear: tmpl.includeYear,
                  });
                return (
                  <button
                    key={tmpl.id}
                    type="button"
                    onClick={() => applyReadyTemplateToAddForm(tmpl)}
                    className={`cursor-pointer rounded-xl border p-3 text-right transition-all ${
                      selected
                        ? 'border-[#C59B27] bg-white shadow-sm ring-2 ring-[#C59B27]/30 dark:bg-[#0B172A]'
                        : 'border-slate-200 bg-white/80 hover:border-[#C59B27]/60 dark:border-slate-700 dark:bg-[#0B172A]/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                        {tmpl.name}
                      </span>
                      {selected && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#C59B27]" />}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <span className="text-[10px] text-slate-500">{tmpl.titleSuggestion || 'ساختار عمومی'}</span>
                      <span
                        dir="ltr"
                        className="rounded-md bg-[#0B1F3A] px-2 py-0.5 font-mono text-[11px] font-bold text-[#D4AF37]"
                      >
                        {sample}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Preview Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-[#060F1D]">
            <div>
              <div className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                پیش نمایش زنده کد تولیدی
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                بر اساس پیشوند، جداکننده، سال شمسی و تعداد ارقام انتخابی
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span
                dir="ltr"
                className="rounded-xl bg-[#0B1F3A] px-4 py-2 font-mono text-base font-extrabold tracking-wide text-[#D4AF37]"
              >
                {addLivePreview}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label="پیشوند کد (انگلیسی)"
              dir="ltr"
              placeholder="OFC"
              value={addForm.prefix}
              onChange={(e) =>
                setAddForm((prev) => ({
                  ...prev,
                  prefix: e.target.value.toUpperCase(),
                  category: prev.category || e.target.value.trim().toLowerCase(),
                }))
              }
            />
            <Input
              label="عنوان نوع ملک (فارسی)"
              placeholder="مثال: دفتر اداری"
              value={addForm.title}
              onChange={(e) => setAddForm((prev) => ({ ...prev, title: e.target.value }))}
            />
            <Input
              label="شناسه سیستمی دسته"
              dir="ltr"
              placeholder="office"
              value={addForm.category}
              onChange={(e) => setAddForm((prev) => ({ ...prev, category: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <Select
              label="الگوی آماده ساختار"
              value={
                PATTERN_PRESETS.some((p) => p.value === addForm.pattern)
                  ? addForm.pattern
                  : 'custom'
              }
              onChange={(e) => {
                if (e.target.value === 'custom') return;
                const val = e.target.value;
                setAddForm((prev) => ({
                  ...prev,
                  pattern: val,
                  includeYear: val.includes('{YEAR}'),
                }));
              }}
            >
              {PATTERN_PRESETS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
              {!PATTERN_PRESETS.some((p) => p.value === addForm.pattern) && (
                <option value="custom">ساختار سفارشی</option>
              )}
            </Select>
            <Select
              label="جداکننده اجزا"
              value={addForm.separator}
              onChange={(e) => setAddForm((prev) => ({ ...prev, separator: e.target.value }))}
            >
              {SEPARATOR_OPTIONS.map((s) => (
                <option key={s.label} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
            <Input
              label="تعداد ارقام شمارنده"
              type="number"
              min={3}
              max={8}
              dir="ltr"
              value={addForm.digitsCount}
              onChange={(e) => setAddForm((prev) => ({ ...prev, digitsCount: e.target.value }))}
            />
            <Input
              label="شماره شروع"
              type="number"
              min={1}
              dir="ltr"
              value={addForm.nextSequence}
              onChange={(e) => setAddForm((prev) => ({ ...prev, nextSequence: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Input
                label="فرمول ساختار کد (توکن ها)"
                dir="ltr"
                value={addForm.pattern}
                onChange={(e) =>
                  setAddForm((prev) => ({
                    ...prev,
                    pattern: e.target.value.toUpperCase(),
                    includeYear: e.target.value.toUpperCase().includes('{YEAR}')
                      ? true
                      : prev.includeYear,
                  }))
                }
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {PATTERN_TOKENS.map((item) => (
                  <button
                    key={item.token}
                    type="button"
                    onClick={() =>
                      appendPatternToken(addForm.pattern, item.token, (nextPattern) =>
                        setAddForm((prev) => ({ ...prev, pattern: nextPattern }))
                      )
                    }
                    className="cursor-pointer rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 hover:border-[#C59B27] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    + {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              <Input
                label="پسوند اختیاری (مثال: A یا VIP)"
                dir="ltr"
                placeholder="اختیاری"
                value={addForm.suffix}
                onChange={(e) => {
                  const nextSuffix = e.target.value.toUpperCase();
                  setAddForm((prev) => ({
                    ...prev,
                    suffix: nextSuffix,
                    pattern:
                      nextSuffix && !prev.pattern.includes('{SUFFIX}')
                        ? `${prev.pattern}{SEP}{SUFFIX}`
                        : prev.pattern,
                  }));
                }}
              />
              <div className="flex flex-wrap items-center gap-4 pt-1">
                <Switch
                  checked={addForm.includeYear}
                  onChange={(checked) =>
                    setAddForm((prev) => ({
                      ...prev,
                      includeYear: checked,
                      pattern:
                        checked && !prev.pattern.includes('{YEAR}')
                          ? '{PREFIX}{SEP}{YEAR}{SEP}{SEQ}'
                          : !checked
                            ? prev.pattern.replace('{YEAR}{SEP}', '').replace('{SEP}{YEAR}', '').replace('{YEAR}', '')
                            : prev.pattern,
                    }))
                  }
                  label="درج خودکار سال شمسی"
                />
                <Switch
                  checked={addForm.isActive}
                  onChange={(checked) => setAddForm((prev) => ({ ...prev, isActive: checked }))}
                  label="فعال برای ثبت آگهی"
                />
              </div>
            </div>
          </div>

          <Textarea
            label="توضیحات کدگذاری (اختیاری)"
            rows={2}
            placeholder="توضیح مختصر درباره کاربرد این کدگذاری..."
            value={addForm.description}
            onChange={(e) => setAddForm((prev) => ({ ...prev, description: e.target.value }))}
          />

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={alsoSaveAsTemplate}
                onChange={(e) => setAlsoSaveAsTemplate(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-[#0B1F3A]"
              />
              ذخیره این ساختار به عنوان یک قالب جدید در بخش «مدیریت قالب ها»
            </label>
            {alsoSaveAsTemplate && (
              <div className="mt-2.5">
                <Input
                  label="نام قالب جدید"
                  placeholder="مثال: قالب اختصاصی دفاتر اداری"
                  value={newTemplateNameFromAdd}
                  onChange={(e) => setNewTemplateNameFromAdd(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setAddModalOpen(false)}>
              انصراف
            </Button>
            <Button type="submit" isLoading={addSubmitting}>
              ثبت کدگذاری جدید
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Modal 2: Full Edit Coding Modal */}
      <Dialog
        open={Boolean(editingRule)}
        onClose={() => setEditingRule(null)}
        title={editingRule ? `ویرایش کدگذاری «${editingRule.title}»` : 'ویرایش کدگذاری'}
        description="تغییر اجزای کد، جداکننده، تعداد ارقام و تنظیمات با حفظ ارتباط آگهی های موجود."
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleEditSubmit} className="max-h-[75vh] space-y-4 overflow-y-auto pl-1">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C59B27]/35 bg-[#C59B27]/5 px-4 py-3">
            <div className="text-xs text-slate-700 dark:text-slate-200">
              <strong>پیش نمایش کد جدید:</strong> کد آگهی های قبلی حفظ می شوند و فایل های آینده با این ساختار تولید می گردند.
            </div>
            <span
              dir="ltr"
              className="rounded-xl bg-[#0B1F3A] px-3.5 py-1.5 font-mono text-sm font-extrabold text-[#D4AF37]"
            >
              {editLivePreview}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label="پیشوند کد (انگلیسی)"
              dir="ltr"
              value={editForm.prefix}
              onChange={(e) =>
                setEditForm((prev) => ({ ...prev, prefix: e.target.value.toUpperCase() }))
              }
            />
            <Input
              label="عنوان نوع ملک"
              value={editForm.title}
              onChange={(e) => setEditForm((prev) => ({ ...prev, title: e.target.value }))}
            />
            <Input
              label="شناسه دسته"
              dir="ltr"
              value={editForm.category}
              onChange={(e) => setEditForm((prev) => ({ ...prev, category: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <Select
              label="الگوی آماده ساختار"
              value={
                PATTERN_PRESETS.some((p) => p.value === editForm.pattern)
                  ? editForm.pattern
                  : 'custom'
              }
              onChange={(e) => {
                if (e.target.value === 'custom') return;
                const val = e.target.value;
                setEditForm((prev) => ({
                  ...prev,
                  pattern: val,
                  includeYear: val.includes('{YEAR}'),
                }));
              }}
            >
              {PATTERN_PRESETS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
              {!PATTERN_PRESETS.some((p) => p.value === editForm.pattern) && (
                <option value="custom">ساختار سفارشی</option>
              )}
            </Select>
            <Select
              label="جداکننده اجزا"
              value={editForm.separator}
              onChange={(e) => setEditForm((prev) => ({ ...prev, separator: e.target.value }))}
            >
              {SEPARATOR_OPTIONS.map((s) => (
                <option key={s.label} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
            <Input
              label="تعداد ارقام کد"
              type="number"
              min={3}
              max={8}
              dir="ltr"
              value={editForm.digitsCount}
              onChange={(e) => setEditForm((prev) => ({ ...prev, digitsCount: e.target.value }))}
            />
            <Input
              label="شماره بعدی"
              type="number"
              min={1}
              dir="ltr"
              value={editForm.nextSequence}
              onChange={(e) => setEditForm((prev) => ({ ...prev, nextSequence: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Input
                label="فرمول ساختار کد"
                dir="ltr"
                value={editForm.pattern}
                onChange={(e) =>
                  setEditForm((prev) => ({
                    ...prev,
                    pattern: e.target.value.toUpperCase(),
                  }))
                }
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {PATTERN_TOKENS.map((item) => (
                  <button
                    key={item.token}
                    type="button"
                    onClick={() =>
                      appendPatternToken(editForm.pattern, item.token, (nextPattern) =>
                        setEditForm((prev) => ({ ...prev, pattern: nextPattern }))
                      )
                    }
                    className="cursor-pointer rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 hover:border-[#C59B27] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    + {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              <Input
                label="پسوند اختیاری"
                dir="ltr"
                value={editForm.suffix}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, suffix: e.target.value.toUpperCase() }))
                }
              />
              <div className="flex flex-wrap items-center gap-4 pt-1">
                <Switch
                  checked={editForm.includeYear}
                  onChange={(checked) =>
                    setEditForm((prev) => ({
                      ...prev,
                      includeYear: checked,
                      pattern:
                        checked && !prev.pattern.includes('{YEAR}')
                          ? '{PREFIX}{SEP}{YEAR}{SEP}{SEQ}'
                          : !checked
                            ? prev.pattern.replace('{YEAR}{SEP}', '').replace('{SEP}{YEAR}', '').replace('{YEAR}', '')
                            : prev.pattern,
                    }))
                  }
                  label="درج خودکار سال شمسی"
                />
                <Switch
                  checked={editForm.isActive}
                  onChange={(checked) => setEditForm((prev) => ({ ...prev, isActive: checked }))}
                  label="فعال"
                />
              </div>
            </div>
          </div>

          <Textarea
            label="توضیحات"
            rows={2}
            value={editForm.description}
            onChange={(e) => setEditForm((prev) => ({ ...prev, description: e.target.value }))}
          />

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setEditingRule(null)}>
              انصراف
            </Button>
            <Button type="submit" isLoading={editSubmitting}>
              ذخیره تغییرات کدگذاری
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Modal 3: Safe Delete Coding Confirmation with Dependency Inspection */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleteSubmitting && setDeleteTarget(null)}
        title={deleteTarget ? `تایید حذف کدگذاری «${deleteTarget.title}» (${deleteTarget.prefix})` : 'حذف کدگذاری'}
        description="بررسی وابستگی آگهی ها پیش از حذف برای جلوگیری از حذف ناخواسته."
        maxWidthClass="max-w-xl"
      >
        {deleteDepsLoading && (
          <div className="py-8 text-center text-xs text-slate-500">
            در حال بررسی آگهی ها و سوابق متصل به این کدگذاری...
          </div>
        )}

        {!deleteDepsLoading && deleteTarget && deleteDeps && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
                <div className="text-[11px] text-slate-500">کل آگهی های مرتبط</div>
                <div className="mt-1 text-base font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
                  {formatNumberFa(deleteDeps.totalPropertiesCount)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
                <div className="text-[11px] text-slate-500">آگهی های فعال</div>
                <div className="mt-1 text-base font-extrabold text-amber-600 tabular-nums">
                  {formatNumberFa(deleteDeps.activePropertiesCount)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
                <div className="text-[11px] text-slate-500">سوابق کد صادرشده</div>
                <div className="mt-1 text-base font-extrabold text-slate-700 tabular-nums dark:text-slate-300">
                  {formatNumberFa(deleteDeps.registryCount)}
                </div>
              </div>
            </div>

            {deleteDeps.linkedProperties.length > 0 && (
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <div className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                  نمونه آگهی های دارای این کدگذاری:
                </div>
                <div className="max-h-36 space-y-1.5 overflow-y-auto text-xs">
                  {deleteDeps.linkedProperties.slice(0, 8).map((prop) => (
                    <div
                      key={prop.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 dark:bg-[#060F1D]"
                    >
                      <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                        {prop.title}
                      </span>
                      <span dir="ltr" className="shrink-0 font-mono text-[11px] font-bold text-[#C59B27]">
                        {prop.code}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {deleteDeps.totalPropertiesCount > 0 ? (
              <div className="space-y-3 rounded-xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/30 dark:text-rose-200">
                <div className="flex items-start gap-2 font-bold">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <span>
                    هشدار وابستگی: این کدگذاری در {formatNumberFa(deleteDeps.totalPropertiesCount)} آگهی استفاده شده است. برای جلوگیری از حذف ناخواسته، توصیه می شود آن را غیرفعال کنید.
                  </span>
                </div>
                <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-rose-200 bg-white/80 p-2.5 text-slate-800 dark:border-rose-800/60 dark:bg-[#0B172A] dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={confirmSafeDetach}
                    onChange={(e) => setConfirmSafeDetach(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-rose-600"
                  />
                  <span>
                    آگاهانه تایید می کنم کدگذاری حذف شود و کدهای صادرشده برای آگهی های فعلی و تاریخچه دست نخورده باقی بمانند.
                  </span>
                </label>
              </div>
            ) : (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  آیا از حذف دائمی کدگذاری <strong>{deleteTarget.title}</strong> ({toPersianDigits(deleteTarget.prefix)}) اطمینان دارید؟ تاریخچه کدهای قبلی برای امنیت همچنان حفظ خواهد شد.
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteTarget(null)}
                disabled={deleteSubmitting}
              >
                انصراف
              </Button>
              {deleteDeps.totalPropertiesCount > 0 && deleteTarget.isActive && (
                <Button
                  type="button"
                  variant="secondary"
                  isLoading={deleteSubmitting}
                  onClick={() => void handleDeactivateInsteadOfDelete()}
                >
                  غیرفعال سازی امن (پیشنهادی)
                </Button>
              )}
              <Button
                type="button"
                className="bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-45"
                disabled={deleteDeps.totalPropertiesCount > 0 && !confirmSafeDetach}
                isLoading={deleteSubmitting}
                onClick={() => void handleConfirmDeleteRule()}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deleteDeps.totalPropertiesCount > 0 ? 'حذف ایمن با حفظ کد آگهی ها' : 'تایید و حذف کدگذاری'}
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Modal 4: Create / Edit Coding Template */}
      <Dialog
        open={templateModalOpen}
        onClose={() => !templateSubmitting && setTemplateModalOpen(false)}
        title={editingTemplate ? `ویرایش قالب «${editingTemplate.name}»` : 'افزودن قالب کدگذاری جدید'}
        description="قالب های قابل استفاده مجدد برای ساخت سریع کدگذاری های استاندارد و سال محور."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveTemplateSubmit} className="max-h-[75vh] space-y-4 overflow-y-auto pl-1">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-[#060F1D]">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              پیش نمایش زنده نمونه خروجی قالب:
            </span>
            <span
              dir="ltr"
              className="rounded-lg bg-[#0B1F3A] px-3 py-1.5 font-mono text-sm font-extrabold text-[#D4AF37]"
            >
              {templateLivePreview}
            </span>
          </div>

          <Input
            label="نام قالب کدگذاری"
            placeholder="مثال: کدگذاری سال محور املاک اداری"
            value={templateForm.name}
            onChange={(e) => setTemplateForm((prev) => ({ ...prev, name: e.target.value }))}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label="پیشوند پیشنهادی"
              dir="ltr"
              value={templateForm.prefixSuggestion}
              onChange={(e) =>
                setTemplateForm((prev) => ({
                  ...prev,
                  prefixSuggestion: e.target.value.toUpperCase(),
                }))
              }
            />
            <Input
              label="عنوان نوع ملک پیشنهادی"
              value={templateForm.titleSuggestion}
              onChange={(e) =>
                setTemplateForm((prev) => ({ ...prev, titleSuggestion: e.target.value }))
              }
            />
            <Input
              label="شناسه دسته پیشنهادی"
              dir="ltr"
              value={templateForm.categorySlug}
              onChange={(e) =>
                setTemplateForm((prev) => ({ ...prev, categorySlug: e.target.value }))
              }
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <Select
              label="الگوی آماده"
              value={
                PATTERN_PRESETS.some((p) => p.value === templateForm.pattern)
                  ? templateForm.pattern
                  : 'custom'
              }
              onChange={(e) => {
                if (e.target.value === 'custom') return;
                const val = e.target.value;
                setTemplateForm((prev) => ({
                  ...prev,
                  pattern: val,
                  includeYear: val.includes('{YEAR}'),
                }));
              }}
            >
              {PATTERN_PRESETS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
              {!PATTERN_PRESETS.some((p) => p.value === templateForm.pattern) && (
                <option value="custom">ساختار سفارشی</option>
              )}
            </Select>
            <Select
              label="جداکننده"
              value={templateForm.separator}
              onChange={(e) =>
                setTemplateForm((prev) => ({ ...prev, separator: e.target.value }))
              }
            >
              {SEPARATOR_OPTIONS.map((s) => (
                <option key={s.label} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
            <Input
              label="تعداد ارقام"
              type="number"
              min={3}
              max={8}
              dir="ltr"
              value={templateForm.digitsCount}
              onChange={(e) =>
                setTemplateForm((prev) => ({ ...prev, digitsCount: e.target.value }))
              }
            />
            <Input
              label="شماره شروع"
              type="number"
              min={1}
              dir="ltr"
              value={templateForm.startSequence}
              onChange={(e) =>
                setTemplateForm((prev) => ({ ...prev, startSequence: e.target.value }))
              }
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="فرمول ساختار"
              dir="ltr"
              value={templateForm.pattern}
              onChange={(e) =>
                setTemplateForm((prev) => ({
                  ...prev,
                  pattern: e.target.value.toUpperCase(),
                }))
              }
            />
            <Input
              label="پسوند اختیاری"
              dir="ltr"
              value={templateForm.suffix}
              onChange={(e) =>
                setTemplateForm((prev) => ({ ...prev, suffix: e.target.value.toUpperCase() }))
              }
            />
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <Switch
              checked={templateForm.includeYear}
              onChange={(checked) =>
                setTemplateForm((prev) => ({
                  ...prev,
                  includeYear: checked,
                  pattern:
                    checked && !prev.pattern.includes('{YEAR}')
                      ? '{PREFIX}{SEP}{YEAR}{SEP}{SEQ}'
                      : !checked
                        ? prev.pattern.replace('{YEAR}{SEP}', '').replace('{SEP}{YEAR}', '').replace('{YEAR}', '')
                        : prev.pattern,
                }))
              }
              label="شامل سال شمسی"
            />
            <Switch
              checked={templateForm.isActive}
              onChange={(checked) => setTemplateForm((prev) => ({ ...prev, isActive: checked }))}
              label="نمایش در لیست قالب های آماده"
            />
          </div>

          <Textarea
            label="توضیحات قالب"
            rows={2}
            value={templateForm.description}
            onChange={(e) =>
              setTemplateForm((prev) => ({ ...prev, description: e.target.value }))
            }
          />

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              onClick={() => setTemplateModalOpen(false)}
              disabled={templateSubmitting}
            >
              انصراف
            </Button>
            <Button type="submit" isLoading={templateSubmitting}>
              {editingTemplate ? 'ذخیره تغییرات قالب' : 'افزودن قالب'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Modal 5: Confirm Delete Template */}
      <Dialog
        open={Boolean(deleteTemplateTarget)}
        onClose={() => !deleteTemplateSubmitting && setDeleteTemplateTarget(null)}
        title="حذف قالب کدگذاری"
        description="قالب انتخاب شده از فهرست قالب های آماده حذف خواهد شد."
        maxWidthClass="max-w-md"
      >
        {deleteTemplateTarget && (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              آیا از حذف قالب <strong>«{deleteTemplateTarget.name}»</strong> مطمئن هستید؟ کدگذاری هایی که قبلا از روی این قالب ساخته شده اند به کار خود ادامه می دهند.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteTemplateTarget(null)}
                disabled={deleteTemplateSubmitting}
              >
                انصراف
              </Button>
              <Button
                type="button"
                className="bg-rose-600 text-white hover:bg-rose-700"
                isLoading={deleteTemplateSubmitting}
                onClick={() => void handleConfirmDeleteTemplate()}
              >
                <Trash2 className="h-3.5 w-3.5" />
                حذف قالب
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </AdminLayout>
  );
}
