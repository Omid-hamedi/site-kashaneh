import React, { useEffect, useState } from 'react';
import { kashanehApi } from '../../services/kashanehApi';
import { INITIAL_SITE_SETTINGS } from '../../services/seedData';
import type { SiteSettings } from '../../types/kashaneh';

export function useSiteBrand(): { brandName: string; tagline: string; brandLogoUrl: string } {
  const [brand, setBrand] = useState({
    brandName: INITIAL_SITE_SETTINGS.brandName,
    tagline: INITIAL_SITE_SETTINGS.tagline,
    brandLogoUrl: '',
  });

  useEffect(() => {
    let active = true;
    void kashanehApi
      .getSiteSettings()
      .then((s) => {
        if (!active) return;
        setBrand({
          brandName: s.brandName || INITIAL_SITE_SETTINGS.brandName,
          tagline: s.tagline || INITIAL_SITE_SETTINGS.tagline,
          brandLogoUrl: s.brandLogoUrl || '',
        });
      })
      .catch(() => {
        // fallback cleanly
      });

    const handleUpdate = (event: Event) => {
      const custom = event as CustomEvent<Partial<SiteSettings>>;
      if (custom.detail) {
        setBrand((prev) => ({
          brandName: custom.detail.brandName || prev.brandName,
          tagline: custom.detail.tagline ?? prev.tagline,
          brandLogoUrl: custom.detail.brandLogoUrl ?? prev.brandLogoUrl,
        }));
      }
    };

    window.addEventListener('kashaneh:site-settings-updated', handleUpdate);
    return () => {
      active = false;
      window.removeEventListener('kashaneh:site-settings-updated', handleUpdate);
    };
  }, []);

  return brand;
}

interface BrandEmblemProps {
  logoUrl?: string;
  brandName?: string;
  variant?: 'light' | 'dark';
  sizeClassName?: string;
}

export function BrandEmblem({
  logoUrl,
  brandName = 'املاک کاشانه',
  variant = 'light',
  sizeClassName = 'h-8 w-8',
}: BrandEmblemProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [logoUrl]);

  if (logoUrl && !imgFailed) {
    return (
      <img
        src={logoUrl}
        alt={brandName}
        onError={() => setImgFailed(true)}
        className={`${sizeClassName} shrink-0 rounded-lg object-contain`}
      />
    );
  }

  return (
    <svg viewBox="0 0 32 32" className={`${sizeClassName} shrink-0`} aria-hidden="true">
      <rect
        width="32"
        height="32"
        rx="8"
        className={variant === 'dark' ? 'fill-[#13294B]' : 'fill-[#0B1F3A] dark:fill-[#13294B]'}
      />
      <path d="M8 17L16 9.5L24 17V24H19V18.5H13V24H8V17Z" className="fill-[#C59B27]" />
    </svg>
  );
}
