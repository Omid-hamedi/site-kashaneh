import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import {
  ORDERED_CATEGORIES,
  allowedDealTypesForCategory,
  dealTypeLabel,
} from '../../lib/formatters';
import { cn } from '../../lib/utils';
import type { DealType, PropertyCategorySlug } from '../../types/kashaneh';
import { Button } from '../ui/Button';

interface PropertySearchBarProps {
  initialDealType?: DealType | 'all';
  initialQuery?: string;
  initialCategory?: PropertyCategorySlug | 'all';
  className?: string;
}

export function PropertySearchBar({
  initialDealType = 'all',
  initialQuery = '',
  initialCategory = 'all',
  className,
}: PropertySearchBarProps) {
  const navigate = useNavigate();
  const [category, setCategory] = useState<PropertyCategorySlug | 'all'>(initialCategory);
  const [dealType, setDealType] = useState<DealType | 'all'>(initialDealType);
  const [q, setQ] = useState(initialQuery);

  const allowedDeals = allowedDealTypesForCategory(category);

  const handleCategoryChange = (nextCategory: PropertyCategorySlug | 'all') => {
    setCategory(nextCategory);
    const nextAllowed = allowedDealTypesForCategory(nextCategory);
    if (dealType !== 'all' && !nextAllowed.includes(dealType)) {
      setDealType('all');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (dealType !== 'all') params.set('deal', dealType);
    if (category !== 'all') params.set('category', category);
    if (q.trim()) params.set('q', q.trim());
    navigate(`/search${params.toString() ? `?${params.toString()}` : ''}`);
  };

  return (
    <div
      className={cn(
        'rounded-2xl border border-slate-200 bg-white/95 p-3.5 shadow-xl backdrop-blur-md sm:p-5 dark:border-slate-800 dark:bg-[#0B172A]/95',
        className
      )}
    >
      <div className="mb-3.5 flex w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1 md:mb-4 md:inline-flex md:w-auto md:flex-wrap md:overflow-visible dark:bg-[#060F1D]">
        <button
          type="button"
          onClick={() => setDealType('all')}
          className={cn(
            'min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:min-h-0 sm:text-sm',
            dealType === 'all'
              ? 'bg-[#0B1F3A] text-white shadow-xs dark:bg-[#C59B27] dark:text-[#060F1D]'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
          )}
        >
          همه معاملات
        </button>
        {allowedDeals.map((deal) => (
          <button
            key={deal}
            type="button"
            onClick={() => setDealType(deal)}
            className={cn(
              'min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:min-h-0 sm:text-sm',
              dealType === deal
                ? 'bg-[#0B1F3A] text-white shadow-xs dark:bg-[#C59B27] dark:text-[#060F1D]'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            )}
          >
            {dealTypeLabel(deal)}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="md:col-span-6">
          <label htmlFor="hero-search-query" className="sr-only">
            جستجوی محله، شهر یا کد ملک
          </label>
          <input
            id="hero-search-query"
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="نام محله، شهر (تبریز...) یا کد ملک (مثال: APT-1042)"
            className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#C59B27] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>

        <div className="md:col-span-4">
          <label htmlFor="hero-search-category" className="sr-only">
            دسته ملک
          </label>
          <select
            id="hero-search-category"
            value={category}
            onChange={(e) => handleCategoryChange(e.target.value as PropertyCategorySlug | 'all')}
            className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#C59B27] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#060F1D] dark:text-slate-100"
          >
            <option value="all">همه دسته های ملک</option>
            {ORDERED_CATEGORIES.map((cat) => (
              <option key={cat.slug} value={cat.slug}>
                {cat.label}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <Button type="submit" variant="gold" size="lg" className="h-12 w-full">
            <Search className="h-4 w-4" />
            جست و جو
          </Button>
        </div>
      </form>
    </div>
  );
}
