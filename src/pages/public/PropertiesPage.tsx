import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Camera, LayoutGrid, List, MapPin, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { LazyInteractiveLocationMap as InteractiveLocationMap } from '../../components/property/LazyInteractiveLocationMap';
import { PropertyCard } from '../../components/property/PropertyCard';
import {
  FILTER_BOUNDS,
  type FilterPanelState,
  PropertyFilterSidebar,
  createDefaultFilterState,
  getFilterValidationError,
} from '../../components/property/PropertyFilterSidebar';
import { SeoHead } from '../../components/seo/SeoHead';
import { Button } from '../../components/ui/Button';
import { Select } from '../../components/ui/FormControls';
import { EmptyState, ErrorState, PropertyGridSkeleton } from '../../components/ui/StateViews';
import { useToast } from '../../contexts/ToastContext';
import {
  ORDERED_CATEGORIES,
  categoryLabel,
  dealTypeLabel,
  formatNumberFa,
  formatToman,
} from '../../lib/formatters';
import { cn } from '../../lib/utils';
import { kashanehApi } from '../../services/kashanehApi';
import type {
  DealType,
  GeoSearchResult,
  LatLngPoint,
  Property,
  PropertyCategorySlug,
  PropertyFilters,
} from '../../types/kashaneh';

function parsePolygonParam(raw: string | null): LatLngPoint[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const pts: LatLngPoint[] = [];
    for (const item of parsed) {
      if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        const lat = Number(rec.lat);
        const lng = Number(rec.lng);
        if (Number.isFinite(lat) && Number.isFinite(lng)) pts.push({ lat, lng });
      }
    }
    return pts.length >= 3 ? pts : [];
  } catch {
    return [];
  }
}

interface PropertiesPageProps {
  mode?: 'all' | 'special' | 'search' | 'category';
  presetDeal?: DealType;
  presetCategory?: PropertyCategorySlug;
}

function readIntParam(params: URLSearchParams, key: string, fallback: number): number {
  const raw = params.get(key);
  if (raw === null || raw.trim() === '') return fallback;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

export function PropertiesPage({
  mode = 'all',
  presetDeal,
  presetCategory,
}: PropertiesPageProps) {
  const navigate = useNavigate();
  const { category: routeCategory } = useParams<{ category?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [mapSearchOpen, setMapSearchOpen] = useState(
    Boolean(
      searchParams.get('bbox') ||
        searchParams.get('nearLat') ||
        searchParams.get('polygon')
    )
  );
  const [selectedMapPlace, setSelectedMapPlace] = useState<GeoSearchResult | null>(null);
  const [radiusKmInput, setRadiusKmInput] = useState(searchParams.get('radiusKm') || '3');
  const [bboxFilter, setBboxFilter] = useState<string>(searchParams.get('bbox') || '');
  const [nearLatFilter, setNearLatFilter] = useState<string>(searchParams.get('nearLat') || '');
  const [nearLngFilter, setNearLngFilter] = useState<string>(searchParams.get('nearLng') || '');
  const [nearRadiusFilter, setNearRadiusFilter] = useState<string>(searchParams.get('radiusKm') || '');
  const [filterPolygon, setFilterPolygon] = useState<LatLngPoint[]>(() =>
    parsePolygonParam(searchParams.get('polygon'))
  );
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const resolvedCategory =
    presetCategory ||
    ((routeCategory && ORDERED_CATEGORIES.some((c) => c.slug === routeCategory)
      ? routeCategory
      : undefined) as PropertyCategorySlug | undefined);

  const buildStateFromParams = useCallback((): FilterPanelState => {
    const base = createDefaultFilterState();
    const catParam = (searchParams.get('category') as PropertyCategorySlug | 'all') || 'all';
    const dealParam = (searchParams.get('deal') as DealType | 'all') || 'all';
    const rawFac = searchParams.get('facilities');

    return {
      ...base,
      q: searchParams.get('q') ?? '',
      code: searchParams.get('code') ?? '',
      category: resolvedCategory ?? catParam,
      dealType: presetDeal ?? dealParam,
      province: searchParams.get('province') ?? 'آذربایجان شرقی',
      city: searchParams.get('city') ?? 'تبریز',
      district: searchParams.get('district') ?? '',
      minPrice: readIntParam(searchParams, 'minPrice', FILTER_BOUNDS.priceMin),
      maxPrice: readIntParam(searchParams, 'maxPrice', FILTER_BOUNDS.priceMax),
      minDeposit: readIntParam(searchParams, 'minDeposit', FILTER_BOUNDS.depositMin),
      maxDeposit: readIntParam(searchParams, 'maxDeposit', FILTER_BOUNDS.depositMax),
      minRent: readIntParam(searchParams, 'minRent', FILTER_BOUNDS.rentMin),
      maxRent: readIntParam(searchParams, 'maxRent', FILTER_BOUNDS.rentMax),
      minArea: readIntParam(searchParams, 'minArea', FILTER_BOUNDS.areaMin),
      maxArea: readIntParam(searchParams, 'maxArea', FILTER_BOUNDS.areaMax),
      minYear: readIntParam(searchParams, 'minYear', FILTER_BOUNDS.yearMin),
      maxYear: readIntParam(searchParams, 'maxYear', FILTER_BOUNDS.yearMax),
      bedrooms: searchParams.get('bedrooms') ?? '',
      floor: searchParams.get('floor') ?? '',
      documentType: searchParams.get('doc') ?? '',
      facilities: rawFac ? rawFac.split(',').filter(Boolean) : [],
      habitableOnly: searchParams.get('habitable') === '1',
      carAccessibleAlleyOnly: searchParams.get('alley') === '1',
      onlyWithPhotos: searchParams.get('photos') === '1',
      onlySpecial: mode === 'special' ? true : searchParams.get('special') === '1',
    };
  }, [searchParams, resolvedCategory, presetDeal, mode]);

  const [filterState, setFilterState] = useState<FilterPanelState>(buildStateFromParams);
  const [appliedState, setAppliedState] = useState<FilterPanelState>(buildStateFromParams);
  const [sort, setSort] = useState<NonNullable<PropertyFilters['sort']>>(
    (searchParams.get('sort') as PropertyFilters['sort']) || 'newest'
  );
  const [page, setPage] = useState(Number(searchParams.get('page') || 1));

  const [availableProvinces, setAvailableProvinces] = useState<string[]>(['آذربایجان شرقی']);
  const [availableCities, setAvailableCities] = useState<string[]>(['تبریز', 'سهند']);
  const [iranDivCities, setIranDivCities] = useState<string[]>([]);
  const [districtsByCity, setDistrictsByCity] = useState<Record<string, string[]>>({});
  const [items, setItems] = useState<Property[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const synced = buildStateFromParams();
    setFilterState(synced);
    setAppliedState(synced);
    setSort((searchParams.get('sort') as PropertyFilters['sort']) || 'newest');
    setPage(Number(searchParams.get('page') || 1));
    setBboxFilter(searchParams.get('bbox') || '');
    setNearLatFilter(searchParams.get('nearLat') || '');
    setNearLngFilter(searchParams.get('nearLng') || '');
    setNearRadiusFilter(searchParams.get('radiusKm') || '');
    setFilterPolygon(parsePolygonParam(searchParams.get('polygon')));
  }, [buildStateFromParams, searchParams]);

  useEffect(() => {
    void kashanehApi.getAvailableLocationsMetadata().then((meta) => {
      if (meta.cities.length > 0) setAvailableCities(meta.cities);
      setDistrictsByCity(meta.districtsByCity);
    });
    void kashanehApi
      .listIranProvinces()
      .then((provs) => {
        if (provs.length > 0) {
          setAvailableProvinces(provs.map((p) => p.name));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const prov = (filterState.province || '').trim();
    if (!prov || prov === 'all') {
      setIranDivCities([]);
      return;
    }
    let active = true;
    void kashanehApi
      .listIranCities(prov)
      .then((list) => {
        if (active) setIranDivCities(list.map((c) => c.name));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [filterState.province]);

  const fetchProperties = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const s = appliedState;
      const res = await kashanehApi.listProperties({
        q: s.q || undefined,
        code: s.code || undefined,
        category: s.category,
        dealType: s.dealType,
        province: s.province && s.province !== 'all' ? s.province : undefined,
        city: s.city && s.city !== 'all' ? s.city : undefined,
        district: s.district || undefined,
        minPrice: s.minPrice > FILTER_BOUNDS.priceMin ? s.minPrice : undefined,
        maxPrice: s.maxPrice < FILTER_BOUNDS.priceMax ? s.maxPrice : undefined,
        minDeposit: s.minDeposit > FILTER_BOUNDS.depositMin ? s.minDeposit : undefined,
        maxDeposit: s.maxDeposit < FILTER_BOUNDS.depositMax ? s.maxDeposit : undefined,
        minRent: s.minRent > FILTER_BOUNDS.rentMin ? s.minRent : undefined,
        maxRent: s.maxRent < FILTER_BOUNDS.rentMax ? s.maxRent : undefined,
        minArea: s.minArea > FILTER_BOUNDS.areaMin ? s.minArea : undefined,
        maxArea: s.maxArea < FILTER_BOUNDS.areaMax ? s.maxArea : undefined,
        minYear: s.minYear > FILTER_BOUNDS.yearMin ? s.minYear : undefined,
        maxYear: s.maxYear < FILTER_BOUNDS.yearMax ? s.maxYear : undefined,
        bedrooms: s.bedrooms ? Number(s.bedrooms) : undefined,
        floor: s.floor || undefined,
        documentType: s.documentType || undefined,
        habitableOnly: s.habitableOnly || undefined,
        carAccessibleAlleyOnly: s.carAccessibleAlleyOnly || undefined,
        facilities: s.facilities.length > 0 ? s.facilities : undefined,
        onlyWithPhotos: s.onlyWithPhotos || undefined,
        onlySpecial: mode === 'special' ? true : s.onlySpecial || undefined,
        bbox: bboxFilter || undefined,
        nearLat: nearLatFilter && Number.isFinite(Number(nearLatFilter)) ? Number(nearLatFilter) : undefined,
        nearLng: nearLngFilter && Number.isFinite(Number(nearLngFilter)) ? Number(nearLngFilter) : undefined,
        radiusKm:
          nearRadiusFilter && Number.isFinite(Number(nearRadiusFilter))
            ? Number(nearRadiusFilter)
            : undefined,
        polygon: filterPolygon.length >= 3 ? filterPolygon : undefined,
        sort,
        page,
        pageSize: 9,
      });
      setItems(res.results);
      setTotalCount(res.count);
      setTotalPages(res.totalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت فهرست املاک');
    } finally {
      setLoading(false);
    }
  }, [appliedState, mode, sort, page, bboxFilter, nearLatFilter, nearLngFilter, nearRadiusFilter, filterPolygon]);

  useEffect(() => {
    void fetchProperties();
  }, [fetchProperties]);

  const pushParams = (
    nextState: FilterPanelState,
    nextSort = sort,
    nextPage = 1,
    spatialOverride?: {
      bbox?: string;
      nearLat?: string;
      nearLng?: string;
      radiusKm?: string;
      polygon?: LatLngPoint[];
    }
  ) => {
    const next = new URLSearchParams();
    if (nextState.q.trim()) next.set('q', nextState.q.trim());
    if (nextState.code.trim()) next.set('code', nextState.code.trim());
    if (!resolvedCategory && nextState.category !== 'all') next.set('category', nextState.category);
    if (!presetDeal && nextState.dealType !== 'all') next.set('deal', nextState.dealType);
    if (nextState.province && nextState.province !== 'آذربایجان شرقی') {
      next.set('province', nextState.province);
    }
    if (nextState.city && nextState.city !== 'تبریز') next.set('city', nextState.city);
    if (nextState.district) next.set('district', nextState.district);
    if (nextState.minPrice > FILTER_BOUNDS.priceMin) next.set('minPrice', String(nextState.minPrice));
    if (nextState.maxPrice < FILTER_BOUNDS.priceMax) next.set('maxPrice', String(nextState.maxPrice));
    if (nextState.minDeposit > FILTER_BOUNDS.depositMin) next.set('minDeposit', String(nextState.minDeposit));
    if (nextState.maxDeposit < FILTER_BOUNDS.depositMax) next.set('maxDeposit', String(nextState.maxDeposit));
    if (nextState.minRent > FILTER_BOUNDS.rentMin) next.set('minRent', String(nextState.minRent));
    if (nextState.maxRent < FILTER_BOUNDS.rentMax) next.set('maxRent', String(nextState.maxRent));
    if (nextState.minArea > FILTER_BOUNDS.areaMin) next.set('minArea', String(nextState.minArea));
    if (nextState.maxArea < FILTER_BOUNDS.areaMax) next.set('maxArea', String(nextState.maxArea));
    if (nextState.minYear > FILTER_BOUNDS.yearMin) next.set('minYear', String(nextState.minYear));
    if (nextState.maxYear < FILTER_BOUNDS.yearMax) next.set('maxYear', String(nextState.maxYear));
    if (nextState.bedrooms) next.set('bedrooms', nextState.bedrooms);
    if (nextState.floor) next.set('floor', nextState.floor);
    if (nextState.documentType) next.set('doc', nextState.documentType);
    if (nextState.facilities.length > 0) next.set('facilities', nextState.facilities.join(','));
    if (nextState.habitableOnly) next.set('habitable', '1');
    if (nextState.carAccessibleAlleyOnly) next.set('alley', '1');
    if (nextState.onlyWithPhotos) next.set('photos', '1');
    if (mode !== 'special' && nextState.onlySpecial) next.set('special', '1');
    const effBbox = spatialOverride?.bbox !== undefined ? spatialOverride.bbox : bboxFilter;
    const effNearLat = spatialOverride?.nearLat !== undefined ? spatialOverride.nearLat : nearLatFilter;
    const effNearLng = spatialOverride?.nearLng !== undefined ? spatialOverride.nearLng : nearLngFilter;
    const effRadius = spatialOverride?.radiusKm !== undefined ? spatialOverride.radiusKm : nearRadiusFilter;
    const effPolygon = spatialOverride?.polygon !== undefined ? spatialOverride.polygon : filterPolygon;
    if (effBbox) next.set('bbox', effBbox);
    if (effNearLat && effNearLng && effRadius) {
      next.set('nearLat', effNearLat);
      next.set('nearLng', effNearLng);
      next.set('radiusKm', effRadius);
    }
    if (effPolygon.length >= 3) next.set('polygon', JSON.stringify(effPolygon));
    if (nextSort !== 'newest') next.set('sort', nextSort);
    if (nextPage > 1) next.set('page', String(nextPage));
    setSearchParams(next);
  };

  const applyFilters = () => {
    const err = getFilterValidationError(filterState);
    if (err) {
      showToast('خطا در محدوده فیلتر', err, 'error');
      return;
    }
    setAppliedState(filterState);
    setPage(1);
    pushParams(filterState, sort, 1);
    setMobileFilterOpen(false);
  };

  const resetAllFilters = () => {
    const clean: FilterPanelState = {
      ...createDefaultFilterState(),
      category: resolvedCategory ?? 'all',
      dealType: presetDeal ?? 'all',
      onlySpecial: mode === 'special',
    };
    setFilterState(clean);
    setAppliedState(clean);
    setBboxFilter('');
    setNearLatFilter('');
    setNearLngFilter('');
    setNearRadiusFilter('');
    setFilterPolygon([]);
    setSelectedMapPlace(null);
    setSort('newest');
    setPage(1);
    setSearchParams(new URLSearchParams());
  };

  const removeAppliedFilter = (patch: Partial<FilterPanelState>) => {
    const nextState = { ...appliedState, ...patch };
    setFilterState(nextState);
    setAppliedState(nextState);
    setPage(1);
    pushParams(nextState, sort, 1);
  };

  const activeChips: Array<{ id: string; label: string; onRemove: () => void }> = [];
  if (appliedState.q.trim()) {
    activeChips.push({
      id: 'q',
      label: `جست و جو: ${appliedState.q.trim()}`,
      onRemove: () => removeAppliedFilter({ q: '' }),
    });
  }
  if (appliedState.code.trim()) {
    activeChips.push({
      id: 'code',
      label: `کد: ${appliedState.code.trim()}`,
      onRemove: () => removeAppliedFilter({ code: '' }),
    });
  }
  if (!resolvedCategory && appliedState.category !== 'all') {
    activeChips.push({
      id: 'category',
      label: `دسته: ${categoryLabel(appliedState.category)}`,
      onRemove: () => removeAppliedFilter({ category: 'all' }),
    });
  }
  if (!presetDeal && appliedState.dealType !== 'all') {
    activeChips.push({
      id: 'deal',
      label: `معامله: ${dealTypeLabel(appliedState.dealType)}`,
      onRemove: () => removeAppliedFilter({ dealType: 'all' }),
    });
  }
  if (appliedState.city && appliedState.city !== 'تبریز') {
    activeChips.push({
      id: 'city',
      label: appliedState.city === 'all' ? 'شهر: همه شهرها' : `شهر: ${appliedState.city}`,
      onRemove: () => removeAppliedFilter({ city: 'تبریز', district: '' }),
    });
  }
  if (appliedState.district) {
    activeChips.push({
      id: 'district',
      label: `محله: ${appliedState.district}`,
      onRemove: () => removeAppliedFilter({ district: '' }),
    });
  }
  if (
    appliedState.minPrice > FILTER_BOUNDS.priceMin ||
    appliedState.maxPrice < FILTER_BOUNDS.priceMax
  ) {
    activeChips.push({
      id: 'price',
      label: `قیمت: ${formatToman(appliedState.minPrice)} تا ${formatToman(appliedState.maxPrice)}`,
      onRemove: () =>
        removeAppliedFilter({
          minPrice: FILTER_BOUNDS.priceMin,
          maxPrice: FILTER_BOUNDS.priceMax,
        }),
    });
  }
  if (
    appliedState.minDeposit > FILTER_BOUNDS.depositMin ||
    appliedState.maxDeposit < FILTER_BOUNDS.depositMax
  ) {
    activeChips.push({
      id: 'deposit',
      label: `رهن: ${formatToman(appliedState.minDeposit)} تا ${formatToman(appliedState.maxDeposit)}`,
      onRemove: () =>
        removeAppliedFilter({
          minDeposit: FILTER_BOUNDS.depositMin,
          maxDeposit: FILTER_BOUNDS.depositMax,
        }),
    });
  }
  if (
    appliedState.minRent > FILTER_BOUNDS.rentMin ||
    appliedState.maxRent < FILTER_BOUNDS.rentMax
  ) {
    activeChips.push({
      id: 'rent',
      label: `اجاره: ${formatToman(appliedState.minRent)} تا ${formatToman(appliedState.maxRent)}`,
      onRemove: () =>
        removeAppliedFilter({
          minRent: FILTER_BOUNDS.rentMin,
          maxRent: FILTER_BOUNDS.rentMax,
        }),
    });
  }
  if (
    appliedState.minArea > FILTER_BOUNDS.areaMin ||
    appliedState.maxArea < FILTER_BOUNDS.areaMax
  ) {
    activeChips.push({
      id: 'area',
      label: `متراژ: ${formatNumberFa(appliedState.minArea)} تا ${formatNumberFa(appliedState.maxArea)} متر`,
      onRemove: () =>
        removeAppliedFilter({
          minArea: FILTER_BOUNDS.areaMin,
          maxArea: FILTER_BOUNDS.areaMax,
        }),
    });
  }
  if (appliedState.documentType) {
    activeChips.push({
      id: 'doc',
      label: `سند: ${appliedState.documentType}`,
      onRemove: () => removeAppliedFilter({ documentType: '' }),
    });
  }
  if (appliedState.onlyWithPhotos) {
    activeChips.push({
      id: 'photos',
      label: 'دارای عکس',
      onRemove: () => removeAppliedFilter({ onlyWithPhotos: false }),
    });
  }
  if (mode !== 'special' && appliedState.onlySpecial) {
    activeChips.push({
      id: 'special',
      label: 'فقط ملک های ویژه',
      onRemove: () => removeAppliedFilter({ onlySpecial: false }),
    });
  }

  if (bboxFilter) {
    activeChips.push({
      id: 'bbox',
      label: 'فیلتر محدوده دید نقشه',
      onRemove: () => {
        setBboxFilter('');
        setPage(1);
        pushParams(appliedState, sort, 1, { bbox: '' });
      },
    });
  }
  if (nearLatFilter && nearLngFilter && nearRadiusFilter) {
    activeChips.push({
      id: 'radius',
      label: `شعاع ${formatNumberFa(Number(nearRadiusFilter))} کیلومتری`,
      onRemove: () => {
        setNearLatFilter('');
        setNearLngFilter('');
        setNearRadiusFilter('');
        setPage(1);
        pushParams(appliedState, sort, 1, { nearLat: '', nearLng: '', radiusKm: '' });
      },
    });
  }
  if (filterPolygon.length >= 3) {
    activeChips.push({
      id: 'polygon',
      label: `محدوده چندضلعی (${formatNumberFa(filterPolygon.length)} نقطه)`,
      onRemove: () => {
        setFilterPolygon([]);
        setPage(1);
        pushParams(appliedState, sort, 1, { polygon: [] });
      },
    });
  }

  const mapPropertyMarkers = useMemo(
    () =>
      items
        .map((prop) => {
          const lat = prop.publicLatitude ?? prop.coordinates?.lat ?? null;
          const lng = prop.publicLongitude ?? prop.coordinates?.lng ?? null;
          if (prop.locationSelected === false || lat === null || lng === null) return null;
          return {
            id: prop.id,
            title: prop.title,
            subtitle: prop.publicLocationLabel || `${prop.city}${prop.district ? `، ${prop.district}` : ''}`,
            badge:
              prop.dealType === 'sale' || prop.dealType === 'presale'
                ? prop.price > 0
                  ? formatToman(prop.price)
                  : undefined
                : prop.deposit > 0
                ? `رهن ${formatToman(prop.deposit)}`
                : undefined,
            lat,
            lng,
            polygon: prop.boundaryPolygon,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    [items]
  );

  const districtsForSelectedCity =
    filterState.city === 'all'
      ? Array.from(new Set(Object.values(districtsByCity).flat()))
      : districtsByCity[filterState.city] ?? [];

  const pageTitle =
    mode === 'special'
      ? 'ملک های ویژه کاشانه'
      : mode === 'search'
      ? 'جست و جوی پیشرفته املاک'
      : resolvedCategory
      ? `فایل های ${categoryLabel(resolvedCategory)}`
      : 'فهرست کامل املاک';

  const mergedCities = Array.from(new Set([...availableCities, ...iranDivCities]));

  const sidebarProps = {
    state: filterState,
    onChange: (patch: Partial<FilterPanelState>) =>
      setFilterState((prev) => ({ ...prev, ...patch })),
    onApply: applyFilters,
    onReset: resetAllFilters,
    availableProvinces,
    availableCities: mergedCities,
    availableDistricts: districtsForSelectedCity,
    hideSpecialToggle: mode === 'special',
    lockCategory: Boolean(resolvedCategory),
  };

  return (
    <PublicLayout>
      <SeoHead
        title={`${pageTitle} | املاک کاشانه`}
        description={`${pageTitle} در تبریز و آذربایجان شرقی. جستجو و فیلتر دقیق املاک کاشانه بر اساس نوع معامله، محله، محدوده مبلغ، متراژ و نوع سند.`}
        canonicalPath={
          mode === 'special'
            ? '/properties/special'
            : resolvedCategory
              ? `/properties/category/${resolvedCategory}`
              : '/properties'
        }
        noIndex={mode === 'search'}
      />

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 md:py-10 lg:px-8">
        {/* Category Quick Pills Bar */}
        <div className="mb-5 flex flex-nowrap items-center gap-2 overflow-x-auto pb-1.5 md:mb-6 md:flex-wrap md:overflow-visible md:pb-0">
          <Link
            to="/properties"
            className={cn(
              'flex min-h-[42px] shrink-0 items-center rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors md:min-h-0',
              !resolvedCategory && mode !== 'special'
                ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white dark:border-[#C59B27] dark:bg-[#C59B27] dark:text-[#060F1D]'
                : 'border-slate-200 bg-white text-slate-700 hover:border-[#C59B27] dark:border-slate-800 dark:bg-[#0B172A] dark:text-slate-200'
            )}
          >
            همه دسته ها
          </Link>
          {ORDERED_CATEGORIES.map((cat) => (
            <Link
              key={cat.slug}
              to={`/properties/category/${cat.slug}`}
              className={cn(
                'flex min-h-[42px] shrink-0 items-center rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors md:min-h-0',
                resolvedCategory === cat.slug
                  ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white dark:border-[#C59B27] dark:bg-[#C59B27] dark:text-[#060F1D]'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-[#C59B27] dark:border-slate-800 dark:bg-[#0B172A] dark:text-slate-200'
              )}
            >
              {cat.label}
            </Link>
          ))}
        </div>

        {/* Header & Controls */}
        <div className="mb-8 flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-extrabold text-[#0B1F3A] sm:text-3xl dark:text-white">
              {pageTitle}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 tabular-nums dark:text-slate-400">
              {loading
                ? 'در حال جست و جو...'
                : `${formatNumberFa(totalCount)} آگهی مطابق فیلترهای فعلی یافت شد`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              className="min-h-[44px] lg:hidden"
              onClick={() => setMobileFilterOpen(true)}
            >
              <SlidersHorizontal className="h-4 w-4" />
              فیلتر پیشرفته
            </Button>

            {/* Quick Photo Filter */}
            <button
              type="button"
              onClick={() => {
                const nextState = { ...filterState, onlyWithPhotos: !filterState.onlyWithPhotos };
                setFilterState(nextState);
                setAppliedState(nextState);
                pushParams(nextState, sort, 1);
              }}
              className={cn(
                'inline-flex h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer md:h-10',
                appliedState.onlyWithPhotos
                  ? 'border-[#C59B27] bg-[#C59B27]/15 text-[#0B1F3A] dark:text-[#E2C265]'
                  : 'border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-[#0B172A] dark:text-slate-300'
              )}
            >
              <Camera className="h-3.5 w-3.5" />
              عکس دار
            </button>

            {mode !== 'special' && (
              <button
                type="button"
                onClick={() => {
                  const nextState = { ...filterState, onlySpecial: !filterState.onlySpecial };
                  setFilterState(nextState);
                  setAppliedState(nextState);
                  pushParams(nextState, sort, 1);
                }}
                className={cn(
                  'inline-flex h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer md:h-10',
                  appliedState.onlySpecial
                    ? 'border-[#C59B27] bg-[#C59B27] text-[#060F1D]'
                    : 'border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-[#0B172A] dark:text-slate-300'
                )}
              >
                <Sparkles className="h-3.5 w-3.5" />
                ملک های ویژه
              </button>
            )}

            <button
              type="button"
              onClick={() => setMapSearchOpen((prev) => !prev)}
              className={cn(
                'inline-flex h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer md:h-10',
                mapSearchOpen
                  ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white dark:border-[#C59B27] dark:bg-[#C59B27] dark:text-[#060F1D]'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-[#C59B27] dark:border-slate-800 dark:bg-[#0B172A] dark:text-slate-300'
              )}
            >
              <MapPin className="h-3.5 w-3.5" />
              جستجو روی نقشه
            </button>

            <div className="hidden sm:inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-[#0B172A]">
              <button
                type="button"
                aria-label="نمایش شبکه ای"
                onClick={() => setViewMode('grid')}
                className={cn(
                  'rounded-lg p-2 cursor-pointer',
                  viewMode === 'grid'
                    ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                    : 'text-slate-500'
                )}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="نمایش لیستی"
                onClick={() => setViewMode('list')}
                className={cn(
                  'rounded-lg p-2 cursor-pointer',
                  viewMode === 'list'
                    ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                    : 'text-slate-500'
                )}
              >
                <List className="h-4 w-4" />
              </button>
            </div>

            <div className="w-full sm:w-44">
              <Select
                aria-label="مرتب سازی"
                value={sort}
                onChange={(e) => {
                  const nextSort = e.target.value as NonNullable<PropertyFilters['sort']>;
                  setSort(nextSort);
                  setPage(1);
                  pushParams(appliedState, nextSort, 1);
                }}
              >
                <option value="newest">جدیدترین ها</option>
                <option value="price_asc">ارزان ترین</option>
                <option value="price_desc">گران ترین</option>
              </Select>
            </div>
          </div>
        </div>

        {mapSearchOpen && (
          <div className="mb-8 space-y-3">
            <InteractiveLocationMap
              province={appliedState.province === 'all' ? 'آذربایجان شرقی' : appliedState.province}
              city={appliedState.city === 'all' ? 'تبریز' : appliedState.city}
              district={appliedState.district || 'جستجوی محدوده روی نقشه'}
              approximateMode={false}
              pickerMode={false}
              searchable={true}
              multiMarkers={mapPropertyMarkers}
              onMarkerClick={(propId) => navigate(`/properties/${propId}`)}
              showSearchInBoundsButton={true}
              onSearchInBounds={(nextBbox) => {
                setBboxFilter(nextBbox);
                setPage(1);
                pushParams(appliedState, sort, 1, { bbox: nextBbox });
              }}
              allowFilterPolygon={true}
              filterPolygon={filterPolygon}
              onFilterPolygonChange={(pts) => {
                setFilterPolygon(pts);
                setPage(1);
                pushParams(appliedState, sort, 1, { polygon: pts });
              }}
              radiusCircle={
                nearLatFilter && nearLngFilter && nearRadiusFilter
                  ? {
                      lat: Number(nearLatFilter),
                      lng: Number(nearLngFilter),
                      radiusKm: Number(nearRadiusFilter),
                    }
                  : selectedMapPlace
                  ? {
                      lat: selectedMapPlace.lat,
                      lng: selectedMapPlace.lng,
                      radiusKm: Math.max(0.5, Number(radiusKmInput) || 3),
                    }
                  : null
              }
              mapHeightClass="h-72 sm:h-80 md:h-96"
              searchPlaceholder="نام محله، خیابان یا میدان (مثلا: ولیعصر، ائل گلی، آبرسان) را جستجو کنید..."
              onSelectSearchResult={(item) => setSelectedMapPlace(item)}
            />
            {selectedMapPlace && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C59B27]/40 bg-[#C59B27]/10 px-4 py-3 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-[#0B1F3A] dark:text-[#E2C265]">
                    محدوده انتخاب شده: {selectedMapPlace.title}
                  </p>
                  {selectedMapPlace.address && (
                    <p className="mt-0.5 truncate text-slate-600 dark:text-slate-300">
                      {selectedMapPlace.address}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="شعاع جستجو"
                    value={radiusKmInput}
                    onChange={(e) => setRadiusKmInput(e.target.value)}
                    className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-100"
                  >
                    <option value="1">شعاع ۱ کیلومتر</option>
                    <option value="3">شعاع ۳ کیلومتر</option>
                    <option value="5">شعاع ۵ کیلومتر</option>
                    <option value="10">شعاع ۱۰ کیلومتر</option>
                    <option value="20">شعاع ۲۰ کیلومتر</option>
                  </select>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const nextLat = selectedMapPlace.lat.toFixed(6);
                      const nextLng = selectedMapPlace.lng.toFixed(6);
                      const nextRad = String(Math.max(0.5, Number(radiusKmInput) || 3));
                      setNearLatFilter(nextLat);
                      setNearLngFilter(nextLng);
                      setNearRadiusFilter(nextRad);
                      setPage(1);
                      pushParams(appliedState, sort, 1, {
                        nearLat: nextLat,
                        nearLng: nextLng,
                        radiusKm: nextRad,
                      });
                    }}
                  >
                    جستجو در شعاع انتخابی
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="gold"
                    onClick={() => {
                      const keyword = selectedMapPlace.neighbourhood || selectedMapPlace.title;
                      const nextState = { ...filterState, q: keyword };
                      setFilterState(nextState);
                      setAppliedState(nextState);
                      setPage(1);
                      pushParams(nextState, sort, 1);
                    }}
                  >
                    فیلتر آگهی ها برای «{selectedMapPlace.neighbourhood || selectedMapPlace.title}»
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <aside className="hidden min-w-0 lg:col-span-3 lg:block">
            <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-x-hidden overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#0B172A]">
              <PropertyFilterSidebar {...sidebarProps} />
            </div>
          </aside>

          {mobileFilterOpen && (
            <div className="fixed inset-0 z-50 flex lg:hidden">
              <div
                className="fixed inset-0 bg-slate-950/60"
                onClick={() => setMobileFilterOpen(false)}
              />
              <div className="relative z-10 h-full w-80 max-w-[92vw] overflow-x-hidden overflow-y-auto bg-white p-5 dark:bg-[#0B172A]">
                <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
                  <span className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                    تنظیم فیلترها
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileFilterOpen(false)}
                    aria-label="بستن فیلترها"
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <PropertyFilterSidebar {...sidebarProps} />
              </div>
            </div>
          )}

          <div className="min-w-0 lg:col-span-9">
            {activeChips.length > 0 && (
              <div className="mb-5 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-[#0B172A]">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  فیلترهای فعال:
                </span>
                {activeChips.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={chip.onRemove}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#C59B27]/40 bg-[#C59B27]/10 px-2.5 py-1 text-xs font-medium text-[#0B1F3A] hover:bg-[#C59B27]/20 dark:text-[#E2C265]"
                  >
                    <span>{chip.label}</span>
                    <X className="h-3 w-3" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="mr-auto cursor-pointer text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400"
                >
                  حذف همه
                </button>
              </div>
            )}

            {loading && <PropertyGridSkeleton count={6} />}
            {!loading && error && <ErrorState description={error} onRetry={fetchProperties} />}

            {!loading && !error && items.length === 0 && (
              <EmptyState
                title="ملکی با فیلترهای انتخابی یافت نشد"
                description="برای مشاهده نتایج بیشتر، فیلترها را تغییر دهید یا همه فیلترها را پاک کنید."
                actionLabel="پاک کردن همه فیلترها"
                onAction={resetAllFilters}
              />
            )}

            {!loading && !error && items.length > 0 && (
              <>
                <div
                  className={cn(
                    viewMode === 'list'
                      ? 'flex flex-col gap-5'
                      : 'grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3'
                  )}
                >
                  {items.map((property) => (
                    <PropertyCard
                      key={property.id}
                      property={property}
                      variant={viewMode === 'list' ? 'horizontal' : 'grid'}
                    />
                  ))}
                </div>

                {totalPages > 1 && (
                  <nav
                    aria-label="صفحه بندی"
                    className="mt-10 flex items-center justify-center gap-2"
                  >
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => {
                        setPage(page - 1);
                        pushParams(appliedState, sort, page - 1);
                      }}
                    >
                      قبلی
                    </Button>
                    {Array.from({ length: totalPages }).map((_, idx) => {
                      const p = idx + 1;
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => {
                            setPage(p);
                            pushParams(appliedState, sort, p);
                          }}
                          className={cn(
                            'h-9 w-9 rounded-xl text-sm font-medium tabular-nums transition-colors cursor-pointer',
                            p === page
                              ? 'bg-[#0B1F3A] text-white dark:bg-[#C59B27] dark:text-[#060F1D]'
                              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B172A] dark:text-slate-200'
                          )}
                        >
                          {formatNumberFa(p)}
                        </button>
                      );
                    })}
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page >= totalPages}
                      onClick={() => {
                        setPage(page + 1);
                        pushParams(appliedState, sort, page + 1);
                      }}
                    >
                      بعدی
                    </Button>
                  </nav>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
