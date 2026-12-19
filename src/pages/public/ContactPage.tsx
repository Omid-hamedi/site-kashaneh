import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Mail, MapPin, Phone, Share2 } from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import {
  InstagramBrandIcon,
  RubikaBrandIcon,
  TelegramBrandIcon,
  WhatsAppBrandIcon,
  getSafeHttpUrl,
} from '../../components/layout/SocialBrandIcons';
import { LazyInteractiveLocationMap as InteractiveLocationMap } from '../../components/property/LazyInteractiveLocationMap';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Input, Select, Textarea } from '../../components/ui/FormControls';
import { useToast } from '../../contexts/ToastContext';
import {
  PHONE_PLACEHOLDER_FA,
  isValidEmail,
  sanitizePhoneInput,
  sanitizeText,
  validatePhoneErrorFa,
} from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';
import { INITIAL_ABOUT_CONTACT_CONFIG } from '../../services/seedData';
import type { AboutContactConfig } from '../../types/kashaneh';

export function ContactPage() {
  const { showToast } = useToast();
  const [config, setConfig] = useState<AboutContactConfig>(INITIAL_ABOUT_CONTACT_CONFIG);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('خرید ملک');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    void kashanehApi.getAboutContactConfig().then(setConfig);

    const onUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<AboutContactConfig>).detail;
      if (detail) {
        setConfig(detail);
      } else {
        void kashanehApi.getAboutContactConfig().then(setConfig);
      }
    };
    const onSiteUpdated = () => {
      void kashanehApi.getAboutContactConfig().then(setConfig);
    };
    window.addEventListener('kashaneh:about-contact-updated', onUpdated);
    window.addEventListener('kashaneh:site-settings-updated', onSiteUpdated);
    return () => {
      window.removeEventListener('kashaneh:about-contact-updated', onUpdated);
      window.removeEventListener('kashaneh:site-settings-updated', onSiteUpdated);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (sanitizeText(fullName).length < 2) {
      nextErrors.fullName = 'وارد کردن نام و نام خانوادگی الزامی است.';
    }
    const phoneErr = validatePhoneErrorFa(phone, {
      required: true,
      label: 'شماره تماس',
    });
    if (phoneErr) {
      nextErrors.phone = phoneErr;
    }
    if (email.trim() && !isValidEmail(email)) {
      nextErrors.email = 'فرمت ایمیل وارد شده صحیح نیست.';
    }
    if (sanitizeText(message).length < 10) {
      nextErrors.message = 'متن پیام باید حداقل ۱۰ کاراکتر باشد.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    await new Promise((r) => window.setTimeout(r, 450));
    setSubmitting(false);
    setSubmitted(true);
    showToast('پیام شما ثبت شد', 'درخواست شما در سامانه کاشانه دریافت گردید.', 'success');
  };

  const phoneItems = [
    { label: 'شماره تماس اصلی', value: config.mainPhone },
    { label: 'تلفن ثابت دفتر', value: config.officePhone },
    { label: 'شماره پشتیبانی', value: config.supportPhone },
  ].filter((item) => item.value && item.value.trim().length > 0 && !item.value.includes('placeholder'));

  const socialLinks = [
    {
      label: 'اینستاگرام کاشانه',
      url: getSafeHttpUrl(config.instagramUrl),
      Icon: InstagramBrandIcon,
    },
    {
      label: 'تلگرام کاشانه',
      url: getSafeHttpUrl(config.telegramUrl),
      Icon: TelegramBrandIcon,
    },
    {
      label: 'واتساپ کاشانه',
      url: getSafeHttpUrl(config.whatsappUrl),
      Icon: WhatsAppBrandIcon,
    },
    {
      label: 'روبیکا کاشانه',
      url: getSafeHttpUrl(config.rubikaUrl),
      Icon: RubikaBrandIcon,
    },
  ].filter((item) => Boolean(item.url));

  return (
    <PublicLayout>
      <SeoHead
        title={`${config.contactHeroTitle || 'تماس با ما'} | املاک کاشانه`}
        description={
          config.contactHeroSubtitle ||
          'اطلاعات تماس دفتر املاک کاشانه، ساعات پاسخگویی و فرم ارتباط مستقیم با مشاوران.'
        }
        canonicalPath="/contact"
      />

      <div className="bg-gradient-to-b from-[#0B1F3A] to-[#13294B] py-12 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <span className="inline-block rounded-lg border border-[#C59B27]/40 bg-[#C59B27]/15 px-3 py-1 text-xs font-semibold text-[#E2C265]">
            {config.contactHeroBadge || 'ارتباط مستقیم با تیم مشاوران کاشانه'}
          </span>
          <h1 className="mt-3 text-3xl font-extrabold">{config.contactHeroTitle}</h1>
          <p className="mt-2.5 max-w-2xl text-sm leading-7 text-slate-200 sm:text-base">
            {config.contactHeroSubtitle}
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
              <h2 className="border-b border-slate-100 pb-3 text-base font-bold text-[#0B1F3A] dark:border-slate-800 dark:text-white">
                {config.contactInfoTitle || 'اطلاعات تماس رسمی دفتر'}
              </h2>

              <div className="flex items-start gap-3">
                <MapPin className="mt-1 h-5 w-5 shrink-0 text-[#C59B27]" />
                <div>
                  <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">نشانی دفتر</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">
                    {config.officeAddress || 'نشانی دفتر در پنل مدیریت قابل تنظیم است.'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Phone className="mt-1 h-5 w-5 shrink-0 text-[#C59B27]" />
                <div>
                  <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                    شماره های تماس دفتر
                  </h3>
                  {phoneItems.length > 0 ? (
                    <div className="mt-1 space-y-1">
                      {phoneItems.map((p) => (
                        <div
                          key={p.label}
                          className="flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-400"
                        >
                          <span className="text-xs text-slate-500">{p.label}:</span>
                          <a
                            href={`tel:${p.value}`}
                            dir="ltr"
                            className="font-semibold text-[#0B1F3A] tabular-nums hover:text-[#C59B27] dark:text-slate-200"
                          >
                            {p.value}
                          </a>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      شماره تماس های رسمی از طریق پنل مدیریت قابل ثبت هستند.
                    </p>
                  )}
                </div>
              </div>

              {config.supportEmail && (
                <div className="flex items-start gap-3">
                  <Mail className="mt-1 h-5 w-5 shrink-0 text-[#C59B27]" />
                  <div>
                    <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                      پست الکترونیک رسمی
                    </h3>
                    <a
                      href={`mailto:${config.supportEmail}`}
                      dir="ltr"
                      className="mt-1 inline-block text-sm text-slate-600 hover:text-[#C59B27] dark:text-slate-400"
                    >
                      {config.supportEmail}
                    </a>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-3">
                <Clock className="mt-1 h-5 w-5 shrink-0 text-[#C59B27]" />
                <div>
                  <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                    ساعات پاسخگویی
                  </h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    {config.workingHours || 'شنبه تا پنجشنبه، ساعت ۹:۰۰ تا ۲۰:۰۰'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <Share2 className="mt-1 h-5 w-5 shrink-0 text-[#C59B27]" />
                <div className="w-full">
                  <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                    {config.contactSocialTitle || 'شبکه های ارتباطی رسمی'}
                  </h3>
                  {config.contactSocialSubtitle && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {config.contactSocialSubtitle}
                    </p>
                  )}
                  {socialLinks.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap gap-2 text-xs">
                      {socialLinks.map(({ label, url, Icon }) => (
                        <a
                          key={label}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 font-medium text-slate-700 transition hover:border-[#C59B27] hover:text-[#0B1F3A] dark:border-slate-700 dark:text-slate-300 dark:hover:text-white"
                        >
                          <Icon className="h-5 w-5 shrink-0" />
                          <span>{label}</span>
                        </a>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1.5 text-xs text-slate-400">
                      لینک شبکه های اجتماعی پس از تنظیم در پنل مدیریت نمایش داده می شوند.
                    </p>
                  )}
                </div>
              </div>
            </div>

            {config.contactImageUrl && (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B172A]">
                <img
                  src={config.contactImageUrl}
                  alt={config.contactImageLabel || 'دفتر مرکزی املاک کاشانه'}
                  className="w-full"
                  style={{
                    height: config.contactImageConfig?.height
                      ? `${config.contactImageConfig.height}px`
                      : '220px',
                    width: config.contactImageConfig?.width
                      ? `${config.contactImageConfig.width}px`
                      : '100%',
                    marginInline: config.contactImageConfig?.width ? 'auto' : undefined,
                    objectFit: config.contactImageConfig?.objectFit || 'cover',
                    objectPosition: config.contactImageConfig?.objectPosition || '50% 50%',
                  }}
                />
                {config.contactImageLabel && (
                  <p className="px-4 py-2.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                    {config.contactImageLabel}
                  </p>
                )}
              </div>
            )}

            {config.officeMapConfigured &&
            config.officeLatitude !== null &&
            config.officeLongitude !== null ? (
              <div className="space-y-2">
                {config.contactMapTitle && (
                  <div>
                    <h3 className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                      {config.contactMapTitle}
                    </h3>
                    {config.contactMapSubtitle && (
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {config.contactMapSubtitle}
                      </p>
                    )}
                  </div>
                )}
                <InteractiveLocationMap
                  city="تبریز"
                  district="دفتر مرکزی املاک کاشانه"
                  address={config.officeAddress}
                  approximateMode={false}
                  minimalReadOnly={true}
                  pickerMode={false}
                  searchable={false}
                  staticMode={config.contactMapMode === 'static'}
                  allowRouting={false}
                  allowMeasurement={false}
                  allowPolygonDraw={false}
                  enableShareAndGeocode={false}
                  locationSelected={true}
                  coordinates={{
                    lat: config.officeLatitude,
                    lng: config.officeLongitude,
                  }}
                />
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-[#060F1D]">
                  {config.officeAddress && (
                    <p className="font-semibold text-[#0B1F3A] dark:text-white">
                      {config.officeAddress}
                    </p>
                  )}
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    مختصات:{' '}
                    <span dir="ltr" className="inline-block font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {config.officeLatitude.toFixed(6)}, {config.officeLongitude.toFixed(6)}
                    </span>
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center dark:border-slate-700 dark:bg-[#0B172A]/60">
                <MapPin className="mx-auto h-8 w-8 text-[#C59B27]" />
                <h3 className="mt-3 text-sm font-bold text-[#0B1F3A] dark:text-white">
                  {config.contactMapTitle || 'جایگاه نقشه موقعیت دفتر املاک کاشانه'}
                </h3>
                <p className="mt-1.5 text-xs leading-6 text-slate-500 dark:text-slate-400">
                  موقعیت دقیق دفتر هنوز در بخش «تنظیمات درباره ما و تماس با ما» فعال نشده است. پس از
                  تایید و ثبت مختصات در پنل مدیریت، نقشه موقعیت دفتر در این بخش نمایش داده می شود.
                </p>
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-[#0B172A]">
              <h2 className="text-xl font-bold text-[#0B1F3A] dark:text-white">
                {config.contactFormTitle || 'ارسال پیام و درخواست مشاوره'}
              </h2>
              {config.contactFormSubtitle && (
                <p className="mt-1.5 text-xs leading-6 text-slate-500 dark:text-slate-400">
                  {config.contactFormSubtitle}
                </p>
              )}

              {submitted ? (
                <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                  <CheckCircle2 className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
                  <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                    پیام شما با موفقیت ثبت شد
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                    کارشناسان ما در ساعات کاری درخواست شما را بررسی خواهند کرد.
                  </p>
                  <Button
                    className="mt-5"
                    variant="outline"
                    onClick={() => {
                      setSubmitted(false);
                      setFullName('');
                      setPhone('');
                      setEmail('');
                      setMessage('');
                    }}
                  >
                    ارسال پیام جدید
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label="نام و نام خانوادگی"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      error={errors.fullName}
                      placeholder="نام کامل خود را بنویسید"
                    />
                    <Input
                      label="شماره موبایل"
                      dir="ltr"
                      type="tel"
                      inputMode="numeric"
                      maxLength={13}
                      value={phone}
                      onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                      error={errors.phone}
                      placeholder={PHONE_PLACEHOLDER_FA}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label="ایمیل (اختیاری)"
                      type="email"
                      dir="ltr"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      error={errors.email}
                      placeholder="name@example.com"
                    />
                    <Select
                      label="موضوع پیام"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                    >
                      <option value="خرید ملک">مشاوره خرید و پیش خرید ملک</option>
                      <option value="رهن و اجاره">رهن و اجاره</option>
                      <option value="مشارکت">مشارکت در ساخت</option>
                      <option value="ثبت ملک برای فروش">ثبت ملک جهت فروش یا اجاره</option>
                      <option value="پشتیبانی و حقوقی">امور حقوقی و پشتیبانی</option>
                    </Select>
                  </div>

                  <Textarea
                    label="متن پیام"
                    rows={5}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    error={errors.message}
                    placeholder="جزئیات پیام یا درخواست خود را وارد کنید..."
                  />

                  <Button type="submit" size="lg" isLoading={submitting}>
                    ارسال پیام
                  </Button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
