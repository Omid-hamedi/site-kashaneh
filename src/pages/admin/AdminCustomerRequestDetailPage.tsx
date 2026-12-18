import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ExternalLink,
  FilePlus2,
  Image as ImageIcon,
  Lock,
  Phone,
  ShieldCheck,
  User,
  XCircle,
} from 'lucide-react';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminSection } from '../../components/admin/AdminSection';
import { InteractiveLocationMap } from '../../components/property/InteractiveLocationMap';
import { SeoHead } from '../../components/seo/SeoHead';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Textarea } from '../../components/ui/FormControls';
import { SafeImage } from '../../components/ui/SafeImage';
import { ErrorState, TableSkeleton } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  categoryLabel,
  customerRequestDealTypeLabel,
  customerRequestStatusLabel,
  formatDateTimeFa,
  formatNumberFa,
  formatToman,
  toPersianDigits,
} from '../../lib/formatters';
import { kashanehApi } from '../../services/kashanehApi';
import type { CustomerAdRequest, CustomerRequestStatus } from '../../types/kashaneh';

export function AdminCustomerRequestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [req, setReq] = useState<CustomerAdRequest | null>(null);
  const [statusReasonOrNote, setStatusReasonOrNote] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!id) return;
      setLoading(true);
      setError(null);
      try {
        const data = await kashanehApi.getAdminCustomerRequestById(id);
        if (active) {
          setReq(data);
          setStatusReasonOrNote(data.statusReasonOrNote ?? '');
          setInternalNotes(data.internalNotes ?? '');
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'درخواست یافت نشد.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [id]);

  const handleUpdateStatus = async (nextStatus: CustomerRequestStatus) => {
    if (!req) return;
    if (nextStatus === 'rejected' && !statusReasonOrNote.trim()) {
      showToast('دلیل رد را بنویسید', 'برای رد درخواست، وارد کردن یادداشت یا دلیل الزامی است.', 'error');
      return;
    }
    setSaving(true);
    try {
      const updated = await kashanehApi.updateAdminCustomerRequest(
        req.id,
        {
          status: nextStatus,
          statusReasonOrNote: statusReasonOrNote.trim() || undefined,
          internalNotes: internalNotes.trim() || undefined,
        },
        user?.fullName ?? 'مدیر سیستم'
      );
      setReq(updated);
      showToast(
        'وضعیت درخواست بروزرسانی شد',
        `${updated.trackingCode}: ${customerRequestStatusLabel(updated.status)}`,
        'success'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNotesOnly = async () => {
    if (!req) return;
    setSaving(true);
    try {
      const updated = await kashanehApi.updateAdminCustomerRequest(
        req.id,
        {
          statusReasonOrNote: statusReasonOrNote.trim() || undefined,
          internalNotes: internalNotes.trim() || undefined,
        },
        user?.fullName ?? 'مدیر سیستم'
      );
      setReq(updated);
      showToast('یادداشت های داخلی ذخیره شد', updated.trackingCode, 'success');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout
      title={req ? `بررسی درخواست ${req.trackingCode}` : 'بررسی درخواست مشتری'}
      breadcrumb="جزئیات درخواست مشتری"
      actions={
        req &&
        (req.convertedPropertyId ? (
          <Link to={`/admin/properties/${req.convertedPropertyId}`}>
            <Button size="sm" variant="outline">
              <ExternalLink className="h-4 w-4" />
              مشاهده ملک تبدیل شده
            </Button>
          </Link>
        ) : (
          <Button
            size="sm"
            onClick={() => navigate('/admin/properties/new', { state: { fromRequest: req } })}
          >
            <FilePlus2 className="h-4 w-4" />
            انتقال به فرم ایجاد ملک
          </Button>
        ))
      }
    >
      <SeoHead
        title="جزئیات درخواست ثبت آگهی | پنل کاشانه"
        description="بررسی کامل اطلاعات ارسالی مالک و تبدیل به فایل رسمی املاک کاشانه."
      />

      <div className="mb-4">
        <Link
          to="/admin/customer-requests"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0B1F3A] dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowRight className="h-4 w-4" />
          بازگشت به لیست درخواست ها
        </Link>
      </div>

      {loading && <TableSkeleton rows={6} />}
      {!loading && error && <ErrorState description={error} />}

      {!loading && !error && req && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            <AdminSection
              title="خلاصه مشخصات ملک پیشنهادی"
              description="موقعیت، متراژ، سال ساخت، شرایط مالی پیشنهادی و امکانات ارسالی مالک."
              icon={<Building2 className="h-4 w-4" />}
              badge={
                <Badge variant={req.status === 'rejected' ? 'danger' : 'success'}>
                  {customerRequestStatusLabel(req.status)}
                </Badge>
              }
              persistKey="cust_req_detail_summary"
              variant="default"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="gold">{categoryLabel(req.category)}</Badge>
                  <Badge variant="navy">{customerRequestDealTypeLabel(req.dealType)}</Badge>
                  <span className="font-mono text-xs font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                    {req.trackingCode}
                  </span>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                  <span className="text-slate-500">موقعیت:</span>{' '}
                  <strong>
                    {req.province}، {req.city}
                    {req.district ? `، ${req.district}` : ''}
                  </strong>
                </div>
                <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                  <span className="text-slate-500">متراژ پیشنهادی:</span>{' '}
                  <strong className="tabular-nums">
                    {req.area ? `${formatNumberFa(req.area)} متر` : 'ثبت نشده'}
                  </strong>
                </div>
                <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                  <span className="text-slate-500">سال ساخت / سند:</span>{' '}
                  <strong>
                    {req.yearBuilt ? toPersianDigits(req.yearBuilt) : '—'}{' '}
                    {req.documentType ? `· ${req.documentType}` : ''}
                  </strong>
                </div>
              </div>

              <div className="mt-4 rounded-xl bg-slate-50 p-4 text-xs dark:bg-[#060F1D]">
                <p className="text-slate-500">شرایط مالی پیشنهادی مالک:</p>
                <p className="mt-1 text-base font-extrabold text-[#0B1F3A] tabular-nums dark:text-[#D4AF37]">
                  {req.proposedPrice
                    ? `قیمت پیشنهادی: ${formatToman(req.proposedPrice)}`
                    : req.deposit
                    ? `ودیعه / رهن: ${formatToman(req.deposit)}${
                        req.monthlyRent ? ` · اجاره: ${formatToman(req.monthlyRent)}` : ''
                      }`
                    : 'توافقی / بدون مبلغ اعلامی'}
                </p>
                {req.proposedPricePerMeter && req.proposedPricePerMeter > 0 ? (
                  <p className="mt-1.5 text-xs font-semibold text-slate-600 tabular-nums dark:text-slate-300">
                    قیمت هر متر مربع پیشنهادی: {formatToman(req.proposedPricePerMeter)}
                  </p>
                ) : null}
              </div>

              {req.additionalDescription && (
                <div className="mt-4">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    توضیحات تکمیلی ارسال شده:
                  </p>
                  <p className="mt-1.5 text-sm leading-7 text-slate-600 dark:text-slate-300">
                    {req.additionalDescription}
                  </p>
                </div>
              )}

              {req.features.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {req.features.map((f) => (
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

            {/* Confidential Address + Coordinates */}
            <AdminSection
              title="نشانی محرمانه ثبت شده توسط مالک"
              description="مختصات و نشانی دقیق فقط در پنل مدیریت قابل مشاهده است."
              icon={<Lock className="h-4 w-4" />}
              persistKey="cust_req_detail_confidential"
              variant="cream"
              bodyClassName="space-y-4"
            >
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {req.exactAddress}
              </p>
              {req.coordinates && (
                <InteractiveLocationMap
                  city={req.city}
                  district={req.district || req.city}
                  address={req.exactAddress}
                  approximateMode={false}
                  allowMeasurement={true}
                  allowRouting={true}
                  locationSelected={true}
                  coordinates={req.coordinates}
                />
              )}
            </AdminSection>

            {/* Media Preview */}
            <AdminSection
              title={`تصاویر و ویدیو ارسالی (${formatNumberFa(req.images.length)} تصویر)`}
              description="رسانه های پیوست شده توسط متقاضی ثبت آگهی."
              icon={<ImageIcon className="h-4 w-4" />}
              persistKey="cust_req_detail_media"
              variant="slate"
            >
              {req.images.length === 0 ? (
                <p className="text-xs text-slate-500">تصویری توسط مشتری بارگذاری نشده است.</p>
              ) : (
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {req.images.map((img) => (
                    <div
                      key={img.id}
                      className="aspect-[4/3] overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700"
                    >
                      <SafeImage src={img.previewUrl} alt={img.name} />
                    </div>
                  ))}
                </div>
              )}
              {req.video && (
                <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">
                  فایل ویدیو پیوست: <strong>{req.video.name}</strong>
                </p>
              )}
            </AdminSection>
          </div>

          <div className="space-y-5 lg:col-span-4">
            {/* Requester Info */}
            <AdminSection
              title="مشخصات تماس درخواست دهنده"
              description="اطلاعات تماس مستقیم متقاضی ثبت ملک."
              icon={<User className="h-4 w-4" />}
              persistKey="cust_req_detail_requester"
              variant="sky"
            >
              <div className="space-y-3 text-sm">
                <p className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
                  <User className="h-4 w-4 text-[#C59B27]" />
                  {req.requesterName}
                </p>
                <p className="flex items-center gap-2 font-bold text-[#0B1F3A] tabular-nums dark:text-[#D4AF37]">
                  <Phone className="h-4 w-4 text-[#C59B27]" />
                  <span dir="ltr">{req.requesterPhone}</span>
                </p>
                <p className="text-xs text-slate-500 tabular-nums">
                  زمان ثبت: {formatDateTimeFa(req.createdAt)}
                </p>
              </div>
            </AdminSection>

            {/* Review & Status Actions */}
            <AdminSection
              title="بررسی، هماهنگی و تغییر وضعیت"
              description="ثبت یادداشت برای متقاضی، تغییر وضعیت و تبدیل به آگهی رسمی."
              icon={<ShieldCheck className="h-4 w-4" />}
              persistKey="cust_req_detail_actions"
              variant="gold"
              bodyClassName="space-y-4"
            >

              <Textarea
                label="پیام وضعیت برای متقاضی (در صفحه درخواست های من نمایش داده می شود)"
                rows={2}
                value={statusReasonOrNote}
                onChange={(e) => setStatusReasonOrNote(e.target.value)}
                placeholder="مثال: در انتظار ارسال تصویر سند یا هماهنگی زمان بازدید..."
              />

              <Textarea
                label="یادداشت داخلی هماهنگی (محرمانه پنل مدیریت)"
                rows={3}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                placeholder="نتیجه تماس تلفنی با مالک..."
              />

              <Button
                variant="outline"
                size="sm"
                className="w-full"
                isLoading={saving}
                onClick={handleSaveNotesOnly}
              >
                ذخیره یادداشت ها
              </Button>

              <div className="grid grid-cols-1 gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                <Button
                  size="sm"
                  variant="secondary"
                  isLoading={saving}
                  onClick={() => handleUpdateStatus('coordinating')}
                >
                  تغییر به: در حال هماهنگی
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  isLoading={saving}
                  onClick={() => handleUpdateStatus('needs_info')}
                >
                  درخواست اطلاعات تکمیلی
                </Button>
                <Button
                  size="sm"
                  isLoading={saving}
                  onClick={() => handleUpdateStatus('approved')}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  تایید درخواست
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  isLoading={saving}
                  onClick={() => handleUpdateStatus('rejected')}
                >
                  <XCircle className="h-4 w-4" />
                  رد درخواست
                </Button>
              </div>

              <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                {req.convertedPropertyId ? (
                  <Link to={`/admin/properties/${req.convertedPropertyId}`}>
                    <Button variant="outline" className="w-full">
                      مشاهده آگهی رسمی ایجاد شده
                    </Button>
                  </Link>
                ) : (
                  <Button
                    className="w-full"
                    onClick={() =>
                      navigate('/admin/properties/new', { state: { fromRequest: req } })
                    }
                  >
                    <FilePlus2 className="h-4 w-4" />
                    تبدیل به آگهی رسمی در سایت
                  </Button>
                )}
              </div>
            </AdminSection>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
