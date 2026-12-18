import React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import {
  DOCUMENT_TYPE_OPTIONS,
  ORDERED_CATEGORIES,
  allowedDealTypesForCategory,
  categoryHasBedrooms,
  categoryHasFloor,
  categoryHasYearBuilt,
  dealTypeLabel,
  facilityOptionsForCategory,
  formatNumberFa,
  toPersianDigits,
} from '../../lib/formatters';
import type { DealType, PropertyCategorySlug } from '../../types/kashaneh';
import { Button } from '../ui/Button';
import { DualRangeSlider } from '../ui/DualRangeSlider';
import { Input, Select } from '../ui/FormControls';

export interface FilterPanelState {
  q: string;
  code: string;
  category: PropertyCategorySlug | 'all';
  dealType: DealType | 'all';
  province?: string;
  city: string;
  district: string;
  minPrice: number;
  maxPrice: number;
  minDeposit: number;
  maxDeposit: number;
  minRent: number;
  maxRent: number;
  minArea: number;
  maxArea: number;
  minYear: number;
  maxYear: number;
  bedrooms: string;
  floor: string;
  documentType: string;
  facilities: string[];
  habitableOnly: boolean;
  carAccessibleAlleyOnly: boolean;
  onlyWithPhotos: boolean;
  onlySpecial: boolean;
}

export const FILTER_BOUNDS = {
  priceMin: 0,
  priceMax: 30_000_000_000,
  priceStep: 500_000_000,
  depositMin: 0,
  depositMax: 5_000_000_000,
  depositStep: 100_000_000,
  rentMin: 0,
  rentMax: 150_000_000,
  rentStep: 2_000_000,
  areaMin: 0,
  areaMax: 1500,
  areaStep: 10,
  yearMin: 1370,
  yearMax: 1405,
};

export function createDefaultFilterState(): FilterPanelState {
  return {
    q: '',
    code: '',
    category: 'all',
    dealType: 'all',
    province: 'آذربایجان شرقی',
    city: 'تبریز',
    district: '',
    minPrice: FILTER_BOUNDS.priceMin,
    maxPrice: FILTER_BOUNDS.priceMax,
    minDeposit: FILTER_BOUNDS.depositMin,
    maxDeposit: FILTER_BOUNDS.depositMax,
    minRent: FILTER_BOUNDS.rentMin,
    maxRent: FILTER_BOUNDS.rentMax,
    minArea: FILTER_BOUNDS.areaMin,
    maxArea: FILTER_BOUNDS.areaMax,
    minYear: FILTER_BOUNDS.yearMin,
    maxYear: FILTER_BOUNDS.yearMax,
    bedrooms: '',
    floor: '',
    documentType: '',
    facilities: [],
    habitableOnly: false,
    carAccessibleAlleyOnly: false,
    onlyWithPhotos: false,
    onlySpecial: false,
  };
}

export function getFilterValidationError(state: FilterPanelState): string | null {
  const isRent = state.dealType === 'rent';
  const isMortgage = state.dealType === 'mortgage';
  const isSaleLike = !isRent && !isMortgage;

  if (isSaleLike && state.minPrice > state.maxPrice) {
    return 'حداقل قیمت نمی تواند از حداکثر قیمت بیشتر باشد.';
  }
  if ((isMortgage || isRent) && state.minDeposit > state.maxDeposit) {
    return 'حداقل مبلغ رهن نمی تواند از حداکثر مبلغ رهن بیشتر باشد.';
  }
  if (isRent && state.minRent > state.maxRent) {
    return 'حداقل اجاره ماهانه نمی تواند از حداکثر اجاره ماهانه بیشتر باشد.';
  }
  if (state.minArea > state.maxArea) {
    return 'حداقل متراژ نمی تواند از حداکثر متراژ بیشتر باشد.';
  }
  if (categoryHasYearBuilt(state.category) && state.minYear > state.maxYear) {
    return 'حداقل سال ساخت نمی تواند از حداکثر سال ساخت بیشتر باشد.';
  }
  return null;
}

interface PropertyFilterSidebarProps {
  state: FilterPanelState;
  onChange: (patch: Partial<FilterPanelState>) => void;
  onApply: () => void;
  onReset: () => void;
  availableProvinces?: string[];
  availableCities: string[];
  availableDistricts: string[];
  hideSpecialToggle?: boolean;
  lockCategory?: boolean;
}

export function PropertyFilterSidebar({
  state,
  onChange,
  onApply,
  onReset,
  availableProvinces = ['آذربایجان شرقی'],
  availableCities,
  availableDistricts,
  hideSpecialToggle = false,
  lockCategory = false,
}: PropertyFilterSidebarProps) {
  const allowedDeals = allowedDealTypesForCategory(state.category);
  const showBedrooms = categoryHasBedrooms(state.category);
  const showFloor = categoryHasFloor(state.category);
  const showYear = categoryHasYearBuilt(state.category);
  const facilityOptions = facilityOptionsForCategory(state.category);
  const validationError = getFilterValidationError(state);

  const handleCategorySelect = (nextCat: PropertyCategorySlug | 'all') => {
    const nextAllowedDeals = allowedDealTypesForCategory(nextCat);
    const nextDeal =
      state.dealType !== 'all' && !nextAllowedDeals.includes(state.dealType)
        ? 'all'
        : state.dealType;
    const nextAllowedFacilities = facilityOptionsForCategory(nextCat);
    onChange({
      category: nextCat,
      dealType: nextDeal,
      bedrooms: categoryHasBedrooms(nextCat) ? state.bedrooms : '',
      floor: categoryHasFloor(nextCat) ? state.floor : '',
      facilities: state.facilities.filter((f) => nextAllowedFacilities.includes(f)),
      habitableOnly: nextCat === 'courtyard' ? state.habitableOnly : false,
      carAccessibleAlleyOnly: nextCat === 'courtyard' ? state.carAccessibleAlleyOnly : false,
    });
  };

  const toggleFacility = (fac: string) => {
    const next = state.facilities.includes(fac)
      ? state.facilities.filter((item) => item !== fac)
      : [...state.facilities, fac];
    onChange({ facilities: next });
  };

  const isRent = state.dealType === 'rent';
  const isMortgage = state.dealType === 'mortgage';
  const isSaleLike = !isRent && !isMortgage;

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        <h2 className="text-base font-bold text-[#0B1F3A] dark:text-white">فیلتر پیشرفته املاک</h2>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-xs font-medium text-[#B4881E] hover:underline dark:text-[#D4AF37]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          پاک کردن همه
        </button>
      </div>

      {/* Quick Toggles */}
      <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#060F1D]">
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
          <input
            type="checkbox"
            checked={state.onlyWithPhotos}
            onChange={(e) => onChange({ onlyWithPhotos: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300 accent-[#0B1F3A] dark:accent-[#C59B27]"
          />
          فقط آگهی های دارای عکس
        </label>
        {!hideSpecialToggle && (
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={state.onlySpecial}
              onChange={(e) => onChange({ onlySpecial: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 accent-[#0B1F3A] dark:accent-[#C59B27]"
            />
            فقط ملک های ویژه
          </label>
        )}
      </div>

      {/* Text & Code Search */}
      <Input
        label="جست و جوی متنی"
        placeholder="عنوان، محدوده یا کلمه کلیدی..."
        value={state.q}
        onChange={(e) => onChange({ q: e.target.value })}
      />

      <Input
        label="کد اختصاصی ملک"
        dir="ltr"
        placeholder="مثال: APT-1042"
        value={state.code}
        onChange={(e) => onChange({ code: e.target.value })}
      />

      {/* Category (6 Ordered Categories) */}
      {!lockCategory && (
        <Select
          label="دسته ملک"
          value={state.category}
          onChange={(e) => handleCategorySelect(e.target.value as PropertyCategorySlug | 'all')}
        >
          <option value="all">همه دسته های ملک</option>
          {ORDERED_CATEGORIES.map((cat) => (
            <option key={cat.slug} value={cat.slug}>
              {cat.label}
            </option>
          ))}
        </Select>
      )}

      {/* Dynamic Deal Type (Pre-sale ONLY for Apartment) */}
      <Select
        label="نوع معامله"
        value={state.dealType}
        onChange={(e) => onChange({ dealType: e.target.value as DealType | 'all' })}
      >
        <option value="all">همه معاملات مجاز</option>
        {allowedDeals.map((deal) => (
          <option key={deal} value={deal}>
            {dealTypeLabel(deal)}
          </option>
        ))}
      </Select>

      {/* Location: OpenFreeMap / Iran Administrative Divisions Province -> City cascade */}
      <div className="space-y-2.5 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
        <p className="text-xs font-bold text-[#0B1F3A] dark:text-[#D4AF37]">
          موقعیت مکانی (استان و شهر)
        </p>
        {availableProvinces.length > 0 && (
          <Select
            label="استان"
            value={state.province || 'آذربایجان شرقی'}
            onChange={(e) => onChange({ province: e.target.value, city: 'all', district: '' })}
          >
            <option value="all">همه استان ها</option>
            {availableProvinces.map((provName) => (
              <option key={provName} value={provName}>
                {provName}
              </option>
            ))}
          </Select>
        )}
        <Select
          label="شهر"
          value={state.city}
          onChange={(e) => onChange({ city: e.target.value, district: '' })}
        >
          <option value="all">همه شهرها</option>
          {availableCities.map((cityName) => (
            <option key={cityName} value={cityName}>
              {cityName}
            </option>
          ))}
        </Select>

        {availableDistricts.length > 0 && (
          <Select
            label="محله / محدوده"
            value={state.district}
            onChange={(e) => onChange({ district: e.target.value })}
          >
            <option value="">همه محله های ثبت شده</option>
            {availableDistricts.map((dist) => (
              <option key={dist} value={dist}>
                {dist}
              </option>
            ))}
          </Select>
        )}
      </div>

      {/* Price Sliders + Manual Numeric Inputs (1. Minimum first, 2. Maximum second) */}
      {isSaleLike && (
        <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 p-3 dark:border-slate-800">
          <DualRangeSlider
            label="محدوده قیمت"
            minLabel="حداقل قیمت"
            maxLabel="حداکثر قیمت"
            min={FILTER_BOUNDS.priceMin}
            max={FILTER_BOUNDS.priceMax}
            step={FILTER_BOUNDS.priceStep}
            valueMin={state.minPrice}
            valueMax={state.maxPrice}
            unitLabel="تومان"
            isCurrency
            onChange={(minPrice, maxPrice) => onChange({ minPrice, maxPrice })}
          />
        </div>
      )}

      {isMortgage && (
        <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 p-3 dark:border-slate-800">
          <DualRangeSlider
            label="محدوده رهن کامل"
            minLabel="حداقل رهن"
            maxLabel="حداکثر رهن"
            min={FILTER_BOUNDS.depositMin}
            max={FILTER_BOUNDS.depositMax}
            step={FILTER_BOUNDS.depositStep}
            valueMin={state.minDeposit}
            valueMax={state.maxDeposit}
            unitLabel="تومان"
            isCurrency
            onChange={(minDeposit, maxDeposit) => onChange({ minDeposit, maxDeposit })}
          />
        </div>
      )}

      {isRent && (
        <div className="min-w-0 space-y-4 overflow-hidden rounded-xl border border-slate-200 p-3 dark:border-slate-800">
          <DualRangeSlider
            label="بازه مبلغ رهن"
            minLabel="حداقل رهن"
            maxLabel="حداکثر رهن"
            min={FILTER_BOUNDS.depositMin}
            max={FILTER_BOUNDS.depositMax}
            step={FILTER_BOUNDS.depositStep}
            valueMin={state.minDeposit}
            valueMax={state.maxDeposit}
            unitLabel="تومان"
            isCurrency
            onChange={(minDeposit, maxDeposit) => onChange({ minDeposit, maxDeposit })}
          />
          <DualRangeSlider
            label="بازه اجاره ماهانه"
            minLabel="حداقل اجاره"
            maxLabel="حداکثر اجاره"
            min={FILTER_BOUNDS.rentMin}
            max={FILTER_BOUNDS.rentMax}
            step={FILTER_BOUNDS.rentStep}
            valueMin={state.minRent}
            valueMax={state.maxRent}
            unitLabel="تومان"
            isCurrency
            onChange={(minRent, maxRent) => onChange({ minRent, maxRent })}
          />
        </div>
      )}

      {/* Dual-thumb Area Range Slider */}
      <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 p-3 dark:border-slate-800">
        <DualRangeSlider
          label="محدوده متراژ"
          minLabel="حداقل متراژ"
          maxLabel="حداکثر متراژ"
          min={FILTER_BOUNDS.areaMin}
          max={FILTER_BOUNDS.areaMax}
          step={FILTER_BOUNDS.areaStep}
          valueMin={state.minArea}
          valueMax={state.maxArea}
          unitLabel="متر"
          formatValue={(v) => `${formatNumberFa(v)} متر`}
          onChange={(minArea, maxArea) => onChange({ minArea, maxArea })}
        />
      </div>

      {/* Year Built Range (When applicable) */}
      {showYear && (
        <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 p-3 dark:border-slate-800">
          <DualRangeSlider
            label="بازه سال ساخت"
            minLabel="حداقل سال"
            maxLabel="حداکثر سال"
            min={FILTER_BOUNDS.yearMin}
            max={FILTER_BOUNDS.yearMax}
            step={1}
            valueMin={state.minYear}
            valueMax={state.maxYear}
            isPlainNumber
            formatValue={(v) => toPersianDigits(v)}
            onChange={(minYear, maxYear) => onChange({ minYear, maxYear })}
          />
        </div>
      )}

      {/* Category-dependent extra specs */}
      {(showBedrooms || showFloor) && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {showBedrooms && (
            <Select
              label="تعداد خواب"
              value={state.bedrooms}
              onChange={(e) => onChange({ bedrooms: e.target.value })}
            >
              <option value="">همه</option>
              <option value="1">۱+</option>
              <option value="2">۲+</option>
              <option value="3">۳+</option>
              <option value="4">۴+</option>
            </Select>
          )}
          {showFloor && (
            <Input
              label="طبقه"
              type="number"
              min={0}
              placeholder="مثال: 2"
              value={state.floor}
              onChange={(e) => onChange({ floor: e.target.value })}
            />
          )}
        </div>
      )}

      {state.category === 'courtyard' && (
        <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            شرایط اختصاصی حیاط
          </p>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={state.habitableOnly}
              onChange={(e) => onChange({ habitableOnly: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 accent-[#0B1F3A] dark:accent-[#C59B27]"
            />
            قابل سکونت
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={state.carAccessibleAlleyOnly}
              onChange={(e) => onChange({ carAccessibleAlleyOnly: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 accent-[#0B1F3A] dark:accent-[#C59B27]"
            />
            کوچه ماشین رو
          </label>
        </div>
      )}

      {/* Independent Document Type Filter */}
      <Select
        label="نوع سند"
        value={state.documentType}
        onChange={(e) => onChange({ documentType: e.target.value })}
      >
        <option value="">همه انواع سند</option>
        {DOCUMENT_TYPE_OPTIONS.map((doc) => (
          <option key={doc} value={doc}>
            {doc}
          </option>
        ))}
      </Select>

      {/* Category-Relevant Facilities Checkboxes */}
      <div className="space-y-2 pt-1">
        <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          امکانات و ویژگی ها
        </p>
        <div className="grid grid-cols-2 gap-2">
          {facilityOptions.map((fac) => (
            <label
              key={fac}
              className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300"
            >
              <input
                type="checkbox"
                checked={state.facilities.includes(fac)}
                onChange={() => toggleFacility(fac)}
                className="h-4 w-4 shrink-0 rounded border-slate-300 accent-[#0B1F3A] dark:accent-[#C59B27]"
              />
              <span className="truncate">{fac}</span>
            </label>
          ))}
        </div>
      </div>

      {validationError && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      <div className="space-y-2 pt-2">
        <Button variant="gold" className="w-full" disabled={Boolean(validationError)} onClick={onApply}>
          اعمال فیلترها
        </Button>
        <Button variant="outline" size="sm" className="w-full" onClick={onReset}>
          پاک کردن همه فیلترها
        </Button>
      </div>
    </div>
  );
}
