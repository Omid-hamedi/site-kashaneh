import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Edit3,
  ExternalLink,
  Eye,
  Lock,
  RotateCcw,
  Send,
  User,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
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
  const [botPreviewMeta, setBotPreviewMeta] = useState<BotPreviewResult | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [publishingBot, setPublishingBot] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!id) return;
      setLoading(true);
      setError(null);
      try {
        const [propResult, jobsResult, locResult] = await Promise.allSettled([
          kashanehApi.getPropertyById(id),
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
    templateId: string
  ) => {
    setLoadingPreview(true);
    try {
      const res = await kashanehApi.previewBotProperty(platform, {
        propertyId: propId,
        ...(templateId ? { templateId } : {}),
      });
      setBotPreviewMeta(res);
      setBotCaption(res.caption);
      setBotDestination((prev) => prev || res.destination);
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

  const handleOpenBotModal = async () => {
    if (!property) return;
    setBotModalOpen(true);
    setBotDestination('');
    if (adTemplates.length === 0) {
      try {
        const res = await kashanehApi.listAdTemplates({ activeOnly: true });
        setAdTemplates(res.results);
      } catch {
        // fallback cleanly to default resolution
      }
    }
    await loadBotPreview(property.id, botPlatform, selectedTemplateId);
  };

  const handlePublishToBot = async () => {
    if (!property) return;
    setPublishingBot(true);
    try {
      const job = await kashanehApi.publishBotProperty(botPlatform, {
        propertyId: property.id,
        ...(selectedTemplateId ? { templateId: selectedTemplateId } : {}),
        ...(botCaption.trim() ? { captionOverride: botCaption.trim() } : {}),
        ...(botDestination.trim() ? { destination: botDestination.trim() } : {}),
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
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="gold">{categoryLabel(property.category)}</Badge>
                  <Badge variant="navy">{dealTypeLabel(property.dealType)}</Badge>
                  <span className="font-mono text-xs font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                    {property.code}
                  </span>
                  {property.isFeatured && <Badge variant="success">ملک ویژه</Badge>}
                </div>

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
                {typeof property.bedrooms === 'number' && (
                  <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                    <span className="text-slate-500">تعداد خواب:</span>{' '}
                    <strong className="tabular-nums">{formatNumberFa(property.bedrooms)}</strong>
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
            </div>

            {/* Gallery Preview */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
              <h3 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                تصاویر ملک ({formatNumberFa(property.images.length)})
              </h3>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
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
            </div>

            {/* Exact Map for Admin */}
            <InteractiveLocationMap
              city={property.city}
              district={property.district}
              address={property.confidential.exactAddress}
              approximateMode={false}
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
          </div>

          <div className="space-y-6 lg:col-span-4">
            {/* Confidential Box */}
            <div className="rounded-2xl border border-amber-300 bg-amber-50/60 p-6 dark:border-amber-900/50 dark:bg-amber-950/20">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
                <Lock className="h-4 w-4" />
                <h3 className="text-base font-bold">اطلاعات محرمانه پرونده</h3>
              </div>
              <div className="mt-4 space-y-3 text-xs">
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
            </div>

            {/* Metadata & Assignee */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center gap-2 text-[#0B1F3A] dark:text-[#D4AF37]">
                <Calendar className="h-4 w-4" />
                <h3 className="text-base font-bold">مسئول پیگیری و تاریخ ها</h3>
              </div>
              <div className="mt-4 space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
                <p className="flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-[#C59B27]" />
                  مسئول فایل: <strong>{property.assigneeName ?? property.advisor.name}</strong>
                </p>
                <p>تاریخ ثبت: {formatDateTimeFa(property.createdAt)}</p>
                <p>آخرین بروزرسانی: {formatDateTimeFa(property.updatedAt)}</p>
                <p>تاریخ انقضا: {property.expiresAt ? formatDateFa(property.expiresAt) : 'بدون انقضا'}</p>
                <p>بازدید ثبت شده: {formatNumberFa(property.viewsCount)}</p>
              </div>
            </div>

            {/* Publication Jobs Summary */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[#0B1F3A] dark:text-[#D4AF37]">
                  <Send className="h-4 w-4" />
                  <h3 className="text-base font-bold">وضعیت انتشار در شبکه ها</h3>
                </div>
                <Link to="/admin/integrations" className="text-xs font-semibold text-[#C59B27]">
                  مدیریت ربات ها
                </Link>
              </div>

              {pubJobs.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  هنوز رویداد انتشاری برای این فایل ثبت نشده است.
                </p>
              ) : (
                <div className="mt-4 space-y-2.5">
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
            </div>
          </div>
        </div>
      )}
      <Dialog
        open={botModalOpen}
        onClose={() => !publishingBot && setBotModalOpen(false)}
        title="پیش نمایش و انتشار آگهی در ربات"
        description={
          property
            ? `انتخاب قالب آگهی و بررسی متن نهایی برای ${property.code} پیش از ارسال به کانال.`
            : undefined
        }
        maxWidthClass="max-w-2xl"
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
                  void loadBotPreview(property.id, botPlatform, nextId);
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="مقصد انتشار (اختیاری)"
                dir="ltr"
                value={botDestination}
                onChange={(e) => setBotDestination(e.target.value)}
                placeholder={botPreviewMeta?.destination || '@channel_or_chat_id'}
              />
              <div className="flex items-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  isLoading={loadingPreview}
                  onClick={() => void loadBotPreview(property.id, botPlatform, selectedTemplateId)}
                >
                  <Eye className="h-4 w-4" />
                  تولید مجدد از قالب
                </Button>
              </div>
            </div>

            {botPreviewMeta?.templateName && (
              <p className="text-xs text-slate-500">
                قالب اعمال شده: <strong>{botPreviewMeta.templateName}</strong>
              </p>
            )}

            <Textarea
              label="متن نهایی آگهی (قابل ویرایش پیش از انتشار)"
              rows={10}
              value={botCaption}
              onChange={(e) => setBotCaption(e.target.value)}
            />

            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={publishingBot}
                onClick={() => setBotModalOpen(false)}
              >
                انصراف
              </Button>
              <Button
                variant="gold"
                size="sm"
                isLoading={publishingBot}
                disabled={loadingPreview || !botCaption.trim()}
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
        )}
      </Dialog>
    </AdminLayout>
  );
}
