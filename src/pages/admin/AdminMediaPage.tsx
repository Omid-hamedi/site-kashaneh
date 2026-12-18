import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Building2,
  Check,
  CheckSquare,
  Download,
  Film,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Square,
  Star,
  Tags,
  Trash2,
  Upload,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Input, Select } from '../../components/ui/FormControls';
import { SafeImage } from '../../components/ui/SafeImage';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useToast } from '../../contexts/ToastContext';
import { formatDateFa, formatNumberFa, toPersianDigits } from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { MediaAsset, MediaDependencyInfo } from '../../types/kashaneh';

const SCOPE_LABELS: Record<string, string> = {
  library: 'کتابخانه عمومی',
  property: 'گالری املاک',
  cms: 'صفحه اصلی و بنر',
  brand_logo: 'نشان تجاری',
  request: 'درخواست مشتری',
};

const PROPERTY_STATUS_LABELS: Record<string, string> = {
  active: 'فعال',
  inactive: 'غیرفعال',
  sold: 'فروخته شده',
  rented: 'اجاره داده شده',
  pending_deletion: 'در انتظار حذف',
};

interface QueuedFileItem {
  id: string;
  file: File;
  previewUrl: string;
  isVideo: boolean;
}

interface MediaDraft {
  title: string;
  alt: string;
  propertyCode: string;
}

export function AdminMediaPage() {
  const { showToast } = useToast();
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Combined filters
  const [q, setQ] = useState('');
  const [propertyCodeFilter, setPropertyCodeFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [dealTypeFilter, setDealTypeFilter] = useState('all');
  const [propertyStatusFilter, setPropertyStatusFilter] = useState('all');
  const [mediaTypeFilter, setMediaTypeFilter] = useState<'all' | 'image' | 'video'>('all');
  const [scopeFilter, setScopeFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'property_archive' | 'all_grid'>('property_archive');

  // Upload dialog state
  const [addOpen, setAddOpen] = useState(false);
  const [queuedFiles, setQueuedFiles] = useState<QueuedFileItem[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [newAlt, setNewAlt] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newScope, setNewScope] = useState<NonNullable<MediaAsset['scope']>>('library');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Per-card editing, download, replace & dependency-checked delete state
  const [draftEdits, setDraftEdits] = useState<Record<string, MediaDraft>>({});
  const [savingMetaId, setSavingMetaId] = useState<string | null>(null);
  const [settingPrimaryId, setSettingPrimaryId] = useState<string | null>(null);
  const [reorderingKey, setReorderingKey] = useState<string | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<MediaAsset | null>(null);
  const [deleteDeps, setDeleteDeps] = useState<MediaDependencyInfo | null>(null);
  const [loadingDeps, setLoadingDeps] = useState(false);
  const [forceUnlinkSingle, setForceUnlinkSingle] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Multi-select & batch operations
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchAltOpen, setBatchAltOpen] = useState(false);
  const [batchAltValue, setBatchAltValue] = useState('');
  const [batchLinkOpen, setBatchLinkOpen] = useState(false);
  const [batchPropertyCode, setBatchPropertyCode] = useState('');
  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false);
  const [batchForceUnlink, setBatchForceUnlink] = useState(false);
  const [batchSubmitting, setBatchSubmitting] = useState(false);
  const [batchDownloading, setBatchDownloading] = useState(false);

  const loadMedia = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await kashanehApi.listMedia({
        q: q.trim() || undefined,
        propertyCode: propertyCodeFilter.trim() || undefined,
        category: categoryFilter !== 'all' ? categoryFilter : undefined,
        dealType: dealTypeFilter !== 'all' ? dealTypeFilter : undefined,
        propertyStatus: propertyStatusFilter !== 'all' ? propertyStatusFilter : undefined,
        mediaType: mediaTypeFilter,
        scope: scopeFilter,
      });
      setAssets(list);
      const nextDrafts: Record<string, MediaDraft> = {};
      for (const item of list) {
        nextDrafts[item.id] = {
          title: item.title,
          alt: item.alt,
          propertyCode: item.propertyCode || '',
        };
      }
      setDraftEdits(nextDrafts);
      setSelectedIds((prev) => prev.filter((id) => list.some((a) => a.id === id)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری آرشیو رسانه');
    } finally {
      setLoading(false);
    }
  }, [
    q,
    propertyCodeFilter,
    categoryFilter,
    dealTypeFilter,
    propertyStatusFilter,
    mediaTypeFilter,
    scopeFilter,
  ]);

  useEffect(() => {
    void loadMedia();
  }, [loadMedia]);

  const hasActiveFilters =
    Boolean(q.trim()) ||
    Boolean(propertyCodeFilter.trim()) ||
    categoryFilter !== 'all' ||
    dealTypeFilter !== 'all' ||
    propertyStatusFilter !== 'all' ||
    mediaTypeFilter !== 'all' ||
    scopeFilter !== 'all';

  const resetFilters = () => {
    setQ('');
    setPropertyCodeFilter('');
    setCategoryFilter('all');
    setDealTypeFilter('all');
    setPropertyStatusFilter('all');
    setMediaTypeFilter('all');
    setScopeFilter('all');
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (assets.length > 0 && selectedIds.length === assets.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(assets.map((a) => a.id));
    }
  };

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
          [created.id]: {
            title: created.title,
            alt: created.alt,
            propertyCode: created.propertyCode || '',
          },
        }));
        successCount += 1;
      }

      showToast(
        'بارگذاری انجام شد',
        `${formatNumberFa(successCount)} فایل با موفقیت روی سرور ذخیره شد.`,
        'success'
      );
      closeUploadModal();
      void loadMedia();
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
        propertyCode: draft.propertyCode.trim(),
      });
      setAssets((prev) => prev.map((a) => (a.id === asset.id ? updated : a)));
      setDraftEdits((prev) => ({
        ...prev,
        [asset.id]: {
          title: updated.title,
          alt: updated.alt,
          propertyCode: updated.propertyCode || '',
        },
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

  const handleDownloadSingle = async (asset: MediaAsset) => {
    setDownloadingId(asset.id);
    try {
      await kashanehApi.downloadMediaOriginal(asset);
      showToast('دانلود فایل اصلی', asset.title, 'info');
    } catch (err) {
      showToast(
        'خطا در دانلود فایل',
        err instanceof Error ? err.message : 'امکان دریافت فایل از سرور وجود ندارد.',
        'error'
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const handleSetPrimary = async (asset: MediaAsset) => {
    if (asset.mediaType === 'video') return;
    setSettingPrimaryId(asset.id);
    try {
      await kashanehApi.setPrimaryMedia(asset.id);
      showToast('تصویر اصلی تنظیم شد', `«${asset.title}» به عنوان تصویر اصلی انتخاب شد.`, 'success');
      await loadMedia();
    } catch (err) {
      showToast('خطا در تنظیم تصویر اصلی', err instanceof Error ? err.message : 'عملیات ناموفق بود.', 'error');
    } finally {
      setSettingPrimaryId(null);
    }
  };

  const handleMoveInPropertyGroup = async (
    propertyIdOrCode: string,
    groupImages: MediaAsset[],
    groupVideos: MediaAsset[],
    index: number,
    dir: -1 | 1
  ) => {
    const target = index + dir;
    if (target < 0 || target >= groupImages.length) return;
    const reorderedImages = [...groupImages];
    const [moved] = reorderedImages.splice(index, 1);
    reorderedImages.splice(target, 0, moved);
    const orderedIds = [...reorderedImages.map((a) => a.id), ...groupVideos.map((a) => a.id)];
    setReorderingKey(propertyIdOrCode);
    try {
      await kashanehApi.reorderPropertyMedia(propertyIdOrCode, orderedIds);
      showToast('ترتیب گالری بروزرسانی شد', 'چیدمان تصاویر ملک با موفقیت ذخیره شد.', 'success');
      await loadMedia();
    } catch (err) {
      showToast('خطا در تغییر ترتیب', err instanceof Error ? err.message : 'عملیات انجام نشد.', 'error');
    } finally {
      setReorderingKey(null);
    }
  };

  const propertyArchiveGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        propertyId: string;
        propertyCode: string;
        propertyTitle: string;
        propertyStatus: string;
        items: MediaAsset[];
      }
    >();
    const unassigned: MediaAsset[] = [];

    for (const item of assets) {
      const linked = item.linkedProperties?.[0];
      const code = (item.propertyCode || linked?.code || '').trim();
      if (!code) {
        unassigned.push(item);
        continue;
      }
      const normKey = code.toLowerCase();
      if (!map.has(normKey)) {
        map.set(normKey, {
          key: normKey,
          propertyId: linked?.id || code,
          propertyCode: code,
          propertyTitle: linked?.title || `ملک ${code}`,
          propertyStatus: linked?.status || 'active',
          items: [],
        });
      }
      map.get(normKey)!.items.push(item);
    }

    const groups = Array.from(map.values()).map((g) => {
      const images = g.items
        .filter((i) => i.mediaType !== 'video')
        .sort(
          (a, b) =>
            (a.isPrimary === b.isPrimary ? 0 : a.isPrimary ? -1 : 1) ||
            (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
        );
      const videos = g.items
        .filter((i) => i.mediaType === 'video')
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      const primaryImage = images.find((i) => i.isPrimary) ?? images[0] ?? null;
      return {
        ...g,
        images,
        videos,
        primaryImage,
      };
    });

    return { groups, unassigned };
  }, [assets]);

  const openDeleteModal = async (asset: MediaAsset) => {
    setDeleteTarget(asset);
    setDeleteDeps(null);
    setForceUnlinkSingle(false);
    setLoadingDeps(true);
    try {
      const deps = await kashanehApi.getMediaDependencies(asset.id);
      setDeleteDeps(deps);
    } catch {
      const fallbackActive = (asset.linkedProperties ?? []).filter((p) => p.status === 'active').length;
      const cmsUsages = asset.cmsUsages ?? [];
      setDeleteDeps({
        id: asset.id,
        title: asset.title,
        url: asset.url,
        linkedProperties: asset.linkedProperties ?? [],
        cmsUsages,
        usageCount: asset.usageCount ?? (asset.linkedProperties?.length ?? 0) + cmsUsages.length,
        activeCount: fallbackActive,
        hasBlockingDependencies: fallbackActive > 0 || cmsUsages.length > 0,
      });
    } finally {
      setLoadingDeps(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteDeps?.hasBlockingDependencies && !forceUnlinkSingle) {
      showToast(
        'تایید قطع ارتباط الزامی است',
        'این فایل در آگهی فعال یا بخش سایت استفاده شده است. تیک تایید قطع ارتباط را بزنید.',
        'error'
      );
      return;
    }
    setDeleting(true);
    try {
      await kashanehApi.deleteMedia(deleteTarget.id, Boolean(deleteDeps?.hasBlockingDependencies && forceUnlinkSingle));
      setAssets((prev) => prev.filter((a) => a.id !== deleteTarget.id));
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      showToast('فایل رسانه حذف شد', deleteTarget.title, 'info');
      setDeleteTarget(null);
      setDeleteDeps(null);
    } catch (err) {
      showToast('خطا در حذف', err instanceof Error ? err.message : 'دوباره تلاش کنید.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleBatchDownload = async () => {
    const selectedAssets = assets.filter((a) => selectedIds.includes(a.id));
    if (selectedAssets.length === 0) return;
    setBatchDownloading(true);
    let ok = 0;
    try {
      for (const item of selectedAssets) {
        await kashanehApi.downloadMediaOriginal(item);
        ok += 1;
      }
      showToast('دانلود گروهی انجام شد', `${formatNumberFa(ok)} فایل اصلی دانلود شد.`, 'success');
    } catch (err) {
      showToast(
        'خطا در دانلود گروهی',
        err instanceof Error ? err.message : 'بخشی از فایل ها دانلود نشدند.',
        'error'
      );
    } finally {
      setBatchDownloading(false);
    }
  };

  const handleBatchAltSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchAltValue.trim()) {
      showToast('متن جایگزین خالی است', 'متن Alt مورد نظر را وارد کنید.', 'error');
      return;
    }
    setBatchSubmitting(true);
    try {
      const res = await kashanehApi.batchMediaAction({
        action: 'update_alt',
        mediaIds: selectedIds,
        alt: batchAltValue.trim(),
      });
      showToast(
        'ویرایش گروهی Alt انجام شد',
        `${formatNumberFa(res.updatedCount ?? selectedIds.length)} فایل بروزرسانی شد.`,
        'success'
      );
      setBatchAltOpen(false);
      setBatchAltValue('');
      void loadMedia();
    } catch (err) {
      showToast('خطا در ویرایش گروهی', err instanceof Error ? err.message : 'دوباره تلاش کنید.', 'error');
    } finally {
      setBatchSubmitting(false);
    }
  };

  const handleBatchLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchPropertyCode.trim()) {
      showToast('کد ملک الزامی است', 'کد ملک مقصد را وارد کنید.', 'error');
      return;
    }
    setBatchSubmitting(true);
    try {
      const res = await kashanehApi.batchMediaAction({
        action: 'link_property',
        mediaIds: selectedIds,
        propertyCode: batchPropertyCode.trim(),
      });
      showToast(
        'اتصال گروهی به ملک انجام شد',
        `${formatNumberFa(res.updatedCount ?? selectedIds.length)} فایل به کد ملک ${toPersianDigits(batchPropertyCode.trim())} متصل شد.`,
        'success'
      );
      setBatchLinkOpen(false);
      setBatchPropertyCode('');
      void loadMedia();
    } catch (err) {
      showToast('خطا در اتصال گروهی', err instanceof Error ? err.message : 'دوباره تلاش کنید.', 'error');
    } finally {
      setBatchSubmitting(false);
    }
  };

  const selectedAssetsList = assets.filter((a) => selectedIds.includes(a.id));
  const batchHasLinkedUsage = selectedAssetsList.some((a) => (a.usageCount ?? 0) > 0);

  const handleBatchDeleteConfirm = async () => {
    if (batchHasLinkedUsage && !batchForceUnlink) {
      showToast(
        'تایید قطع ارتباط الزامی است',
        'برخی فایل های انتخاب شده به آگهی فعال یا بخش سایت متصل هستند. گزینه قطع ارتباط را فعال کنید.',
        'error'
      );
      return;
    }
    setBatchSubmitting(true);
    try {
      const res = await kashanehApi.batchMediaAction({
        action: 'delete',
        mediaIds: selectedIds,
        forceUnlink: batchForceUnlink,
      });
      showToast(
        'حذف گروهی انجام شد',
        `${formatNumberFa(res.deletedCount ?? selectedIds.length)} فایل حذف گردید.`,
        'info'
      );
      setBatchDeleteOpen(false);
      setBatchForceUnlink(false);
      setSelectedIds([]);
      void loadMedia();
    } catch (err) {
      showToast('خطا در حذف گروهی', err instanceof Error ? err.message : 'عملیات حذف گروهی ناموفق بود.', 'error');
    } finally {
      setBatchSubmitting(false);
    }
  };

  return (
    <AdminLayout
      title="آرشیو عکس ها و ویدیوهای آگهی ها"
      breadcrumb="آرشیو رسانه ها"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {assets.length > 0 && (
            <Button type="button" variant="outline" size="sm" onClick={toggleSelectAll}>
              {selectedIds.length === assets.length ? (
                <>
                  <CheckSquare className="h-4 w-4 text-[#C59B27]" />
                  لغو انتخاب همه
                </>
              ) : (
                <>
                  <Square className="h-4 w-4" />
                  انتخاب همه ({formatNumberFa(assets.length)})
                </>
              )}
            </Button>
          )}
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" />
            بارگذاری فایل از سیستم
          </Button>
        </div>
      }
    >
      <SeoHead
        title="آرشیو عکس ها و ویدیوها | پنل کاشانه"
        description="جستجو و فیلتر ترکیبی رسانه ها، دانلود فایل اصلی، ویرایش کد ملک، جایگزینی و مدیریت وابستگی آگهی ها."
      />

      {/* Combined Filters Bar */}
      <AdminSection
        title="جستجو، فیلتر ترکیبی و نمای آرشیو رسانه ها"
        icon={<Search className="h-4 w-4" />}
        badge={<Badge variant="gold">{formatNumberFa(assets.length)} فایل</Badge>}
        variant="slate"
        persistKey="media_filters"
        className="mb-5"
        bodyClassName="space-y-3"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute top-3.5 right-3.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="جستجو در عنوان، Alt، نام فایل یا نام ملک..."
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pr-10 pl-4 text-sm text-slate-900 focus:border-[#0B1F3A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100"
            />
          </div>
          <div className="md:col-span-2">
            <input
              type="text"
              dir="ltr"
              value={propertyCodeFilter}
              onChange={(e) => setPropertyCodeFilter(e.target.value)}
              placeholder="کد ملک (مثلا APT-1042)"
              aria-label="فیلتر کد ملک"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-[#0B1F3A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100"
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

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <Select
              aria-label="فیلتر نوع ملک"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="all">همه انواع ملک</option>
              <option value="apartment">آپارتمان</option>
              <option value="courtyard">حیاط و خانه ویلایی</option>
              <option value="villa_garden">باغ و ویلا</option>
              <option value="land">زمین و کلنگی</option>
              <option value="shop">مغازه و تجاری</option>
              <option value="industrial">صنعتی و سوله</option>
            </Select>
          </div>
          <div className="lg:col-span-3">
            <Select
              aria-label="فیلتر نوع معامله"
              value={dealTypeFilter}
              onChange={(e) => setDealTypeFilter(e.target.value)}
            >
              <option value="all">همه نوع معاملات</option>
              <option value="sale">فروش</option>
              <option value="presale">پیش فروش</option>
              <option value="rent">رهن و اجاره</option>
              <option value="mortgage">رهن کامل</option>
              <option value="partnership">مشارکت در ساخت</option>
            </Select>
          </div>
          <div className="lg:col-span-3">
            <Select
              aria-label="فیلتر وضعیت فایل ملکی"
              value={propertyStatusFilter}
              onChange={(e) => setPropertyStatusFilter(e.target.value)}
            >
              <option value="all">همه وضعیت های ملک</option>
              <option value="active">فقط املاک فعال</option>
              <option value="inactive">فقط املاک غیرفعال</option>
              <option value="sold">فروخته شده</option>
              <option value="rented">اجاره داده شده</option>
              <option value="pending_deletion">در انتظار حذف</option>
            </Select>
          </div>
          <div className="flex items-center justify-between gap-2 lg:col-span-3">
            <span className="text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
              {formatNumberFa(assets.length)} فایل
            </span>
            {hasActiveFilters && (
              <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                <RotateCcw className="h-3.5 w-3.5" />
                پاک کردن فیلترها
              </Button>
            )}
          </div>
        </div>

        {/* Archive View Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode('property_archive')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                viewMode === 'property_archive'
                  ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-200'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              نمای آرشیو ملک محور ({formatNumberFa(propertyArchiveGroups.groups.length)})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('all_grid')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                viewMode === 'all_grid'
                  ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-200'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              نمای شبکه ای همه فایل ها
            </button>
          </div>
          <span className="text-[11px] text-slate-500">
            تصویر اصلی و ترتیب گالری هر ملک به صورت مستقیم در قالب آگهی و انتشار ربات استفاده می شود.
          </span>
        </div>
      </AdminSection>

      {/* Multi-Select Batch Action Toolbar */}
      {selectedIds.length > 0 && (
        <div className="sticky top-18 z-20 mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C59B27]/50 bg-[#0B1F3A] px-4 py-3 text-white shadow-lg">
          <div className="flex items-center gap-2 text-xs font-bold">
            <CheckSquare className="h-4 w-4 text-[#C59B27]" />
            <span>انتخاب شده ها: {formatNumberFa(selectedIds.length)} مورد</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              isLoading={batchDownloading}
              onClick={handleBatchDownload}
              className="border-white/25 bg-white/10 text-white hover:bg-white/20"
            >
              <Download className="h-3.5 w-3.5" />
              دانلود فایل اصلی
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setBatchAltOpen(true)}
              className="border-white/25 bg-white/10 text-white hover:bg-white/20"
            >
              <Tags className="h-3.5 w-3.5" />
              ویرایش گروهی Alt
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setBatchLinkOpen(true)}
              className="border-white/25 bg-white/10 text-white hover:bg-white/20"
            >
              <Link2 className="h-3.5 w-3.5" />
              اتصال به کد ملک
            </Button>
            <Button
              type="button"
              size="sm"
              variant="danger"
              onClick={() => {
                setBatchForceUnlink(false);
                setBatchDeleteOpen(true);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              حذف گروهی
            </Button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="cursor-pointer px-2 text-xs text-slate-300 hover:text-white"
            >
              لغو
            </button>
          </div>
        </div>
      )}

      {loading && <TableSkeleton rows={5} />}
      {!loading && error && <ErrorState description={error} onRetry={loadMedia} />}
      {!loading && !error && assets.length === 0 && (
        <EmptyState
          title="فایلی مطابق فیلترها یافت نشد"
          description={
            hasActiveFilters
              ? 'فیلترهای ترکیبی را تغییر دهید یا فایل جدیدی از سیستم بارگذاری کنید.'
              : 'تصاویر یا ویدئوهای خود را مستقیما از کامپیوتر یا موبایل بارگذاری کنید.'
          }
          actionLabel={hasActiveFilters ? 'پاک کردن فیلترها' : 'بارگذاری اولین فایل'}
          onAction={hasActiveFilters ? resetFilters : () => setAddOpen(true)}
        />
      )}

      {!loading && !error && assets.length > 0 && viewMode === 'property_archive' && (
        <div className="space-y-4">
          {propertyArchiveGroups.groups.map((group) => (
            <AdminSection
              key={group.key}
              title={`${group.propertyCode} — ${group.propertyTitle}`}
              description={`${formatNumberFa(group.images.length)} تصویر · ${formatNumberFa(group.videos.length)} ویدئو`}
              icon={<Building2 className="h-4 w-4" />}
              badge={
                <Badge variant="neutral">
                  {PROPERTY_STATUS_LABELS[group.propertyStatus] ?? group.propertyStatus}
                </Badge>
              }
              variant="default"
              persistKey={`media_group_${group.propertyCode}`}
            >
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                {/* Primary Image Highlight */}
                <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 lg:col-span-4 dark:border-amber-800/50 dark:bg-[#13294B]/60">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0B1F3A] dark:text-[#E2C265]">
                      <Star className="h-3.5 w-3.5 fill-[#C59B27] text-[#C59B27]" />
                      تصویر اصلی ملک
                    </span>
                    {group.primaryImage && <Badge variant="gold">پیش نمایش ربات و سایت</Badge>}
                  </div>
                  {group.primaryImage ? (
                    <div className="space-y-2">
                      <div className="aspect-[4/3] overflow-hidden rounded-xl border border-amber-300/70 bg-slate-950">
                        <SafeImage
                          src={group.primaryImage.url}
                          alt={group.primaryImage.alt || group.primaryImage.title}
                        />
                      </div>
                      <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {group.primaryImage.title}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {group.primaryImage.dimensions} · {group.primaryImage.sizeLabel}
                      </p>
                    </div>
                  ) : (
                    <div className="flex aspect-[4/3] items-center justify-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-400">
                      تصویری برای این ملک ثبت نشده است
                    </div>
                  )}
                </div>

                {/* Gallery Images + Videos */}
                <div className="space-y-4 lg:col-span-8">
                  <div>
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#0B1F3A] dark:text-white">
                      <ImageIcon className="h-3.5 w-3.5 text-[#C59B27]" />
                      گالری تصاویر ({formatNumberFa(group.images.length)})
                    </h4>
                    {group.images.length === 0 ? (
                      <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#060F1D]">
                        هنوز تصویری در گالری این ملک ثبت نشده است.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                        {group.images.map((asset, idx) => (
                          <div
                            key={asset.id}
                            className={`overflow-hidden rounded-xl border p-2.5 transition ${
                              asset.isPrimary
                                ? 'border-[#C59B27] bg-amber-50/50 dark:border-[#C59B27] dark:bg-[#13294B]/50'
                                : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-[#060F1D]'
                            }`}
                          >
                            <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-slate-950">
                              <SafeImage src={asset.url} alt={asset.alt || asset.title} />
                              <span className="absolute top-1.5 right-1.5 rounded bg-[#0B1F3A]/85 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                                #{toPersianDigits(idx + 1)}
                              </span>
                              {asset.isPrimary && (
                                <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded bg-[#C59B27] px-1.5 py-0.5 text-[10px] font-extrabold text-[#060F1D]">
                                  <Star className="h-2.5 w-2.5 fill-current" />
                                  اصلی
                                </span>
                              )}
                            </div>
                            <p className="mt-2 truncate text-xs font-bold text-slate-800 dark:text-slate-100">
                              {asset.title}
                            </p>
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={idx === 0 || reorderingKey === group.propertyId}
                                  onClick={() =>
                                    void handleMoveInPropertyGroup(
                                      group.propertyId,
                                      group.images,
                                      group.videos,
                                      idx,
                                      -1
                                    )
                                  }
                                  title="انتقال به جلو"
                                  className="cursor-pointer rounded-md border border-slate-200 bg-white p-1 text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-300"
                                >
                                  <ArrowUp className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    idx === group.images.length - 1 || reorderingKey === group.propertyId
                                  }
                                  onClick={() =>
                                    void handleMoveInPropertyGroup(
                                      group.propertyId,
                                      group.images,
                                      group.videos,
                                      idx,
                                      1
                                    )
                                  }
                                  title="انتقال به عقب"
                                  className="cursor-pointer rounded-md border border-slate-200 bg-white p-1 text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-300"
                                >
                                  <ArrowDown className="h-3 w-3" />
                                </button>
                                {!asset.isPrimary && (
                                  <button
                                    type="button"
                                    disabled={settingPrimaryId === asset.id}
                                    onClick={() => void handleSetPrimary(asset)}
                                    className="cursor-pointer rounded-md border border-[#C59B27]/50 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-[#0B1F3A] hover:bg-amber-100 disabled:opacity-50 dark:bg-[#13294B] dark:text-[#E2C265]"
                                  >
                                    تنظیم اصلی
                                  </button>
                                )}
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void handleDownloadSingle(asset)}
                                  title="دانلود"
                                  className="cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void openDeleteModal(asset)}
                                  title="حذف"
                                  className="cursor-pointer rounded p-1 text-slate-400 hover:text-rose-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {group.videos.length > 0 && (
                    <div>
                      <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#0B1F3A] dark:text-white">
                        <Film className="h-3.5 w-3.5 text-[#C59B27]" />
                        ویدئوهای ملک ({formatNumberFa(group.videos.length)})
                      </h4>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {group.videos.map((vid) => (
                          <div
                            key={vid.id}
                            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-[#060F1D]"
                          >
                            <video
                              src={vid.url}
                              controls
                              className="h-20 w-28 shrink-0 rounded-lg bg-slate-950 object-cover"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-slate-800 dark:text-white">
                                {vid.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-500">{vid.sizeLabel || 'ویدئو'}</p>
                              <div className="mt-2 flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleDownloadSingle(vid)}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-200"
                                >
                                  <Download className="h-3 w-3" />
                                  دانلود
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void openDeleteModal(vid)}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  حذف
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </AdminSection>
          ))}

          {propertyArchiveGroups.unassigned.length > 0 && (
            <AdminSection
              title={`رسانه های عمومی و تنظیمات سایت (${formatNumberFa(propertyArchiveGroups.unassigned.length)})`}
              icon={<ImageIcon className="h-4 w-4" />}
              variant="cream"
              persistKey="media_unassigned_group"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {propertyArchiveGroups.unassigned.map((asset) => (
                  <div
                    key={asset.id}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-[#060F1D]"
                  >
                    <div className="aspect-[4/3] overflow-hidden rounded-lg bg-slate-950">
                      {asset.mediaType === 'video' ? (
                        <video src={asset.url} controls className="h-full w-full object-contain" />
                      ) : (
                        <SafeImage src={asset.url} alt={asset.alt || asset.title} />
                      )}
                    </div>
                    <p className="mt-2 truncate text-xs font-bold text-slate-800 dark:text-white">
                      {asset.title}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                      <span>{SCOPE_LABELS[asset.scope ?? 'library'] ?? 'عمومی'}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleDownloadSingle(asset)}
                          className="cursor-pointer rounded p-1 hover:bg-slate-200 dark:hover:bg-slate-800"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void openDeleteModal(asset)}
                          className="cursor-pointer rounded p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </AdminSection>
          )}
        </div>
      )}

      {!loading && !error && assets.length > 0 && viewMode === 'all_grid' && (
        <AdminSection
          title={`نمای شبکه ای همه فایل های رسانه (${formatNumberFa(assets.length)})`}
          icon={<LayoutGrid className="h-4 w-4" />}
          variant="default"
          persistKey="media_all_grid"
        >
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {assets.map((asset) => {
            const draft = draftEdits[asset.id] ?? {
              title: asset.title,
              alt: asset.alt,
              propertyCode: asset.propertyCode || '',
            };
            const isDirty =
              draft.title !== asset.title ||
              draft.alt !== asset.alt ||
              draft.propertyCode !== (asset.propertyCode || '');
            const isSelected = selectedIds.includes(asset.id);
            const linkedProperties = asset.linkedProperties ?? [];
            const cmsUsages = asset.cmsUsages ?? [];
            const usageCount = asset.usageCount ?? linkedProperties.length + cmsUsages.length;

            return (
              <div
                key={asset.id}
                className={`flex flex-col overflow-hidden rounded-2xl border bg-white transition dark:bg-[#0B172A] ${
                  isSelected
                    ? 'border-[#C59B27] ring-2 ring-[#C59B27]/35'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-950">
                  {asset.mediaType === 'video' ? (
                    <video src={asset.url} controls className="h-full w-full object-contain" />
                  ) : (
                    <SafeImage src={asset.url} alt={asset.alt || asset.title} />
                  )}

                  <button
                    type="button"
                    onClick={() => toggleSelect(asset.id)}
                    aria-label={isSelected ? 'لغو انتخاب فایل' : 'انتخاب فایل'}
                    className={`absolute top-2.5 left-2.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border backdrop-blur-xs transition ${
                      isSelected
                        ? 'border-[#C59B27] bg-[#C59B27] text-[#060F1D]'
                        : 'border-white/30 bg-[#0B1F3A]/80 text-white hover:bg-[#0B1F3A]'
                    }`}
                  >
                    {isSelected ? <Check className="h-4 w-4" /> : <Square className="h-3.5 w-3.5" />}
                  </button>

                  <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg bg-[#0B1F3A]/85 px-2 py-1 text-[10px] font-semibold text-white backdrop-blur-xs">
                    {asset.mediaType === 'video' ? (
                      <Film className="h-3 w-3 text-[#C59B27]" />
                    ) : (
                      <ImageIcon className="h-3 w-3 text-[#C59B27]" />
                    )}
                    {SCOPE_LABELS[asset.scope ?? 'library'] ?? 'کتابخانه'}
                  </span>

                  <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
                    {asset.isPrimary && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#C59B27] px-2 py-0.5 text-[10px] font-extrabold text-[#060F1D]">
                        <Star className="h-3 w-3 fill-current" />
                        تصویر اصلی
                      </span>
                    )}
                    <span
                      className={`rounded-lg px-2 py-0.5 text-[10px] font-bold backdrop-blur-xs ${
                        usageCount > 0
                          ? 'bg-emerald-600/90 text-white'
                          : 'bg-slate-900/75 text-slate-200'
                      }`}
                    >
                      استفاده در {formatNumberFa(usageCount)} بخش
                    </span>
                  </div>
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

                    {(linkedProperties.length > 0 || cmsUsages.length > 0) && (
                      <div className="flex flex-wrap gap-1.5">
                        {linkedProperties.map((prop) => (
                          <span
                            key={prop.id}
                            title={`${prop.title} (${PROPERTY_STATUS_LABELS[prop.status] ?? prop.status})`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-200"
                          >
                            <span dir="ltr" className="font-mono font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                              {prop.code}
                            </span>
                            <span>
                              ({PROPERTY_STATUS_LABELS[prop.status] ?? prop.status})
                            </span>
                          </span>
                        ))}
                        {cmsUsages.map((usage) => (
                          <Badge key={usage} variant="gold">
                            {usage}
                          </Badge>
                        ))}
                      </div>
                    )}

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

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          کد ملک مرتبط
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          placeholder="APT-1042"
                          value={draft.propertyCode}
                          onChange={(e) =>
                            setDraftEdits((prev) => ({
                              ...prev,
                              [asset.id]: { ...draft, propertyCode: e.target.value },
                            }))
                          }
                          className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs text-slate-800 focus:border-[#0B1F3A] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isDirty && (
                        <Button
                          size="sm"
                          isLoading={savingMetaId === asset.id}
                          onClick={() => handleSaveMetadata(asset)}
                        >
                          <Check className="h-3.5 w-3.5" />
                          ذخیره تغییرات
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
                      {asset.mediaType !== 'video' && Boolean(asset.propertyCode) && !asset.isPrimary && (
                        <button
                          type="button"
                          onClick={() => void handleSetPrimary(asset)}
                          disabled={settingPrimaryId === asset.id}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#C59B27]/50 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-[#0B1F3A] hover:bg-amber-100 disabled:opacity-60 dark:bg-[#13294B] dark:text-[#E2C265]"
                        >
                          <Star className="h-3.5 w-3.5 text-[#C59B27]" />
                          <span>تنظیم اصلی</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDownloadSingle(asset)}
                        disabled={downloadingId === asset.id}
                        aria-label={`دانلود فایل اصلی ${asset.title}`}
                        title="دانلود فایل اصلی"
                        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-200"
                      >
                        <Download className="h-3.5 w-3.5 text-[#0B1F3A] dark:text-[#D4AF37]" />
                        <span>دانلود</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => void openDeleteModal(asset)}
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
        </AdminSection>
      )}

      {/* Upload Modal */}
      <Dialog
        open={addOpen}
        onClose={() => {
          if (!uploading) closeUploadModal();
        }}
        title="بارگذاری فایل تصویر یا ویدئو از سیستم"
        maxWidthClass="max-w-xl"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={uploading} onClick={closeUploadModal}>
              انصراف
            </Button>
            <Button
              type="submit"
              form="admin-media-upload-form"
              isLoading={uploading}
              disabled={queuedFiles.length === 0}
            >
              شروع بارگذاری ({formatNumberFa(queuedFiles.length)})
            </Button>
          </div>
        }
      >
        <form id="admin-media-upload-form" onSubmit={handleUploadSubmit} className="space-y-4">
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
            <div className="grid max-h-52 grid-cols-2 gap-2 overflow-y-auto overscroll-contain rounded-xl border border-slate-200 p-2 sm:grid-cols-3 dark:border-slate-800">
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
        </form>
      </Dialog>

      {/* Dependency-Checked Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) {
            setDeleteTarget(null);
            setDeleteDeps(null);
          }
        }}
        title="بررسی وابستگی و حذف فایل رسانه"
        description="پیش از حذف دائمی، ارتباط این فایل با آگهی ها و بخش های سایت بررسی می شود."
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="rounded-xl bg-slate-50 p-3 text-sm font-medium text-slate-800 dark:bg-[#060F1D] dark:text-slate-200">
              {deleteTarget.title}
            </p>

            {loadingDeps ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                در حال بررسی وابستگی فایل با آگهی ها و تنظیمات سایت...
              </p>
            ) : deleteDeps && (deleteDeps.linkedProperties.length > 0 || deleteDeps.cmsUsages.length > 0) ? (
              <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs dark:border-amber-700/60 dark:bg-amber-950/30">
                <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-bold">
                      این فایل در {formatNumberFa(deleteDeps.usageCount)} بخش استفاده شده است
                    </p>
                    <p className="mt-0.5">
                      {deleteDeps.activeCount > 0
                        ? `تعداد ${formatNumberFa(deleteDeps.activeCount)} ملک فعال به این فایل متصل است.`
                        : 'این فایل در بخش های محتوایی یا غیرفعال سامانه ثبت شده است.'}
                    </p>
                  </div>
                </div>

                {deleteDeps.linkedProperties.length > 0 && (
                  <ul className="space-y-1 pr-5 text-slate-700 dark:text-slate-300">
                    {deleteDeps.linkedProperties.map((p) => (
                      <li key={p.id} className="list-disc">
                        <span dir="ltr" className="font-mono font-bold">
                          {p.code}
                        </span>{' '}
                        — {p.title} ({PROPERTY_STATUS_LABELS[p.status] ?? p.status})
                      </li>
                    ))}
                  </ul>
                )}

                {deleteDeps.cmsUsages.length > 0 && (
                  <p className="font-medium text-amber-800 dark:text-amber-300">
                    بخش های سایت: {deleteDeps.cmsUsages.join('، ')}
                  </p>
                )}

                {deleteDeps.hasBlockingDependencies && (
                  <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-amber-400/60 bg-white/80 p-2.5 text-xs font-semibold text-rose-700 dark:bg-[#0B172A] dark:text-rose-300">
                    <input
                      type="checkbox"
                      checked={forceUnlinkSingle}
                      onChange={(e) => setForceUnlinkSingle(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-rose-600"
                    />
                    <span>
                      اطلاع دارم و ارتباط با فایل های فعال قطع و این رسانه به صورت دائمی حذف شود
                    </span>
                  </label>
                )}
              </div>
            ) : (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/30 dark:text-emerald-300">
                هیچ وابستگی فعالی برای این فایل ثبت نشده است و حذف آن بدون اختلال انجام می شود.
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                disabled={deleting}
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteDeps(null);
                }}
              >
                انصراف
              </Button>
              <Button
                variant="danger"
                isLoading={deleting}
                disabled={loadingDeps || Boolean(deleteDeps?.hasBlockingDependencies && !forceUnlinkSingle)}
                onClick={confirmDelete}
              >
                {deleteDeps?.hasBlockingDependencies ? 'قطع ارتباط و حذف فایل' : 'حذف فایل'}
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Batch Update Alt Dialog */}
      <Dialog
        open={batchAltOpen}
        onClose={() => !batchSubmitting && setBatchAltOpen(false)}
        title={`ویرایش گروهی متن جایگزین (${formatNumberFa(selectedIds.length)} مورد)`}
      >
        <form onSubmit={handleBatchAltSubmit} className="space-y-4">
          <Input
            label="متن جایگزین جدید برای همه فایل های انتخابی"
            placeholder="مثال: نمای داخلی آپارتمان نوساز کاشانه"
            value={batchAltValue}
            onChange={(e) => setBatchAltValue(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={batchSubmitting}
              onClick={() => setBatchAltOpen(false)}
            >
              انصراف
            </Button>
            <Button type="submit" isLoading={batchSubmitting}>
              اعمال روی {formatNumberFa(selectedIds.length)} فایل
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Batch Link Property Code Dialog */}
      <Dialog
        open={batchLinkOpen}
        onClose={() => !batchSubmitting && setBatchLinkOpen(false)}
        title={`اتصال گروهی به کد ملک (${formatNumberFa(selectedIds.length)} مورد)`}
      >
        <form onSubmit={handleBatchLinkSubmit} className="space-y-4">
          <Input
            label="کد ملک مقصد"
            dir="ltr"
            placeholder="APT-1042"
            value={batchPropertyCode}
            onChange={(e) => setBatchPropertyCode(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={batchSubmitting}
              onClick={() => setBatchLinkOpen(false)}
            >
              انصراف
            </Button>
            <Button type="submit" isLoading={batchSubmitting}>
              اتصال فایل ها
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Batch Delete Confirmation Dialog */}
      <Dialog
        open={batchDeleteOpen}
        onClose={() => !batchSubmitting && setBatchDeleteOpen(false)}
        title={`حذف گروهی ${formatNumberFa(selectedIds.length)} فایل رسانه`}
      >
        <div className="space-y-4">
          <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
            آیا از حذف دائمی {formatNumberFa(selectedIds.length)} فایل انتخاب شده از کتابخانه رسانه و سرور
            اطمینان دارید؟
          </p>
          {batchHasLinkedUsage && (
            <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-200">
              <input
                type="checkbox"
                checked={batchForceUnlink}
                onChange={(e) => setBatchForceUnlink(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-rose-600"
              />
              <span>
                برخی از فایل های انتخاب شده به آگهی فعال یا تنظیمات سایت متصل هستند؛ ارتباط آن ها قطع
                و فایل ها حذف شوند.
              </span>
            </label>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={batchSubmitting}
              onClick={() => setBatchDeleteOpen(false)}
            >
              انصراف
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={batchSubmitting}
              disabled={batchHasLinkedUsage && !batchForceUnlink}
              onClick={handleBatchDeleteConfirm}
            >
              تایید و حذف گروهی
            </Button>
          </div>
        </div>
      </Dialog>
    </AdminLayout>
  );
}
