import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  ChevronLeft,
  ChevronRight,
  Factory,
  Home,
  KeyRound,
  MapPin,
  Quote,
  ShieldCheck,
  Sparkles,
  Store,
  Trees,
  X,
} from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { AndroidAppDownloadWidget } from '../../components/property/AndroidAppDownloadWidget';
import { PropertyCard } from '../../components/property/PropertyCard';
import { PropertySearchBar } from '../../components/property/PropertySearchBar';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { SafeImage } from '../../components/ui/SafeImage';
import { EmptyState, ErrorState, PropertyGridSkeleton } from '../../components/ui/StateViews';
import { useSiteExperience } from '../../contexts/SiteExperienceContext';
import { formatNumberFa } from '../../lib/formatters';
import { cn } from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';
import { GENERATED_IMAGES, INITIAL_HOMEPAGE_CONFIG } from '../../services/seedData';
import type {
  CategoryInfo,
  HomepageConfig,
  LocationItem,
  Property,
  PropertyCategorySlug,
} from '../../types/kashaneh';

const DEAL_CARDS = [
  {
    to: '/properties?deal=sale',
    title: 'خرید و فروش ملک',
    description: 'آپارتمان، خانه حیاط دار، باغ ویلا، مغازه، زمین و سوله با بررسی مدارک',
    icon: Home,
  },
  {
    to: '/properties?deal=rent',
    title: 'رهن و اجاره',
    description: 'واحدهای مسکونی و تجاری با شرایط شفاف و فیلتر همزمان رهن و اجاره',
    icon: KeyRound,
  },
  {
    to: '/properties?deal=presale',
    title: 'پیش خرید و مشارکت',
    description: 'فرصت های پیش خرید آپارتمان و مشارکت در ساخت در مناطق مستعد',
    icon: ShieldCheck,
  },
];

const CATEGORY_ICONS: Record<PropertyCategorySlug, React.ComponentType<{ className?: string }>> = {
  apartment: Building2,
  courtyard: Home,
  shop: Store,
  villa_garden: Trees,
  land: MapPin,
  industrial: Factory,
};

function selectCuratedFeatured(
  hpRes: HomepageConfig,
  featuredResults: Property[]
): Property[] {
  const strictlyFeatured = featuredResults.filter((p) => p.isFeatured === true);
  if (!hpRes.featuredPropertyIds || hpRes.featuredPropertyIds.length === 0) {
    return strictlyFeatured;
  }
  const curated = hpRes.featuredPropertyIds
    .map((id) => strictlyFeatured.find((p) => p.id === id))
    .filter((p): p is Property => Boolean(p));
  return curated.length > 0 ? curated : strictlyFeatured;
}

export function HomePage() {
  const { isVisibleAnyDevice, getResponsiveVisibilityClass, publicSiteUrl } = useSiteExperience();
  const [homepage, setHomepage] = useState<HomepageConfig>(INITIAL_HOMEPAGE_CONFIG);
  const [regularProperties, setRegularProperties] = useState<Property[]>([]);
  const [featured, setFeatured] = useState<Property[]>([]);
  const [featuredTotalCount, setFeaturedTotalCount] = useState(0);
  const [latest, setLatest] = useState<Property[]>([]);
  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [areasMeta, setAreasMeta] = useState<{
    sectionTitle: string;
    sectionSubtitle: string;
    cardLayout: 'grid-4' | 'grid-3' | 'grid-2';
  }>({
    sectionTitle: 'محدوده های دارای فایل فعال (آذربایجان شرقی)',
    sectionSubtitle: 'فهرست محله ها و شهرهای دارای فایل ثبت شده در سامانه',
    cardLayout: 'grid-4',
  });
  const [categories, setCategories] = useState<CategoryInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showFeaturedSection, setShowFeaturedSection] = useState(false);
  const [featuredLoading, setFeaturedLoading] = useState(false);
  const [featuredError, setFeaturedError] = useState<string | null>(null);

  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [regularOffset, setRegularOffset] = useState(0);
  const [featuredOffset, setFeaturedOffset] = useState(0);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [hpRes, regularRes, featuredRes, locsRes, catsRes, areasCfgRes] = await Promise.all([
        kashanehApi.getHomepageConfig(),
        kashanehApi.listProperties({ page: 1, pageSize: 12, sort: 'newest' }),
        kashanehApi.listFeaturedProperties({ page: 1, pageSize: 12, sort: 'newest' }),
        kashanehApi.listLocations(),
        kashanehApi.listCategories(),
        kashanehApi.getActiveAreasConfig().catch(() => null),
      ]);
      if (areasCfgRes) {
        setAreasMeta({
          sectionTitle: areasCfgRes.sectionTitle || 'محدوده های دارای فایل فعال (آذربایجان شرقی)',
          sectionSubtitle: areasCfgRes.sectionSubtitle || 'فهرست محله ها و شهرهای دارای فایل ثبت شده در سامانه',
          cardLayout: areasCfgRes.cardLayout || 'grid-4',
        });
      }
      setHomepage(hpRes);

      const publishedRegular =
        regularRes.results.length > 0
          ? regularRes.results
          : hpRes.regularProperties ?? [];
      setRegularProperties(publishedRegular);

      const featuredPool =
        featuredRes.results.length > 0
          ? featuredRes.results
          : hpRes.featuredProperties ?? [];
      const strictFeatured = selectCuratedFeatured(hpRes, featuredPool);
      setFeatured(strictFeatured);
      setFeaturedTotalCount(
        featuredRes.count || hpRes.featuredCount || strictFeatured.length
      );

      const latestPool =
        hpRes.latestProperties && hpRes.latestProperties.length > 0
          ? hpRes.latestProperties
          : publishedRegular;
      const customLatest = hpRes.latestPropertyIds
        ?.map((id) => latestPool.find((p) => p.id === id))
        .filter((p): p is Property => Boolean(p));
      setLatest(
        customLatest && customLatest.length > 0
          ? customLatest
          : publishedRegular.slice(0, 6)
      );

      setLocations(locsRes);
      setCategories(catsRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت اطلاعات صفحه اصلی');
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshFeaturedOnly = useCallback(async () => {
    setFeaturedLoading(true);
    setFeaturedError(null);
    try {
      const featuredRes = await kashanehApi.listFeaturedProperties({
        page: 1,
        pageSize: 12,
        sort: 'newest',
      });
      const strictFeatured = selectCuratedFeatured(homepage, featuredRes.results);
      setFeatured(strictFeatured);
      setFeaturedTotalCount(featuredRes.count || strictFeatured.length);
      setFeaturedOffset(0);
    } catch (err) {
      setFeaturedError(
        err instanceof Error ? err.message : 'خطا در دریافت فهرست ملک های ویژه'
      );
    } finally {
      setFeaturedLoading(false);
    }
  }, [homepage]);

  const handleToggleFeaturedSection = () => {
    setShowFeaturedSection((prev) => {
      const next = !prev;
      if (next) {
        void refreshFeaturedOnly();
      }
      return next;
    });
  };

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const slides = homepage.heroSlides;
    if (slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % slides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [homepage.heroSlides]);

  const slides =
    homepage.heroSlides.length > 0 ? homepage.heroSlides : INITIAL_HOMEPAGE_CONFIG.heroSlides;
  const activeSlide = slides[heroSlideIdx % slides.length] ?? slides[0];

  const visibleRegular =
    regularProperties.length <= 3
      ? regularProperties
      : [0, 1, 2].map((i) => regularProperties[(regularOffset + i) % regularProperties.length]);

  const visibleFeatured =
    featured.length <= 3
      ? featured
      : [0, 1, 2].map((i) => featured[(featuredOffset + i) % featured.length]);

  const approvedTestimonials = homepage.testimonials.filter((t) => t.approved);

  const homeSchemaData = useMemo(() => {
    const cleanBase = (publicSiteUrl || (typeof window !== 'undefined' ? window.location.origin : ''))
      .trim()
      .replace(/\/+$/, '');
    const agentNode: Record<string, unknown> = {
      '@type': 'RealEstateAgent',
      name: 'املاک کاشانه',
      description:
        'املاک کاشانه مرجع تخصصی خرید، فروش، رهن و اجاره آپارتمان، خانه حیاط دار، مغازه، باغ ویلا، زمین و سوله در تبریز و آذربایجان شرقی.',
      areaServed: [
        { '@type': 'City', name: 'تبریز' },
        { '@type': 'AdministrativeArea', name: 'آذربایجان شرقی' },
      ],
    };
    if (cleanBase) {
      agentNode.url = `${cleanBase}/`;
    }
    const graph: Array<Record<string, unknown>> = [agentNode];
    if (cleanBase) {
      graph.push({
        '@type': 'WebSite',
        name: 'املاک کاشانه',
        url: `${cleanBase}/`,
        inLanguage: 'fa-IR',
        potentialAction: {
          '@type': 'SearchAction',
          target: `${cleanBase}/properties?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      });
    }
    return {
      '@context': 'https://schema.org',
      '@graph': graph,
    };
  }, [publicSiteUrl]);

  return (
    <PublicLayout>
      <SeoHead
        title="املاک کاشانه | خرید، فروش، رهن و اجاره ملک در تبریز"
        description="املاک کاشانه مرجع تخصصی خرید، فروش، رهن و اجاره آپارتمان، خانه حیاط دار، مغازه، باغ ویلا، زمین و سوله در تبریز و آذربایجان شرقی."
        keywords={[
          'خرید آپارتمان در تبریز',
          'فروش خانه در تبریز',
          'رهن و اجاره آپارتمان در تبریز',
          'خرید زمین در تبریز',
          'خرید و فروش ملک در آذربایجان شرقی',
          'مشاور املاک در تبریز',
        ]}
        canonicalPath="/"
        schemaData={homeSchemaData}
      />

      {/* Hero Visual Slider Section + Quick Search */}
      {isVisibleAnyDevice('home_hero_section') && (
      <section
        className={cn(
          'relative overflow-hidden border-b border-slate-200 bg-[#0B1F3A] dark:border-slate-800',
          getResponsiveVisibilityClass('home_hero_section')
        )}
      >
        <div className="absolute inset-0">
          <SafeImage
            src={activeSlide.imageUrl}
            alt={activeSlide.title}
            loading="eager"
            fetchPriority="high"
            className="h-full w-full object-cover opacity-55 transition-opacity duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#060F1D]/95 via-[#0B1F3A]/65 to-[#060F1D]/45" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 pb-8 pt-7 sm:px-6 sm:pb-20 sm:pt-18 lg:px-8">
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end md:gap-6">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold text-[#D4AF37] sm:text-sm">{homepage.heroBadgeText}</p>
              <h1 className="mt-2.5 text-2xl font-extrabold leading-snug text-white text-balance sm:mt-3 sm:text-5xl sm:leading-[1.25]">
                {activeSlide.title}
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-200 sm:mt-4 sm:text-lg sm:leading-8">
                {activeSlide.subtitle}
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-2.5 sm:mt-7 sm:gap-3">
                <Link to={activeSlide.ctaLink}>
                  <Button size="lg" variant="gold" className="min-h-[44px]">
                    {activeSlide.ctaLabel}
                    <ArrowLeft className="h-4 w-4" />
                  </Button>
                </Link>
                {isVisibleAnyDevice('feature_submit_ad_cta') && (
                  <Link
                    to="/submit-ad"
                    className={getResponsiveVisibilityClass('feature_submit_ad_cta')}
                  >
                    <Button
                      size="lg"
                      variant="outline"
                      className="min-h-[44px] border-white/30 bg-white/10 text-white hover:bg-white/20 dark:border-white/30 dark:bg-white/10 dark:text-white"
                    >
                      ثبت آگهی ملک شما
                    </Button>
                  </Link>
                )}
              </div>
            </div>

            {slides.length > 1 && (
              <div className="flex items-center gap-3 self-start lg:self-end">
                <button
                  type="button"
                  aria-label="اسلاید قبلی"
                  onClick={() =>
                    setHeroSlideIdx((prev) => (prev - 1 + slides.length) % slides.length)
                  }
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/25 bg-[#060F1D]/60 text-white hover:bg-[#060F1D] cursor-pointer"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
                <div className="flex items-center gap-1.5">
                  {slides.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-label={`اسلاید ${idx + 1}`}
                      onClick={() => setHeroSlideIdx(idx)}
                      className={cn(
                        'h-2 rounded-full transition-all cursor-pointer',
                        idx === heroSlideIdx ? 'w-7 bg-[#D4AF37]' : 'w-2 bg-white/40 hover:bg-white/70'
                      )}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  aria-label="اسلاید بعدی"
                  onClick={() => setHeroSlideIdx((prev) => (prev + 1) % slides.length)}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/25 bg-[#060F1D]/60 text-white hover:bg-[#060F1D] cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              </div>
            )}
          </div>

          <div className="mt-6 md:mt-10">
            <PropertySearchBar />
          </div>
        </div>
      </section>
      )}

      {/* Deal Quick Entry Cards */}
      {isVisibleAnyDevice('home_deal_cards') && (
      <section
        className={cn(
          'mx-auto max-w-7xl px-4 py-7 sm:px-6 md:py-12 lg:px-8',
          getResponsiveVisibilityClass('home_deal_cards')
        )}
      >
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3 md:gap-5">
          {DEAL_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.to}
                to={card.to}
                className="group flex items-start gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#C59B27]/60 hover:shadow-sm md:gap-4 md:p-6 dark:border-slate-800 dark:bg-[#0B172A]"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#0B1F3A] text-[#D4AF37] transition-colors group-hover:bg-[#C59B27] group-hover:text-[#060F1D]">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {card.title}
                  </h2>
                  <p className="mt-1.5 text-sm leading-6 text-slate-600 dark:text-slate-400">
                    {card.description}
                  </p>
                </div>
                <ArrowLeft className="mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:-translate-x-1 group-hover:text-[#C59B27]" />
              </Link>
            );
          })}
        </div>
      </section>
      )}

      {/* Position 1: Regular Published Properties Slider ("ملک ها") */}
      {isVisibleAnyDevice('home_regular_properties') && (
      <section
        aria-labelledby="homepage-properties-heading"
        className={cn(
          'mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8',
          getResponsiveVisibilityClass('home_regular_properties')
        )}
      >
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2
              id="homepage-properties-heading"
              className="text-2xl font-bold text-[#0B1F3A] dark:text-white"
            >
              ملک ها
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              آگهی های عادی و منتشرشده در سامانه املاک کاشانه
            </p>
          </div>

          <div className="flex items-center gap-2">
            {regularProperties.length > 3 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="ملک قبلی"
                  onClick={() =>
                    setRegularOffset(
                      (prev) => (prev - 1 + regularProperties.length) % regularProperties.length
                    )
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:border-[#C59B27] dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-200 cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="ملک بعدی"
                  onClick={() =>
                    setRegularOffset((prev) => (prev + 1) % regularProperties.length)
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:border-[#C59B27] dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-200 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </div>
            )}
            <Link
              to="/properties"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B1F3A] hover:text-[#C59B27] dark:text-[#D4AF37]"
            >
              مشاهده همه ملک ها
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {loading && <PropertyGridSkeleton count={3} />}
        {!loading && error && <ErrorState description={error} onRetry={loadData} />}
        {!loading && !error && visibleRegular.length === 0 && (
          <EmptyState
            title="در حال حاضر آگهی فعالی برای نمایش وجود ندارد"
            description="آگهی های تایید شده و منتشرشده پس از ثبت در این بخش نمایش داده می شوند."
          />
        )}
        {!loading && !error && visibleRegular.length > 0 && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {visibleRegular.map((property) => (
              <PropertyCard key={property.id} property={property} />
            ))}
          </div>
        )}
      </section>
      )}

      {/* Position 2: Property Categories + Selectable Featured Properties ("ملک ویژه") */}
      {isVisibleAnyDevice('home_categories_grid') && (
      <section
        aria-labelledby="homepage-categories-heading"
        className={cn(
          'mx-auto max-w-7xl px-4 py-7 sm:px-6 md:py-12 lg:px-8',
          getResponsiveVisibilityClass('home_categories_grid')
        )}
      >
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 md:mb-8">
          <div>
            <h2
              id="homepage-categories-heading"
              className="text-xl font-bold text-[#0B1F3A] md:text-2xl dark:text-white"
            >
              دسته بندی املاک کاشانه
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              مرور فایل های فعال در ۶ دسته استاندارد به همراه بخش قابل انتخاب ملک ویژه
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4 lg:grid-cols-7">
          {categories.map((cat) => {
            const Icon = CATEGORY_ICONS[cat.slug] ?? Building2;
            return (
              <Link
                key={cat.slug}
                to={cat.routePath}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3.5 transition-all hover:-translate-y-0.5 hover:border-[#C59B27] md:p-5 dark:border-slate-800 dark:bg-[#0B172A]"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-[#0B1F3A] group-hover:bg-[#0B1F3A] group-hover:text-[#D4AF37] dark:bg-[#060F1D] dark:text-[#D4AF37]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-slate-400">
                    {cat.prefix}
                  </span>
                </div>
                <div className="mt-4">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{cat.title}</h3>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {formatNumberFa(cat.count)} فایل فعال
                  </p>
                </div>
              </Link>
            );
          })}

          {/* Selectable Featured Properties Card ("ملک ویژه") */}
          {isVisibleAnyDevice('home_special_card') && (
          <button
            type="button"
            aria-expanded={showFeaturedSection}
            aria-controls="homepage-featured-panel"
            onClick={handleToggleFeaturedSection}
            className={cn(
              'col-span-2 sm:col-span-3 lg:col-span-1 group flex cursor-pointer flex-col justify-between rounded-2xl border p-5 text-right transition-all hover:-translate-y-0.5',
              showFeaturedSection
                ? 'border-[#C59B27] bg-[#0B1F3A] text-white shadow-sm dark:border-[#D4AF37] dark:bg-[#102542]'
                : 'border-[#C59B27]/50 bg-white hover:border-[#C59B27] dark:border-[#C59B27]/40 dark:bg-[#0B172A]',
              getResponsiveVisibilityClass('home_special_card')
            )}
          >
            <div className="flex w-full items-center justify-between">
              <div
                className={cn(
                  'flex h-10 w-10 items-center justify-center rounded-xl transition-colors',
                  showFeaturedSection
                    ? 'bg-[#C59B27] text-[#060F1D]'
                    : 'bg-[#C59B27]/15 text-[#9A7512] group-hover:bg-[#C59B27] group-hover:text-[#060F1D] dark:text-[#D4AF37]'
                )}
              >
                <Sparkles className="h-5 w-5" />
              </div>
              <span
                className={cn(
                  'font-mono text-[11px] font-semibold',
                  showFeaturedSection ? 'text-[#D4AF37]' : 'text-[#9A7512] dark:text-[#D4AF37]'
                )}
              >
                ویژه
              </span>
            </div>
            <div className="mt-4">
              <h3
                className={cn(
                  'text-sm font-bold',
                  showFeaturedSection ? 'text-white' : 'text-slate-900 dark:text-white'
                )}
              >
                ملک ویژه
              </h3>
              <p
                className={cn(
                  'mt-1 text-xs tabular-nums',
                  showFeaturedSection ? 'text-slate-200' : 'text-slate-500 dark:text-slate-400'
                )}
              >
                {formatNumberFa(featuredTotalCount)} فایل ویژه فعال
              </p>
            </div>
          </button>
          )}
        </div>

        {/* Selected Featured Properties Panel (Strictly isFeatured === true) */}
        {isVisibleAnyDevice('home_special_card') && showFeaturedSection && (
          <div
            id="homepage-featured-panel"
            className={cn(
              'mt-8 rounded-2xl border border-[#C59B27]/45 bg-white p-5 sm:p-6 dark:border-[#C59B27]/35 dark:bg-[#0B172A]',
              getResponsiveVisibilityClass('home_special_card')
            )}
          >
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-[#C59B27]" />
                  <h3 className="text-xl font-bold text-[#0B1F3A] dark:text-white">
                    {homepage.featuredTitle}
                  </h3>
                </div>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {homepage.featuredSubtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {featured.length > 3 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="ملک ویژه قبلی"
                      onClick={() =>
                        setFeaturedOffset(
                          (prev) => (prev - 1 + featured.length) % featured.length
                        )
                      }
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:border-[#C59B27] dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-200 cursor-pointer"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="ملک ویژه بعدی"
                      onClick={() =>
                        setFeaturedOffset((prev) => (prev + 1) % featured.length)
                      }
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:border-[#C59B27] dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-200 cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                  </div>
                )}
                <Link
                  to="/properties/special"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B1F3A] hover:text-[#C59B27] dark:text-[#D4AF37]"
                >
                  مشاهده همه ملک های ویژه
                  <ArrowLeft className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  aria-label="بستن بخش ملک ویژه"
                  onClick={() => setShowFeaturedSection(false)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-800 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {featuredLoading && <PropertyGridSkeleton count={3} />}
            {!featuredLoading && featuredError && (
              <ErrorState description={featuredError} onRetry={refreshFeaturedOnly} />
            )}
            {!featuredLoading && !featuredError && visibleFeatured.length === 0 && (
              <EmptyState
                title="در حال حاضر آگهی ویژه ای ثبت نشده است"
                description="املاک برگزیده پس از تایید و انتخاب به عنوان ملک ویژه در پنل مدیریت در این بخش نمایش داده می شوند."
              />
            )}
            {!featuredLoading && !featuredError && visibleFeatured.length > 0 && (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {visibleFeatured.map((property) => (
                  <PropertyCard key={property.id} property={property} />
                ))}
              </div>
            )}
          </div>
        )}
      </section>
      )}

      {/* Featured East Azerbaijan Locations (Data-driven) */}
      {isVisibleAnyDevice('home_locations_section') && locations.length > 0 && (
        <section
          className={cn(
            'border-y border-slate-200 bg-white py-10 md:py-16 dark:border-slate-800 dark:bg-[#081223]',
            getResponsiveVisibilityClass('home_locations_section')
          )}
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-[#0B1F3A] dark:text-white">
                {areasMeta.sectionTitle}
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                {areasMeta.sectionSubtitle}
              </p>
            </div>

            <div
              className={cn(
                'grid grid-cols-1 gap-5 sm:grid-cols-2',
                areasMeta.cardLayout === 'grid-2'
                  ? 'lg:grid-cols-2'
                  : areasMeta.cardLayout === 'grid-3'
                    ? 'lg:grid-cols-3'
                    : 'lg:grid-cols-4'
              )}
            >
              {locations.map((loc) => {
                const targetUrl = loc.linkQuery?.trim()
                  ? `/properties${loc.linkQuery.startsWith('?') ? loc.linkQuery : `?${loc.linkQuery}`}`
                  : `/properties?city=${encodeURIComponent(loc.city)}&district=${encodeURIComponent(loc.name)}`;
                const imgCfg = loc.imageConfig;
                return (
                <Link
                  key={loc.slug}
                  to={targetUrl}
                  className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-[#0B1F3A] dark:border-slate-800"
                >
                  <div className="aspect-[16/10] w-full overflow-hidden">
                    <SafeImage
                      src={loc.imageUrl}
                      alt={imgCfg?.alt || `املاک ${loc.name} ${loc.city}`}
                      className="h-full w-full opacity-75 transition-transform duration-300 group-hover:scale-105"
                      style={{
                        objectFit: imgCfg?.objectFit || 'cover',
                        objectPosition: imgCfg?.objectPosition || '50% 50%',
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#060F1D]/95 via-[#060F1D]/45 to-transparent" />
                  </div>
                  <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-base font-bold">
                        {loc.city} · {loc.name}
                      </h3>
                      <span className="text-xs font-semibold text-[#D4AF37] tabular-nums">
                        {formatNumberFa(loc.propertyCount)} فایل
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-200">{loc.description}</p>
                  </div>
                </Link>
              );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Latest Property Listings */}
      {isVisibleAnyDevice('home_latest_section') && (
      <section
        className={cn(
          'mx-auto max-w-7xl px-4 py-10 sm:px-6 md:py-16 lg:px-8',
          getResponsiveVisibilityClass('home_latest_section')
        )}
      >
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 md:mb-8">
          <div>
            <h2 className="text-xl font-bold text-[#0B1F3A] md:text-2xl dark:text-white">
              {homepage.latestTitle}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              تازه ترین آگهی های تایید شده در املاک کاشانه
            </p>
          </div>
          <Link
            to="/properties?sort=newest"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B1F3A] hover:text-[#C59B27] dark:text-[#D4AF37]"
          >
            مشاهده لیست کامل
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </div>

        {loading && <PropertyGridSkeleton count={6} />}
        {!loading && !error && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-6 lg:grid-cols-3">
            {latest.map((property) => (
              <PropertyCard key={property.id} property={property} />
            ))}
          </div>
        )}
      </section>
      )}

      {/* About KASHANEH + Placeholder Stats */}
      {isVisibleAnyDevice('home_about_section') && (
      <section
        className={cn(
          'border-t border-slate-200 bg-white py-10 md:py-16 dark:border-slate-800 dark:bg-[#081223]',
          getResponsiveVisibilityClass('home_about_section')
        )}
      >
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-7 px-4 sm:px-6 md:gap-10 lg:grid-cols-12 lg:px-8">
          <div className="overflow-hidden rounded-2xl border border-slate-200 lg:col-span-6 dark:border-slate-800">
            <SafeImage
              src={GENERATED_IMAGES.studio}
              alt="جایگاه تصویر دفتر مرکزی املاک کاشانه"
              className="h-56 w-full object-cover sm:h-72 lg:h-full"
            />
          </div>

          <div className="flex flex-col justify-center lg:col-span-6">
            <h2 className="text-xl font-bold leading-snug text-[#0B1F3A] text-balance sm:text-3xl dark:text-white">
              {homepage.aboutHeading}
            </h2>
            <p className="mt-3 text-sm leading-7 text-slate-600 sm:mt-4 sm:text-base sm:leading-8 dark:text-slate-300">
              {homepage.aboutSummary}
            </p>

            <div className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-200 pt-5 sm:mt-8 sm:grid-cols-4 sm:pt-6 dark:border-slate-800">
              {homepage.stats.map((st) => (
                <div key={st.label}>
                  <p className="text-xl font-extrabold text-[#C59B27] tabular-nums">{st.value}</p>
                  <p className="mt-1 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {st.label}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{st.note}</p>
                </div>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap gap-3 sm:mt-7">
              <Link to="/about">
                <Button variant="primary" className="min-h-[44px] md:min-h-0">آشنایی بیشتر با کاشانه</Button>
              </Link>
              <Link to="/tools">
                <Button variant="outline" className="min-h-[44px] md:min-h-0">ابزارهای محاسبه ملکی</Button>
              </Link>
            </div>
          </div>
        </div>
      </section>
      )}

      {/* Approved Customer Testimonials */}
      {isVisibleAnyDevice('home_testimonials_section') && approvedTestimonials.length > 0 && (
        <section
          className={cn(
            'mx-auto max-w-7xl px-4 py-10 sm:px-6 md:py-16 lg:px-8',
            getResponsiveVisibilityClass('home_testimonials_section')
          )}
        >
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-[#0B1F3A] dark:text-white">
              دیدگاه مشتریان و مالکان
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              نظرات تایید شده مشتریان (قابل مدیریت از پنل مدیریت)
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {approvedTestimonials.map((item) => (
              <blockquote
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0B172A]"
              >
                <div>
                  <Quote className="h-6 w-6 text-[#C59B27]" />
                  <p className="mt-4 text-sm leading-7 text-slate-700 dark:text-slate-300">
                    {item.quote}
                  </p>
                </div>
                <footer className="mt-6 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {item.authorName}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {item.roleOrDistrict} · {item.dealSummary}
                  </p>
                </footer>
              </blockquote>
            ))}
          </div>
        </section>
      )}

      {isVisibleAnyDevice('widget_android_download') && (
        <div className={getResponsiveVisibilityClass('widget_android_download')}>
          <AndroidAppDownloadWidget />
        </div>
      )}
    </PublicLayout>
  );
}
