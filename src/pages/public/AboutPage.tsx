import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Building2,
  Camera,
  CheckCircle2,
  History,
  MapPin,
  Phone,
  Shield,
  Target,
  Users,
  UserSquare2,
} from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { SafeImage } from '../../components/ui/SafeImage';
import { kashanehApi } from '../../services/kashanehApi';
import { INITIAL_ABOUT_CONTACT_CONFIG } from '../../services/seedData';
import type { AboutContactConfig } from '../../types/kashaneh';

function cardIconComponent(iconKey: string) {
  switch (iconKey) {
    case 'shield':
      return Shield;
    case 'award':
      return Award;
    case 'users':
      return Users;
    case 'phone':
      return Phone;
    case 'map':
      return MapPin;
    case 'check':
      return CheckCircle2;
    case 'building':
    default:
      return Building2;
  }
}

export function AboutPage() {
  const [config, setConfig] = useState<AboutContactConfig>(INITIAL_ABOUT_CONTACT_CONFIG);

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
    window.addEventListener('kashaneh:about-contact-updated', onUpdated);
    return () => {
      window.removeEventListener('kashaneh:about-contact-updated', onUpdated);
    };
  }, []);

  return (
    <PublicLayout>
      <SeoHead
        title={`${config.aboutHeroTitle || 'درباره املاک کاشانه'} | املاک کاشانه`}
        description={
          config.aboutHeroSubtitle ||
          'آشنایی با تاریخچه، اهداف، خدمات تخصصی و ساختار کاری پلتفرم املاک کاشانه در آذربایجان شرقی و تبریز.'
        }
        canonicalPath="/about"
      />

      <div className="bg-gradient-to-b from-[#0B1F3A] to-[#13294B] py-14 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="inline-block rounded-lg border border-[#C59B27]/40 bg-[#C59B27]/15 px-3 py-1 text-xs font-semibold text-[#E2C265]">
              {config.aboutHeroBadge || 'درباره مجموعه املاک کاشانه'}
            </span>
            <h1 className="mt-4 text-3xl font-extrabold leading-tight sm:text-4xl">
              {config.aboutHeroTitle || 'درباره املاک کاشانه'}
            </h1>
            <p className="mt-4 text-sm leading-8 text-slate-200 sm:text-base">
              {config.aboutHeroSubtitle}
            </p>
          </div>
        </div>
      </div>

      <section className="mx-auto max-w-7xl space-y-14 px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          <div className="flex flex-col justify-center rounded-2xl border border-slate-200 bg-white p-7 lg:col-span-6 dark:border-slate-800 dark:bg-[#0B172A]">
            <div className="flex items-center gap-2.5 text-[#0B1F3A] dark:text-[#D4AF37]">
              <History className="h-5 w-5" />
              <h2 className="text-xl font-extrabold">
                {config.aboutStoryTitle || 'تاریخچه و رویکرد املاک کاشانه'}
              </h2>
            </div>

            <div className="mt-4 space-y-3 text-sm leading-8 text-slate-600 dark:text-slate-300">
              {config.aboutStoryParagraphs.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/properties">
                <Button size="lg">مشاهده فایل های فعال</Button>
              </Link>
              <Link to="/contact">
                <Button size="lg" variant="outline">
                  تماس با مجموعه
                </Button>
              </Link>
            </div>
          </div>

          <div className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white lg:col-span-6 dark:border-slate-800 dark:bg-[#0B172A]">
            {config.aboutOfficeImageUrl ? (
              <div
                className="relative h-72 w-full overflow-hidden sm:h-80"
                style={
                  config.aboutOfficeImageConfig?.height
                    ? { height: `${config.aboutOfficeImageConfig.height}px` }
                    : undefined
                }
              >
                <SafeImage
                  src={config.aboutOfficeImageUrl}
                  alt={config.aboutOfficeImageLabel || 'تصویر دفتر مرکزی املاک کاشانه'}
                  loading="eager"
                  className="h-full w-full"
                  style={{
                    objectFit: config.aboutOfficeImageConfig?.objectFit || 'cover',
                    objectPosition: config.aboutOfficeImageConfig?.objectPosition || '50% 50%',
                    width: config.aboutOfficeImageConfig?.width
                      ? `${config.aboutOfficeImageConfig.width}px`
                      : undefined,
                    marginInline: config.aboutOfficeImageConfig?.width ? 'auto' : undefined,
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#060F1D]/85 via-transparent to-transparent" />
                <div className="absolute bottom-4 right-4 left-4 flex items-center gap-2 text-white">
                  <Camera className="h-4 w-4 shrink-0 text-[#D4AF37]" />
                  <span className="text-sm font-bold">{config.aboutOfficeImageLabel}</span>
                </div>
              </div>
            ) : (
              <div className="flex h-72 w-full flex-col items-center justify-center border-b border-dashed border-slate-200 bg-slate-50 p-6 text-center sm:h-80 dark:border-slate-800 dark:bg-[#060F1D]">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0B1F3A] text-[#D4AF37]">
                  <Camera className="h-7 w-7" />
                </div>
                <p className="mt-4 text-sm font-bold text-[#0B1F3A] dark:text-white">
                  {config.aboutOfficeImageLabel || 'جایگاه تصویر دفتر املاک کاشانه'}
                </p>
                <p className="mt-1.5 max-w-xs text-xs leading-6 text-slate-500 dark:text-slate-400">
                  تصویر رسمی دفتر مرکزی از بخش «تنظیمات درباره ما و تماس با ما» در پنل مدیریت قابل
                  بارگذاری است.
                </p>
              </div>
            )}
            <div className="p-5 text-xs leading-6 text-slate-600 dark:text-slate-400">
              {config.officeAddress}
            </div>
          </div>
        </div>

        {/* Owner / Management Section */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-[#0B172A]">
          <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-12">
            <div className="md:col-span-4">
              {config.aboutOwnerImageUrl ? (
                <div
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-[#060F1D]"
                  style={
                    config.aboutOwnerImageConfig?.height
                      ? { height: `${config.aboutOwnerImageConfig.height}px` }
                      : undefined
                  }
                >
                  <SafeImage
                    src={config.aboutOwnerImageUrl}
                    alt={config.aboutOwnerName || 'تصویر مدیریت املاک کاشانه'}
                    className={
                      config.aboutOwnerImageConfig?.height
                        ? 'h-full w-full'
                        : 'aspect-[4/3] w-full'
                    }
                    style={{
                      objectFit: config.aboutOwnerImageConfig?.objectFit || 'cover',
                      objectPosition: config.aboutOwnerImageConfig?.objectPosition || '50% 25%',
                      width: config.aboutOwnerImageConfig?.width
                        ? `${config.aboutOwnerImageConfig.width}px`
                        : undefined,
                      marginInline: config.aboutOwnerImageConfig?.width ? 'auto' : undefined,
                    }}
                  />
                </div>
              ) : (
                <div className="flex aspect-[4/3] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#C59B27]/50 bg-[#0B1F3A]/5 p-6 text-center dark:bg-[#11223D]/60">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#0B1F3A] text-[#D4AF37]">
                    <UserSquare2 className="h-8 w-8" />
                  </div>
                  <p className="mt-4 text-sm font-bold text-[#0B1F3A] dark:text-white">
                    {config.aboutOwnerName || 'مدیریت املاک کاشانه'}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                    تصویر پرتره مدیریت پس از بارگذاری در پنل مدیریت نمایش داده می شود
                  </p>
                </div>
              )}
            </div>

            <div className="md:col-span-8">
              <span className="text-xs font-semibold text-[#C59B27] dark:text-[#D4AF37]">
                {config.aboutOwnerRoleTitle || 'مدیریت مجموعه'}
              </span>
              <h2 className="mt-1.5 text-2xl font-extrabold text-[#0B1F3A] dark:text-white">
                {config.aboutManagementTitle || 'پیام مدیریت املاک کاشانه'}
              </h2>
              {config.aboutOwnerName && (
                <p className="mt-1 text-sm font-semibold text-slate-700 dark:text-slate-200">
                  {config.aboutOwnerName}
                </p>
              )}
              <p className="mt-3 text-sm leading-8 text-slate-600 dark:text-slate-300">
                {config.aboutOwnerMessage}
              </p>
              {config.aboutOwnerNote && (
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#060F1D] dark:text-slate-400">
                  {config.aboutOwnerNote}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Dynamic Goals and Services */}
        {config.aboutCards.length > 0 && (
          <div>
            <div className="mb-6 flex items-center gap-2.5">
              <Target className="h-5 w-5 text-[#C59B27]" />
              <h2 className="text-2xl font-extrabold text-[#0B1F3A] dark:text-white">
                اهداف و خدمات کاشانه
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {config.aboutCards.map((item) => {
                const Icon = cardIconComponent(item.icon);
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200 bg-white p-6 transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-[#0B172A]"
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0B1F3A] text-[#D4AF37] dark:bg-[#13294B]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-base font-bold text-[#0B1F3A] dark:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-7 text-slate-600 dark:text-slate-400">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </PublicLayout>
  );
}
