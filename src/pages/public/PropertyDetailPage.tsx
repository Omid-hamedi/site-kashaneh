import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  GitCompareArrows,
  Heart,
  Images,
  Lock,
  MapPin,
  Phone,
  Play,
  Printer,
  Share2,
  X,
} from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { LazyInteractiveLocationMap as InteractiveLocationMap } from '../../components/property/LazyInteractiveLocationMap';
import { PropertyCard } from '../../components/property/PropertyCard';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { SafeImage } from '../../components/ui/SafeImage';
import { ErrorState } from '../../components/ui/StateViews';
import { useAuth } from '../../contexts/AuthContext';
import { useCompare } from '../../contexts/CompareContext';
import { useToast } from '../../contexts/ToastContext';
import {
  categoryLabel,
  dealTypeLabel,
  formatDateFa,
  formatNumberFa,
  formatToman,
  formatTomanParts,
  toPersianDigits,
} from '../../lib/formatters';
import { cn } from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';
import type { Property, PropertyLocationPublic, SiteSettings } from '../../types/kashaneh';

export function PropertyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isAuthenticated, favorites, toggleFavorite } = useAuth();
  const { isInCompare, toggleCompare } = useCompare();
  const { showToast } = useToast();

  const [property, setProperty] = useState<Property | null>(null);
  const [publicLocation, setPublicLocation] = useState<PropertyLocationPublic | null>(null);
  const [locationLoading, setLocationLoading] = useState(true);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [related, setRelated] = useState<Property[]>([]);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [mediaTab, setMediaTab] = useState<'photos' | 'video'>('photos');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [showStickyBar, setShowStickyBar] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadProperty = async () => {
    if (!id) return;
    setLoading(true);
    setLocationLoading(true);
    setError(null);
    setActiveImageIdx(0);
    setMediaTab('photos');
    setDescExpanded(false);
    try {
      const [item, siteCfg] = await Promise.all([
        kashanehApi.getPropertyById(id),
        kashanehApi.getSiteSettings(),
      ]);
      setProperty(item);
      setSettings(siteCfg);

      const [locRes, relatedRes] = await Promise.allSettled([
        kashanehApi.getPublicPropertyLocation(item.id),
        kashanehApi.listProperties({
          category: item.category,
          pageSize: 6,
        }),
      ]);

      if (locRes.status === 'fulfilled') {
        setPublicLocation(locRes.value);
      } else {
        const pubLat = item.publicLatitude ?? item.coordinates?.lat ?? null;
        const pubLng = item.publicLongitude ?? item.coordinates?.lng ?? null;
        const hasFallback =
          item.locationSelected !== false &&
          typeof pubLat === 'number' &&
          typeof pubLng === 'number';
        setPublicLocation({
          propertyId: item.id,
          locationSelected: hasFallback,
          publicLatitude: hasFallback ? pubLat : null,
          publicLongitude: hasFallback ? pubLng : null,
          isApproximate: true,
        });
      }
      setLocationLoading(false);

      if (relatedRes.status === 'fulfilled') {
        setRelated(relatedRes.value.results.filter((p) => p.id !== item.id).slice(0, 3));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ملک مورد نظر یافت نشد.');
      setLocationLoading(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProperty();
  }, [id]);

  useEffect(() => {
    const onScroll = () => {
      setShowStickyBar(window.scrollY > 380);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const requireAuthAction = (actionLabel: string) => {
    showToast('نیاز به ورود به حساب', `برای ${actionLabel} ابتدا وارد حساب کاربری شوید.`, 'info');
    navigate(`/login?redirect=${encodeURIComponent(`/properties/${property?.id ?? ''}`)}`);
  };

  const handleFavorite = async () => {
    if (!property) return;
    if (!isAuthenticated) {
      requireAuthAction('ذخیره ملک در علاقه مندی ها');
      return;
    }
    const added = await toggleFavorite(property.id);
    showToast(
      added ? 'به علاقه مندی ها اضافه شد' : 'از علاقه مندی ها حذف شد',
      property.title,
      'info'
    );
  };

  const handleCompare = () => {
    if (!property) return;
    const res = toggleCompare(property.id);
    if (res.limitReached) {
      showToast('سقف مقایسه تکمیل است', 'حداکثر ۴ ملک را می توانید همزمان مقایسه کنید.', 'error');
      return;
    }
    showToast(
      res.added ? 'به مقایسه اضافه شد' : 'از مقایسه حذف شد',
      property.code,
      'info'
    );
  };

  const handleShare = async () => {
    if (!property) return;
    if (!isAuthenticated) {
      requireAuthAction('اشتراک گذاری آگهی');
      return;
    }
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: property.title,
          text: `${property.title} (${property.code})`,
          url: shareUrl,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('لینک صفحه کپی شد', 'نشانی ملک در حافظه کپی شد.', 'success');
    } catch {
      showToast('اشتراک گذاری', shareUrl, 'info');
    }
  };

  const handlePrint = () => {
    if (!isAuthenticated) {
      requireAuthAction('چاپ مشخصات ملک');
      return;
    }
    window.print();
  };

  if (loading) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="h-8 w-1/3 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="aspect-[16/10] animate-pulse rounded-2xl bg-slate-200 lg:col-span-8 dark:bg-slate-800" />
            <div className="h-96 animate-pulse rounded-2xl bg-slate-200 lg:col-span-4 dark:bg-slate-800" />
          </div>
        </div>
      </PublicLayout>
    );
  }

  if (error || !property) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-3xl px-4 py-16">
          <ErrorState
            title="ملک مورد نظر در دسترس نیست"
            description={error ?? 'ممکن است این فایل واگذار شده باشد.'}
            onRetry={loadProperty}
          />
        </div>
      </PublicLayout>
    );
  }

  const images = property.images;
  const activeImage = images[activeImageIdx] ?? images[0];
  const isFav = isAuthenticated && favorites.includes(property.id);
  const inCompare = isInCompare(property.id);

  // Build verified specs only (omit empty values)
  const specRows: Array<{ label: string; value: string }> = [];
  if (property.area && property.area > 0) {
    specRows.push({ label: 'متراژ بنا', value: `${formatNumberFa(property.area)} متر مربع` });
  }
  if (property.landArea && property.landArea > 0) {
    specRows.push({ label: 'متراژ زمین', value: `${formatNumberFa(property.landArea)} متر مربع` });
  }
  if (property.category === 'villa_garden') {
    if (property.documentType) {
      specRows.push({ label: 'نوع سند', value: property.documentType });
    }
    if (typeof property.hasVilla === 'boolean') {
      specRows.push({ label: 'ویلا دارد', value: property.hasVilla ? 'بله' : 'خیر' });
    }
    if (property.hasVilla !== false) {
      if (typeof property.totalFloors === 'number' && property.totalFloors > 0) {
        specRows.push({ label: 'تعداد طبقات', value: `${formatNumberFa(property.totalFloors)} طبقه` });
      }
      if (typeof property.bedrooms === 'number' && property.bedrooms > 0) {
        specRows.push({ label: 'تعداد اتاق خواب', value: `${formatNumberFa(property.bedrooms)} خواب` });
      }
      if (typeof property.bathrooms === 'number' && property.bathrooms > 0) {
        specRows.push({ label: 'تعداد سرویس بهداشتی', value: `${formatNumberFa(property.bathrooms)} عدد` });
      }
      if (property.yearBuilt && property.yearBuilt > 0) {
        specRows.push({ label: 'سال ساخت', value: toPersianDigits(property.yearBuilt) });
      }
    } else {
      if (typeof property.fruitGarden === 'boolean') {
        specRows.push({ label: 'باغ میوه', value: property.fruitGarden ? 'بله' : 'خیر' });
      }
      if (typeof property.plantableLand === 'boolean') {
        specRows.push({
          label: 'زمین خالی مناسب برای کاشت',
          value: property.plantableLand ? 'بله' : 'خیر',
        });
      }
    }
  } else {
    if (typeof property.bedrooms === 'number' && property.bedrooms > 0) {
      specRows.push({ label: 'تعداد خواب', value: `${formatNumberFa(property.bedrooms)} خواب` });
    }
    if (typeof property.bathrooms === 'number' && property.bathrooms > 0) {
      specRows.push({ label: 'سرویس بهداشتی', value: `${formatNumberFa(property.bathrooms)} عدد` });
    }
    if (typeof property.floor === 'number') {
      specRows.push({
        label: 'طبقه',
        value:
          property.floor > 0
            ? property.totalFloors
              ? `طبقه ${formatNumberFa(property.floor)} از ${formatNumberFa(property.totalFloors)}`
              : `طبقه ${formatNumberFa(property.floor)}`
            : 'همکف',
      });
    }
    if (property.yearBuilt && property.yearBuilt > 0) {
      specRows.push({ label: 'سال ساخت', value: toPersianDigits(property.yearBuilt) });
    }
    if (property.documentType) {
      specRows.push({ label: 'نوع سند', value: property.documentType });
    }
    if (typeof property.habitable === 'boolean') {
      specRows.push({ label: 'وضعیت سکونت', value: property.habitable ? 'قابل سکونت' : 'نیاز به بازسازی' });
    }
    if (typeof property.carAccessibleAlley === 'boolean') {
      specRows.push({
        label: 'دسترسی کوچه',
        value: property.carAccessibleAlley ? 'کوچه ماشین رو' : 'پیاده رو / غیر ماشین رو',
      });
    }
  }
  if (property.direction) {
    specRows.push({ label: 'جهت ملک', value: property.direction });
  }
  if (typeof property.waterChannelsCount === 'number') {
    specRows.push({
      label: 'تعداد راه آب',
      value: `${formatNumberFa(property.waterChannelsCount)} عدد`,
    });
  }
  if (property.utilities && property.utilities.length > 0) {
    specRows.push({ label: 'انشعابات', value: property.utilities.join('، ') });
  }
  if (property.equipment && property.equipment.length > 0) {
    specRows.push({ label: 'تجهیزات و تاسیسات', value: property.equipment.join('، ') });
  }
  if (isAuthenticated) {
    specRows.push({ label: 'تاریخ ثبت ملک', value: formatDateFa(property.createdAt) });
  }

  const isLongDesc = property.description.length > 260;
  const visibleDesc =
    isLongDesc && !descExpanded ? `${property.description.slice(0, 260)}...` : property.description;

  const isSaleLike =
    property.dealType === 'sale' ||
    property.dealType === 'presale' ||
    property.dealType === 'partnership';
  const mainPriceParts = formatTomanParts(
    isSaleLike ? property.price : property.deposit
  );

  const seoTitleResolved =
    property.seoTitle?.trim() || `${property.title} | املاک کاشانه`;
  const seoDescResolved =
    property.seoDescription?.trim() ||
    `${dealTypeLabel(property.dealType)} ${categoryLabel(property.category)} در ${property.publicLocationLabel}.`;
  const canonicalPathResolved = property.slug
    ? `/properties/${property.slug}`
    : `/properties/${property.id}`;
  const schemaJsonLd = {
    '@context': 'https://schema.org',
    '@type': property.schemaType || 'RealEstateListing',
    name: seoTitleResolved,
    description: seoDescResolved,
    url: property.canonicalUrl || canonicalPathResolved,
    image: property.ogImageUrl?.trim() || activeImage?.url || undefined,
    address: {
      '@type': 'PostalAddress',
      addressLocality: property.district || property.city,
      addressRegion: property.province || 'آذربایجان شرقی',
      addressCountry: 'IR',
    },
    ...(isSaleLike && property.price > 0
      ? {
          offers: {
            '@type': 'Offer',
            price: property.price,
            priceCurrency: 'IRR',
          },
        }
      : {}),
  };

  return (
    <PublicLayout>
      <SeoHead
        title={seoTitleResolved}
        description={seoDescResolved}
        keywords={property.seoKeywords}
        canonicalPath={canonicalPathResolved}
        canonicalUrl={property.canonicalUrl}
        noIndex={Boolean(property.noIndex)}
        ogType="article"
        ogTitle={property.ogTitle?.trim() || seoTitleResolved}
        ogDescription={property.ogDescription?.trim() || seoDescResolved}
        ogImage={property.ogImageUrl?.trim() || activeImage?.url}
        schemaData={schemaJsonLd}
      />

      {/* Short Sticky Scroll Summary Bar */}
      {showStickyBar && (
        <div className="no-print fixed inset-x-0 bottom-14 z-30 border-t border-slate-200 bg-white/95 px-4 py-2 shadow-lg backdrop-blur-md md:top-16 md:bottom-auto md:border-t-0 md:border-b md:py-2.5 dark:border-slate-800 dark:bg-[#0B172A]/95">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-[#0B1F3A] sm:text-sm dark:text-white">
                {property.title}
              </p>
              <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-mono font-semibold text-[#C59B27]" dir="ltr">
                  {property.code}
                </span>
                <span>·</span>
                <span className="font-bold text-[#0B1F3A] tabular-nums dark:text-white">
                  {mainPriceParts.numberText}
                  {mainPriceParts.unitText && (
                    <span className="mr-1 text-[10px] font-normal text-slate-500">
                      {mainPriceParts.unitText}
                    </span>
                  )}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button size="sm" variant="outline" onClick={handleCompare}>
                <GitCompareArrows className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{inCompare ? 'در مقایسه' : 'مقایسه'}</span>
              </Button>
              <Link to="/contact">
                <Button size="sm" variant="gold">
                  <Phone className="h-3.5 w-3.5" />
                  تماس با دفتر
                </Button>
              </Link>
            </div>
          </div>
        </div>
      )}

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <nav
          aria-label="مسیر صفحه"
          className="mb-6 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400"
        >
          <Link to="/" className="hover:text-[#0B1F3A] dark:hover:text-[#D4AF37]">
            صفحه اصلی
          </Link>
          <span>/</span>
          <Link to="/properties" className="hover:text-[#0B1F3A] dark:hover:text-[#D4AF37]">
            املاک
          </Link>
          <span>/</span>
          <Link
            to={`/properties/category/${property.category}`}
            className="hover:text-[#0B1F3A] dark:hover:text-[#D4AF37]"
          >
            {categoryLabel(property.category)}
          </Link>
          <span>/</span>
          <span className="text-slate-900 dark:text-slate-200">{property.code}</span>
        </nav>

        {/* Top Kilid-style Visual Gallery Grid */}
        <section className="mb-8 space-y-3">
          {property.videoUrl && (
            <div className="no-print inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-[#0B172A]">
              <button
                type="button"
                onClick={() => setMediaTab('photos')}
                className={cn(
                  'rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer',
                  mediaTab === 'photos'
                    ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                    : 'text-slate-600 dark:text-slate-300'
                )}
              >
                تصاویر ملک ({formatNumberFa(images.length)})
              </button>
              <button
                type="button"
                onClick={() => setMediaTab('video')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer',
                  mediaTab === 'video'
                    ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                    : 'text-slate-600 dark:text-slate-300'
                )}
              >
                <Play className="h-3.5 w-3.5" />
                ویدیو ملک
              </button>
            </div>
          )}

          {mediaTab === 'photos' ? (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              <div
                className={cn(
                  'relative aspect-[16/10] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-[#0B172A]',
                  images.length > 1 ? 'order-1 lg:order-2 lg:col-span-8' : 'lg:col-span-12'
                )}
              >
                <SafeImage
                  src={activeImage?.url}
                  alt={activeImage?.alt || property.title}
                  loading="eager"
                  className="h-full w-full cursor-pointer object-cover"
                  onClick={() => setLightboxOpen(true)}
                />
                {property.isFeatured && (
                  <span className="absolute right-4 top-4 rounded-lg bg-[#C59B27] px-3 py-1 text-xs font-bold text-[#060F1D]">
                    ملک ویژه
                  </span>
                )}
                {images.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="تصویر قبلی"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveImageIdx((idx) => (idx - 1 + images.length) % images.length);
                      }}
                      className="no-print absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-[#0B1F3A]/80 p-2 text-white backdrop-blur-xs transition-colors hover:bg-[#0B1F3A] cursor-pointer"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      aria-label="تصویر بعدی"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveImageIdx((idx) => (idx + 1) % images.length);
                      }}
                      className="no-print absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-[#0B1F3A]/80 p-2 text-white backdrop-blur-xs transition-colors hover:bg-[#0B1F3A] cursor-pointer"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="no-print absolute bottom-4 left-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F3A]/85 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-xs hover:bg-[#0B1F3A] cursor-pointer"
                >
                  <Images className="h-4 w-4 text-[#D4AF37]" />
                  مشاهده همه تصاویر ({formatNumberFa(images.length)})
                </button>
                {images.length > 1 && (
                  <span className="no-print absolute bottom-4 right-4 rounded-lg bg-[#0B1F3A]/80 px-2.5 py-1 text-[11px] font-semibold text-white tabular-nums backdrop-blur-xs">
                    {formatNumberFa(activeImageIdx + 1)} / {formatNumberFa(images.length)}
                  </span>
                )}
              </div>

              {images.length > 1 && (
                <div
                  className={cn(
                    'order-2 grid grid-cols-4 gap-2.5 lg:order-1 lg:col-span-4 lg:content-start',
                    images.length === 2 ? 'lg:grid-cols-1' : 'lg:grid-cols-2'
                  )}
                >
                  {images.slice(0, 6).map((img, idx) => {
                    const isSelected = idx === activeImageIdx;
                    const showMoreOverlay = idx === 5 && images.length > 6;
                    return (
                      <button
                        key={`${img.id}-${idx}`}
                        type="button"
                        onClick={() => {
                          if (showMoreOverlay) {
                            setActiveImageIdx(idx);
                            setLightboxOpen(true);
                          } else {
                            setActiveImageIdx(idx);
                          }
                        }}
                        className={cn(
                          'group relative aspect-[4/3] overflow-hidden rounded-xl border-2 transition-all cursor-pointer',
                          isSelected
                            ? 'border-[#C59B27] ring-2 ring-[#C59B27]/40'
                            : 'border-slate-200 hover:border-[#0B1F3A]/50 dark:border-slate-800 dark:hover:border-[#C59B27]/50'
                        )}
                      >
                        <SafeImage
                          src={img.url}
                          alt={img.alt}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        {showMoreOverlay && (
                          <div className="absolute inset-0 flex items-center justify-center bg-[#0B1F3A]/75 text-xs font-bold text-white tabular-nums">
                            +{formatNumberFa(images.length - 5)} تصویر
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="flex aspect-[16/9] max-h-[460px] w-full flex-col items-center justify-center rounded-2xl border border-slate-200 bg-[#0B1F3A] p-8 text-center text-white dark:border-slate-800">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#C59B27]/20 text-[#D4AF37]">
                <Play className="h-8 w-8" />
              </div>
              <h2 className="mt-4 text-lg font-bold">
                {property.videoTitle || 'پیش نمایش ویدیو ملک'}
              </h2>
              <p className="mt-2 max-w-md text-xs leading-6 text-slate-300">
                جایگاه پخش ویدیوی معرفی ملک پس از اتصال فایل ویدیویی از پنل مدیریت.
              </p>
            </div>
          )}
        </section>

        {/* Title & Actions Header */}
        <div className="mb-8 flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 lg:flex-row lg:items-start dark:border-slate-800">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-[#0B1F3A] dark:text-[#D4AF37]">
                {dealTypeLabel(property.dealType)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{categoryLabel(property.category)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200" dir="ltr">
                {property.code}
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-extrabold leading-snug text-[#0B1F3A] text-balance sm:text-3xl dark:text-white">
              {property.title}
            </h1>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
              <MapPin className="h-4 w-4 text-[#C59B27]" />
              {property.publicLocationLabel}
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
            <Button variant="outline" size="sm" className="min-h-[44px] md:min-h-0" onClick={handleFavorite}>
              <Heart className={cn('h-4 w-4', isFav && 'fill-rose-600 text-rose-600')} />
              {isFav ? 'ذخیره شده' : 'ذخیره'}
            </Button>
            <Button variant="outline" size="sm" className="min-h-[44px] md:min-h-0" onClick={handleCompare}>
              <GitCompareArrows className={cn('h-4 w-4', inCompare && 'text-[#C59B27]')} />
              {inCompare ? 'در مقایسه' : 'مقایسه'}
            </Button>
            <Button variant="outline" size="sm" className="min-h-[44px] md:min-h-0" onClick={handleShare}>
              <Share2 className="h-4 w-4" />
              اشتراک
            </Button>
            <Button variant="outline" size="sm" className="min-h-[44px] md:min-h-0" onClick={handlePrint}>
              <Printer className="h-4 w-4" />
              چاپ
            </Button>
          </div>
        </div>

        {/* Compact Mobile Quick Financial & Contact Card */}
        <div className="mb-6 rounded-2xl border border-[#C59B27]/40 bg-white p-4 shadow-xs lg:hidden dark:border-[#C59B27]/30 dark:bg-[#0B172A]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                شرایط مالی {dealTypeLabel(property.dealType)}
              </p>
              {property.dealType === 'rent' ? (
                <div className="mt-1 space-y-0.5 text-sm font-bold text-[#0B1F3A] tabular-nums dark:text-white">
                  <p>رهن: {formatToman(property.deposit)}</p>
                  <p className="text-[#B4881E] dark:text-[#D4AF37]">
                    اجاره: {formatToman(property.monthlyRent)}
                  </p>
                </div>
              ) : (
                <p className="mt-1 text-xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
                  {mainPriceParts.numberText}
                  {mainPriceParts.unitText && (
                    <span className="mr-1 text-xs font-normal text-slate-500 dark:text-slate-400">
                      {mainPriceParts.unitText}
                    </span>
                  )}
                </p>
              )}
            </div>

            <Link to="/contact" className="shrink-0">
              <Button size="sm" variant="gold" className="min-h-[44px]">
                <Phone className="h-4 w-4" />
                <span dir="ltr" className="tabular-nums">
                  {settings?.officePhone || property.advisor.phone}
                </span>
              </Button>
            </Link>
          </div>
        </div>

        {/* Main Detail Grid */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-8 lg:col-span-8">
            {/* Verified Technical Specs */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
              <h2 className="text-lg font-bold text-[#0B1F3A] dark:text-white">
                مشخصات ملک ({categoryLabel(property.category)})
              </h2>
              <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
                {specRows.map((item) => (
                  <div
                    key={item.label}
                    className="border-b border-slate-100 pb-3 dark:border-slate-800"
                  >
                    <p className="text-xs text-slate-500 dark:text-slate-400">{item.label}</p>
                    <p className="mt-1 text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                      {item.value}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Description with Expand/Collapse */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
              <h2 className="text-lg font-bold text-[#0B1F3A] dark:text-white">توضیحات</h2>
              <p className="mt-4 text-sm leading-8 text-slate-700 sm:text-base dark:text-slate-300">
                {visibleDesc}
              </p>
              {isLongDesc && (
                <button
                  type="button"
                  onClick={() => setDescExpanded((prev) => !prev)}
                  className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#C59B27] hover:underline cursor-pointer"
                >
                  {descExpanded ? (
                    <>
                      بستن توضیحات کامل
                      <ChevronUp className="h-4 w-4" />
                    </>
                  ) : (
                    <>
                      مشاهده ادامه توضیحات
                      <ChevronDown className="h-4 w-4" />
                    </>
                  )}
                </button>
              )}
            </section>

            {/* Features */}
            {property.features.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
                <h2 className="text-lg font-bold text-[#0B1F3A] dark:text-white">
                  امکانات و ویژگی ها
                </h2>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {property.features.map((feature) => (
                    <div
                      key={feature}
                      className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300"
                    >
                      <Check className="h-4 w-4 shrink-0 text-[#C59B27]" />
                      <span>{feature}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Approximate Public Map (NO exact address / NO exact coordinates) */}
            <InteractiveLocationMap
              province={property.province}
              city={property.city}
              district={property.district}
              address={`${property.publicLocationLabel} — موقعیت دقیق صرفا با هماهنگی دفتر ارائه می شود`}
              locationSelected={publicLocation?.locationSelected ?? false}
              boundaryPolygon={
                (publicLocation?.publicZonePolygon?.length ?? 0) >= 3
                  ? publicLocation!.publicZonePolygon
                  : (property.publicZonePolygon?.length ?? 0) >= 3
                    ? property.publicZonePolygon
                    : []
              }
              radiusCircle={
                publicLocation?.locationSelected &&
                publicLocation.publicLatitude !== null &&
                publicLocation.publicLongitude !== null
                  ? {
                      lat: publicLocation.publicLatitude,
                      lng: publicLocation.publicLongitude,
                      radiusKm:
                        (publicLocation.publicZoneRadiusMeters ??
                          property.publicZoneRadiusMeters ??
                          600) / 1000,
                    }
                  : null
              }
              coordinates={
                publicLocation?.locationSelected &&
                publicLocation.publicLatitude !== null &&
                publicLocation.publicLongitude !== null
                  ? {
                      lat: publicLocation.publicLatitude,
                      lng: publicLocation.publicLongitude,
                    }
                  : null
              }
              loadingLocation={locationLoading}
              approximateMode={true}
            />
          </div>

          {/* Sticky Financial & Public Office Contact Sidebar */}
          <aside className="space-y-6 lg:col-span-4">
            <div className="sticky top-24 space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  شرایط مالی {dealTypeLabel(property.dealType)}
                </p>

                {isSaleLike && (
                  <div className="mt-3 space-y-2">
                    <p className="text-2xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
                      {mainPriceParts.numberText}
                      {mainPriceParts.unitText && (
                        <span className="mr-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">
                          {mainPriceParts.unitText}
                        </span>
                      )}
                    </p>
                    {property.pricePerMeter > 0 && (
                      <p className="text-sm text-slate-600 tabular-nums dark:text-slate-400">
                        قیمت هر متر مربع: {formatToman(property.pricePerMeter)}
                      </p>
                    )}
                  </div>
                )}

                {property.dealType === 'mortgage' && (
                  <div className="mt-3 space-y-2">
                    <p className="text-2xl font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
                      {mainPriceParts.numberText}
                      {mainPriceParts.unitText && (
                        <span className="mr-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">
                          {mainPriceParts.unitText}
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      رهن کامل بدون اجاره ماهانه
                    </p>
                  </div>
                )}

                {property.dealType === 'rent' && (
                  <div className="mt-3 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                      <span className="text-sm text-slate-600 dark:text-slate-400">مبلغ رهن</span>
                      <span className="text-lg font-bold text-[#0B1F3A] tabular-nums dark:text-white">
                        {formatToman(property.deposit)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-slate-600 dark:text-slate-400">اجاره ماهانه</span>
                      <span className="text-lg font-bold text-[#B4881E] tabular-nums dark:text-[#D4AF37]">
                        {formatToman(property.monthlyRent)}
                      </span>
                    </div>
                  </div>
                )}

                <div className="mt-6 space-y-2 border-t border-slate-100 pt-5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <div className="flex justify-between">
                    <span>کد اختصاصی فایل</span>
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200" dir="ltr">
                      {property.code}
                    </span>
                  </div>
                  {isAuthenticated && (
                    <div className="flex justify-between">
                      <span>تاریخ ثبت</span>
                      <span className="tabular-nums">{formatDateFa(property.createdAt)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Public Office Contact Card (Never Owner Phone!) */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]">
                <p className="text-xs font-semibold text-[#C59B27]">
                  اطلاعات تماس عمومی دفتر املاک کاشانه
                </p>
                <h3 className="mt-2 text-lg font-bold text-[#0B1F3A] dark:text-white">
                  {property.advisor.name}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {settings?.workingHours ?? 'ساعات کاری دفتر قابل تنظیم در پنل'}
                </p>
                <p className="mt-3 text-xs leading-6 text-slate-500 dark:text-slate-400">
                  جهت هماهنگی بازدید و دریافت جزئیات بیشتر، کد فایل{' '}
                  <span className="font-mono font-bold text-[#0B1F3A] dark:text-white" dir="ltr">
                    {property.code}
                  </span>{' '}
                  را به دفتر اعلام نمایید.
                </p>

                <div className="mt-5 space-y-2.5">
                  <div className="flex items-center justify-center gap-2 rounded-xl bg-[#0B1F3A] px-4 py-3 text-sm font-semibold text-white">
                    <Phone className="h-4 w-4 text-[#D4AF37]" />
                    <span dir="ltr" className="tabular-nums">
                      {settings?.officePhone || property.advisor.phone}
                    </span>
                  </div>

                  <Link to="/contact" className="block">
                    <Button variant="outline" className="w-full">
                      فرم ارتباط با دفتر کاشانه
                    </Button>
                  </Link>
                </div>
              </div>

              {/* Auth Notice Card for Guests */}
              {!isAuthenticated && (
                <div className="rounded-2xl border border-[#C59B27]/40 bg-[#C59B27]/10 p-5 text-xs leading-6 text-slate-700 dark:text-slate-200">
                  <div className="flex items-center gap-2 font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
                    <Lock className="h-4 w-4" />
                    <span>امکانات ویژه کاربران وارد شده</span>
                  </div>
                  <p className="mt-1.5">
                    برای مشاهده تاریخ ثبت ملک، فایل های مشابه، ذخیره در علاقه مندی ها، چاپ و اشتراک
                    گذاری وارد حساب کاربری خود شوید.
                  </p>
                  <Link
                    to={`/login?redirect=${encodeURIComponent(`/properties/${property.id}`)}`}
                    className="mt-3 block"
                  >
                    <Button size="sm" variant="gold" className="w-full">
                      ورود به حساب کاربری
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          </aside>
        </div>

        {/* Similar Properties (Auth-gated per Spec Section 8) */}
        {isAuthenticated && related.length > 0 && (
          <section className="mt-16 border-t border-slate-200 pt-12 dark:border-slate-800">
            <h2 className="mb-6 text-xl font-bold text-[#0B1F3A] dark:text-white">
              فایل های مشابه
            </h2>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {related.map((item) => (
                <PropertyCard key={item.id} property={item} />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Full Lightbox Gallery Modal */}
      {lightboxOpen && activeImage && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#050B16]/95 p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <div className="mb-3 flex w-full max-w-5xl items-center justify-between text-white">
            <span className="text-xs font-semibold text-slate-300 tabular-nums">
              تصویر {formatNumberFa(activeImageIdx + 1)} از {formatNumberFa(images.length)}
            </span>
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="بستن گالری"
              className="rounded-full bg-white/15 p-2 text-white hover:bg-white/25 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div
            className="relative flex max-h-[75vh] w-full max-w-5xl items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {images.length > 1 && (
              <button
                type="button"
                aria-label="تصویر قبلی"
                onClick={() =>
                  setActiveImageIdx((idx) => (idx - 1 + images.length) % images.length)
                }
                className="absolute right-2 rounded-full bg-[#0B1F3A]/85 p-2.5 text-white hover:bg-[#0B1F3A] cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            )}

            <img
              src={activeImage.url}
              alt={activeImage.alt}
              className="max-h-[72vh] w-auto rounded-2xl object-contain"
            />

            {images.length > 1 && (
              <button
                type="button"
                aria-label="تصویر بعدی"
                onClick={() => setActiveImageIdx((idx) => (idx + 1) % images.length)}
                className="absolute left-2 rounded-full bg-[#0B1F3A]/85 p-2.5 text-white hover:bg-[#0B1F3A] cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}
          </div>

          {images.length > 1 && (
            <div
              className="mt-4 flex max-w-5xl gap-2 overflow-x-auto pb-1"
              onClick={(e) => e.stopPropagation()}
            >
              {images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setActiveImageIdx(idx)}
                  className={cn(
                    'h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 cursor-pointer',
                    idx === activeImageIdx ? 'border-[#C59B27]' : 'border-transparent opacity-60'
                  )}
                >
                  <img src={img.url} alt={img.alt} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </PublicLayout>
  );
}
