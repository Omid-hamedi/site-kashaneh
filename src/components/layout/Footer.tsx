import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, MapPin, Phone } from 'lucide-react';
import { ORDERED_CATEGORIES } from '../../lib/formatters';
import { useSiteExperience } from '../../contexts/SiteExperienceContext';
import { kashanehApi } from '../../services/kashanehApi';
import { INITIAL_HOMEPAGE_CONFIG, INITIAL_SITE_SETTINGS } from '../../services/seedData';
import type { HomepageConfig, SiteSettings } from '../../types/kashaneh';
import { BrandEmblem } from './BrandEmblem';
import {
  InstagramBrandIcon,
  RubikaBrandIcon,
  TelegramBrandIcon,
  WhatsAppBrandIcon,
  getSafeHttpUrl,
} from './SocialBrandIcons';

export function Footer() {
  const { isVisibleAnyDevice, getResponsiveVisibilityClass } = useSiteExperience();
  const [settings, setSettings] = useState<SiteSettings>(INITIAL_SITE_SETTINGS);
  const [homepage, setHomepage] = useState<HomepageConfig>(INITIAL_HOMEPAGE_CONFIG);

  useEffect(() => {
    void Promise.all([kashanehApi.getSiteSettings(), kashanehApi.getHomepageConfig()]).then(
      ([s, h]) => {
        setSettings(s);
        setHomepage(h);
      }
    );

    const onSettingsUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<Partial<SiteSettings>>).detail;
      if (detail) {
        setSettings((prev) => ({ ...prev, ...detail }));
      } else {
        void kashanehApi.getSiteSettings().then(setSettings);
      }
    };
    const onAboutContactUpdate = () => {
      void kashanehApi.getSiteSettings().then(setSettings);
    };
    window.addEventListener('kashaneh:site-settings-updated', onSettingsUpdate);
    window.addEventListener('kashaneh:about-contact-updated', onAboutContactUpdate);
    return () => {
      window.removeEventListener('kashaneh:site-settings-updated', onSettingsUpdate);
      window.removeEventListener('kashaneh:about-contact-updated', onAboutContactUpdate);
    };
  }, []);

  const socialItems = [
    {
      key: 'instagram',
      label: 'اینستاگرام',
      safeUrl: getSafeHttpUrl(settings.instagramUrl),
      Icon: InstagramBrandIcon,
    },
    {
      key: 'telegram',
      label: 'تلگرام',
      safeUrl: getSafeHttpUrl(settings.telegramUrl),
      Icon: TelegramBrandIcon,
    },
    {
      key: 'whatsapp',
      label: 'واتساپ',
      safeUrl: getSafeHttpUrl(settings.whatsappUrl),
      Icon: WhatsAppBrandIcon,
    },
    {
      key: 'rubika',
      label: 'روبیکا',
      safeUrl: getSafeHttpUrl(settings.rubikaUrl),
      Icon: RubikaBrandIcon,
    },
  ];

  return (
    <footer className="border-t border-slate-200 bg-[#0B1F3A] text-slate-300 dark:border-slate-800 dark:bg-[#050B16]">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Logo & Description */}
          <div className="space-y-4">
            <Link to="/" className="inline-flex items-center gap-2.5 text-xl font-extrabold text-white">
              <BrandEmblem
                logoUrl={settings.brandLogoUrl}
                brandName={settings.brandName}
                variant="dark"
                sizeClassName="h-7 w-7"
              />
              <span>{settings.brandName}</span>
            </Link>
            <p className="text-sm leading-7 text-slate-300">{homepage.footerTagline}</p>
            <p className="text-xs leading-6 text-slate-400">{homepage.footerLegalNote}</p>
          </div>

          {/* 6 Property Categories */}
          {isVisibleAnyDevice('footer_categories_links') && (
            <div className={getResponsiveVisibilityClass('footer_categories_links')}>
              <h3 className="text-sm font-semibold text-[#D4AF37]">دسته بندی املاک</h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                {ORDERED_CATEGORIES.map((cat) => (
                  <li key={cat.slug}>
                    <Link to={`/properties/category/${cat.slug}`} className="hover:text-white">
                      {cat.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Main Website Links */}
          {isVisibleAnyDevice('footer_quick_links') && (
            <div className={getResponsiveVisibilityClass('footer_quick_links')}>
              <h3 className="text-sm font-semibold text-[#D4AF37]">دسترسی سریع</h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                {isVisibleAnyDevice('nav_properties') && (
                  <li className={getResponsiveVisibilityClass('nav_properties')}>
                    <Link to="/properties" className="hover:text-white">
                      ملک ها
                    </Link>
                  </li>
                )}
                {isVisibleAnyDevice('nav_special_properties') && (
                  <li className={getResponsiveVisibilityClass('nav_special_properties')}>
                    <Link to="/properties/special" className="hover:text-white">
                      ملک های ویژه
                    </Link>
                  </li>
                )}
                {isVisibleAnyDevice('nav_submit_ad') && (
                  <li className={getResponsiveVisibilityClass('nav_submit_ad')}>
                    <Link to="/submit-ad" className="hover:text-white">
                      ثبت آگهی
                    </Link>
                  </li>
                )}
                {isVisibleAnyDevice('nav_chatbot') && isVisibleAnyDevice('feature_chatbot') && (
                  <li className={getResponsiveVisibilityClass('feature_chatbot')}>
                    <Link to="/chatbot" className="hover:text-white">
                      مشاور هوشمند کاشانه
                    </Link>
                  </li>
                )}
                {isVisibleAnyDevice('nav_tools') && (
                  <li className={getResponsiveVisibilityClass('nav_tools')}>
                    <Link to="/tools" className="hover:text-white">
                      ابزارها
                    </Link>
                  </li>
                )}
                {isVisibleAnyDevice('nav_about') && (
                  <li className={getResponsiveVisibilityClass('nav_about')}>
                    <Link to="/about" className="hover:text-white">
                      درباره ما
                    </Link>
                  </li>
                )}
                {isVisibleAnyDevice('nav_contact') && (
                  <li className={getResponsiveVisibilityClass('nav_contact')}>
                    <Link to="/contact" className="hover:text-white">
                      تماس با ما
                    </Link>
                  </li>
                )}
              </ul>
            </div>
          )}

          {/* Public Office Info & Official Social Brand Icons */}
          <div>
            <h3 className="text-sm font-semibold text-[#D4AF37]">اطلاعات مجموعه</h3>
            <ul className="mt-4 space-y-3 text-xs leading-6 text-slate-300">
              <li className="flex items-start gap-2.5">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" />
                <span>{settings.mainPhone}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" />
                <span>{settings.officeAddress}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" />
                <span>{settings.workingHours}</span>
              </li>
            </ul>

            {isVisibleAnyDevice('footer_social_icons') && (
              <div
                className={`mt-5 border-t border-white/10 pt-4 ${getResponsiveVisibilityClass(
                  'footer_social_icons'
                )}`}
              >
                <p className="text-xs font-semibold text-[#D4AF37]">شبکه های اجتماعی رسمی</p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  {socialItems.map(({ key, label, safeUrl, Icon }) =>
                    safeUrl ? (
                      <a
                        key={key}
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`صفحه رسمی ${label} املاک کاشانه`}
                        title={label}
                        className="group inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/10 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D4AF37] hover:bg-white/15"
                      >
                        <Icon className="h-7 w-7 transition-transform duration-200 group-hover:scale-105" />
                      </a>
                    ) : (
                      <span
                        key={key}
                        aria-disabled="true"
                        title={`${label} (لینک هنوز در پنل مدیریت ثبت نشده است)`}
                        className="inline-flex h-11 w-11 cursor-default items-center justify-center rounded-xl border border-white/10 bg-white/5 opacity-60"
                      >
                        <Icon className="h-7 w-7" />
                      </span>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Legal Footer Bar — STRICTLY ZERO Admin Link or House/Lock Icon */}
        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-8 text-xs text-slate-400 sm:flex-row">
          <p>تمامی حقوق طراحی و ساختار متعلق به سامانه املاک کاشانه است.</p>
          <div className="flex items-center gap-5">
            <Link to="/faq" className="hover:text-white">
              سوالات متداول
            </Link>
            <Link to="/terms" className="hover:text-white">
              قوانین و مقررات
            </Link>
            <Link to="/privacy" className="hover:text-white">
              حریم خصوصی
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
