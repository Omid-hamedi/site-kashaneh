import React from 'react';
import { useParams } from 'react-router-dom';
import { PropertiesPage } from './PropertiesPage';
import { ORDERED_CATEGORIES } from '../../lib/formatters';
import type { DealType, PropertyCategorySlug } from '../../types/kashaneh';

const DEAL_SLUGS: Record<string, DealType> = {
  sale: 'sale',
  presale: 'presale',
  mortgage: 'mortgage',
  rent: 'rent',
  partnership: 'partnership',
};

export function CategoryPage({ presetSlug }: { presetSlug?: string }) {
  const { slug: routeSlug } = useParams<{ slug?: string }>();
  const activeKey = presetSlug ?? routeSlug;

  const isDeal = activeKey ? Boolean(DEAL_SLUGS[activeKey]) : false;
  const isCategory = activeKey ? ORDERED_CATEGORIES.some((c) => c.slug === activeKey) : false;

  return (
    <PropertiesPage
      mode={isCategory ? 'category' : 'all'}
      presetDeal={isDeal && activeKey ? DEAL_SLUGS[activeKey] : undefined}
      presetCategory={isCategory ? (activeKey as PropertyCategorySlug) : undefined}
    />
  );
}
