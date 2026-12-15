import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BedDouble,
  Check,
  GitCompareArrows,
  Heart,
  MapPin,
  Maximize2,
  Star,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useCompare } from '../../contexts/CompareContext';
import { useSiteExperience } from '../../contexts/SiteExperienceContext';
import { useToast } from '../../contexts/ToastContext';
import {
  categoryLabel,
  dealTypeLabel,
  formatNumberFa,
  formatTomanParts,
  toPersianDigits,
} from '../../lib/formatters';
import { cn } from '../../lib/utils';
import type { Property } from '../../types/kashaneh';
import { Button } from '../ui/Button';
import { SafeImage } from '../ui/SafeImage';

interface PropertyCardProps {
  property: Property;
  variant?: 'grid' | 'horizontal';
}

function PriceReadout({ label, amount }: { label?: string; amount: number }) {
  const { numberText, unitText } = formatTomanParts(amount);
  return (
    <div className="flex items-baseline justify-between gap-2">
      {label && <span className="text-xs text-slate-500 dark:text-slate-400">{label}</span>}
      <div className="flex items-baseline gap-1">
        <span className="text-base font-extrabold text-[#0B1F3A] tabular-nums dark:text-white">
          {numberText}
        </span>
        {unitText && (
          <span className="text-[11px] font-normal text-slate-400 dark:text-slate-500">
            {unitText}
          </span>
        )}
      </div>
    </div>
  );
}

export function PropertyCard({ property, variant = 'grid' }: PropertyCardProps) {
  const { isAuthenticated, favorites, toggleFavorite } = useAuth();
  const { isInCompare, toggleCompare } = useCompare();
  const { isVisibleAnyDevice, getResponsiveVisibilityClass } = useSiteExperience();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const isFav = favorites.includes(property.id);
  const inCompare = isInCompare(property.id);
  const cover = property.images.find((img) => img.isPrimary) ?? property.images[0];

  const handleToggleFavorite = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) {
      showToast('نیاز به ورود به حساب', 'برای نشان کردن ملک ابتدا وارد حساب کاربری خود شوید.', 'info');
      navigate(`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }
    const added = await toggleFavorite(property.id);
    showToast(
      added ? 'به علاقه مندی ها اضافه شد' : 'از علاقه مندی ها حذف شد',
      property.title,
      'info'
    );
  };

  const handleToggleCompare = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const res = toggleCompare(property.id);
    if (res.limitReached) {
      showToast('سقف مقایسه تکمیل است', 'حداکثر ۴ ملک را می توانید همزمان مقایسه کنید.', 'error');
      return;
    }
    showToast(
      res.added ? 'به جدول مقایسه اضافه شد' : 'از جدول مقایسه حذف شد',
      property.code,
      'info'
    );
  };

  const isHorizontal = variant === 'horizontal';

  // Category-specific visible verified highlights (no empty/guessed fields!)
  const verifiedHighlights: string[] = [];
  if (property.documentType) verifiedHighlights.push(`سند: ${property.documentType}`);
  if (property.category === 'apartment') {
    if (property.features.includes('پارکینگ')) verifiedHighlights.push('پارکینگ');
    if (property.features.includes('آسانسور')) verifiedHighlights.push('آسانسور');
  } else if (property.category === 'courtyard') {
    if (property.habitable) verifiedHighlights.push('قابل سکونت');
    if (property.carAccessibleAlley) verifiedHighlights.push('کوچه ماشین رو');
  } else if (property.category === 'villa_garden') {
    if (property.hasVilla === false) {
      if (property.fruitGarden) verifiedHighlights.push('باغ میوه');
      if (property.plantableLand) verifiedHighlights.push('زمین مناسب کاشت');
    } else if (property.hasVilla === true) {
      if (property.totalFloors) verifiedHighlights.push(`ویلا ${formatNumberFa(property.totalFloors)} طبقه`);
    }
    if (verifiedHighlights.length < 3 && property.features.length > 0) {
      verifiedHighlights.push(...property.features.slice(0, 3 - verifiedHighlights.length));
    }
  } else if (property.category === 'shop' || property.category === 'industrial') {
    if (property.utilities && property.utilities.length > 0) {
      verifiedHighlights.push(`انشعابات: ${property.utilities.slice(0, 2).join('، ')}`);
    }
  } else if (property.features.length > 0) {
    verifiedHighlights.push(...property.features.slice(0, 2));
  }

  return (
    <article
      className={cn(
        'group flex overflow-hidden rounded-2xl border border-slate-200 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-[#C59B27]/60 hover:shadow-md dark:border-slate-800 dark:bg-[#0B172A]',
        isHorizontal ? 'flex-col md:flex-row' : 'flex-col'
      )}
    >
      <Link
        to={`/properties/${property.id}`}
        className={cn(
          'relative block overflow-hidden shrink-0',
          isHorizontal ? 'aspect-[4/3] md:w-72' : 'aspect-[4/3] w-full'
        )}
      >
        <SafeImage
          src={cover?.url}
          alt={cover?.alt || property.title}
          fallbackTitle={property.title}
          className="transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#060F1D]/80 via-[#060F1D]/25 to-transparent" />

        {/* Compare & Favorite buttons */}
        {(isVisibleAnyDevice('feature_compare_button') ||
          isVisibleAnyDevice('feature_favorites_button')) && (
          <div className="absolute left-3 top-3 flex items-center gap-1.5">
            {isVisibleAnyDevice('feature_compare_button') && (
              <button
                type="button"
                onClick={handleToggleCompare}
                aria-label={inCompare ? 'حذف از مقایسه' : 'افزودن به مقایسه'}
                title={inCompare ? 'حذف از مقایسه' : 'مقایسه ملک'}
                className={cn(
                  'flex h-11 w-11 items-center justify-center rounded-xl border backdrop-blur-sm transition-colors cursor-pointer md:h-9 md:w-9',
                  inCompare
                    ? 'border-[#C59B27] bg-[#C59B27] text-[#060F1D]'
                    : 'border-white/30 bg-[#0B1F3A]/70 text-white hover:bg-[#0B1F3A]',
                  getResponsiveVisibilityClass('feature_compare_button')
                )}
              >
                <GitCompareArrows className="h-4 w-4" />
              </button>
            )}

            {isVisibleAnyDevice('feature_favorites_button') && (
              <button
                type="button"
                onClick={handleToggleFavorite}
                aria-label={isFav ? 'حذف از علاقه مندی ها' : 'افزودن به علاقه مندی ها'}
                title={isFav ? 'حذف از علاقه مندی ها' : 'نشان کردن ملک'}
                className={cn(
                  'flex h-11 w-11 items-center justify-center rounded-xl border backdrop-blur-sm transition-colors cursor-pointer md:h-9 md:w-9',
                  isFav
                    ? 'border-rose-500 bg-rose-600 text-white'
                    : 'border-white/30 bg-[#0B1F3A]/70 text-white hover:bg-[#0B1F3A]',
                  getResponsiveVisibilityClass('feature_favorites_button')
                )}
              >
                <Heart className={cn('h-4 w-4', isFav && 'fill-current')} />
              </button>
            )}
          </div>
        )}

        {/* Subtle visual Special badge */}
        {property.isFeatured && (
          <div className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/40 bg-[#0B1F3A]/90 px-2.5 py-1 text-[11px] font-semibold text-[#D4AF37] backdrop-blur-xs">
            <Star className="h-3 w-3 fill-current" />
            <span>ملک ویژه</span>
          </div>
        )}

        <div className="absolute bottom-3 right-3 flex items-center gap-1.5 text-xs font-medium text-white/95">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#D4AF37]" />
          <span>{property.publicLocationLabel}</span>
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-4 md:p-5">
        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
              {dealTypeLabel(property.dealType)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{categoryLabel(property.category)}</span>
          </div>
          <span className="font-mono font-semibold text-slate-500 tabular-nums dark:text-slate-400" dir="ltr">
            {property.code}
          </span>
        </div>

        <Link
          to={`/properties/${property.id}`}
          className="mt-2 line-clamp-2 text-base font-bold leading-7 text-slate-900 transition-colors hover:text-[#0B1F3A] dark:text-slate-100 dark:hover:text-[#D4AF37]"
        >
          {property.title}
        </Link>

        {/* Only non-empty registered core specs */}
        <div className="mt-3 flex flex-wrap items-center gap-3.5 text-xs text-slate-600 dark:text-slate-400">
          {(property.area || property.landArea) && (
            <span className="flex items-center gap-1 tabular-nums">
              <Maximize2 className="h-3.5 w-3.5 text-[#C59B27]" />
              {formatNumberFa(property.area ?? property.landArea ?? 0)} متر
            </span>
          )}
          {typeof property.bedrooms === 'number' && property.bedrooms > 0 && (
            <span className="flex items-center gap-1 tabular-nums">
              <BedDouble className="h-3.5 w-3.5 text-[#C59B27]" />
              {formatNumberFa(property.bedrooms)} خواب
            </span>
          )}
          {typeof property.yearBuilt === 'number' && property.yearBuilt > 0 && (
            <span className="tabular-nums">ساخت {toPersianDigits(property.yearBuilt)}</span>
          )}
        </div>

        {/* Category-specific verified highlights */}
        {verifiedHighlights.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {verifiedHighlights.slice(0, 3).map((item) => (
              <span
                key={item}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700 dark:bg-[#060F1D] dark:text-slate-300"
              >
                <Check className="h-3 w-3 text-[#C59B27]" />
                {item}
              </span>
            ))}
          </div>
        )}

        {/* Pricing + CTA */}
        <div className="mt-auto space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          {(property.dealType === 'sale' ||
            property.dealType === 'presale' ||
            property.dealType === 'partnership') && (
            <PriceReadout
              label={property.dealType === 'partnership' ? 'ارزش یا شرایط' : 'قیمت'}
              amount={property.price}
            />
          )}

          {property.dealType === 'mortgage' && (
            <PriceReadout label="رهن کامل" amount={property.deposit} />
          )}

          {property.dealType === 'rent' && (
            <div className="space-y-1">
              <PriceReadout label="رهن" amount={property.deposit} />
              <PriceReadout label="اجاره ماهانه" amount={property.monthlyRent} />
            </div>
          )}

          <Link to={`/properties/${property.id}`} className="block pt-1">
            <Button variant="outline" size="sm" className="min-h-[44px] w-full justify-between md:min-h-0">
              <span>اطلاعات بیشتر</span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </div>
    </article>
  );
}
