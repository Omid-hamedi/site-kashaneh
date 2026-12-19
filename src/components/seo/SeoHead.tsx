import { useEffect } from 'react';
import { useSiteExperience } from '../../contexts/SiteExperienceContext';
import { buildCanonicalUrl } from '../../lib/utils';

interface SeoHeadProps {
  title: string;
  description: string;
  keywords?: string[];
  canonicalPath?: string;
  canonicalUrl?: string;
  noIndex?: boolean;
  ogType?: 'website' | 'article';
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogSiteName?: string;
  schemaData?: Record<string, unknown> | Array<Record<string, unknown>>;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function removeMeta(attr: 'name' | 'property', key: string) {
  const el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (el) el.remove();
}

export function SeoHead({
  title,
  description,
  keywords,
  canonicalPath,
  canonicalUrl,
  noIndex = false,
  ogType = 'website',
  ogTitle,
  ogDescription,
  ogImage = '/src/assets/images/hero_luxury_architecture_1796062458171.jpg',
  ogSiteName = 'کاشانه',
  schemaData,
}: SeoHeadProps) {
  const { publicSiteUrl, googleSiteVerification } = useSiteExperience();
  const keywordsJoined = keywords?.filter(Boolean).join('، ') ?? '';

  useEffect(() => {
    const fullTitle = title.includes('کاشانه') ? title : `${title} | کاشانه`;
    const resolvedOgTitle = (ogTitle || fullTitle).trim();
    const resolvedOgDesc = (ogDescription || description).trim();
    document.title = fullTitle;

    upsertMeta('name', 'description', description);
    if (keywordsJoined) {
      upsertMeta('name', 'keywords', keywordsJoined);
    } else {
      removeMeta('name', 'keywords');
    }
    upsertMeta('name', 'robots', noIndex ? 'noindex, nofollow' : 'index, follow');
    if (googleSiteVerification && googleSiteVerification.trim()) {
      upsertMeta('name', 'google-site-verification', googleSiteVerification.trim());
    }

    upsertMeta('property', 'og:title', resolvedOgTitle);
    upsertMeta('property', 'og:description', resolvedOgDesc);
    upsertMeta('property', 'og:type', ogType);
    upsertMeta('property', 'og:site_name', ogSiteName);
    upsertMeta('property', 'og:image', ogImage);
    upsertMeta('name', 'twitter:title', resolvedOgTitle);
    upsertMeta('name', 'twitter:description', resolvedOgDesc);

    const canonicalHref =
      canonicalUrl && canonicalUrl.trim()
        ? canonicalUrl.trim()
        : buildCanonicalUrl(
            canonicalPath ?? (typeof window !== 'undefined' ? window.location.pathname : '/'),
            publicSiteUrl || undefined,
          );
    upsertMeta('property', 'og:url', canonicalHref);

    let canonicalEl = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.setAttribute('href', canonicalHref);

    const scriptId = 'kashaneh-dynamic-jsonld';
    const existingScript = document.getElementById(scriptId);
    if (schemaData) {
      const script = existingScript ?? document.createElement('script');
      script.id = scriptId;
      script.setAttribute('type', 'application/ld+json');
      script.textContent = JSON.stringify(schemaData);
      if (!existingScript) {
        document.head.appendChild(script);
      }
    } else if (existingScript) {
      existingScript.remove();
    }
  }, [
    title,
    description,
    keywordsJoined,
    canonicalPath,
    canonicalUrl,
    noIndex,
    ogType,
    ogTitle,
    ogDescription,
    ogImage,
    ogSiteName,
    schemaData,
    publicSiteUrl,
    googleSiteVerification,
  ]);

  return null;
}
