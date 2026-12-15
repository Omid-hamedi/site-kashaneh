import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  CalendarClock,
  CheckCircle2,
  Edit3,
  Eye,
  Filter,
  Megaphone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import { SeoHead } from '../../components/seo/SeoHead';
import { AnnouncementSurface } from '../../components/ui/AnnouncementRenderer';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Dialog, Switch } from '../../components/ui/Dialog';
import { Input, Select, Textarea } from '../../components/ui/FormControls';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useSiteExperience } from '../../contexts/SiteExperienceContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDateTimeFa, formatNumberFa, toPersianDigits } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  AnnouncementAppearanceTheme,
  AnnouncementAudience,
  AnnouncementBehaviorMode,
  AnnouncementCatalog,
  AnnouncementDisplayMode,
  AnnouncementMessage,
  AnnouncementPublishStatus,
  AnnouncementType,
  AnnouncementWritePayload,
} from '../../types/kashaneh';

const FALLBACK_CATALOG: AnnouncementCatalog = {
  messageTypes: [
    { key: 'announcement', label: 'اطلاعیه' },
    { key: 'tutorial', label: 'آموزش' },
    { key: 'warning', label: 'هشدار' },
    { key: 'site_update', label: 'به روزرسانی سایت' },
  ],
  displayModes: [
    { key: 'top_bar', label: 'نوار اطلاع رسانی بالای صفحه' },
    { key: 'inline_card', label: 'کارت اطلاعیه داخل صفحه' },
    { key: 'floating_modal', label: 'پنجره شناور' },
    { key: 'tutorial_box', label: 'پیام آموزشی' },
  ],
  appearanceThemes: [
    { key: 'auto', label: 'خودکار بر اساس نوع پیام' },
    { key: 'navy', label: 'آبی تیره کاشانه' },
    { key: 'gold', label: 'طلایی کاشانه' },
    { key: 'emerald', label: 'سبز تایید' },
    { key: 'amber', label: 'کهربایی هشدار' },
    { key: 'rose', label: 'قرمز مهم' },
    { key: 'sky', label: 'آبی آموزشی' },
  ],
  audiences: [
    { key: 'all', label: 'همه کاربران' },
    { key: 'authenticated', label: 'فقط کاربران واردشده' },
    { key: 'guests', label: 'فقط کاربران مهمان' },
    { key: 'admins', label: 'مدیران پنل' },
  ],
  behaviors: [
    { key: 'dismiss_forever', label: 'بستن دائمی برای کاربر تا انتشار نسخه جدید' },
    { key: 'reshow_next_visit', label: 'نمایش مجدد در بازدیدهای بعدی' },
  ],
  targetPages: [
    { key: 'all_public', label: 'همه صفحات عمومی سایت', scope: 'public' },
    { key: 'home', label: 'صفحه اصلی', scope: 'public' },
    { key: 'properties', label: 'فهرست املاک', scope: 'public' },
    { key: 'special_properties', label: 'ملک های ویژه', scope: 'public' },
    { key: 'property_detail', label: 'جزئیات ملک', scope: 'public' },
    { key: 'submit_ad', label: 'ثبت آگهی مشتری', scope: 'public' },
    { key: 'chatbot', label: 'چت بات هوشمند', scope: 'public' },
    { key: 'tools', label: 'ابزارهای محاسبه و کمیسیون', scope: 'public' },
    { key: 'about', label: 'درباره ما', scope: 'public' },
    { key: 'contact', label: 'تماس با ما', scope: 'public' },
    { key: 'favorites_compare', label: 'علاقه مندی ها و مقایسه', scope: 'public' },
    { key: 'my_requests', label: 'درخواست های من', scope: 'public' },
    { key: 'login', label: 'ورود و ثبت نام', scope: 'public' },
    { key: 'admin_all', label: 'همه صفحات پنل مدیریت', scope: 'admin' },
  ],
};

function toLocalInputValue(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function localInputToIso(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function statusBadgeMeta(status: AnnouncementPublishStatus): {
  label: string;
  variant: 'success' | 'warning' | 'danger' | 'neutral';
} {
  switch (status) {
    case 'active':
      return { label: 'فعال و منتشر شده', variant: 'success' };
    case 'scheduled':
      return { label: 'زمان بندی شده', variant: 'warning' };
    case 'expired':
      return { label: 'منقضی شده', variant: 'danger' };
    case 'inactive':
    default:
      return { label: 'غیرفعال', variant: 'neutral' };
  }
}

interface MessageFormState {
  title: string;
  body: string;
  messageType: AnnouncementType;
  displayMode: AnnouncementDisplayMode;
  appearanceTheme: AnnouncementAppearanceTheme;
  ctaLabel: string;
  ctaUrl: string;
  isActive: boolean;
  startsAtInput: string;
  endsAtInput: string;
  priority: number;
  targetPages: string[];
  audience: AnnouncementAudience;
  behaviorMode: AnnouncementBehaviorMode;
  dismissible: boolean;
}

const EMPTY_FORM: MessageFormState = {
  title: '',
  body: '',
  messageType: 'announcement',
  displayMode: 'inline_card',
  appearanceTheme: 'auto',
  ctaLabel: '',
  ctaUrl: '',
  isActive: true,
  startsAtInput: '',
  endsAtInput: '',
  priority: 50,
  targetPages: ['all_public'],
  audience: 'all',
  behaviorMode: 'dismiss_forever',
  dismissible: true,
};

export function AdminMessagesPage() {
  const { showToast } = useToast();
  const { refreshMessages } = useSiteExperience();

  const [messages, setMessages] = useState<AnnouncementMessage[]>([]);
  const [catalog, setCatalog] = useState<AnnouncementCatalog>(FALLBACK_CATALOG);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [modeFilter, setModeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingMsg, setEditingMsg] = useState<AnnouncementMessage | null>(null);
  const [form, setForm] = useState<MessageFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [previewMsg, setPreviewMsg] = useState<AnnouncementMessage | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AnnouncementMessage | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await kashanehApi.listAdminMessages();
      setMessages(res.results);
      if (res.catalog.targetPages.length > 0) {
        setCatalog(res.catalog);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت فهرست پیام ها');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  const filteredMessages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return messages.filter((msg) => {
      if (q && !msg.title.toLowerCase().includes(q) && !msg.body.toLowerCase().includes(q)) {
        return false;
      }
      if (typeFilter && msg.messageType !== typeFilter) return false;
      if (modeFilter && msg.displayMode !== modeFilter) return false;
      if (statusFilter && msg.publishStatus !== statusFilter) return false;
      return true;
    });
  }, [messages, search, typeFilter, modeFilter, statusFilter]);

  const stats = useMemo(() => {
    const total = messages.length;
    const activeCount = messages.filter((m) => m.publishStatus === 'active').length;
    const scheduledCount = messages.filter((m) => m.publishStatus === 'scheduled').length;
    const totalViews = messages.reduce((sum, m) => sum + (m.viewCount || 0), 0);
    const totalDismisses = messages.reduce((sum, m) => sum + (m.dismissCount || 0), 0);
    return { total, activeCount, scheduledCount, totalViews, totalDismisses };
  }, [messages]);

  const openCreateModal = () => {
    setEditingMsg(null);
    setForm(EMPTY_FORM);
    setEditorOpen(true);
  };

  const openEditModal = (msg: AnnouncementMessage) => {
    setEditingMsg(msg);
    setForm({
      title: msg.title,
      body: msg.body,
      messageType: msg.messageType,
      displayMode: msg.displayMode,
      appearanceTheme: msg.appearanceTheme,
      ctaLabel: msg.ctaLabel,
      ctaUrl: msg.ctaUrl,
      isActive: msg.isActive,
      startsAtInput: toLocalInputValue(msg.startsAt),
      endsAtInput: toLocalInputValue(msg.endsAt),
      priority: msg.priority,
      targetPages: msg.targetPages.length > 0 ? msg.targetPages : ['all_public'],
      audience: msg.audience,
      behaviorMode: msg.behaviorMode,
      dismissible: msg.dismissible,
    });
    setEditorOpen(true);
  };

  const toggleTargetPage = (key: string) => {
    setForm((prev) => {
      const exists = prev.targetPages.includes(key);
      const next = exists
        ? prev.targetPages.filter((k) => k !== key)
        : [...prev.targetPages, key];
      return { ...prev, targetPages: next };
    });
  };

  const applySchedulePreset = (days: number | null) => {
    if (days === null) {
      setForm((prev) => ({ ...prev, startsAtInput: '', endsAtInput: '' }));
      return;
    }
    const start = new Date();
    const end = new Date(start.getTime() + days * 86400 * 1000);
    setForm((prev) => ({
      ...prev,
      startsAtInput: toLocalInputValue(start.toISOString()),
      endsAtInput: toLocalInputValue(end.toISOString()),
    }));
  };

  const previewDraftMessage = useMemo<AnnouncementMessage>(
    () => ({
      id: editingMsg?.id || 'draft-preview',
      title: form.title.trim() || 'عنوان نمونه اطلاعیه کاشانه',
      body:
        form.body.trim() ||
        'متن کامل پیام، اطلاعیه یا آموزش در این بخش به صورت زنده پیش نمایش می شود.',
      messageType: form.messageType,
      displayMode: form.displayMode,
      appearanceTheme: form.appearanceTheme,
      ctaLabel: form.ctaLabel.trim(),
      ctaUrl: form.ctaUrl.trim() || (form.ctaLabel.trim() ? '/properties' : ''),
      isActive: form.isActive,
      startsAt: localInputToIso(form.startsAtInput),
      endsAt: localInputToIso(form.endsAtInput),
      priority: Number(form.priority) || 50,
      targetPages: form.targetPages,
      audience: form.audience,
      behaviorMode: form.behaviorMode,
      dismissible: form.dismissible,
      version: editingMsg?.version ?? 1,
      viewCount: editingMsg?.viewCount ?? 0,
      dismissCount: editingMsg?.dismissCount ?? 0,
      publishStatus: 'active',
      createdByLabel: editingMsg?.createdByLabel || 'مدیر',
      createdAt: editingMsg?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }),
    [editingMsg, form]
  );

  const handleSave = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!form.title.trim()) {
      showToast('وارد کردن عنوان پیام الزامی است.', 'error');
      return;
    }
    if (!form.body.trim()) {
      showToast('وارد کردن متن پیام الزامی است.', 'error');
      return;
    }
    if (form.targetPages.length === 0) {
      showToast('حداقل یک صفحه هدف برای نمایش پیام انتخاب کنید.', 'error');
      return;
    }

    const payload: AnnouncementWritePayload = {
      title: form.title.trim(),
      body: form.body.trim(),
      messageType: form.messageType,
      displayMode: form.displayMode,
      appearanceTheme: form.appearanceTheme,
      ctaLabel: form.ctaLabel.trim(),
      ctaUrl: form.ctaUrl.trim(),
      isActive: form.isActive,
      startsAt: localInputToIso(form.startsAtInput),
      endsAt: localInputToIso(form.endsAtInput),
      priority: Math.max(1, Math.min(999, Number(form.priority) || 10)),
      targetPages: form.targetPages,
      audience: form.audience,
      behaviorMode: form.behaviorMode,
      dismissible: form.dismissible,
    };

    setSaving(true);
    try {
      if (editingMsg) {
        const updated = await kashanehApi.updateAdminMessage(editingMsg.id, payload);
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        showToast('پیام با موفقیت ویرایش و ذخیره شد.', 'success');
      } else {
        const created = await kashanehApi.createAdminMessage(payload);
        setMessages((prev) => [created, ...prev]);
        showToast('پیام جدید ایجاد و منتشر شد.', 'success');
      }
      refreshMessages();
      setEditorOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره پیام', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (msg: AnnouncementMessage) => {
    setBusyId(msg.id);
    try {
      const updated = await kashanehApi.updateAdminMessage(msg.id, {
        isActive: !msg.isActive,
      });
      setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      refreshMessages();
      showToast(
        updated.isActive ? 'پیام فعال شد.' : 'پیام به صورت موقت غیرفعال شد.',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر وضعیت پیام', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRepublish = async (msg: AnnouncementMessage) => {
    setBusyId(msg.id);
    try {
      const updated = await kashanehApi.republishAdminMessage(msg.id);
      setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      refreshMessages();
      showToast(
        `نسخه ${toPersianDigits(updated.version)} پیام منتشر شد و برای همه کاربران دوباره نمایش داده می شود.`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در انتشار مجدد پیام', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await kashanehApi.deleteAdminMessage(deleteTarget.id);
      setMessages((prev) => prev.filter((m) => m.id !== deleteTarget.id));
      refreshMessages();
      setDeleteTarget(null);
      showToast('پیام با موفقیت حذف شد.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در حذف پیام', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const labelLookup = useCallback(
    (list: Array<{ key: string; label: string }>, key: string) =>
      list.find((i) => i.key === key)?.label || key,
    []
  );

  return (
    <AdminLayout
      title="مدیریت پیام ها و اطلاعیه ها"
      breadcrumb="مدیریت پیام ها"
    >
      <SeoHead
        title="مدیریت پیام ها و اطلاعیه ها"
        description="ایجاد، زمان بندی و انتشار اطلاعیه ها و راهنماهای آموزشی سایت املاک کاشانه"
      />

      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-[#C59B27]">
              <Megaphone className="h-4 w-4" />
              <span>اطلاع رسانی و آموزش هدفمند کاربران</span>
            </div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
              مدیریت پیام ها، اطلاعیه ها و آموزش ها
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              انتشار نوار خبر، کارت راهنما یا پنجره اطلاع رسانی با جداسازی کامل بستن پیام برای هر کاربر و مهمان.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="secondary"
              onClick={() => void loadMessages()}
              disabled={loading}
              className="gap-1.5"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span>بروزرسانی</span>
            </Button>
            <Button type="button" onClick={openCreateModal} className="gap-1.5">
              <Plus className="h-4 w-4" />
              <span>ایجاد پیام جدید</span>
            </Button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>کل پیام های ثبت شده</span>
              <Bell className="h-4 w-4 text-[#C59B27]" />
            </div>
            <p className="mt-2 text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
              {formatNumberFa(stats.total)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>در حال نمایش فعال</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatNumberFa(stats.activeCount)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>زمان بندی شده</span>
              <CalendarClock className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold tabular-nums text-amber-700 dark:text-amber-400">
              {formatNumberFa(stats.scheduledCount)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>بازدید / بستن</span>
              <BarChart3 className="h-4 w-4 text-sky-600" />
            </div>
            <p className="mt-2 text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">
              {formatNumberFa(stats.totalViews)} / {formatNumberFa(stats.totalDismisses)}
            </p>
          </div>
        </div>

        {/* Filters */}
        <AdminSection
          title="جستجو و فیلتر اطلاعیه ها"
          description="فیلتر بر اساس عنوان، نوع پیام، مدل نمایش و وضعیت انتشار."
          icon={<Filter className="h-4 w-4" />}
          persistKey="messages_filters"
          variant="slate"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute right-3 top-3.5 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="جستجو در عنوان یا متن پیام..."
                className="pr-9"
              />
            </div>
            <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">همه انواع پیام</option>
              {catalog.messageTypes.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </Select>
            <Select value={modeFilter} onChange={(e) => setModeFilter(e.target.value)}>
              <option value="">همه مدل های نمایش</option>
              {catalog.displayModes.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </Select>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">همه وضعیت های انتشار</option>
              <option value="active">فعال و منتشر شده</option>
              <option value="scheduled">زمان بندی شده</option>
              <option value="expired">منقضی شده</option>
              <option value="inactive">غیرفعال</option>
            </Select>
          </div>
        </AdminSection>

        {/* Content */}
        <AdminSection
          title="فهرست پیام ها و اطلاعیه های منتشر شده"
          description="مدیریت وضعیت نمایش، پیش نمایش، ویرایش، انتشار مجدد و آمار هر اطلاعیه."
          icon={<Megaphone className="h-4 w-4" />}
          badge={
            <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums dark:bg-slate-800 dark:text-slate-200">
              {formatNumberFa(filteredMessages.length)} پیام
            </span>
          }
          persistKey="messages_directory"
          variant="default"
        >
        {loading ? (
          <TableSkeleton rows={5} />
        ) : error ? (
          <ErrorState description={error} onRetry={() => void loadMessages()} />
        ) : filteredMessages.length === 0 ? (
          <EmptyState
            title="هیچ پیامی مطابق فیلترها پیدا نشد"
            description="اولین اطلاعیه، هشدار یا راهنمای آموزشی خود را برای نمایش در سایت یا پنل مدیریت بسازید."
            actionLabel="ایجاد اولین پیام"
            onAction={openCreateModal}
          />
        ) : (
          <div className="space-y-3">
            {filteredMessages.map((msg) => {
              const statusMeta = statusBadgeMeta(msg.publishStatus);
              const isBusy = busyId === msg.id;
              return (
                <div
                  key={msg.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                        <Badge variant="neutral">
                          {labelLookup(catalog.messageTypes, msg.messageType)}
                        </Badge>
                        <Badge variant="gold">
                          {labelLookup(catalog.displayModes, msg.displayMode)}
                        </Badge>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          اولویت {toPersianDigits(msg.priority)}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          نسخه {toPersianDigits(msg.version)}
                        </span>
                      </div>

                      <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                        {msg.title}
                      </h3>
                      <p className="line-clamp-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                        {msg.body}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs text-slate-500 dark:text-slate-400">
                        <span>
                          مخاطب:{' '}
                          <strong className="text-slate-700 dark:text-slate-200">
                            {labelLookup(catalog.audiences, msg.audience)}
                          </strong>
                        </span>
                        <span>
                          صفحات هدف:{' '}
                          <strong className="text-slate-700 dark:text-slate-200">
                            {msg.targetPages
                              .slice(0, 3)
                              .map((k) => labelLookup(catalog.targetPages, k))
                              .join('، ')}
                            {msg.targetPages.length > 3
                              ? ` و ${toPersianDigits(msg.targetPages.length - 3)} صفحه دیگر`
                              : ''}
                          </strong>
                        </span>
                        <span className="tabular-nums">
                          بازدید: <strong>{formatNumberFa(msg.viewCount)}</strong>
                        </span>
                        <span className="tabular-nums">
                          بسته شده: <strong>{formatNumberFa(msg.dismissCount)}</strong>
                        </span>
                        {msg.startsAt && <span>شروع: {formatDateTimeFa(msg.startsAt)}</span>}
                        {msg.endsAt && <span>پایان: {formatDateTimeFa(msg.endsAt)}</span>}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 lg:w-auto lg:flex-col lg:items-end lg:border-t-0 lg:pt-0 dark:border-slate-800">
                      <Switch
                        checked={msg.isActive}
                        disabled={isBusy}
                        onChange={() => void handleToggleActive(msg)}
                        label={msg.isActive ? 'فعال' : 'غیرفعال'}
                      />

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setPreviewMsg(msg)}
                          className="gap-1"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>پیش نمایش</span>
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => openEditModal(msg)}
                          className="gap-1"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>ویرایش</span>
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => void handleRepublish(msg)}
                          className="gap-1"
                          title="افزایش نسخه و نمایش مجدد به کاربرانی که نسخه قبلی را بسته بودند"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>انتشار مجدد</span>
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => setDeleteTarget(msg)}
                          aria-label="حذف پیام"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        </AdminSection>
      </div>

      {/* Create / Edit Modal with Live Preview */}
      <Dialog
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingMsg ? 'ویرایش پیام و تنظیمات نمایش' : 'ایجاد پیام، اطلاعیه یا آموزش جدید'}
        description="تنظیم ظاهر، صفحات هدف، زمان بندی و پیش نمایش زنده پیش از انتشار"
        maxWidthClass="max-w-4xl max-h-[92vh] overflow-y-auto"
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
          {/* Live Preview Surface */}
          <div className="rounded-xl border border-dashed border-[#C59B27]/50 bg-slate-50/80 p-3.5 dark:border-[#C59B27]/40 dark:bg-slate-950/60">
            <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#C59B27]" />
                <span>پیش نمایش زنده در سایت / پنل</span>
              </span>
              <span className="text-[11px] font-normal text-slate-500">
                {labelLookup(catalog.displayModes, form.displayMode)}
              </span>
            </div>
            <AnnouncementSurface
              message={previewDraftMessage}
              isPreview
              onClose={() => undefined}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Input
              label="عنوان پیام"
              required
              maxLength={180}
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="مثال: اطلاعیه ساعات کاری جدید دفتر تبریز"
            />
            <Input
              label="اولویت نمایش (۱ تا ۹۹۹ - عدد بزرگ تر بالاتر است)"
              type="number"
              min={1}
              max={999}
              value={form.priority}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, priority: Number(e.target.value) || 1 }))
              }
            />
          </div>

          <Textarea
            label="متن کامل پیام یا راهنما"
            required
            rows={3}
            maxLength={4000}
            value={form.body}
            onChange={(e) => setForm((prev) => ({ ...prev, body: e.target.value }))}
            placeholder="متن پیام اطلاع رسانی، نکته آموزشی یا هشدار مورد نظر خود را بنویسید..."
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Select
              label="نوع پیام"
              value={form.messageType}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, messageType: e.target.value as AnnouncementType }))
              }
            >
              {catalog.messageTypes.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </Select>

            <Select
              label="مدل نمایش"
              value={form.displayMode}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  displayMode: e.target.value as AnnouncementDisplayMode,
                }))
              }
            >
              {catalog.displayModes.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </Select>

            <Select
              label="تم رنگی و ظاهر"
              value={form.appearanceTheme}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  appearanceTheme: e.target.value as AnnouncementAppearanceTheme,
                }))
              }
            >
              {catalog.appearanceThemes.map((th) => (
                <option key={th.key} value={th.key}>
                  {th.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Input
              label="متن دکمه اقدام (اختیاری)"
              maxLength={80}
              value={form.ctaLabel}
              onChange={(e) => setForm((prev) => ({ ...prev, ctaLabel: e.target.value }))}
              placeholder="مثال: مشاهده فایل های ویژه"
            />
            <Input
              label="لینک دکمه (اختیاری - مسیر داخلی /... یا https://...)"
              maxLength={320}
              dir="ltr"
              value={form.ctaUrl}
              onChange={(e) => setForm((prev) => ({ ...prev, ctaUrl: e.target.value }))}
              placeholder="/properties/special"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Select
              label="مخاطب هدف"
              value={form.audience}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, audience: e.target.value as AnnouncementAudience }))
              }
            >
              {catalog.audiences.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.label}
                </option>
              ))}
            </Select>

            <Select
              label="رفتار پس از بستن توسط کاربر"
              value={form.behaviorMode}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  behaviorMode: e.target.value as AnnouncementBehaviorMode,
                }))
              }
            >
              {catalog.behaviors.map((b) => (
                <option key={b.key} value={b.key}>
                  {b.label}
                </option>
              ))}
            </Select>
          </div>

          {/* Target Pages */}
          <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                انتخاب صفحات نمایش پیام
              </span>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({ ...prev, targetPages: ['all_public'] }))
                }
                className="text-xs font-semibold text-[#C59B27] hover:underline"
              >
                همه صفحات عمومی سایت
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
              {catalog.targetPages.map((pg) => {
                const checked = form.targetPages.includes(pg.key);
                return (
                  <label
                    key={pg.key}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition ${
                      checked
                        ? 'border-[#C59B27] bg-[#C59B27]/10 font-bold text-slate-900 dark:text-white'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTargetPage(pg.key)}
                      className="accent-[#0B1F3A]"
                    />
                    <span>{pg.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Scheduling */}
          <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                زمان بندی انتشار (اختیاری)
              </span>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => applySchedulePreset(7)}
                  className="rounded-md bg-slate-100 px-2 py-1 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                >
                  ۷ روز آینده
                </button>
                <button
                  type="button"
                  onClick={() => applySchedulePreset(30)}
                  className="rounded-md bg-slate-100 px-2 py-1 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                >
                  ۳۰ روز آینده
                </button>
                <button
                  type="button"
                  onClick={() => applySchedulePreset(null)}
                  className="rounded-md bg-slate-100 px-2 py-1 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                >
                  بدون محدودیت زمانی
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Input
                label="زمان شروع انتشار"
                type="datetime-local"
                dir="ltr"
                value={form.startsAtInput}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, startsAtInput: e.target.value }))
                }
              />
              <Input
                label="زمان پایان انتشار"
                type="datetime-local"
                dir="ltr"
                value={form.endsAtInput}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, endsAtInput: e.target.value }))
                }
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <Switch
              checked={form.isActive}
              onChange={(val) => setForm((prev) => ({ ...prev, isActive: val }))}
              label="فعال و آماده نمایش"
            />
            <Switch
              checked={form.dismissible}
              onChange={(val) => setForm((prev) => ({ ...prev, dismissible: val }))}
              label="اجازه بستن پیام توسط کاربر (دکمه X)"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <Button type="button" variant="secondary" onClick={() => setEditorOpen(false)}>
              انصراف
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'در حال ذخیره...' : editingMsg ? 'ذخیره تغییرات پیام' : 'انتشار پیام'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Preview Dialog for existing row */}
      <Dialog
        open={Boolean(previewMsg)}
        onClose={() => setPreviewMsg(null)}
        title="پیش نمایش پیام انتخاب شده"
        maxWidthClass="max-w-2xl"
      >
        {previewMsg && (
          <div className="space-y-4">
            <AnnouncementSurface
              message={previewMsg}
              isPreview
              onClose={() => setPreviewMsg(null)}
            />
            <div className="flex justify-end">
              <Button type="button" variant="secondary" onClick={() => setPreviewMsg(null)}>
                بستن پیش نمایش
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="حذف پیام اطلاع رسانی"
        description={
          deleteTarget
            ? `آیا از حذف دائمی پیام «${deleteTarget.title}» مطمئن هستید؟`
            : undefined
        }
      >
        <div className="flex justify-end gap-2.5 pt-2">
          <Button type="button" variant="secondary" onClick={() => setDeleteTarget(null)}>
            انصراف
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={deleting}
            onClick={() => void handleDeleteConfirm()}
          >
            {deleting ? 'در حال حذف...' : 'بله، حذف شود'}
          </Button>
        </div>
      </Dialog>
    </AdminLayout>
  );
}
