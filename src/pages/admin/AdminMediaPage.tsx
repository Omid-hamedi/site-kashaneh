import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Film,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Input, Select } from '../../components/ui/FormControls';
import { SafeImage } from '../../components/ui/SafeImage';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useToast } from '../../contexts/ToastContext';
import { formatDateFa, formatNumberFa, toPersianDigits } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { MediaAsset } from '../../types/kashaneh';

const SCOPE_LABELS: Record<string, string> = {
  library: 'کتابخانه عمومی',
  property: 'گالری املاک',
  cms: 'صفحه اصلی و بنر',
  brand_logo: 'نشان تجاری',
  request: 'درخواست مشتری',
};

interface QueuedFileItem {
  id: string;
  file: File;
  previewUrl: string;
  isVideo: boolean;
}

export function AdminMediaPage() {
  const { showToast } = useToast();
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState('');
  const [mediaTypeFilter, setMediaTypeFilter] = useState<'all' | 'image' | 'video'>('all');
  const [scopeFilter, setScopeFilter] = useState<string>('all');

  // Upload dialog state
  const [addOpen, setAddOpen] = useState(false);
  const [queuedFiles, setQueuedFiles] = useState<QueuedFileItem[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [newAlt, setNewAlt] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newScope, setNewScope] = useState<NonNullable<MediaAsset['scope']>>('library');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Per-card editing & replacement state
  const [draftEdits, setDraftEdits] = useState<Record<string, { title: string; alt: string }>>({});
  const [savingMetaId, setSavingMetaId] = useState<string | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MediaAsset | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadMedia = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await kashanehApi.listMedia({
        q: q || undefined,
        mediaType: mediaTypeFilter,
        scope: scopeFilter,
      });
      setAssets(list);
      const nextDrafts: Record<string, { title: string; alt: string }> = {};
      for (const item of list) {
        nextDrafts[item.id] = { title: item.title, alt: item.alt };
      }
      setDraftEdits(nextDrafts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری کتابخانه رسانه');
    } finally {
      setLoading(false);
    }
  }, [q, mediaTypeFilter, scopeFilter]);

  useEffect(() => {
    void loadMedia();
  }, [loadMedia]);

  const clearQueuedPreviews = useCallback((items: QueuedFileItem[]) => {
    for (const item of items) {
      URL.revokeObjectURL(item.previewUrl);
    }
  }, []);

  const closeUploadModal = () => {
    clearQueuedPreviews(queuedFiles);
    setQueuedFiles([]);
    setNewTitle('');
    setNewAlt('');
    setNewCode('');
    setUploadProgress(0);
    setAddOpen(false);
  };

  const handleSelectUploadFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const allowedImages = ['image/jpeg', 'image/png', 'image/webp'];
    const allowedVideos = ['video/mp4', 'video/webm'];
    const validItems: QueuedFileItem[] = [];

    for (const file of Array.from(fileList)) {
      const isImg = allowedImages.includes(file.type);
      const isVid = allowedVideos.includes(file.type);
      if (!isImg && !isVid) {
        showToast(
          'فرمت نامعتبر',
          `فایل ${file.name} پشتیبانی نمی شود. فرمت مجاز: JPG، PNG، WebP، MP4، WebM`,
          'error'
        );
        continue;
      }
      const maxBytes = isVid ? 80 * 1024 * 1024 : 15 * 1024 * 1024;
      if (file.size > maxBytes) {
        showToast(
          'حجم فایل زیاد است',
          `${file.name} از حد مجاز (${isVid ? '۸۰ مگابایت' : '۱۵ مگابایت'}) بیشتر است.`,
          'error'
        );
        continue;
      }
      validItems.push({
        id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        isVideo: isVid,
      });
    }

    if (validItems.length > 0) {
      setQueuedFiles((prev) => [...prev, ...validItems]);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (queuedFiles.length === 0) {
      showToast('فایلی انتخاب نشده است', 'ابتدا یک یا چند فایل تصویر یا ویدئو انتخاب کنید.', 'error');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    let successCount = 0;

    try {
      for (let idx = 0; idx < queuedFiles.length; idx += 1) {
        const item = queuedFiles[idx];
        const baseName = item.file.name.replace(/\.[^.]+$/, '');
        const resolvedTitle =
          queuedFiles.length === 1 && newTitle.trim()
            ? newTitle.trim()
            : newTitle.trim()
              ? `${newTitle.trim()} (${formatNumberFa(idx + 1)})`
              : baseName;

        const created = await kashanehApi.uploadMediaFile(
          item.file,
          {
            title: resolvedTitle,
            alt: newAlt.trim() || resolvedTitle,
            scope: newScope,
            propertyCode: newCode.trim() || undefined,
          },
          (pct) => {
            const overall = Math.round(((idx + pct / 100) / queuedFiles.length) * 100);
            setUploadProgress(overall);
          }
        );

        setAssets((prev) => [created, ...prev]);
        setDraftEdits((prev) => ({
          ...prev,
          [created.id]: { title: created.title, alt: created.alt },
        }));
        successCount += 1;
      }

      showToast(
        'بارگذاری انجام شد',
        `${formatNumberFa(successCount)} فایل با موفقیت روی سرور ذخیره شد.`,
        'success'
      );
      closeUploadModal();
    } catch (err) {
      showToast(
        'خطا در بارگذاری فایل',
        err instanceof Error ? err.message : 'عملیات بارگذاری ناموفق بود.',
        'error'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleSaveMetadata = async (asset: MediaAsset) => {
    const draft = draftEdits[asset.id];
    if (!draft) return;
    if (!draft.title.trim()) {
      showToast('عنوان خالی است', 'عنوان نمایشی فایل نباید خالی باشد.', 'error');
      return;
    }
    setSavingMetaId(asset.id);
    try {
      const updated = await kashanehApi.updateMediaMetadata(asset.id, {
        title: draft.title.trim(),
        alt: draft.alt.trim(),
      });
      setAssets((prev) => prev.map((a) => (a.id === asset.id ? updated : a)));
      setDraftEdits((prev) => ({
        ...prev,
        [asset.id]: { title: updated.title, alt: updated.alt },
      }));
      showToast('مشخصات فایل ذخیره شد', updated.title, 'success');
    } catch (err) {
      showToast('خطا در ذخیره', err instanceof Error ? err.message : 'دوباره تلاش کنید.', 'error');
    } finally {
      setSavingMetaId(null);
    }
  };

  const handleReplaceFile = async (asset: MediaAsset, fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    const maxBytes = isVideo ? 80 * 1024 * 1024 : 15 * 1024 * 1024;
    if (file.size > maxBytes) {
      showToast('حجم فایل زیاد است', 'حجم فایل از حد مجاز بیشتر است.', 'error');
      return;
    }
    setReplacingId(asset.id);
    try {
      const updated = await kashanehApi.replaceMediaFile(asset.id, file);
      setAssets((prev) => prev.map((a) => (a.id === asset.id ? updated : a)));
      showToast('فایل جایگزین شد', updated.title, 'success');
    } catch (err) {
      showToast(
        'خطا در جایگزینی فایل',
        err instanceof Error ? err.message : 'جایگزینی انجام نشد.',
        'error'
      );
    } finally {
      setReplacingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await kashanehApi.deleteMedia(deleteTarget.id);
      setAssets((prev) => prev.filter((a) => a.id !== deleteTarget.id));
      showToast('فایل رسانه حذف شد', deleteTarget.title, 'info');
      setDeleteTarget(null);
    } catch (err) {
      showToast('خطا در حذف', err instanceof Error ? err.message : 'دوباره تلاش کنید.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AdminLayout
      title="مدیریت رسانه و تصاویر"
      breadcrumb="رسانه"
      actions={
        <Button size="sm" onClick={() => setAddOpen(true)}>
          <Plus className="h-4 w-4" />
          بارگذاری فایل از سیستم
        </Button>
      }
    >
      <SeoHead
        title="مدیریت رسانه | پنل کاشانه"
        description="بارگذاری واقعی تصویر و ویدئو، ویرایش نام نمایشی، جایگزینی فایل و مدیریت رسانه های املاک کاشانه."
      />

      {/* Filter Bar */}
      <div className="mb-6 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 md:grid-cols-12 dark:border-slate-800 dark:bg-[#0B172A]">
        <div className="relative md:col-span-6">
          <Search className="pointer-events-none absolute top-3.5 right-3.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="جستجو بر اساس عنوان، متن جایگزین یا کد ملک..."
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pr-10 pl-4 text-sm text-slate-900 focus:border-[#0B1F3A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100"
          />
        </div>
        <div className="md:col-span-3">
          <Select
            aria-label="فیلتر نوع فایل"
            value={mediaTypeFilter}
            onChange={(e) => setMediaTypeFilter(e.target.value as 'all' | 'image' | 'video')}
          >
            <option value="all">همه فایل ها (تصویر و ویدئو)</option>
            <option value="image">فقط تصاویر</option>
            <option value="video">فقط ویدئوها</option>
          </Select>
        </div>
        <div className="md:col-span-3">
          <Select
            aria-label="فیلتر بخش مرتبط"
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value)}
          >
            <option value="all">همه بخش ها</option>
            <option value="library">کتابخانه عمومی</option>
            <option value="property">گالری املاک</option>
            <option value="cms">صفحه اصلی و بنر</option>
            <option value="brand_logo">نشان تجاری</option>
            <option value="request">درخواست مشتری</option>
          </Select>
        </div>
      </div>

      {loading && <TableSkeleton rows={5} />}
      {!loading && error && <ErrorState description={error} onRetry={loadMedia} />}
      {!loading && !error && assets.length === 0 && (
        <EmptyState
          title="فایلی در کتابخانه رسانه یافت نشد"
          description="تصاویر یا ویدئوهای خود را مستقیما از کامپیوتر یا موبایل بارگذاری کنید."
          actionLabel="بارگذاری اولین فایل"
          onAction={() => setAddOpen(true)}
        />
      )}

      {!loading && !error && assets.length > 0 && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {assets.map((asset) => {
            const draft = draftEdits[asset.id] ?? { title: asset.title, alt: asset.alt };
            const isDirty = draft.title !== asset.title || draft.alt !== asset.alt;
            return (
              <div
                key={asset.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-950">
                  {asset.mediaType === 'video' ? (
                    <video src={asset.url} controls className="h-full w-full object-contain" />
                  ) : (
                    <SafeImage src={asset.url} alt={asset.alt || asset.title} />
                  )}
                  <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg bg-[#0B1F3A]/85 px-2 py-1 text-[10px] font-semibold text-white backdrop-blur-xs">
                    {asset.mediaType === 'video' ? (
                      <Film className="h-3 w-3 text-[#C59B27]" />
                    ) : (
                      <ImageIcon className="h-3 w-3 text-[#C59B27]" />
                    )}
                    {SCOPE_LABELS[asset.scope ?? 'library'] ?? 'کتابخانه'}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between space-y-3 p-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      <span>
                        {asset.dimensions} · {asset.sizeLabel || '—'}
                        {asset.propertyCode ? ` · ${toPersianDigits(asset.propertyCode)}` : ''}
                      </span>
                      <span>{formatDateFa(asset.uploadedAt)}</span>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        عنوان نمایشی فایل (بدون تغییر نشانی فایل)
                      </label>
                      <input
                        type="text"
                        value={draft.title}
                        onChange={(e) =>
                          setDraftEdits((prev) => ({
                            ...prev,
                            [asset.id]: { ...draft, title: e.target.value },
                          }))
                        }
                        className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-900 focus:border-[#0B1F3A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        متن جایگزین سئو (Alt Text)
                      </label>
                      <input
                        type="text"
                        value={draft.alt}
                        onChange={(e) =>
                          setDraftEdits((prev) => ({
                            ...prev,
                            [asset.id]: { ...draft, alt: e.target.value },
                          }))
                        }
                        className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800 focus:border-[#0B1F3A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <div className="flex items-center gap-1.5">
                      {isDirty && (
                        <Button
                          size="sm"
                          isLoading={savingMetaId === asset.id}
                          onClick={() => handleSaveMetadata(asset)}
                        >
                          <Check className="h-3.5 w-3.5" />
                          ذخیره عنوان
                        </Button>
                      )}
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-200">
                        <RefreshCw
                          className={`h-3.5 w-3.5 text-[#C59B27] ${replacingId === asset.id ? 'animate-spin' : ''}`}
                        />
                        <span>جایگزینی فایل</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                          onChange={(e) => {
                            void handleReplaceFile(asset, e.target.files);
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(asset)}
                      aria-label="حذف فایل رسانه"
                      className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Upload Modal */}
      <Dialog
        open={addOpen}
        onClose={() => {
          if (!uploading) closeUploadModal();
        }}
        title="بارگذاری فایل تصویر یا ویدئو از سیستم"
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#0B1F3A]/30 bg-slate-50 p-6 text-center transition hover:border-[#C59B27] dark:border-slate-700 dark:bg-[#060F1D]">
            <Upload className="h-8 w-8 text-[#C59B27]" />
            <p className="mt-2 text-sm font-bold text-[#0B1F3A] dark:text-white">
              فایل های تصویر یا ویدئو را انتخاب کنید
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              تصویر (JPG، PNG، WebP تا ۱۵ مگابایت) · ویدئو (MP4، WebM تا ۸۰ مگابایت)
            </p>
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
              onChange={(e) => {
                handleSelectUploadFiles(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>

          {queuedFiles.length > 0 && (
            <div className="grid max-h-44 grid-cols-3 gap-2 overflow-y-auto rounded-xl border border-slate-200 p-2 dark:border-slate-800">
              {queuedFiles.map((qItem) => (
                <div
                  key={qItem.id}
                  className="relative aspect-[4/3] overflow-hidden rounded-lg bg-slate-100 dark:bg-[#060F1D]"
                >
                  {qItem.isVideo ? (
                    <video src={qItem.previewUrl} className="h-full w-full object-cover" />
                  ) : (
                    <img
                      src={qItem.previewUrl}
                      alt={qItem.file.name}
                      className="h-full w-full object-cover"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      URL.revokeObjectURL(qItem.previewUrl);
                      setQueuedFiles((prev) => prev.filter((x) => x.id !== qItem.id));
                    }}
                    className="absolute top-1 left-1 rounded-full bg-slate-950/75 p-1 text-white hover:bg-rose-600"
                    aria-label="حذف از صف"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {uploading && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-semibold text-[#0B1F3A] dark:text-[#D4AF37]">
                <span>در حال بارگذاری روی سرور...</span>
                <span className="tabular-nums">{formatNumberFa(uploadProgress)}٪</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full bg-[#C59B27] transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <Input
            label="عنوان نمایشی (اختیاری)"
            placeholder="در صورت خالی بودن از نام فایل استفاده می شود"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
          />
          <Input
            label="متن جایگزین سئو (Alt)"
            placeholder="توضیح مختصر برای موتورهای جستجو"
            value={newAlt}
            onChange={(e) => setNewAlt(e.target.value)}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="بخش مرتبط"
              value={newScope}
              onChange={(e) => setNewScope(e.target.value as NonNullable<MediaAsset['scope']>)}
            >
              <option value="library">کتابخانه عمومی</option>
              <option value="property">گالری املاک</option>
              <option value="cms">صفحه اصلی و بنر</option>
              <option value="brand_logo">نشان تجاری</option>
            </Select>
            <Input
              label="کد ملک مرتبط (اختیاری)"
              dir="ltr"
              placeholder="APT-1042"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={uploading} onClick={closeUploadModal}>
              انصراف
            </Button>
            <Button type="submit" isLoading={uploading} disabled={queuedFiles.length === 0}>
              شروع بارگذاری ({formatNumberFa(queuedFiles.length)})
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="حذف فایل رسانه"
        description="فایل انتخاب شده به صورت دائمی از کتابخانه رسانه و دیسک سرور حذف خواهد شد."
      >
        {deleteTarget && (
          <div>
            <p className="rounded-xl bg-slate-50 p-3 text-sm font-medium text-slate-800 dark:bg-[#060F1D] dark:text-slate-200">
              {deleteTarget.title}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDeleteTarget(null)}>
                انصراف
              </Button>
              <Button variant="danger" isLoading={deleting} onClick={confirmDelete}>
                حذف فایل
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </AdminLayout>
  );
}
