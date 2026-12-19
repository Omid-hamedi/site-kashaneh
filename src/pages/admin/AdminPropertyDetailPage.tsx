import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  Home,
  Image as ImageIcon,
  Lock,
  MapPin,
  RotateCcw,
  Send,
  Sparkles,
  Upload,
  User,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminMediaPreviewGrid } from '../../components/admin/AdminMediaPreviewGrid';
import { AdminSection } from '../../components/admin/AdminSection';
import { InteractiveLocationMap } from '../../components/property/InteractiveLocationMap';
import { StatusIndicator } from '../../components/property/StatusIndicator';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Input, Select, Textarea } from '../../components/ui/FormControls';
import { SafeImage } from '../../components/ui/SafeImage';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  categoryLabel,
  dealTypeLabel,
  formatDateFa,
  formatDateTimeFa,
  formatNumberFa,
  formatToman,
  publishStatusLabel,
  toPersianDigits,
} from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  AdPreviewMediaItem,
  AdTemplate,
  BotPreviewResult,
  Property,
  PropertyLocationAdmin,
  PublicationHistoryItem,
} from '../../types/kashaneh';

export function AdminPropertyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();

  const canPublishBot = hasPermission('bots') && hasPermission('properties');

  const [property, setProperty] = useState<Property | null>(null);
  const [adminLocation, setAdminLocation] = useState<PropertyLocationAdmin | null>(null);
  const [pubJobs, setPubJobs] = useState<PublicationHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Bot preview & publish dialog state
  const [botModalOpen, setBotModalOpen] = useState(false);
  const [adTemplates, setAdTemplates] = useState<AdTemplate[]>([]);
  const [botPlatform, setBotPlatform] = useState<'telegram' | 'telegram_supplemental' | 'rubika'>('telegram');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [botDestination, setBotDestination] = useState<string>('');
  const [botCaption, setBotCaption] = useState<string>('');
  const [sendBotLocation, setSendBotLocation] = useState<boolean>(false);
  const [selectedBotMediaIds, setSelectedBotMediaIds] = useState<string[] | null>(null);
  const [botPreviewMeta, setBotPreviewMeta] = useState<BotPreviewResult | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [polishingBot, setPolishingBot] = useState(false);
  const [prePolishBotCaption, setPrePolishBotCaption] = useState('');
  const [polishBotNotice, setPolishBotNotice] = useState('');
  const [polishBotMode, setPolishBotMode] = useState<'llm' | 'structured_fallback' | null>(null);
  const [downloadingBotZip, setDownloadingBotZip] = useState(false);
  const [publishingBot, setPublishingBot] = useState(false);
  const [uploadingBotMedia, setUploadingBotMedia] = useState(false);
  const [botUploadProgress, setBotUploadProgress] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!id) return;
      setLoading(true);
      setError(null);
      try {
        const [propResult, jobsResult, locResult] = await Promise.allSettled([
          kashanehApi.getAdminPropertyById(id).catch(() => kashanehApi.getPropertyById(id)),
          kashanehApi.listPublicationHistory(),
          kashanehApi.getAdminPropertyLocation(id),
        ]);
        if (propResult.status !== 'fulfilled') {
          throw propResult.reason;
        }
        const prop = propResult.value;
        if (active) {
          setProperty(prop);
          setPubJobs(
            jobsResult.status === 'fulfilled'
              ? jobsResult.value.filter(
                  (j) => j.propertyId === prop.id || j.propertyCode === prop.code
                )
              : []
          );
          if (locResult.status === 'fulfilled') {
            setAdminLocation(locResult.value);
          }
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'فایل ملکی یافت نشد.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [id]);

  const handleCancelDeletion = async () => {
    if (!property) return;
    const updated = await kashanehApi.cancelPendingDeletion(
      property.id,
      user?.fullName ?? 'مدیر سیستم'
    );
    setProperty(updated);
    showToast('حذف زمان بندی شده لغو شد', `${updated.code} به حالت فعال بازگشت.`, 'success');
  };

  const loadBotPreview = async (
    propId: string,
    platform: 'telegram' | 'telegram_supplemental' | 'rubika',
    templateId: string,
    mediaIdsOverride?: string[] | null
  ) => {
    setLoadingPreview(true);
    try {
      const res = await kashanehApi.previewBotProperty(platform, {
        propertyId: propId,
        ...(templateId ? { templateId } : {}),
        ...(mediaIdsOverride !== undefined && mediaIdsOverride !== null
          ? { mediaIds: mediaIdsOverride }
          : {}),
      });
      setBotPreviewMeta(res);
      setBotCaption(res.caption);
      setPrePolishBotCaption('');
      setPolishBotNotice('');
      setPolishBotMode(null);
      setBotDestination((prev) => prev || res.destination);
      if (mediaIdsOverride === undefined || mediaIdsOverride === null) {
        setSelectedBotMediaIds((res.mediaItems ?? []).map((m) => m.id));
      }
    } catch (err) {
      showToast(
        'خطا در پیش نمایش ربات',
        err instanceof Error ? err.message : 'امکان دریافت پیش نمایش قالب آگهی وجود ندارد.',
        'error'
      );
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleToggleBotMedia = (mediaId: string) => {
    const cur = selectedBotMediaIds ?? (botPreviewMeta?.mediaItems ?? []).map((m) => m.id);
    if (cur.includes(mediaId)) {
      setSelectedBotMediaIds(cur.filter((id) => id !== mediaId));
    } else {
      setSelectedBotMediaIds([...cur, mediaId]);
    }
  };

  const handleMoveBotMedia = (mediaId: string, dir: -1 | 1) => {
    const cur = [...(selectedBotMediaIds ?? (botPreviewMeta?.mediaItems ?? []).map((m) => m.id))];
    const idx = cur.indexOf(mediaId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= cur.length) return;
    const [removed] = cur.splice(idx, 1);
    cur.splice(target, 0, removed);
    setSelectedBotMediaIds(cur);
  };

  const handleUploadMediaInBotModal = async (files: FileList | null) => {
    if (!property || !files || files.length === 0) return;
    const list = Array.from(files);
    setUploadingBotMedia(true);
    setBotUploadProgress(0);

    const uploadedItems: AdPreviewMediaItem[] = [];
    const failedNames: string[] = [];

    for (let idx = 0; idx < list.length; idx += 1) {
      const file = list[idx];
      const isVideo =
        file.type.startsWith('video/') || /\.(mp4|webm)$/i.test(file.name || '');
      try {
        const asset = await kashanehApi.uploadMediaFile(
          file,
          {
            scope: 'property',
            propertyCode: property.code,
            title: property.title || file.name,
            alt: property.title || file.name,
          },
          (pct) => {
            const overall = Math.round(((idx + pct / 100) / list.length) * 100);
            setBotUploadProgress(overall);
          }
        );
        uploadedItems.push({
          id: asset.id,
          title: asset.title || file.name,
          altText: asset.alt || property.title || file.name,
          url: asset.url,
          thumbnailUrl: asset.url,
          mediaType: asset.mediaType === 'video' || isVideo ? 'video' : 'image',
          isPrimary: Boolean(asset.isPrimary),
          sortOrder: asset.sortOrder ?? uploadedItems.length + 1,
        });
      } catch {
        failedNames.push(file.name);
      }
    }

    if (uploadedItems.length > 0) {
      const uploadedIds = uploadedItems.map((m) => m.id);
      const nextSelected = Array.from(
        new Set([
          ...(selectedBotMediaIds ?? (botPreviewMeta?.mediaItems ?? []).map((m) => m.id)),
          ...uploadedIds,
        ])
      );
      setSelectedBotMediaIds(nextSelected);
      setBotPreviewMeta((prev) => {
        if (!prev) {
          return {
            platform: botPlatform,
            destination: botDestination,
            caption: botCaption,
            templateId: selectedTemplateId || '',
            templateKey: '',
            templateName: '',
            usedFields: [],
            skippedFields: [],
            mediaCount: nextSelected.length,
            availableMedia: uploadedItems,
            mediaItems: uploadedItems,
          };
        }
        const existingIds = new Set((prev.availableMedia ?? []).map((m) => m.id));
        const mergedAvailable = [
          ...(prev.availableMedia ?? []),
          ...uploadedItems.filter((m) => !existingIds.has(m.id)),
        ];
        return {
          ...prev,
          availableMedia: mergedAvailable,
          mediaItems: mergedAvailable.filter((m) => nextSelected.includes(m.id)),
          mediaCount: nextSelected.length,
        };
      });

      const uploadedImages = uploadedItems.filter((m) => m.mediaType === 'image');
      const uploadedVideo = uploadedItems.find((m) => m.mediaType === 'video');
      setProperty((prev) => {
        if (!prev) return prev;
        const currentImgUrls = new Set(prev.images.map((im) => im.url));
        const newImages = uploadedImages
          .filter((im) => !currentImgUrls.has(im.url))
          .map((im, offset) => ({
            id: im.id,
            url: im.url,
            alt: im.altText || prev.title,
            isPrimary: prev.images.length === 0 && offset === 0,
            sortOrder: prev.images.length + offset + 1,
          }));
        return {
          ...prev,
          images: [...prev.images, ...newImages],
          ...(uploadedVideo ? { videoUrl: uploadedVideo.url, videoTitle: uploadedVideo.title } : {}),
        };
      });

      showToast(
        'فایل با موفقیت بارگذاری و پیوست شد',
        `${toPersianDigits(uploadedItems.length)} فایل به فهرست ارسال ربات اضافه شد.`,
        'success'
      );
    }

    if (failedNames.length > 0) {
      showToast(
        'خطا در بارگذاری برخی فایل ها',
        `بارگذاری فایل های زیر ناموفق بود: ${failedNames.join('، ')}`,
        'error'
      );
    }

    setUploadingBotMedia(false);
    setBotUploadProgress(null);
  };

  const handleOpenBotModal = async () => {
    if (!property) return;
    setBotModalOpen(true);
    setBotDestination('');
    setSendBotLocation(false);
    setSelectedBotMediaIds(null);
    setPrePolishBotCaption('');
    setPolishBotNotice('');
    setPolishBotMode(null);
    if (adTemplates.length === 0) {
      try {
        const res = await kashanehApi.listAdTemplates({ activeOnly: true });
        setAdTemplates(res.results);
      } catch {
        // fallback cleanly to default resolution
      }
    }
    await loadBotPreview(property.id, botPlatform, selectedTemplateId, null);
  };

  const handlePolishBotCaption = async () => {
    if (!property || !botCaption.trim()) return;
    setPolishingBot(true);
    setPolishBotNotice('');
    try {
      const res = await kashanehApi.polishAdWithChatbot({
        renderedText: botCaption,
        propertyId: property.id,
        propertyCode: property.code,
      });
      setPrePolishBotCaption(botCaption);
      setBotCaption(res.polishedText);
      setPolishBotMode(res.mode);
      setPolishBotNotice(res.notice);
      showToast(
        'متن آگهی بهینه سازی شد',
        res.mode === 'llm'
          ? 'نسخه بهینه شده آماده بازبینی و انتشار در ربات است.'
          : 'بهینه سازی ساختاری بدون تغییر اعداد اعمال شد.',
        'success'
      );
    } catch (err) {
      showToast(
        'خطا در بهینه سازی متن آگهی',
        err instanceof Error ? err.message : 'امکان بهینه سازی متن آگهی وجود ندارد.',
        'error'
      );
    } finally {
      setPolishingBot(false);
    }
  };

  const handleRevertBotCaption = () => {
    if (!prePolishBotCaption) return;
    setBotCaption(prePolishBotCaption);
    setPrePolishBotCaption('');
    setPolishBotMode(null);
    setPolishBotNotice('');
  };

  const handleDownloadBotMediaZip = async () => {
    if (!property) return;
    if (selectedBotMediaIds !== null && selectedBotMediaIds.length === 0) {
      showToast('رسانه ای انتخاب نشده است', 'حداقل یک تصویر یا ویدئو را برای دانلود انتخاب کنید.', 'error');
      return;
    }
    setDownloadingBotZip(true);
    try {
      const res = await kashanehApi.downloadPropertyMediaZip(
        property.id,
        property.code,
        selectedBotMediaIds ?? undefined
      );
      const countText = res.fileCount ? ` (${toPersianDigits(res.fileCount)} فایل)` : '';
      showToast(
        'فایل ZIP آماده دانلود شد',
        `رسانه های ملک ${property.code}${countText} با موفقیت دریافت شد.`,
        'success'
      );
    } catch (err) {
      showToast(
        'خطا در دانلود فایل ZIP',
        err instanceof Error ? err.message : 'دریافت آرشیو رسانه ها ناموفق بود.',
        'error'
      );
    } finally {
      setDownloadingBotZip(false);
    }
  };

  const handlePublishToBot = async () => {
    if (!property) return;
    setPublishingBot(true);
    try {
      const job = await kashanehApi.publishBotProperty(botPlatform, {
        propertyId: property.id,
        ...(selectedTemplateId ? { templateId: selectedTemplateId } : {}),
        ...(botCaption.trim() ? { captionOverride: botCaption.trim() } : {}),
        ...(selectedBotMediaIds !== null ? { mediaIds: selectedBotMediaIds } : {}),
        sendLocation: sendBotLocation === true,
      });
      setPubJobs((prev) => [job, ...prev]);
      setBotModalOpen(false);
      showToast(
        'درخواست انتشار ثبت شد',
        `وضعیت انتشار در ${
          botPlatform === 'telegram'
            ? 'تلگرام'
            : botPlatform === 'telegram_supplemental'
              ? 'تلگرام مکمل (Telethon)'
              : 'روبیکا'
        }: ${publishStatusLabel(job.status)}`,
        job.status === 'failed' ? 'error' : 'success'
      );
    } catch (err) {
      showToast(
        'خطا در انتشار آگهی',
        err instanceof Error ? err.message : 'انتشار آگهی در ربات انجام نشد.',
        'error'
      );
    } finally {
      setPublishingBot(false);
    }
  };

  return (
    <AdminLayout
      title={property ? `پرونده ملک ${property.code}` : 'مشاهده پرونده ملک'}
      breadcrumb="جزئیات ملک"
      actions={
        property && (
          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/properties/${property.id}`}>
              <Button variant="outline" size="sm">
                <ExternalLink className="h-4 w-4" />
                مشاهده عمومی
              </Button>
            </Link>
            {canPublishBot && (
              <Button variant="gold" size="sm" onClick={() => void handleOpenBotModal()}>
                <Send className="h-4 w-4" />
                پیش نمایش و انتشار در ربات
              </Button>
            )}
            <Link to={`/admin/properties/${property.id}/edit`}>
              <Button size="sm">
                <Edit3 className="h-4 w-4" />
                ویرایش ملک
              </Button>
            </Link>
          </div>
        )
      }
    >
      <SeoHead title="جزئیات پرونده ملک | پنل کاشانه" description="مشاهده کامل اطلاعات عمومی و محرمانه ملک." />

      <div className="mb-4">
        <Link
          to="/admin/properties"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0B1F3A] dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowRight className="h-4 w-4" />
          بازگشت به فهرست املاک
        </Link>
      </div>

      {loading && <TableSkeleton rows={6} />}
      {!loading && error && <ErrorState description={error} />}

      {!loading && !error && property && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            {/* Summary Card */}
            <AdminSection
              title={`اطلاعات عمومی پرونده (${property.code})`}
              icon={<Home className="h-4 w-4" />}
              variant="gold"
              persistKey="prop_detail_summary"
              headerActions={
                <div className="flex items-center gap-2">
                  <StatusIndicator
                    status={property.status}
                    countdownDays={property.deletionCountdownDays}
                  />
                  {property.status === 'pending_deletion' && (
                    <Button size="sm" variant="outline" onClick={handleCancelDeletion}>
                      <RotateCcw className="h-3.5 w-3.5" />
                      لغو حذف
                    </Button>
                  )}
                </div>
              }
            >
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
                <Badge variant="gold">{categoryLabel(property.category)}</Badge>
                <Badge variant="navy">{dealTypeLabel(property.dealType)}</Badge>
                <span className="font-mono text-xs font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                  {property.code}
                </span>
                {property.isFeatured && <Badge variant="success">ملک ویژه</Badge>}
              </div>

              <h2 className="mt-4 text-xl font-extrabold text-[#0B1F3A] dark:text-white">
                {property.title}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {property.province ?? 'آذربایجان شرقی'}، {property.city}، {property.district} (
                {property.publicLocationLabel})
              </p>

              {/* Financial */}
              <div className="mt-5 grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-3 dark:bg-[#060F1D]">
                {(property.dealType === 'sale' ||
                  property.dealType === 'presale' ||
                  property.dealType === 'partnership') && (
                  <>
                    <div>
                      <p className="text-xs text-slate-500">قیمت کل</p>
                      <p className="mt-1 text-base font-extrabold text-[#0B1F3A] tabular-nums dark:text-[#D4AF37]">
                        {formatToman(property.price)}
                      </p>
                    </div>
                    {property.pricePerMeter > 0 && (
                      <div>
                        <p className="text-xs text-slate-500">قیمت هر متر مربع</p>
                        <p className="mt-1 text-sm font-bold tabular-nums">
                          {formatToman(property.pricePerMeter)}
                        </p>
                      </div>
                    )}
                  </>
                )}

                {(property.dealType === 'mortgage' || property.dealType === 'rent') && (
                  <>
                    <div>
                      <p className="text-xs text-slate-500">مبلغ رهن / ودیعه</p>
                      <p className="mt-1 text-base font-extrabold text-[#0B1F3A] tabular-nums dark:text-[#D4AF37]">
                        {formatToman(property.deposit)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">اجاره ماهانه</p>
                      <p className="mt-1 text-base font-bold tabular-nums">
                        {property.monthlyRent > 0 ? formatToman(property.monthlyRent) : 'رهن کامل'}
                      </p>
                    </div>
                  </>
                )}
              </div>

              {/* Specs */}
              <div className="mt-5 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                {property.area && (
                  <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                    <span className="text-slate-500">متراژ بنا:</span>{' '}
                    <strong className="tabular-nums">{formatNumberFa(property.area)} متر</strong>
                  </div>
                )}
                {property.landArea && (
                  <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                    <span className="text-slate-500">متراژ زمین:</span>{' '}
                    <strong className="tabular-nums">{formatNumberFa(property.landArea)} متر</strong>
                  </div>
                )}
                {property.category === 'villa_garden' ? (
                  <>
                    {property.documentType && (
                      <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                        <span className="text-slate-500">نوع سند:</span>{' '}
                        <strong>{property.documentType}</strong>
                      </div>
                    )}
                    {typeof property.hasVilla === 'boolean' && (
                      <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                        <span className="text-slate-500">ویلا دارد:</span>{' '}
                        <strong>{property.hasVilla ? 'بله' : 'خیر'}</strong>
                      </div>
                    )}
                    {property.hasVilla !== false ? (
                      <>
                        {typeof property.totalFloors === 'number' && (
                          <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                            <span className="text-slate-500">تعداد طبقات:</span>{' '}
                            <strong className="tabular-nums">{formatNumberFa(property.totalFloors)}</strong>
                          </div>
                        )}
                        {typeof property.bedrooms === 'number' && (
                          <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                            <span className="text-slate-500">تعداد اتاق خواب:</span>{' '}
                            <strong className="tabular-nums">{formatNumberFa(property.bedrooms)}</strong>
                          </div>
                        )}
                        {typeof property.bathrooms === 'number' && (
                          <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                            <span className="text-slate-500">تعداد سرویس بهداشتی:</span>{' '}
                            <strong className="tabular-nums">{formatNumberFa(property.bathrooms)}</strong>
                          </div>
                        )}
                        {property.yearBuilt && (
                          <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                            <span className="text-slate-500">سال ساخت:</span>{' '}
                            <strong className="tabular-nums">{toPersianDigits(property.yearBuilt)}</strong>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        {typeof property.fruitGarden === 'boolean' && (
                          <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                            <span className="text-slate-500">باغ میوه:</span>{' '}
                            <strong>{property.fruitGarden ? 'بله' : 'خیر'}</strong>
                          </div>
                        )}
                        {typeof property.plantableLand === 'boolean' && (
                          <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                            <span className="text-slate-500">زمین خالی مناسب برای کاشت:</span>{' '}
                            <strong>{property.plantableLand ? 'بله' : 'خیر'}</strong>
                          </div>
                        )}
                      </>
                    )}
                  </>
                ) : (
                  <>
                    {typeof property.bedrooms === 'number' && (
                      <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                        <span className="text-slate-500">تعداد خواب:</span>{' '}
                        <strong className="tabular-nums">{formatNumberFa(property.bedrooms)}</strong>
                      </div>
                    )}
                    {typeof property.bathrooms === 'number' && (
                      <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                        <span className="text-slate-500">تعداد سرویس:</span>{' '}
                        <strong className="tabular-nums">{formatNumberFa(property.bathrooms)}</strong>
                      </div>
                    )}
                    {typeof property.floor === 'number' && (
                      <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                        <span className="text-slate-500">طبقه:</span>{' '}
                        <strong className="tabular-nums">
                          {formatNumberFa(property.floor)}
                          {property.totalFloors ? ` از ${formatNumberFa(property.totalFloors)}` : ''}
                        </strong>
                      </div>
                    )}
                    {property.yearBuilt && (
                      <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                        <span className="text-slate-500">سال ساخت:</span>{' '}
                        <strong className="tabular-nums">{toPersianDigits(property.yearBuilt)}</strong>
                      </div>
                    )}
                    {property.documentType && (
                      <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                        <span className="text-slate-500">وضعیت سند:</span>{' '}
                        <strong>{property.documentType}</strong>
                      </div>
                    )}
                    {property.category === 'courtyard' && (
                      <>
                        <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                          <span className="text-slate-500">قابل سکونت:</span>{' '}
                          <strong>{property.habitable ? 'بله' : 'نیازمند بازسازی / کلنگی'}</strong>
                        </div>
                        <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                          <span className="text-slate-500">کوچه ماشین رو:</span>{' '}
                          <strong>{property.carAccessibleAlley ? 'دارد' : 'ندارد'}</strong>
                        </div>
                      </>
                    )}
                  </>
                )}
                {typeof property.waterChannelsCount === 'number' && (
                  <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                    <span className="text-slate-500">تعداد راه آب:</span>{' '}
                    <strong className="tabular-nums">{formatNumberFa(property.waterChannelsCount)}</strong>
                  </div>
                )}
              </div>

              {property.description && (
                <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">توضیحات</p>
                  <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-slate-300">
                    {property.description}
                  </p>
                </div>
              )}

              {property.features.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {property.features.map((f) => (
                    <span
                      key={f}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-[#060F1D]"
                    >
                      {f}
                    </span>
                  ))}
                </div>
              )}
            </AdminSection>

            {/* Gallery Preview */}
            <AdminSection
              title={`تصاویر ملک (${formatNumberFa(property.images.length)})`}
              icon={<ImageIcon className="h-4 w-4" />}
              variant="slate"
              persistKey="prop_detail_gallery"
            >
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {property.images.map((img) => (
                  <div
                    key={img.id}
                    className="aspect-[4/3] overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700"
                  >
                    <SafeImage src={img.url} alt={img.alt} />
                  </div>
                ))}
              </div>
              {property.videoUrl && (
                <p className="mt-3 text-xs text-slate-500">
                  ویدیو پیوست: <span dir="ltr">{property.videoUrl}</span>
                </p>
              )}
            </AdminSection>

            {/* Exact Map for Admin */}
            <AdminSection
              title="موقعیت مکانی دقیق روی نقشه (نمای مدیر)"
              icon={<MapPin className="h-4 w-4" />}
              variant="sky"
              persistKey="prop_detail_map"
            >
              <InteractiveLocationMap
                province={property.province}
                city={property.city}
                district={property.district}
                address={property.confidential.exactAddress}
                approximateMode={false}
                boundaryPolygon={property.boundaryPolygon}
                enableBoundaryOverlay={true}
                allowMeasurement={true}
                allowRouting={true}
                locationSelected={
                  adminLocation
                    ? adminLocation.locationSelected
                    : Boolean(property.locationSelected !== false && property.coordinates)
                }
                coordinates={
                  adminLocation?.locationSelected &&
                  adminLocation.latitude !== null &&
                  adminLocation.longitude !== null
                    ? { lat: adminLocation.latitude, lng: adminLocation.longitude }
                    : property.coordinates ?? null
                }
              />
            </AdminSection>
          </div>

          <div className="space-y-6 lg:col-span-4">
            {/* Confidential Box */}
            <AdminSection
              title="اطلاعات محرمانه پرونده"
              icon={<Lock className="h-4 w-4" />}
              variant="cream"
              persistKey="prop_detail_confidential"
            >
              <div className="space-y-3 text-xs">
                <div>
                  <span className="text-slate-500">نام مالک:</span>
                  <p className="mt-0.5 font-bold text-slate-900 dark:text-white">
                    {property.confidential.ownerName || 'ثبت نشده'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">شماره تماس مالک:</span>
                  <p className="mt-0.5 font-bold text-slate-900 tabular-nums dark:text-white" dir="ltr">
                    {property.confidential.ownerPhone || 'ثبت نشده'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">آدرس دقیق پلاک:</span>
                  <p className="mt-0.5 leading-6 text-slate-800 dark:text-slate-200">
                    {property.confidential.exactAddress || 'ثبت نشده'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">یادداشت داخلی:</span>
                  <p className="mt-0.5 leading-6 text-slate-700 dark:text-slate-300">
                    {property.confidential.internalNotes || 'موردی ثبت نشده'}
                  </p>
                </div>
              </div>
              <Link to="/admin/private-information" className="mt-4 block">
                <Button variant="outline" size="sm" className="w-full">
                  باز کردن مدیریت محرمانه و مذاکرات
                </Button>
              </Link>
            </AdminSection>

            {/* Metadata & Assignee */}
            <AdminSection
              title="مسئول پیگیری و تاریخ ها"
              icon={<Calendar className="h-4 w-4" />}
              variant="default"
              persistKey="prop_detail_meta"
            >
              <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
                <p className="flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-[#C59B27]" />
                  مسئول فایل: <strong>{property.assigneeName ?? property.advisor.name}</strong>
                </p>
                <p>
                  تاریخ ثبت ملک:{' '}
                  {formatDateFa(
                    property.registrationDate || property.expiresAt || property.createdAt
                  )}
                </p>
                <p>آخرین بروزرسانی: {formatDateTimeFa(property.updatedAt)}</p>
                <p>بازدید ثبت شده: {formatNumberFa(property.viewsCount)}</p>
              </div>
            </AdminSection>

            {/* Publication Jobs Summary */}
            <AdminSection
              title="وضعیت انتشار در شبکه ها"
              icon={<Send className="h-4 w-4" />}
              variant="jade"
              persistKey="prop_detail_pub_jobs"
              headerActions={
                <Link to="/admin/integrations" className="text-xs font-semibold text-[#C59B27] hover:underline">
                  مدیریت ربات ها
                </Link>
              }
            >
              {pubJobs.length === 0 ? (
                <p className="text-xs text-slate-500">
                  هنوز رویداد انتشاری برای این فایل ثبت نشده است.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pubJobs.map((job) => (
                    <div
                      key={job.id}
                      className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-[#060F1D]"
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span>{job.destination}</span>
                        <Badge
                          variant={
                            job.status === 'success'
                              ? 'success'
                              : job.status === 'failed' || job.status === 'delete_failed'
                              ? 'danger'
                              : 'warning'
                          }
                        >
                          {publishStatusLabel(job.status)}
                        </Badge>
                      </div>
                      <p className="mt-1 text-slate-500">{job.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </AdminSection>
          </div>
        </div>
      )}
      <Dialog
        open={botModalOpen}
        onClose={() => !publishingBot && !uploadingBotMedia && setBotModalOpen(false)}
        title="پیش نمایش و انتشار آگهی در ربات"
        description={
          property
            ? `انتخاب قالب آگهی، مدیریت رسانه ها و بررسی متن نهایی برای ${property.code} پیش از ارسال به کانال.`
            : undefined
        }
        maxWidthClass="max-w-3xl"
        footer={
          property ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {botPreviewMeta && (
                  <span>
                    رسانه انتخاب شده برای ارسال:{' '}
                    <strong className="text-[#0B1F3A] tabular-nums dark:text-[#E2C265]">
                      {toPersianDigits(
                        (
                          selectedBotMediaIds ??
                          (botPreviewMeta.mediaItems ?? []).map((m) => m.id)
                        ).length
                      )}
                    </strong>{' '}
                    مورد
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={publishingBot || uploadingBotMedia}
                  onClick={() => setBotModalOpen(false)}
                >
                  انصراف
                </Button>
                <Button
                  type="button"
                  variant="gold"
                  size="sm"
                  isLoading={publishingBot}
                  disabled={loadingPreview || uploadingBotMedia || !botCaption.trim()}
                  onClick={() => void handlePublishToBot()}
                >
                  <Send className="h-4 w-4" />
                  تایید و انتشار در{' '}
                  {botPlatform === 'telegram'
                    ? 'تلگرام'
                    : botPlatform === 'telegram_supplemental'
                      ? 'تلگرام مکمل (Telethon)'
                      : 'روبیکا'}
                </Button>
              </div>
            </div>
          ) : null
        }
      >
        {property && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label="بستر انتشار"
                value={botPlatform}
                onChange={(e) => {
                  const val = e.target.value;
                  const nextPlat =
                    val === 'rubika'
                      ? 'rubika'
                      : val === 'telegram_supplemental'
                        ? 'telegram_supplemental'
                        : 'telegram';
                  setBotPlatform(nextPlat);
                  setBotDestination('');
                  void loadBotPreview(property.id, nextPlat, selectedTemplateId);
                }}
              >
                <option value="telegram">تلگرام</option>
                <option value="telegram_supplemental">تلگرام مکمل (Telethon)</option>
                <option value="rubika">روبیکا</option>
              </Select>

              <Select
                label="قالب آگهی"
                value={selectedTemplateId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedTemplateId(nextId);
                  void loadBotPreview(property.id, botPlatform, nextId, null);
                }}
              >
                <option value="">قالب پیش فرض متناسب با دسته و معامله</option>
                {adTemplates.map((tmpl) => (
                  <option key={tmpl.id} value={tmpl.id}>
                    {tmpl.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-[#060F1D]">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  کانال متصل انتشار ({botPlatform === 'telegram' ? 'تلگرام' : botPlatform === 'telegram_supplemental' ? 'تلگرام مکمل' : 'روبیکا'}):
                </span>
                {botPreviewMeta?.destination ? (
                  <span dir="ltr" className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {botPreviewMeta.destination}
                  </span>
                ) : (
                  <Link
                    to="/admin/integrations"
                    onClick={() => setBotModalOpen(false)}
                    className="font-semibold text-amber-700 underline hover:text-amber-800 dark:text-amber-400"
                  >
                    اتصال کانال از بخش مرکزی ربات ها
                  </Link>
                )}
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  isLoading={loadingPreview}
                  disabled={polishingBot}
                  onClick={() => void loadBotPreview(property.id, botPlatform, selectedTemplateId, null)}
                >
                  <Eye className="h-4 w-4" />
                  تولید مجدد از قالب
                </Button>
                <Button
                  type="button"
                  variant="gold"
                  size="sm"
                  isLoading={polishingBot}
                  disabled={loadingPreview || !botCaption.trim()}
                  onClick={() => void handlePolishBotCaption()}
                >
                  <Sparkles className="h-4 w-4" />
                  بهینه سازی متن با چت بات
                </Button>
                {prePolishBotCaption && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleRevertBotCaption}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    بازگشت به متن قبلی
                  </Button>
                )}
              </div>
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-200">
              <input
                type="checkbox"
                checked={sendBotLocation}
                onChange={(e) => setSendBotLocation(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0B1F3A] focus:ring-[#C59B27]"
              />
              <span className="space-y-0.5">
                <span className="block font-medium">
                  ارسال پین موقعیت تقریبی روی نقشه به کانال
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  {botPlatform === 'rubika'
                    ? 'در حالت غیرفعال هیچ موقعیت مکانی ارسال نمی شود. در روبیکا مختصات دقیق هرگز ارسال نمی شود و پین نقشه فقط در صورت پشتیبانی بستر از داده تقریبی عمومی استفاده می کند.'
                    : 'پیش فرض خاموش است. فقط در صورت فعال کردن این گزینه، موقعیت تقریبی عمومی (بدون افشای مختصات دقیق یا اطلاعات محرمانه) ارسال می شود.'}
                </span>
              </span>
            </label>

            {botPreviewMeta?.templateName && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-500">
                  قالب اعمال شده: <strong>{botPreviewMeta.templateName}</strong>
                </p>
                {polishBotMode && (
                  <Badge variant={polishBotMode === 'llm' ? 'success' : 'gold'}>
                    {polishBotMode === 'llm' ? 'بهینه شده با هوش مصنوعی' : 'بهینه سازی ساختاری'}
                  </Badge>
                )}
              </div>
            )}

            {polishBotNotice && (
              <div className="rounded-xl border border-amber-300/70 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-700/40 dark:bg-amber-950/30 dark:text-amber-200">
                {polishBotNotice}
              </div>
            )}

            <Textarea
              label="متن نهایی آگهی (قابل ویرایش پیش از انتشار)"
              rows={7}
              value={botCaption}
              onChange={(e) => setBotCaption(e.target.value)}
            />

            {/* Direct File Upload & Bounded Media Selection for Bot Publishing */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#0B1F3A] dark:text-[#E2C265]">
                <span className="inline-flex items-center gap-1.5">
                  <ImageIcon className="h-4 w-4 text-[#C59B27]" />
                  رسانه های پیوست برای ارسال در ربات (
                  {toPersianDigits(
                    (selectedBotMediaIds ?? (botPreviewMeta?.mediaItems ?? []).map((m) => m.id)).length
                  )}{' '}
                  از {toPersianDigits(botPreviewMeta?.availableMedia?.length ?? 0)})
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#0B1F3A]/25 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0B1F3A] transition hover:bg-slate-100 dark:border-[#C59B27]/40 dark:bg-[#0B172A] dark:text-[#E2C265] ${
                      uploadingBotMedia ? 'pointer-events-none opacity-60' : ''
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5 text-[#C59B27]" />
                    <span>{uploadingBotMedia ? 'در حال بارگذاری...' : 'افزودن تصویر یا ویدئو'}</span>
                    <input
                      type="file"
                      multiple
                      disabled={uploadingBotMedia}
                      accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                      onChange={(e) => {
                        void handleUploadMediaInBotModal(e.target.files);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                  {(botPreviewMeta?.availableMedia?.length ?? 0) > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      isLoading={downloadingBotZip}
                      disabled={downloadingBotZip}
                      onClick={() => void handleDownloadBotMediaZip()}
                    >
                      <Download className="h-3.5 w-3.5 text-[#C59B27]" />
                      دانلود رسانه ها (ZIP)
                    </Button>
                  )}
                </div>
              </div>

              {botUploadProgress !== null && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-[#0B1F3A] dark:text-[#D4AF37]">
                    <span>در حال بارگذاری و پیوست فایل روی سرور...</span>
                    <span className="tabular-nums">{formatNumberFa(botUploadProgress)}٪</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full bg-[#C59B27] transition-all"
                      style={{ width: `${botUploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {(botPreviewMeta?.availableMedia?.length ?? 0) > 0 ? (
                <AdminMediaPreviewGrid
                  items={botPreviewMeta?.availableMedia ?? []}
                  selectedIds={
                    selectedBotMediaIds ?? (botPreviewMeta?.mediaItems ?? []).map((m) => m.id)
                  }
                  onToggle={handleToggleBotMedia}
                  onMove={handleMoveBotMedia}
                  maxHeightClass="max-h-[260px] sm:max-h-[300px]"
                />
              ) : (
                <p className="rounded-lg border border-dashed border-slate-300 bg-white/70 px-3 py-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-[#0B172A]/40 dark:text-slate-400">
                  هنوز تصویری برای این ملک پیوست نشده است. از دکمه «افزودن تصویر یا ویدئو» می توانید مستقیم فایل انتخاب و ارسال کنید.
                </p>
              )}
            </div>
          </div>
        )}
      </Dialog>
    </AdminLayout>
  );
}
