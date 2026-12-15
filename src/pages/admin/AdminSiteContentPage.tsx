import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  ExternalLink,
  FileText,
  HelpCircle,
  Plus,
  Scale,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Dialog, Switch } from '../../components/ui/Dialog';
import { Input } from '../../components/ui/FormControls';
import { SafeFormattedContent } from '../../components/ui/SafeFormattedContent';
import { SafeRichTextEditor } from '../../components/ui/SafeRichTextEditor';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDateTimeFa } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { LegalContentSection, LegalDocType, ManagedFaqItem } from '../../types/kashaneh';

interface FaqFormState {
  id: string | null;
  category: string;
  question: string;
  answer: string;
  isActive: boolean;
}

interface LegalFormState {
  id: string | null;
  docType: LegalDocType;
  title: string;
  summary: string;
  content: string;
  versionLabel: string;
  isActive: boolean;
}

const EMPTY_FAQ_FORM: FaqFormState = {
  id: null,
  category: 'عمومی',
  question: '',
  answer: '',
  isActive: true,
};

const EMPTY_LEGAL_FORM: LegalFormState = {
  id: null,
  docType: 'privacy',
  title: '',
  summary: '',
  content: '',
  versionLabel: 'آذر ۱۴۰۴',
  isActive: true,
};

export function AdminSiteContentPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('content');
  const { showToast } = useToast();

  const [faqs, setFaqs] = useState<ManagedFaqItem[]>([]);
  const [privacySections, setPrivacySections] = useState<LegalContentSection[]>([]);
  const [termsSections, setTermsSections] = useState<LegalContentSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [faqDialogOpen, setFaqDialogOpen] = useState(false);
  const [faqForm, setFaqForm] = useState<FaqFormState>(EMPTY_FAQ_FORM);
  const [savingFaq, setSavingFaq] = useState(false);

  const [legalDialogOpen, setLegalDialogOpen] = useState(false);
  const [legalForm, setLegalForm] = useState<LegalFormState>(EMPTY_LEGAL_FORM);
  const [savingLegal, setSavingLegal] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'faq' | 'legal';
    id: string;
    label: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [faqRows, legalRows] = await Promise.all([
        kashanehApi.listAdminFaqs(),
        kashanehApi.listAdminLegalSections(),
      ]);
      setFaqs([...faqRows].sort((a, b) => a.sortOrder - b.sortOrder));
      setPrivacySections(
        legalRows.filter((i) => i.docType === 'privacy').sort((a, b) => a.sortOrder - b.sortOrder)
      );
      setTermsSections(
        legalRows.filter((i) => i.docType === 'terms').sort((a, b) => a.sortOrder - b.sortOrder)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت محتوای سایت');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const openCreateFaq = () => {
    setFaqForm(EMPTY_FAQ_FORM);
    setFaqDialogOpen(true);
  };

  const openEditFaq = (item: ManagedFaqItem) => {
    setFaqForm({
      id: item.id,
      category: item.category,
      question: item.question,
      answer: item.answer,
      isActive: item.isActive,
    });
    setFaqDialogOpen(true);
  };

  const handleSaveFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    if (!faqForm.question.trim() || !faqForm.answer.trim()) {
      showToast('اطلاعات ناقص', 'عنوان پرسش و متن پاسخ هر دو الزامی هستند.', 'error');
      return;
    }
    setSavingFaq(true);
    try {
      if (faqForm.id) {
        const updated = await kashanehApi.updateAdminFaq(faqForm.id, {
          category: faqForm.category.trim() || 'عمومی',
          question: faqForm.question.trim(),
          answer: faqForm.answer.trim(),
          isActive: faqForm.isActive,
        });
        setFaqs((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
        showToast('ذخیره شد', 'سوال متداول ویرایش و در سایت منتشر شد.', 'success');
      } else {
        const created = await kashanehApi.createAdminFaq({
          category: faqForm.category.trim() || 'عمومی',
          question: faqForm.question.trim(),
          answer: faqForm.answer.trim(),
          isActive: faqForm.isActive,
        });
        setFaqs((prev) => [...prev, created].sort((a, b) => a.sortOrder - b.sortOrder));
        showToast('ثبت شد', 'سوال متداول جدید با موفقیت اضافه و منتشر شد.', 'success');
      }
      setFaqDialogOpen(false);
    } catch (err) {
      showToast('خطا در ذخیره', err instanceof Error ? err.message : 'ذخیره سوال انجام نشد.', 'error');
    } finally {
      setSavingFaq(false);
    }
  };

  const handleToggleFaqActive = async (item: ManagedFaqItem) => {
    if (!canManage) return;
    setBusyId(item.id);
    try {
      const updated = await kashanehApi.updateAdminFaq(item.id, { isActive: !item.isActive });
      setFaqs((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      showToast(
        'وضعیت تغییر کرد',
        updated.isActive ? 'سوال در صفحه عمومی فعال شد.' : 'سوال به حالت پیش نویس درآمد.',
        'success'
      );
    } catch (err) {
      showToast('خطا', err instanceof Error ? err.message : 'تغییر وضعیت انجام نشد.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveFaq = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= faqs.length) return;
    const next = [...faqs];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    setFaqs(next);
    try {
      const reordered = await kashanehApi.reorderAdminFaqs(next.map((i) => i.id));
      setFaqs(reordered);
    } catch (err) {
      showToast('خطا در مرتب سازی', err instanceof Error ? err.message : 'ترتیب ذخیره نشد.', 'error');
      void loadAll();
    }
  };

  const openCreateLegal = (docType: LegalDocType) => {
    setLegalForm({ ...EMPTY_LEGAL_FORM, docType });
    setLegalDialogOpen(true);
  };

  const openEditLegal = (item: LegalContentSection) => {
    setLegalForm({
      id: item.id,
      docType: item.docType,
      title: item.title,
      summary: item.summary,
      content: item.content,
      versionLabel: item.versionLabel || 'آذر ۱۴۰۴',
      isActive: item.isActive,
    });
    setLegalDialogOpen(true);
  };

  const handleSaveLegal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    if (!legalForm.title.trim() || !legalForm.content.trim()) {
      showToast('اطلاعات ناقص', 'عنوان بند و متن محتوا الزامی هستند.', 'error');
      return;
    }
    setSavingLegal(true);
    try {
      if (legalForm.id) {
        const updated = await kashanehApi.updateAdminLegalSection(legalForm.id, {
          docType: legalForm.docType,
          title: legalForm.title.trim(),
          summary: legalForm.summary.trim(),
          content: legalForm.content.trim(),
          versionLabel: legalForm.versionLabel.trim() || 'آذر ۱۴۰۴',
          isActive: legalForm.isActive,
        });
        const updater = (prev: LegalContentSection[]) =>
          prev.map((x) => (x.id === updated.id ? updated : x));
        if (updated.docType === 'privacy') setPrivacySections(updater);
        else setTermsSections(updater);
        showToast('ذخیره شد', 'بند محتوای سایت بروزرسانی و منتشر شد.', 'success');
      } else {
        const created = await kashanehApi.createAdminLegalSection({
          docType: legalForm.docType,
          title: legalForm.title.trim(),
          summary: legalForm.summary.trim(),
          content: legalForm.content.trim(),
          versionLabel: legalForm.versionLabel.trim() || 'آذر ۱۴۰۴',
          isActive: legalForm.isActive,
        });
        if (created.docType === 'privacy') {
          setPrivacySections((prev) => [...prev, created].sort((a, b) => a.sortOrder - b.sortOrder));
        } else {
          setTermsSections((prev) => [...prev, created].sort((a, b) => a.sortOrder - b.sortOrder));
        }
        showToast('ثبت شد', 'بند جدید با موفقیت اضافه و منتشر شد.', 'success');
      }
      setLegalDialogOpen(false);
    } catch (err) {
      showToast('خطا در ذخیره', err instanceof Error ? err.message : 'ذخیره انجام نشد.', 'error');
    } finally {
      setSavingLegal(false);
    }
  };

  const handleToggleLegalActive = async (item: LegalContentSection) => {
    if (!canManage) return;
    setBusyId(item.id);
    try {
      const updated = await kashanehApi.updateAdminLegalSection(item.id, {
        isActive: !item.isActive,
      });
      const updater = (prev: LegalContentSection[]) =>
        prev.map((x) => (x.id === updated.id ? updated : x));
      if (updated.docType === 'privacy') setPrivacySections(updater);
      else setTermsSections(updater);
      showToast(
        'وضعیت تغییر کرد',
        updated.isActive ? 'بند در صفحه عمومی فعال شد.' : 'بند به حالت غیرفعال درآمد.',
        'success'
      );
    } catch (err) {
      showToast('خطا', err instanceof Error ? err.message : 'تغییر وضعیت انجام نشد.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveLegal = async (docType: LegalDocType, index: number, direction: -1 | 1) => {
    const list = docType === 'privacy' ? privacySections : termsSections;
    const setList = docType === 'privacy' ? setPrivacySections : setTermsSections;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    const next = [...list];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    setList(next);
    try {
      const reordered = await kashanehApi.reorderAdminLegalSections(
        docType,
        next.map((i) => i.id)
      );
      setList(reordered.filter((i) => i.docType === docType));
    } catch (err) {
      showToast('خطا در مرتب سازی', err instanceof Error ? err.message : 'ترتیب ذخیره نشد.', 'error');
      void loadAll();
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'faq') {
        await kashanehApi.deleteAdminFaq(deleteTarget.id);
        setFaqs((prev) => prev.filter((f) => f.id !== deleteTarget.id));
      } else {
        await kashanehApi.deleteAdminLegalSection(deleteTarget.id);
        setPrivacySections((prev) => prev.filter((p) => p.id !== deleteTarget.id));
        setTermsSections((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      }
      showToast('حذف شد', 'مورد انتخاب شده با موفقیت حذف گردید.', 'success');
      setDeleteTarget(null);
    } catch (err) {
      showToast('خطا در حذف', err instanceof Error ? err.message : 'حذف انجام نشد.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const renderLegalSectionList = (
    docType: LegalDocType,
    items: LegalContentSection[],
    emptyTitle: string
  ) => {
    if (items.length === 0) {
      return (
        <EmptyState
          title={emptyTitle}
          description="از دکمه افزودن بند جدید در بالای این بخش برای ایجاد محتوا استفاده کنید."
        />
      );
    }

    return (
      <div className="space-y-3">
        {items.map((item, idx) => (
          <div
            key={item.id}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-md bg-[#0B1F3A]/10 px-1.5 text-xs font-bold text-[#0B1F3A] dark:bg-[#C59B27]/20 dark:text-[#E2C265]">
                    {idx + 1}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</h3>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      item.isActive
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {item.isActive ? 'منتشر شده' : 'غیرفعال'}
                  </span>
                  {item.versionLabel ? (
                    <span className="text-[11px] text-slate-400">نسخه: {item.versionLabel}</span>
                  ) : null}
                </div>
                {item.summary ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">{item.summary}</p>
                ) : null}
                <div className="pt-1 text-xs">
                  <SafeFormattedContent content={item.content} className="text-xs leading-6" />
                </div>
                {item.updatedAt ? (
                  <p className="text-[11px] text-slate-400">
                    آخرین بروزرسانی: {formatDateTimeFa(item.updatedAt)}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Switch
                  checked={item.isActive}
                  disabled={!canManage || busyId === item.id}
                  onChange={() => void handleToggleLegalActive(item)}
                />
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => void handleMoveLegal(docType, idx, -1)}
                  title="انتقال به بالا"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === items.length - 1}
                  onClick={() => void handleMoveLegal(docType, idx, 1)}
                  title="انتقال به پایین"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!canManage}
                  onClick={() => openEditLegal(item)}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>ویرایش</span>
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={!canManage}
                  onClick={() =>
                    setDeleteTarget({
                      kind: 'legal',
                      id: item.id,
                      label: item.title,
                    })
                  }
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>حذف</span>
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <AdminLayout
      title="مدیریت محتوای سایت"
      breadcrumb="مدیریت پویا و ایمن سوالات متداول، سیاست حفظ حریم خصوصی و قوانین و مقررات سامانه"
    >
      <SeoHead
        title="مدیریت محتوای سایت | پنل مدیریت کاشانه"
        description="مدیریت پویا و ایمن سوالات متداول، سیاست حفظ حریم خصوصی و قوانین و مقررات سامانه کاشانه"
        noIndex
      />

      {loading ? (
        <TableSkeleton />
      ) : error ? (
        <ErrorState description={error} onRetry={loadAll} />
      ) : (
        <div className="space-y-6">
          <AdminSection
            id="site-content-faq"
            title="سوالات متداول"
            description="مدیریت، مرتب سازی، فعال سازی و ویرایش سوالات و پاسخ های صفحه عمومی /faq"
            icon={<HelpCircle className="h-5 w-5" />}
            variant="gold"
            persistKey="site_content_faqs"
            badge={
              <span className="rounded-lg bg-[#0B1F3A]/10 px-2 py-0.5 text-[11px] font-bold text-[#0B1F3A] dark:bg-[#C59B27]/20 dark:text-[#E2C265]">
                {faqs.filter((f) => f.isActive).length} فعال از {faqs.length}
              </span>
            }
            headerActions={
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to="/faq"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  مشاهده صفحه
                </Link>
                <Button
                  size="sm"
                  disabled={!canManage}
                  onClick={openCreateFaq}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>افزودن سوال جدید</span>
                </Button>
              </div>
            }
          >
            {faqs.length === 0 ? (
              <EmptyState
                title="سوال متداولی ثبت نشده است"
                description="برای راهنمایی کاربران از دکمه افزودن سوال جدید استفاده کنید."
              />
            ) : (
              <div className="space-y-3">
                {faqs.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-md bg-[#0B1F3A]/10 px-1.5 text-xs font-bold text-[#0B1F3A] dark:bg-[#C59B27]/20 dark:text-[#E2C265]">
                            {idx + 1}
                          </span>
                          <span className="rounded-md bg-amber-100/70 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                            {item.category}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              item.isActive
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {item.isActive ? 'فعال در سایت' : 'پیش نویس'}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {item.question}
                        </h3>
                        <SafeFormattedContent content={item.answer} className="text-xs leading-6" />
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Switch
                          checked={item.isActive}
                          disabled={!canManage || busyId === item.id}
                          onChange={() => void handleToggleFaqActive(item)}
                        />
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => void handleMoveFaq(idx, -1)}
                          title="انتقال به بالا"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === faqs.length - 1}
                          onClick={() => void handleMoveFaq(idx, 1)}
                          title="انتقال به پایین"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={!canManage}
                          onClick={() => openEditFaq(item)}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>ویرایش</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={!canManage}
                          onClick={() =>
                            setDeleteTarget({
                              kind: 'faq',
                              id: item.id,
                              label: item.question,
                            })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>حذف</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </AdminSection>

          <AdminSection
            id="site-content-privacy"
            title="حریم خصوصی"
            description="ویرایش بخش های صفحه سیاست حفظ حریم خصوصی کاربران (/privacy)"
            icon={<ShieldCheck className="h-5 w-5" />}
            variant="jade"
            persistKey="site_content_privacy"
            badge={
              <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                {privacySections.filter((s) => s.isActive).length} بند فعال
              </span>
            }
            headerActions={
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to="/privacy"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  مشاهده صفحه
                </Link>
                <Button
                  size="sm"
                  disabled={!canManage}
                  onClick={() => openCreateLegal('privacy')}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>افزودن بند حریم خصوصی</span>
                </Button>
              </div>
            }
          >
            {renderLegalSectionList(
              'privacy',
              privacySections,
              'بندی برای سیاست حریم خصوصی ثبت نشده است'
            )}
          </AdminSection>

          <AdminSection
            id="site-content-terms"
            title="قوانین و مقررات"
            description="ویرایش بندهای شرایط و قوانین استفاده از سامانه کاشانه (/terms)"
            icon={<Scale className="h-5 w-5" />}
            variant="sky"
            persistKey="site_content_terms"
            badge={
              <span className="rounded-lg bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-800 dark:bg-sky-950/50 dark:text-sky-300">
                {termsSections.filter((s) => s.isActive).length} بند فعال
              </span>
            }
            headerActions={
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to="/terms"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  مشاهده صفحه
                </Link>
                <Button
                  size="sm"
                  disabled={!canManage}
                  onClick={() => openCreateLegal('terms')}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>افزودن بند قوانین</span>
                </Button>
              </div>
            }
          >
            {renderLegalSectionList(
              'terms',
              termsSections,
              'بندی برای قوانین و مقررات ثبت نشده است'
            )}
          </AdminSection>
        </div>
      )}

      <Dialog
        open={faqDialogOpen}
        onClose={() => !savingFaq && setFaqDialogOpen(false)}
        title={faqForm.id ? 'ویرایش سوال متداول' : 'افزودن سوال متداول جدید'}
        description="تغییرات بلافاصله پس از ذخیره در صفحه سوالات متداول سایت اعمال می شوند."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveFaq} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="دسته بندی سوال"
              value={faqForm.category}
              onChange={(e) => setFaqForm((f) => ({ ...f, category: e.target.value }))}
              placeholder="مثلا ساختار و دسته بندی"
              required
            />
            <div className="flex items-end pb-2">
              <Switch
                checked={faqForm.isActive}
                onChange={(checked) => setFaqForm((f) => ({ ...f, isActive: checked }))}
                label="نمایش فعال در سایت"
              />
            </div>
          </div>

          <Input
            label="عنوان پرسش"
            value={faqForm.question}
            onChange={(e) => setFaqForm((f) => ({ ...f, question: e.target.value }))}
            placeholder="متن پرسش کاربر..."
            required
          />

          <SafeRichTextEditor
            label="پاسخ کامل"
            value={faqForm.answer}
            onChange={(nextValue) => setFaqForm((f) => ({ ...f, answer: nextValue }))}
            placeholder="پاسخ دقیق و ساختارمند را بنویسید..."
            rows={6}
            helperText="امکان استفاده از عنوان، ضخیم کردن، لیست و لینک ایمن HTTPS با پاکسازی خودکار XSS وجود دارد."
          />

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              disabled={savingFaq}
              onClick={() => setFaqDialogOpen(false)}
            >
              انصراف
            </Button>
            <Button type="submit" isLoading={savingFaq}>
              <FileText className="h-4 w-4" />
              <span>ذخیره و انتشار</span>
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={legalDialogOpen}
        onClose={() => !savingLegal && setLegalDialogOpen(false)}
        title={
          legalForm.id
            ? legalForm.docType === 'privacy'
              ? 'ویرایش بند حریم خصوصی'
              : 'ویرایش بند قوانین و مقررات'
            : legalForm.docType === 'privacy'
              ? 'افزودن بند حریم خصوصی'
              : 'افزودن بند قوانین و مقررات'
        }
        description="محتوای وارد شده با اعتبارسنجی امنیتی ذخیره شده و مستقیما در صفحات حقوقی سایت منتشر می شود."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveLegal} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="عنوان بخش"
              value={legalForm.title}
              onChange={(e) => setLegalForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="مثلا ۱. اطلاعات گردآوری شده"
              required
            />
            <Input
              label="برچسب نسخه / تاریخ"
              value={legalForm.versionLabel}
              onChange={(e) => setLegalForm((f) => ({ ...f, versionLabel: e.target.value }))}
              placeholder="آذر ۱۴۰۴"
            />
          </div>

          <Input
            label="خلاصه کوتاه (اختیاری)"
            value={legalForm.summary}
            onChange={(e) => setLegalForm((f) => ({ ...f, summary: e.target.value }))}
            placeholder="توضیح یک خطی درباره موضوع این بند"
          />

          <SafeRichTextEditor
            label="متن کامل بند"
            value={legalForm.content}
            onChange={(nextValue) => setLegalForm((f) => ({ ...f, content: nextValue }))}
            placeholder="متن حقوقی یا توضیحی را بنویسید..."
            rows={7}
          />

          <div className="flex items-center justify-between gap-4 pt-2">
            <Switch
              checked={legalForm.isActive}
              onChange={(checked) => setLegalForm((f) => ({ ...f, isActive: checked }))}
              label="نمایش فعال در صفحه عمومی"
            />

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={savingLegal}
                onClick={() => setLegalDialogOpen(false)}
              >
                انصراف
              </Button>
              <Button type="submit" isLoading={savingLegal}>
                <FileText className="h-4 w-4" />
                <span>ذخیره و انتشار</span>
              </Button>
            </div>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="تایید حذف محتوا"
        description={
          deleteTarget
            ? `آیا از حذف «${deleteTarget.label}» اطمینان دارید؟ این عملیات قابل بازگشت نیست.`
            : undefined
        }
      >
        <div className="flex items-center justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="secondary"
            disabled={deleting}
            onClick={() => setDeleteTarget(null)}
          >
            انصراف
          </Button>
          <Button type="button" variant="danger" isLoading={deleting} onClick={handleConfirmDelete}>
            حذف قطعی
          </Button>
        </div>
      </Dialog>
    </AdminLayout>
  );
}
