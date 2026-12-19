import type { StoredSeoSettings } from './server-admin-v7.ts';

export interface SeoCatalogEntry {
  id?: string;
  code: string;
  slug?: string;
  title: string;
  seoTitle?: string;
  seoDescription?: string;
  description?: string;
  category?: string;
  dealType?: string;
  city?: string;
  district?: string;
  province?: string;
  price?: number;
  deposit?: number;
  monthlyRent?: number;
  status: string;
  isDeleted?: boolean;
  noIndex?: boolean;
  ogTitle?: string;
  ogDescription?: string;
  ogImageUrl?: string;
  updatedAt?: string;
}

export interface SeoSiteIdentity {
  brandName?: string;
  tagline?: string;
  officePhone?: string;
  officeAddress?: string;
  publicSiteUrl?: string;
  brandLogoUrl?: string;
}

export interface SeoStaticPageDef {
  url: string;
  title: string;
  description: string;
  priority: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
}

export const SEO_STATIC_PAGES: SeoStaticPageDef[] = [
  {
    url: '/',
    title: 'املاک کاشانه | خرید، فروش، رهن و اجاره ملک در تبریز',
    description:
      'املاک کاشانه مرجع تخصصی خرید، فروش، رهن و اجاره آپارتمان، خانه حیاط دار، مغازه، باغ ویلا، زمین و سوله در تبریز و آذربایجان شرقی.',
    priority: '1.0',
    changefreq: 'daily',
  },
  {
    url: '/properties',
    title: 'فهرست املاک تبریز و آذربایجان شرقی | املاک کاشانه',
    description:
      'جستجو و فیلتر دقیق املاک تایید شده در تبریز و آذربایجان شرقی بر اساس نوع ملک، معامله، محله، متراژ و قیمت.',
    priority: '0.9',
    changefreq: 'daily',
  },
  {
    url: '/properties/special',
    title: 'فایل های ویژه و اکازیون املاک تبریز | املاک کاشانه',
    description:
      'مجموعه فایل های ویژه، اکازیون و کارشناسی شده خرید، فروش، رهن و اجاره در مناطق برتر تبریز و آذربایجان شرقی.',
    priority: '0.85',
    changefreq: 'daily',
  },
  {
    url: '/properties/category/apartment',
    title: 'خرید، فروش، رهن و اجاره آپارتمان در تبریز | املاک کاشانه',
    description:
      'آگهی های تایید شده آپارتمان نوساز، سه خوابه، دو خوابه و پیش خرید در ولیعصر، ائل گلی، رشدیه و محله های تبریز.',
    priority: '0.85',
    changefreq: 'daily',
  },
  {
    url: '/properties/category/courtyard',
    title: 'خرید و فروش خانه حیاط دار در تبریز | املاک کاشانه',
    description:
      'فهرست کامل خانه های حیاط دار و ویلایی شهری قابل سکونت و بازسازی در تبریز و شهرهای آذربایجان شرقی.',
    priority: '0.85',
    changefreq: 'daily',
  },
  {
    url: '/properties/category/shop',
    title: 'خرید، فروش و اجاره مغازه و تجاری در تبریز | املاک کاشانه',
    description:
      'آگهی های مغازه، واحد تجاری و دفتر کار با موقعیت مناسب و سند معتبر در تبریز و آذربایجان شرقی.',
    priority: '0.8',
    changefreq: 'daily',
  },
  {
    url: '/properties/category/villa_garden',
    title: 'خرید و فروش باغ و ویلا در تبریز و اطراف | املاک کاشانه',
    description:
      'باغ ویلاهای چهارفصل و تفریحی با انشعابات و مدارک مشخص در تبریز، باسمنج، سردرود و آذربایجان شرقی.',
    priority: '0.8',
    changefreq: 'daily',
  },
  {
    url: '/properties/category/land',
    title: 'خرید و فروش زمین و کلنگی در تبریز | املاک کاشانه',
    description:
      'فایل های زمین مسکونی، تجاری، باغی و ملک کلنگی مناسب ساخت و مشارکت در تبریز و آذربایجان شرقی.',
    priority: '0.8',
    changefreq: 'daily',
  },
  {
    url: '/properties/category/industrial',
    title: 'خرید، فروش و اجاره سوله و کارخانه در تبریز | املاک کاشانه',
    description:
      'سوله، کارگاه و کارخانه صنعتی با امکانات برق و جرثقیل سقفی در شهرک های صنعتی تبریز و آذربایجان شرقی.',
    priority: '0.75',
    changefreq: 'daily',
  },
  {
    url: '/tools',
    title: 'ابزارهای محاسباتی املاک | املاک کاشانه',
    description:
      'ابزارهای رایگان محاسبه تبدیل رهن و اجاره و کمیسیون رسمی مشاوران املاک بر اساس نرخ مصوب.',
    priority: '0.7',
    changefreq: 'weekly',
  },
  {
    url: '/tools/calculator',
    title: 'ماشین حساب تبدیل رهن و اجاره | املاک کاشانه',
    description:
      'محاسبه سریع و دقیق تبدیل رهن کامل به رهن و اجاره ماهانه و برعکس با فرمول استاندارد بازار مسکن.',
    priority: '0.7',
    changefreq: 'weekly',
  },
  {
    url: '/tools/commission',
    title: 'محاسبه آنلاین کمیسیون املاک | املاک کاشانه',
    description:
      'محاسبه دقیق حق الزحمه معاملات خرید، فروش، رهن و اجاره و مالیات بر ارزش افزوده در املاک کاشانه.',
    priority: '0.7',
    changefreq: 'weekly',
  },
  {
    url: '/submit-ad',
    title: 'سپردن ملک و ثبت آگهی جدید | املاک کاشانه',
    description:
      'درخواست ثبت و کارشناسی ملک خود برای فروش، رهن، اجاره یا مشارکت در ساخت در تبریز و آذربایجان شرقی.',
    priority: '0.75',
    changefreq: 'weekly',
  },
  {
    url: '/about',
    title: 'درباره املاک کاشانه | مشاور تخصصی املاک تبریز',
    description:
      'آشنایی با تیم، سوابق، رویکرد کارشناسی شفاف و خدمات تخصصی معاملات ملکی در املاک کاشانه تبریز.',
    priority: '0.65',
    changefreq: 'monthly',
  },
  {
    url: '/contact',
    title: 'تماس با املاک کاشانه تبریز | نشانی و تلفن',
    description:
      'راه های ارتباطی، نشانی دفتر مرکزی، ساعات کاری و ثبت درخواست مشاوره خرید، فروش و اجاره ملک در تبریز.',
    priority: '0.65',
    changefreq: 'monthly',
  },
  {
    url: '/faq',
    title: 'سوالات متداول معاملات ملکی | املاک کاشانه',
    description:
      'پاسخ پرسش های پرتکرار درباره خرید و فروش ملک، رهن و اجاره، ثبت آگهی، کارشناسی و کمیسیون املاک.',
    priority: '0.65',
    changefreq: 'monthly',
  },
  {
    url: '/terms',
    title: 'قوانین و مقررات استفاده | املاک کاشانه',
    description:
      'شرایط و ضوابط استفاده از سامانه معاملات و آگهی های املاک کاشانه در تبریز و آذربایجان شرقی.',
    priority: '0.4',
    changefreq: 'monthly',
  },
  {
    url: '/privacy',
    title: 'سیاست حفظ حریم خصوصی | املاک کاشانه',
    description:
      'اصول نگهداری امن اطلاعات مالکان، متقاضیان و کاربران در سامانه املاک کاشانه.',
    priority: '0.4',
    changefreq: 'monthly',
  },
];

const VALID_CATEGORIES = new Set([
  'apartment',
  'courtyard',
  'shop',
  'villa_garden',
  'land',
  'industrial',
]);

const VALID_DEALS = new Set(['sale', 'presale', 'mortgage', 'rent', 'partnership']);

const NOINDEX_EXACT_ROUTES = new Set([
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/favorites',
  '/compare',
  '/my-requests',
  '/search',
  '/chatbot',
]);

export const DEFAULT_ROBOTS_DISALLOW_PATHS = [
  '/admin/',
  '/admin/login',
  '/login',
  '/register',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/favorites',
  '/compare',
  '/my-requests',
  '/shared/',
  '/api/',
];

export const DEFAULT_ROBOTS_TXT = [
  'User-agent: *',
  'Allow: /',
  ...DEFAULT_ROBOTS_DISALLOW_PATHS.map((p) => `Disallow: ${p}`),
  'Sitemap: /sitemap.xml',
].join('\n');

export function sanitizeGoogleVerificationToken(raw: unknown): {
  ok: boolean;
  value: string;
  detail?: string;
} {
  if (typeof raw !== 'string') return { ok: true, value: '' };
  let trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: '' };

  // Support users pasting the full <meta name="google-site-verification" content="..."> tag.
  const metaMatch = trimmed.match(/content\s*=\s*["']([^"']+)["']/i);
  if (metaMatch && metaMatch[1]) {
    trimmed = metaMatch[1].trim();
  }

  if (!/^[A-Za-z0-9_-]{8,128}$/.test(trimmed)) {
    return {
      ok: false,
      value: '',
      detail:
        'کد تایید Google Search Console نامعتبر است. فقط مقدار content (حروف انگلیسی، اعداد، خط تیره یا زیرخط) را وارد کنید.',
    };
  }
  return { ok: true, value: trimmed };
}

export function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function escapeJsonLdForHtml(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

export function buildDynamicRobotsTxt(
  rawRobots: string,
  baseUrl: string,
  autoGenerateSitemap = true,
): string {
  const source = (rawRobots || DEFAULT_ROBOTS_TXT).trim();
  const lines = source
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => !line.trim().toLowerCase().startsWith('sitemap:'));

  const normalizedLines = lines.length > 0 ? lines : [
    'User-agent: *',
    'Allow: /',
    ...DEFAULT_ROBOTS_DISALLOW_PATHS.map((p) => `Disallow: ${p}`),
  ];

  // Ensure critical private/auth/API routes stay disallowed unless explicitly overridden.
  const lowerSet = new Set(normalizedLines.map((l) => l.trim().toLowerCase()));
  for (const pathItem of DEFAULT_ROBOTS_DISALLOW_PATHS) {
    if (!lowerSet.has(`disallow: ${pathItem}`.toLowerCase())) {
      normalizedLines.push(`Disallow: ${pathItem}`);
    }
  }

  if (autoGenerateSitemap) {
    const sitemapTarget = baseUrl ? `${baseUrl.replace(/\/+$/, '')}/sitemap.xml` : '/sitemap.xml';
    normalizedLines.push(`Sitemap: ${sitemapTarget}`);
  }
  return `${normalizedLines.join('\n')}\n`;
}

function isPlaceholderText(val: string | undefined): boolean {
  if (!val) return true;
  const low = val.toLowerCase();
  return low.includes('placeholder') || low.includes('نمونه') || low.includes('پس از تایید');
}

function buildHomepageSchemaGraph(
  baseUrl: string,
  site: SeoSiteIdentity,
  seo: StoredSeoSettings,
): Record<string, unknown> {
  const siteUrl = baseUrl || '';
  const brandName = (site.brandName || seo.ogSiteName || 'املاک کاشانه').trim();
  const agentNode: Record<string, unknown> = {
    '@type': 'RealEstateAgent',
    name: brandName,
    description: seo.defaultDescription,
    areaServed: [
      { '@type': 'City', name: 'تبریز' },
      { '@type': 'AdministrativeArea', name: 'آذربایجان شرقی' },
    ],
  };
  if (siteUrl) {
    agentNode.url = `${siteUrl}/`;
  }
  if (site.officePhone && !isPlaceholderText(site.officePhone)) {
    agentNode.telephone = site.officePhone.trim();
  }
  if (site.officeAddress && !isPlaceholderText(site.officeAddress)) {
    agentNode.address = {
      '@type': 'PostalAddress',
      streetAddress: site.officeAddress.trim(),
      addressLocality: 'تبریز',
      addressRegion: 'آذربایجان شرقی',
      addressCountry: 'IR',
    };
  }
  if (site.brandLogoUrl && site.brandLogoUrl.trim()) {
    agentNode.logo = site.brandLogoUrl.trim();
  }

  const graph: Array<Record<string, unknown>> = [agentNode];
  if (siteUrl) {
    graph.push({
      '@type': 'WebSite',
      name: brandName,
      url: `${siteUrl}/`,
      inLanguage: 'fa-IR',
      potentialAction: {
        '@type': 'SearchAction',
        target: `${siteUrl}/properties?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    });
  }
  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

export interface RouteSeoResolution {
  redirectTo?: string;
  statusCode: 200 | 404;
  title: string;
  description: string;
  canonicalPath: string;
  noIndex: boolean;
  ogType: 'website' | 'article';
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  schemaData?: Record<string, unknown>;
}

export function resolveRouteSeo(
  rawPathname: string,
  catalog: SeoCatalogEntry[],
  seo: StoredSeoSettings,
  site: SeoSiteIdentity,
  baseUrl: string,
): RouteSeoResolution {
  let pathname = rawPathname.split('?')[0] || '/';
  if (pathname.length > 1) {
    pathname = pathname.replace(/\/+$/, '');
  }
  let decodedPath = pathname;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    decodedPath = pathname;
  }

  // 301 Redirects for duplicate/alias URLs
  if (decodedPath === '/signup') {
    return {
      redirectTo: '/register',
      statusCode: 200,
      title: 'ثبت نام | املاک کاشانه',
      description: seo.defaultDescription,
      canonicalPath: '/register',
      noIndex: true,
      ogType: 'website',
    };
  }
  if (decodedPath === '/categories') {
    return {
      redirectTo: '/properties',
      statusCode: 200,
      title: 'فهرست املاک | املاک کاشانه',
      description: seo.defaultDescription,
      canonicalPath: '/properties',
      noIndex: false,
      ogType: 'website',
    };
  }
  if (decodedPath.startsWith('/categories/')) {
    const slug = decodedPath.slice('/categories/'.length).trim();
    if (VALID_CATEGORIES.has(slug)) {
      return {
        redirectTo: `/properties/category/${slug}`,
        statusCode: 200,
        title: seo.defaultTitle,
        description: seo.defaultDescription,
        canonicalPath: `/properties/category/${slug}`,
        noIndex: false,
        ogType: 'website',
      };
    }
    if (VALID_DEALS.has(slug)) {
      return {
        redirectTo: `/properties?deal=${slug}`,
        statusCode: 200,
        title: seo.defaultTitle,
        description: seo.defaultDescription,
        canonicalPath: '/properties',
        noIndex: false,
        ogType: 'website',
      };
    }
  }

  // Static indexable routes
  const staticMatch = SEO_STATIC_PAGES.find((p) => p.url === decodedPath);
  if (staticMatch) {
    const isHome = staticMatch.url === '/';
    return {
      statusCode: 200,
      title: isHome && seo.defaultTitle ? seo.defaultTitle : staticMatch.title,
      description: isHome && seo.defaultDescription ? seo.defaultDescription : staticMatch.description,
      canonicalPath: staticMatch.url,
      noIndex: false,
      ogType: 'website',
      ogTitle: isHome ? seo.defaultOgTitle || seo.defaultTitle : staticMatch.title,
      ogDescription: isHome ? seo.defaultOgDescription || seo.defaultDescription : staticMatch.description,
      ogImage: seo.ogDefaultImage || undefined,
      schemaData:
        isHome && seo.enableSchemaMarkup ? buildHomepageSchemaGraph(baseUrl, site, seo) : undefined,
    };
  }

  // Property detail routes
  if (decodedPath.startsWith('/properties/')) {
    const key = decodedPath.slice('/properties/'.length).trim();
    if (key && !key.includes('/')) {
      const lowered = key.toLowerCase();
      const prop = catalog.find(
        (p) =>
          !p.isDeleted &&
          p.status === 'active' &&
          ((p.slug && p.slug.toLowerCase() === lowered) ||
            p.code.toLowerCase() === lowered ||
            (p.id && p.id.toLowerCase() === lowered)),
      );
      if (prop) {
        const canonicalRel = `/properties/${encodeURIComponent(prop.slug || prop.code)}`;
        const title = (prop.seoTitle || prop.title || seo.defaultTitle).trim();
        const desc = (
          prop.seoDescription ||
          prop.description?.slice(0, 160) ||
          seo.defaultDescription
        ).trim();
        const schemaData = seo.enableSchemaMarkup
          ? {
              '@context': 'https://schema.org',
              '@type': 'RealEstateListing',
              name: title,
              description: desc,
              url: baseUrl ? `${baseUrl}${canonicalRel}` : canonicalRel,
              ...(prop.ogImageUrl ? { image: prop.ogImageUrl } : {}),
              address: {
                '@type': 'PostalAddress',
                addressLocality: prop.district || prop.city || 'تبریز',
                addressRegion: prop.province || 'آذربایجان شرقی',
                addressCountry: 'IR',
              },
              ...(prop.price && prop.price > 0
                ? { offers: { '@type': 'Offer', price: prop.price, priceCurrency: 'IRR' } }
                : {}),
            }
          : undefined;
        return {
          statusCode: 200,
          title: title.includes('کاشانه') ? title : `${title} | املاک کاشانه`,
          description: desc,
          canonicalPath: canonicalRel,
          noIndex: Boolean(prop.noIndex),
          ogType: 'article',
          ogTitle: (prop.ogTitle || title).trim(),
          ogDescription: (prop.ogDescription || desc).trim(),
          ogImage: prop.ogImageUrl || seo.ogDefaultImage || undefined,
          schemaData,
        };
      }
    }
  }

  // Known non-indexable app routes (auth, personal pages, admin, shared token)
  if (
    NOINDEX_EXACT_ROUTES.has(decodedPath) ||
    decodedPath === '/admin' ||
    decodedPath.startsWith('/admin/') ||
    decodedPath.startsWith('/shared/confidential-map/')
  ) {
    return {
      statusCode: 200,
      title: seo.defaultTitle,
      description: seo.defaultDescription,
      canonicalPath: decodedPath,
      noIndex: true,
      ogType: 'website',
    };
  }

  // True HTTP 404 for unknown URLs
  return {
    statusCode: 404,
    title: 'صفحه مورد نظر یافت نشد | املاک کاشانه',
    description: 'متاسفانه نشانی درخواست شده در سامانه املاک کاشانه یافت نشد.',
    canonicalPath: decodedPath,
    noIndex: true,
    ogType: 'website',
  };
}

function replaceOrInsertTag(html: string, pattern: RegExp, replacement: string): string {
  if (pattern.test(html)) {
    return html.replace(pattern, replacement);
  }
  return html.replace('</head>', `    ${replacement}\n  </head>`);
}

export function injectSeoIntoHtml(
  html: string,
  resolution: RouteSeoResolution,
  seo: StoredSeoSettings,
  baseUrl: string,
): string {
  const safeTitle = escapeHtmlAttr(resolution.title);
  const safeDesc = escapeHtmlAttr(resolution.description);
  const safeOgTitle = escapeHtmlAttr(resolution.ogTitle || resolution.title);
  const safeOgDesc = escapeHtmlAttr(resolution.ogDescription || resolution.description);
  const robotsValue = resolution.noIndex ? 'noindex, nofollow' : 'index, follow';
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const canonicalHref = cleanBase
    ? `${cleanBase}${resolution.canonicalPath.startsWith('/') ? '' : '/'}${resolution.canonicalPath}`
    : resolution.canonicalPath;

  let out = html;
  out = replaceOrInsertTag(out, /<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  out = replaceOrInsertTag(
    out,
    /<meta\s+name=["']description["'][^>]*>/i,
    `<meta name="description" content="${safeDesc}" />`,
  );
  out = replaceOrInsertTag(
    out,
    /<meta\s+name=["']robots["'][^>]*>/i,
    `<meta name="robots" content="${robotsValue}" />`,
  );
  out = replaceOrInsertTag(
    out,
    /<meta\s+property=["']og:title["'][^>]*>/i,
    `<meta property="og:title" content="${safeOgTitle}" />`,
  );
  out = replaceOrInsertTag(
    out,
    /<meta\s+property=["']og:description["'][^>]*>/i,
    `<meta property="og:description" content="${safeOgDesc}" />`,
  );
  out = replaceOrInsertTag(
    out,
    /<meta\s+property=["']og:type["'][^>]*>/i,
    `<meta property="og:type" content="${resolution.ogType}" />`,
  );
  out = replaceOrInsertTag(
    out,
    /<meta\s+property=["']og:url["'][^>]*>/i,
    `<meta property="og:url" content="${escapeHtmlAttr(canonicalHref)}" />`,
  );
  out = replaceOrInsertTag(
    out,
    /<meta\s+name=["']twitter:title["'][^>]*>/i,
    `<meta name="twitter:title" content="${safeOgTitle}" />`,
  );
  out = replaceOrInsertTag(
    out,
    /<meta\s+name=["']twitter:description["'][^>]*>/i,
    `<meta name="twitter:description" content="${safeOgDesc}" />`,
  );

  if (resolution.ogImage && resolution.ogImage.trim()) {
    const imgUrl = resolution.ogImage.trim().startsWith('http')
      ? resolution.ogImage.trim()
      : cleanBase
        ? `${cleanBase}${resolution.ogImage.trim().startsWith('/') ? '' : '/'}${resolution.ogImage.trim()}`
        : resolution.ogImage.trim();
    out = replaceOrInsertTag(
      out,
      /<meta\s+property=["']og:image["'][^>]*>/i,
      `<meta property="og:image" content="${escapeHtmlAttr(imgUrl)}" />`,
    );
  }

  if (seo.enableCanonicalUrls && resolution.statusCode === 200 && !resolution.noIndex) {
    out = replaceOrInsertTag(
      out,
      /<link\s+rel=["']canonical["'][^>]*>/i,
      `<link rel="canonical" href="${escapeHtmlAttr(canonicalHref)}" />`,
    );
  }

  const verificationCheck = sanitizeGoogleVerificationToken(seo.googleSiteVerification || '');
  if (verificationCheck.ok && verificationCheck.value) {
    out = replaceOrInsertTag(
      out,
      /<meta\s+name=["']google-site-verification["'][^>]*>/i,
      `<meta name="google-site-verification" content="${escapeHtmlAttr(verificationCheck.value)}" />`,
    );
  }

  if (resolution.schemaData) {
    const jsonLdTag = `<script id="kashaneh-ssr-jsonld" type="application/ld+json">${escapeJsonLdForHtml(resolution.schemaData)}</script>`;
    out = replaceOrInsertTag(
      out,
      /<script[^>]+id=["']kashaneh-ssr-jsonld["'][^>]*>[\s\S]*?<\/script>/i,
      jsonLdTag,
    );
  }

  return out;
}
