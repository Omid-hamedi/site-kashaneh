import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  ImagePlus,
  Lock,
  ShieldAlert,
  Trash2,
  Video,
} from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { InteractiveLocationMap } from '../../components/property/InteractiveLocationMap';
import { LocationCascadeFields } from '../../components/property/LocationCascadeFields';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { FormattedPriceInput, Input, Select, Textarea } from '../../components/ui/FormControls';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  DOCUMENT_TYPE_OPTIONS,
  ORDERED_CATEGORIES,
  allowedDealTypesForCategory,
  customerRequestDealTypeLabel,
  facilityOptionsForCategory,
  formatNumberFa,
  formatToman,
} from '../../lib/formatters';
import {
  PHONE_PLACEHOLDER_FA,
  sanitizePhoneInput,
  sanitizeText,
  validatePhoneErrorFa,
} from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  CustomerAdRequest,
  DealType,
  PropertyCategorySlug,
  SiteSettings,
} from '../../types/kashaneh';

export function SubmitAdPage() {
  const { user, isAuthenticated } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [settings, setSettings] = useState<SiteSettings | null>(null);

  // Mandatory fields (pre-filled when logged in)
  const [requesterName, setRequesterName] = useState(user?.fullName ?? '');
  const [requesterPhone, setRequesterPhone] = useState(user?.phone ?? '');

  // Property specs (all optional except basic selections)
  const [category, setCategory] = useState<PropertyCategorySlug>('apartment');
  const [dealType, setDealType] = useState<DealType>('sale');
  const [province, setProvince] = useState('آذربایجان شرقی');
  const [city, setCity] = useState('تبریز');
  const [district, setDistrict] = useState('');
  const manualProvinceRef = useRef(false);
  const manualCityRef = useRef(false);
  const manualDistrictRef = useRef(false);
  const lastAutoAddressRef = useRef('');
  const [area, setArea] = useState('');
  const [proposedPrice, setProposedPrice] = useState('');
  const [proposedPricePerMeter, setProposedPricePerMeter] = useState('');
  const [deposit, setDeposit] = useState('');
  const [monthlyRent, setMonthlyRent] = useState('');
  const [yearBuilt, setYearBuilt] = useState('');
  const [documentType, setDocumentType] = useState('');
  const [facilities, setFacilities] = useState<string[]>([]);
  const [additionalDescription, setAdditionalDescription] = useState('');

  // Confidential exact location
  const [exactAddress, setExactAddress] = useState('');
  const [coordinates, setCoordinates] = useState<{ lat: number; lng: number } | undefined>(
    undefined
  );

  // Media uploaded via server (/uploads/...)
  const [images, setImages] = useState<Array<{ id: string; name: string; previewUrl: string }>>([]);
  const [video, setVideo] = useState<{ name: string; previewUrl?: string } | undefined>();
  const [imageUploadProgress, setImageUploadProgress] = useState<number | null>(null);
  const [videoUploadProgress, setVideoUploadProgress] = useState<number | null>(null);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedRequest, setSubmittedRequest] = useState<CustomerAdRequest | null>(null);

  useEffect(() => {
    void kashanehApi.getSiteSettings().then(setSettings);
  }, []);

  useEffect(() => {
    if (user) {
      setRequesterName((prev) => prev || user.fullName);
      setRequesterPhone((prev) => prev || sanitizePhoneInput(user.phone));
    }
  }, [user]);

  const maxImages = settings?.maxUserAdImages ?? 10;
  const maxVideos = settings?.maxUserAdVideos ?? 1;
  const allowedDeals = allowedDealTypesForCategory(category);
  const facilityOptions = facilityOptionsForCategory(category);

  const handleCategoryChange = (nextCat: PropertyCategorySlug) => {
    setCategory(nextCat);
    const nextAllowed = allowedDealTypesForCategory(nextCat);
    if (!nextAllowed.includes(dealType)) {
      setDealType(nextAllowed[0] ?? 'sale');
    }
    const nextFacs = facilityOptionsForCategory(nextCat);
    setFacilities((prev) => prev.filter((f) => nextFacs.includes(f)));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    const remaining = maxImages - images.length;
    if (remaining <= 0) {
      showToast('سقف تصاویر تکمیل است', `حداکثر ${formatNumberFa(maxImages)} تصویر مجاز است.`, 'error');
      return;
    }
    const selected = files.slice(0, remaining);
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    for (let idx = 0; idx < selected.length; idx += 1) {
      const file = selected[idx];
      if (!allowed.includes(file.type)) {
        showToast('فرمت نامعتبر', `فایل ${file.name} باید JPG، PNG یا WebP باشد.`, 'error');
        continue;
      }
      if (file.size > 15 * 1024 * 1024) {
        showToast('حجم فایل زیاد است', `حجم تصویر ${file.name} نباید بیش از ۱۵ مگابایت باشد.`, 'error');
        continue;
      }
      try {
        setImageUploadProgress(0);
        const asset = await kashanehApi.uploadMediaFile(
          file,
          { scope: 'request', title: file.name, alt: file.name },
          (pct) => {
            setImageUploadProgress(Math.round(((idx + pct / 100) / selected.length) * 100));
          }
        );
        setImages((prev) => [...prev, { id: asset.id, name: file.name, previewUrl: asset.url }]);
      } catch (err) {
        showToast(
          'خطا در بارگذاری تصویر',
          err instanceof Error ? err.message : 'دوباره تلاش کنید.',
          'error'
        );
      }
    }
    setImageUploadProgress(null);
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['video/mp4', 'video/webm'].includes(file.type)) {
      showToast('فرمت ویدئو نامعتبر است', 'فقط فرمت های MP4 و WebM پشتیبانی می شوند.', 'error');
      return;
    }
    if (file.size > 80 * 1024 * 1024) {
      showToast('حجم ویدئو زیاد است', 'حداکثر حجم مجاز برای ویدئو ۸۰ مگابایت است.', 'error');
      return;
    }
    setVideoUploadProgress(0);
    try {
      const asset = await kashanehApi.uploadMediaFile(
        file,
        { scope: 'request', title: file.name },
        (pct) => setVideoUploadProgress(pct)
      );
      setVideo({
        name: file.name,
        previewUrl: asset.url,
      });
      showToast('ویدئو بارگذاری شد', file.name, 'success');
    } catch (err) {
      showToast(
        'خطا در بارگذاری ویدئو',
        err instanceof Error ? err.message : 'دوباره تلاش کنید.',
        'error'
      );
    } finally {
      setVideoUploadProgress(null);
    }
  };

  const isPriceDeal =
    dealType === 'sale' ||
    dealType === 'sell' ||
    dealType === 'presale' ||
    dealType === 'pre_sell' ||
    dealType === 'partnership';

  const handleProposedPriceChange = (val: string) => {
    setProposedPrice(val);
    const numPrice = Number(val);
    const numArea = Number(area) || 0;
    if (isPriceDeal && numArea > 0 && Number.isFinite(numPrice) && numPrice > 0) {
      setProposedPricePerMeter(String(Math.round(numPrice / numArea)));
    } else if (!val || numPrice <= 0) {
      setProposedPricePerMeter('');
    }
  };

  const handleProposedPpmChange = (val: string) => {
    setProposedPricePerMeter(val);
    const numPpm = Number(val);
    const numArea = Number(area) || 0;
    if (isPriceDeal && numArea > 0 && Number.isFinite(numPpm) && numPpm > 0) {
      setProposedPrice(String(Math.round(numPpm * numArea)));
    }
  };

  const handleAreaChange = (val: string) => {
    setArea(val);
    const numArea = Number(val) || 0;
    if (isPriceDeal && numArea > 0) {
      const numPrice = Number(proposedPrice) || 0;
      const numPpm = Number(proposedPricePerMeter) || 0;
      if (numPrice > 0) {
        setProposedPricePerMeter(String(Math.round(numPrice / numArea)));
      } else if (numPpm > 0) {
        setProposedPrice(String(Math.round(numPpm * numArea)));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !user) return;

    const nextErrors: Record<string, string> = {};
    if (sanitizeText(requesterName).length < 2) {
      nextErrors.requesterName = 'وارد کردن نام متقاضی الزامی است.';
    }
    const phoneErr = validatePhoneErrorFa(requesterPhone, {
      required: true,
      label: 'شماره تلفن تماس',
    });
    if (phoneErr) {
      nextErrors.requesterPhone = phoneErr;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const numArea = area ? Number(area) : undefined;
    let finalProposedPrice = isPriceDeal && proposedPrice ? Number(proposedPrice) : undefined;
    let finalProposedPpm =
      isPriceDeal && proposedPricePerMeter ? Number(proposedPricePerMeter) : undefined;
    if (isPriceDeal && !finalProposedPrice && finalProposedPpm && numArea && numArea > 0) {
      finalProposedPrice = Math.round(finalProposedPpm * numArea);
    }
    if (isPriceDeal && !finalProposedPpm && finalProposedPrice && numArea && numArea > 0) {
      finalProposedPpm = Math.round(finalProposedPrice / numArea);
    }

    setSubmitting(true);
    try {
      const created = await kashanehApi.createCustomerRequest({
        userId: user.id,
        requesterName: sanitizeText(requesterName),
        requesterPhone: sanitizePhoneInput(requesterPhone),
        category,
        dealType,
        province,
        city: city.trim() || 'تبریز',
        district: district.trim() || undefined,
        area: numArea,
        proposedPrice: finalProposedPrice,
        proposedPricePerMeter: finalProposedPpm,
        deposit: !isPriceDeal && deposit ? Number(deposit) : undefined,
        monthlyRent: dealType === 'rent' && monthlyRent ? Number(monthlyRent) : undefined,
        yearBuilt: yearBuilt ? Number(yearBuilt) : undefined,
        documentType: documentType || undefined,
        features: facilities,
        additionalDescription: additionalDescription.trim() || undefined,
        exactAddress: exactAddress.trim() || 'هماهنگی تلفنی جهت نشانی دقیق',
        coordinates,
        images,
        video,
      });
      setSubmittedRequest(created);
      showToast('درخواست آگهی ثبت شد', `کد پیگیری: ${created.trackingCode}`, 'success');
    } catch (err) {
      showToast('خطا در ثبت درخواست', err instanceof Error ? err.message : 'دوباره تلاش کنید.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <SeoHead
        title="ثبت آگهی ملک | املاک کاشانه"
        description="ثبت درخواست آگهی ملک توسط کاربران و ارسال اطلاعات محرمانه برای بررسی و انتشار توسط کارشناسان کاشانه."
        canonicalPath="/submit-ad"
      />

      <div className="bg-gradient-to-b from-[#0B1F3A] to-[#13294B] py-10 text-white">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <h1 className="text-2xl font-extrabold sm:text-3xl">ثبت آگهی ملک توسط مالک یا متقاضی</h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-200">
            اطلاعات ملک خود را ثبت کنید تا پس از بررسی کارشناسان کاشانه، آگهی تایید و در وب سایت
            منتشر شود. اطلاعات تماس و آدرس دقیق شما محرمانه باقی می ماند.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        {!isAuthenticated ? (
          <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0B1F3A] text-[#D4AF37]">
              <Lock className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-xl font-bold text-[#0B1F3A] dark:text-white">
              برای ثبت آگهی وارد حساب کاربری شوید
            </h2>
            <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-slate-400">
              به منظور احراز هویت متقاضی، پیگیری وضعیت بررسی و حفظ امنیت اطلاعات، ثبت آگهی تنها
              برای کاربران وارد شده امکان پذیر است.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link to="/login?redirect=/submit-ad">
                <Button variant="gold">ورود به حساب کاربری</Button>
              </Link>
              <Link to="/register?redirect=/submit-ad">
                <Button variant="outline">ثبت نام در کاشانه</Button>
              </Link>
            </div>
          </div>
        ) : submittedRequest ? (
          <div className="mx-auto max-w-2xl rounded-2xl border border-emerald-200 bg-white p-8 text-center dark:border-emerald-900/50 dark:bg-[#0B172A]">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600 dark:text-emerald-400" />
            <h2 className="mt-4 text-xl font-extrabold text-[#0B1F3A] dark:text-white">
              درخواست ثبت آگهی با موفقیت دریافت شد
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              کد پیگیری ثبت درخواست شما:
            </p>
            <p
              dir="ltr"
              className="mt-2 inline-block rounded-xl bg-slate-100 px-4 py-2 font-mono text-sm font-bold text-[#0B1F3A] dark:bg-[#060F1D] dark:text-[#D4AF37]"
            >
              {submittedRequest.trackingCode}
            </p>
            <p className="mt-3 text-xs leading-6 text-slate-500 dark:text-slate-400">
              وضعیت فعلی درخواست «در انتظار بررسی» است و می توانید تمامی مراحل را در بخش درخواست های
              من پیگیری نمایید.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button onClick={() => navigate('/my-requests')}>مشاهده درخواست های من</Button>
              <Button
                variant="outline"
                onClick={() => {
                  setSubmittedRequest(null);
                  setImages([]);
                  setVideo(undefined);
                  setExactAddress('');
                  setAdditionalDescription('');
                }}
              >
                ثبت درخواست جدید
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6" noValidate>
            {/* 1. Mandatory Applicant Contact Info */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-[#0B172A]">
              <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                ۱. مشخصات ثبت کننده درخواست (الزامی)
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="نام و نام خانوادگی *"
                  value={requesterName}
                  onChange={(e) => setRequesterName(e.target.value)}
                  error={errors.requesterName}
                />
                <Input
                  label="شماره تلفن تماس *"
                  dir="ltr"
                  type="tel"
                  inputMode="numeric"
                  maxLength={13}
                  placeholder={PHONE_PLACEHOLDER_FA}
                  value={requesterPhone}
                  onChange={(e) => setRequesterPhone(sanitizePhoneInput(e.target.value))}
                  error={errors.requesterPhone}
                />
              </div>
            </div>

            {/* 2. Property Category, Deal & Optional Specs */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5 dark:border-slate-800 dark:bg-[#0B172A]">
              <div>
                <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                  ۲. مشخصات ملک (تمامی فیلدهای این بخش اختیاری هستند)
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  تنها اطلاعاتی که از آن ها اطمینان دارید را تکمیل نمایید؛ تکمیل بقیه موارد توسط
                  کارشناسان انجام می شود.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Select
                  label="نوع ملک"
                  value={category}
                  onChange={(e) => handleCategoryChange(e.target.value as PropertyCategorySlug)}
                >
                  {ORDERED_CATEGORIES.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.label}
                    </option>
                  ))}
                </Select>

                <Select
                  label="نوع معامله"
                  value={dealType}
                  onChange={(e) => setDealType(e.target.value as DealType)}
                >
                  {allowedDeals.map((d) => (
                    <option key={d} value={d}>
                      {customerRequestDealTypeLabel(d)}
                    </option>
                  ))}
                </Select>
              </div>

              <LocationCascadeFields
                province={province}
                city={city}
                district={district}
                districtLabel="محله / محدوده (اختیاری)"
                onProvinceChange={(val, isManual) => {
                  setProvince(val);
                  if (isManual) manualProvinceRef.current = true;
                }}
                onCityChange={(val, isManual) => {
                  setCity(val);
                  if (isManual) manualCityRef.current = true;
                }}
                onDistrictChange={(val, isManual) => {
                  setDistrict(val);
                  if (isManual) manualDistrictRef.current = true;
                }}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label="متراژ تقریبی به متر مربع (اختیاری)"
                  type="number"
                  dir="ltr"
                  value={area}
                  onChange={(e) => handleAreaChange(e.target.value)}
                />

                {dealType === 'rent' ? (
                  <>
                    <FormattedPriceInput
                      label="مبلغ رهن پیشنهادی به تومان (اختیاری)"
                      value={deposit}
                      onValueChange={setDeposit}
                    />
                    <FormattedPriceInput
                      label="اجاره ماهانه پیشنهادی به تومان (اختیاری)"
                      value={monthlyRent}
                      onValueChange={setMonthlyRent}
                    />
                  </>
                ) : dealType === 'mortgage' ? (
                  <FormattedPriceInput
                    label="مبلغ رهن کامل پیشنهادی به تومان (اختیاری)"
                    value={deposit}
                    onValueChange={setDeposit}
                  />
                ) : (
                  <>
                    <FormattedPriceInput
                      label="قیمت کل پیشنهادی به تومان (اختیاری)"
                      value={proposedPrice}
                      onValueChange={handleProposedPriceChange}
                    />
                    <FormattedPriceInput
                      label="قیمت هر متر مربع به تومان (اختیاری)"
                      value={proposedPricePerMeter}
                      onValueChange={handleProposedPpmChange}
                    />
                  </>
                )}

                {category !== 'land' && (
                  <Input
                    label="سال ساخت (اختیاری)"
                    type="number"
                    dir="ltr"
                    placeholder="مثال: 1402"
                    value={yearBuilt}
                    onChange={(e) => setYearBuilt(e.target.value)}
                  />
                )}

                <div>
                  <Input
                    label="نوع سند (اختیاری)"
                    list="submit-ad-doc-types"
                    value={documentType}
                    onChange={(e) => setDocumentType(e.target.value)}
                    placeholder="انتخاب یا تایپ نوع سند..."
                  />
                  <datalist id="submit-ad-doc-types">
                    {DOCUMENT_TYPE_OPTIONS.map((doc) => (
                      <option key={doc} value={doc} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  امکانات موجود (اختیاری)
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {facilityOptions.map((fac) => (
                    <label
                      key={fac}
                      className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={facilities.includes(fac)}
                        onChange={() =>
                          setFacilities((prev) =>
                            prev.includes(fac) ? prev.filter((x) => x !== fac) : [...prev, fac]
                          )
                        }
                        className="h-4 w-4 rounded accent-[#0B1F3A] dark:accent-[#C59B27]"
                      />
                      {fac}
                    </label>
                  ))}
                </div>
              </div>

              <Textarea
                label="توضیحات تکمیلی (اختیاری)"
                rows={3}
                placeholder="توضیحات اضافی درباره موقعیت، شرایط معامله یا زمان بازدید..."
                value={additionalDescription}
                onChange={(e) => setAdditionalDescription(e.target.value)}
              />
            </div>

            {/* 3. Confidential Exact Address & Map Picker */}
            <div className="rounded-2xl border border-[#C59B27]/40 bg-white p-6 space-y-4 dark:bg-[#0B172A]">
              <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs leading-6 text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#C59B27]" />
                <span>
                  نشانی دقیق و موقعیت انتخاب شده روی نقشه کاملا محرمانه بوده و فقط برای بررسی و
                  هماهنگی کارشناسان کاشانه ارسال می شود و در سایت عمومی نمایش داده نخواهد شد.
                </span>
              </div>

              <Input
                label="آدرس دقیق ملک (محرمانه)"
                placeholder="خیابان، کوچه، پلاک و واحد..."
                value={exactAddress}
                onChange={(e) => setExactAddress(e.target.value)}
              />

              <InteractiveLocationMap
                province={province || 'آذربایجان شرقی'}
                city={city || 'تبریز'}
                district={district || 'انتخاب موقعیت'}
                approximateMode={false}
                pickerMode={true}
                searchable={true}
                simpleMode={true}
                default3d={true}
                autoReverseOnPick={true}
                locationSelected={Boolean(coordinates)}
                coordinates={coordinates ?? null}
                onPickCoordinates={(coords) => setCoordinates(coords)}
                onClearLocation={() => setCoordinates(undefined)}
                onReverseAddressResolved={(res) => {
                  const nextAddr = res.formattedAddress?.trim() || '';
                  if (
                    nextAddr &&
                    (!exactAddress.trim() || exactAddress.trim() === lastAutoAddressRef.current)
                  ) {
                    setExactAddress(nextAddr);
                    lastAutoAddressRef.current = nextAddr;
                  }
                  if (res.state?.trim() && (!province.trim() || !manualProvinceRef.current)) {
                    setProvince(res.state.trim());
                  }
                  if (res.city?.trim() && (!city.trim() || !manualCityRef.current)) {
                    setCity(res.city.trim());
                  }
                  if (res.neighbourhood?.trim() && (!district.trim() || !manualDistrictRef.current)) {
                    setDistrict(res.neighbourhood.trim());
                  }
                }}
              />
            </div>

            {/* 4. Media Uploader (Up to 10 images + 1 video) */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-[#0B172A]">
              <div>
                <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">
                  ۴. تصاویر و ویدیو ملک (اختیاری)
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  حداکثر {formatNumberFa(maxImages)} تصویر و {formatNumberFa(maxVideos)} ویدیو ·{' '}
                  {settings?.maxMediaSizeLabel ?? 'حداکثر ۱۰ مگابایت برای هر فایل'} ·{' '}
                  {settings?.allowedMediaFormatsLabel ?? 'JPG, PNG, WEBP, MP4'}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-5 text-center hover:border-[#C59B27] dark:border-slate-700 dark:bg-[#060F1D]">
                  <ImagePlus className="h-6 w-6 text-[#C59B27]" />
                  <span className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {imageUploadProgress !== null
                      ? `در حال بارگذاری تصویر (${formatNumberFa(imageUploadProgress)}٪)...`
                      : `انتخاب تصاویر (${formatNumberFa(images.length)} از ${formatNumberFa(maxImages)})`}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(e) => void handleImageUpload(e)}
                    className="hidden"
                  />
                </label>

                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-5 text-center hover:border-[#C59B27] dark:border-slate-700 dark:bg-[#060F1D]">
                  <Video className="h-6 w-6 text-[#C59B27]" />
                  <span className="mt-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {videoUploadProgress !== null
                      ? `در حال بارگذاری ویدئو (${formatNumberFa(videoUploadProgress)}٪)...`
                      : video
                        ? `ویدیو بارگذاری شد: ${video.name}`
                        : 'انتخاب ۱ ویدیو کوتاه (MP4 یا WebM)'}
                  </span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm"
                    onChange={(e) => void handleVideoUpload(e)}
                    className="hidden"
                  />
                </label>
              </div>

              {images.length > 0 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  {images.map((img) => (
                    <div
                      key={img.id}
                      className="relative aspect-[4/3] overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800"
                    >
                      <img
                        src={img.previewUrl}
                        alt={img.name}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setImages((prev) => prev.filter((item) => item.id !== img.id))
                        }
                        aria-label="حذف تصویر"
                        className="absolute left-1.5 top-1.5 rounded-lg bg-rose-600 p-1 text-white cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {video && (
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-[#060F1D]">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    ویدیو پیوست شده: {video.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setVideo(undefined)}
                    className="text-rose-600 hover:underline cursor-pointer"
                  >
                    حذف ویدیو
                  </button>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3">
              <Button type="submit" size="lg" variant="gold" isLoading={submitting} disabled={submitting}>
                ثبت نهایی و ارسال برای بررسی کارشناسان
              </Button>
            </div>
          </form>
        )}
      </div>
    </PublicLayout>
  );
}
