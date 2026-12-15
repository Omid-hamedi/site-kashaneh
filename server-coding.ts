import crypto from 'node:crypto';

export interface StoredPrefixConfig {
  id: string;
  prefix: string;
  category: string;
  title: string;
  digitsCount: number;
  nextSequence: number;
  separator: string;
  pattern: string;
  suffix: string;
  includeYear: boolean;
  description: string;
  templateId?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  isDeleted?: boolean;
  deletedAt?: string | null;
  deletedBy?: string;
  deleteReason?: string;
  previousStateSnapshot?: Record<string, unknown> | null;
}

export interface StoredCodingTemplate {
  id: string;
  key: string;
  name: string;
  description: string;
  prefixSuggestion: string;
  categorySlug: string;
  titleSuggestion: string;
  separator: string;
  pattern: string;
  digitsCount: number;
  startSequence: number;
  suffix: string;
  includeYear: boolean;
  isSystemDefault: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StoredCodeHistoryEntry {
  id: string;
  code: string;
  prefix: string;
  sequenceNumber?: number;
  propertyId?: string;
  propertyTitle: string;
  createdAt: string;
  createdBy: string;
}

export interface CodingCatalogLookupItem {
  id?: string;
  code: string;
  prefix?: string;
  category: string;
  title: string;
  status: string;
}

export function getCurrentJalaliYear(): number {
  const now = new Date();
  const gy = now.getFullYear();
  const gm = now.getMonth() + 1;
  const gd = now.getDate();
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 +
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) +
    gd +
    gdm[gm - 1];
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
  }
  return jy;
}

export function sanitizeCodingSeparator(sep?: string | null): string {
  const raw = (sep ?? '-').trim();
  if (raw === '' || raw === '-' || raw === '_' || raw === '/' || raw === '.') {
    return raw;
  }
  const first = raw[0];
  return first === '-' || first === '_' || first === '/' || first === '.' ? first : '-';
}

export function sanitizeCodingPattern(
  pattern?: string | null,
  options?: { includeYear?: boolean; suffix?: string },
): string {
  let raw = (pattern ?? '').trim().toUpperCase();
  if (!raw) {
    raw = options?.includeYear ? '{PREFIX}{SEP}{YEAR}{SEP}{SEQ}' : '{PREFIX}{SEP}{SEQ}';
    if (options?.suffix) raw += '{SEP}{SUFFIX}';
  }
  if (!raw.includes('{SEQ}')) {
    raw = `${raw}{SEP}{SEQ}`;
  }
  return raw.slice(0, 80);
}

export function formatExpressPropertyCode(params: {
  prefix: string;
  sequenceNumber: number;
  digitsCount: number;
  separator?: string;
  pattern?: string;
  suffix?: string;
  includeYear?: boolean;
  categorySlug?: string;
}): string {
  const cleanPrefix = (params.prefix || 'PRO').trim().toUpperCase().slice(0, 12);
  const cleanSep = sanitizeCodingSeparator(params.separator);
  const cleanSuffix = (params.suffix || '').trim().toUpperCase().slice(0, 12);
  const includeYear = Boolean(params.includeYear) || (params.pattern || '').toUpperCase().includes('{YEAR}');
  const cleanPattern = sanitizeCodingPattern(params.pattern, {
    includeYear,
    suffix: cleanSuffix,
  });
  const digits = Math.max(3, Math.min(8, Math.floor(Number(params.digitsCount) || 4)));
  const seqNum = Math.max(1, Math.floor(Number(params.sequenceNumber) || 1001));
  const seqText = String(seqNum).padStart(digits, '0');
  const yearText = includeYear ? String(getCurrentJalaliYear()) : '';
  const catToken = (params.categorySlug || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

  let rendered = cleanPattern
    .replaceAll('{PREFIX}', cleanPrefix)
    .replaceAll('{SEQ}', seqText)
    .replaceAll('{YEAR}', yearText)
    .replaceAll('{SUFFIX}', cleanSuffix)
    .replaceAll('{CAT}', catToken)
    .replaceAll('{SEP}', cleanSep);

  if (cleanSep) {
    const escaped = cleanSep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    rendered = rendered.replace(new RegExp(`${escaped}{2,}`, 'g'), cleanSep);
    rendered = rendered.replace(new RegExp(`^${escaped}+|${escaped}+$`, 'g'), '');
  } else {
    rendered = rendered.replace(/[-_/.]{2,}/g, '');
  }
  return (rendered || `${cleanPrefix}-${seqText}`).slice(0, 32);
}

export function normalizeTemplateName(value: string): string {
  return (value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function ensureDefaultPrefixConfigs(
  existing: StoredPrefixConfig[] | undefined,
  now: string,
): StoredPrefixConfig[] {
  if (Array.isArray(existing) && existing.length > 0) {
    return existing.map((cfg) => ({
      ...cfg,
      separator: sanitizeCodingSeparator(cfg.separator ?? '-'),
      pattern: sanitizeCodingPattern(cfg.pattern, {
        includeYear: Boolean(cfg.includeYear),
        suffix: cfg.suffix || '',
      }),
      suffix: (cfg.suffix || '').toUpperCase(),
      includeYear: Boolean(cfg.includeYear),
      description: cfg.description || '',
      isActive: cfg.isActive !== false,
      createdAt: cfg.createdAt || now,
      updatedAt: cfg.updatedAt || now,
    }));
  }

  const seeds: Array<Omit<StoredPrefixConfig, 'createdAt' | 'updatedAt'>> = [
    {
      id: 'cat-1',
      prefix: 'APT',
      category: 'apartment',
      title: 'آپارتمان',
      digitsCount: 4,
      nextSequence: 1044,
      separator: '-',
      pattern: '{PREFIX}{SEP}{SEQ}',
      suffix: '',
      includeYear: false,
      description: 'الگوی استاندارد واحدهای آپارتمانی',
      templateId: 'tmpl-sys-standard',
      isActive: true,
    },
    {
      id: 'cat-2',
      prefix: 'HAY',
      category: 'courtyard',
      title: 'حیاط',
      digitsCount: 4,
      nextSequence: 3012,
      separator: '-',
      pattern: '{PREFIX}{SEP}{SEQ}',
      suffix: '',
      includeYear: false,
      description: 'الگوی استاندارد خانه های حیاط دار و ویلایی',
      templateId: 'tmpl-sys-standard',
      isActive: true,
    },
    {
      id: 'cat-3',
      prefix: 'MAG',
      category: 'shop',
      title: 'مغازه',
      digitsCount: 4,
      nextSequence: 5019,
      separator: '-',
      pattern: '{PREFIX}{SEP}{SEQ}',
      suffix: '',
      includeYear: false,
      description: 'الگوی استاندارد واحدهای تجاری و مغازه',
      templateId: 'tmpl-sys-standard',
      isActive: true,
    },
    {
      id: 'cat-4',
      prefix: 'BAG',
      category: 'villa_garden',
      title: 'باغ و ویلا',
      digitsCount: 4,
      nextSequence: 2020,
      separator: '-',
      pattern: '{PREFIX}{SEP}{SEQ}',
      suffix: '',
      includeYear: false,
      description: 'الگوی استاندارد باغ، ویلا و اقامتگاه',
      templateId: 'tmpl-sys-standard',
      isActive: true,
    },
    {
      id: 'cat-5',
      prefix: 'ZAM',
      category: 'land',
      title: 'زمین و کلنگی',
      digitsCount: 4,
      nextSequence: 4008,
      separator: '-',
      pattern: '{PREFIX}{SEP}{SEQ}',
      suffix: '',
      includeYear: false,
      description: 'الگوی استاندارد زمین و املاک کلنگی',
      templateId: 'tmpl-sys-standard',
      isActive: true,
    },
    {
      id: 'cat-6',
      prefix: 'SOL',
      category: 'industrial',
      title: 'سوله و کارخانه',
      digitsCount: 4,
      nextSequence: 6005,
      separator: '-',
      pattern: '{PREFIX}{SEP}{SEQ}',
      suffix: '',
      includeYear: false,
      description: 'الگوی استاندارد سوله، کارگاه و کارخانه',
      templateId: 'tmpl-sys-standard',
      isActive: true,
    },
  ];
  return seeds.map((s) => ({ ...s, createdAt: now, updatedAt: now }));
}

export function ensureDefaultCodingTemplates(
  existing: StoredCodingTemplate[] | undefined,
  now: string,
): StoredCodingTemplate[] {
  if (Array.isArray(existing) && existing.length > 0) {
    return existing.map((t) => ({
      ...t,
      separator: sanitizeCodingSeparator(t.separator ?? '-'),
      pattern: sanitizeCodingPattern(t.pattern, {
        includeYear: Boolean(t.includeYear),
        suffix: t.suffix || '',
      }),
      suffix: (t.suffix || '').toUpperCase(),
      includeYear: Boolean(t.includeYear),
      isActive: t.isActive !== false,
    }));
  }

  return [
    {
      id: 'tmpl-sys-standard',
      key: 'standard_dash',
      name: 'کدگذاری استاندارد خط تیره',
      description: 'الگوی کلاسیک کاشانه با پیشوند انگلیسی، خط تیره و شمارنده ۴ رقمی.',
      prefixSuggestion: 'OFC',
      categorySlug: 'office',
      titleSuggestion: 'دفتر اداری',
      separator: '-',
      pattern: '{PREFIX}{SEP}{SEQ}',
      digitsCount: 4,
      startSequence: 1001,
      suffix: '',
      includeYear: false,
      isSystemDefault: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tmpl-sys-year',
      key: 'jalali_year_coded',
      name: 'کدگذاری سال محور شمسی',
      description: 'درج خودکار سال شمسی بین پیشوند و شماره پرونده برای تفکیک سالانه فایل ها.',
      prefixSuggestion: 'APT',
      categorySlug: 'apartment_vip',
      titleSuggestion: 'آپارتمان ویژه',
      separator: '-',
      pattern: '{PREFIX}{SEP}{YEAR}{SEP}{SEQ}',
      digitsCount: 4,
      startSequence: 1001,
      suffix: '',
      includeYear: true,
      isSystemDefault: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tmpl-sys-3digit',
      key: 'compact_three_digit',
      name: 'کدگذاری کوتاه ۳ رقمی',
      description: 'مناسب برای دسته های اختصاصی با تعداد فایل متوسط و خوانایی سریع تلفنی.',
      prefixSuggestion: 'TRD',
      categorySlug: 'commercial_unit',
      titleSuggestion: 'واحد تجاری',
      separator: '-',
      pattern: '{PREFIX}{SEP}{SEQ}',
      digitsCount: 3,
      startSequence: 101,
      suffix: '',
      includeYear: false,
      isSystemDefault: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tmpl-sys-nosep',
      key: 'compact_no_sep',
      name: 'کدگذاری فشرده بدون خط تیره',
      description: 'اتصال مستقیم پیشوند به شماره برای پیامک، ربات ها و کدهای کوتاه.',
      prefixSuggestion: 'VIP',
      categorySlug: 'vip_estate',
      titleSuggestion: 'ملک کلیدی و ویژه',
      separator: '',
      pattern: '{PREFIX}{SEQ}',
      digitsCount: 3,
      startSequence: 101,
      suffix: '',
      includeYear: false,
      isSystemDefault: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tmpl-sys-project',
      key: 'project_presale_suffix',
      name: 'کدگذاری پروژه با سال و پسوند',
      description: 'مناسب پروژه های ساختمانی و پیش فروش با سال شمسی و برچسب فاز در انتهای کد.',
      prefixSuggestion: 'PRJ',
      categorySlug: 'presale_project',
      titleSuggestion: 'پروژه پیش فروش',
      separator: '-',
      pattern: '{PREFIX}{SEP}{YEAR}{SEP}{SEQ}{SEP}{SUFFIX}',
      digitsCount: 3,
      startSequence: 101,
      suffix: 'A',
      includeYear: true,
      isSystemDefault: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function ensureDefaultCodeHistory(
  existing: StoredCodeHistoryEntry[] | undefined,
): StoredCodeHistoryEntry[] {
  if (Array.isArray(existing)) return existing;
  return [
    {
      id: 'ch-1',
      code: 'APT-1042',
      prefix: 'APT',
      sequenceNumber: 1042,
      propertyTitle: 'آپارتمان ۱۸۵ متری نوساز سه خوابه (نمونه)',
      createdAt: '2025-11-28T09:30:00Z',
      createdBy: 'مدیر نمونه',
    },
    {
      id: 'ch-2',
      code: 'HAY-3011',
      prefix: 'HAY',
      sequenceNumber: 3011,
      propertyTitle: 'خانه حیاط دار ۲۴۰ متری دو نبش (نمونه)',
      createdAt: '2025-11-24T10:15:00Z',
      createdBy: 'مدیر نمونه',
    },
    {
      id: 'ch-3',
      code: 'ZAM-4007',
      prefix: 'ZAM',
      sequenceNumber: 4007,
      propertyTitle: 'زمین مسکونی ۳۲۰ متری مناسب ساخت یا مشارکت (نمونه)',
      createdAt: '2025-11-18T15:20:00Z',
      createdBy: 'اپراتور نمونه',
    },
  ];
}

export function findExpressPrefixConfig(
  configs: StoredPrefixConfig[],
  idOrPrefix: string,
): StoredPrefixConfig | undefined {
  const raw = decodeURIComponent(String(idOrPrefix || '')).trim();
  if (!raw) return undefined;
  const activeConfigs = configs.filter((c) => !c.isDeleted);
  return (
    activeConfigs.find((c) => c.id === raw) ||
    activeConfigs.find((c) => c.prefix.toUpperCase() === raw.toUpperCase()) ||
    activeConfigs.find((c) => c.category.toLowerCase() === raw.toLowerCase())
  );
}

export function computeExpressPrefixDependencies(
  cfg: StoredPrefixConfig,
  catalog: CodingCatalogLookupItem[],
  history: StoredCodeHistoryEntry[],
) {
  const prefixUpper = cfg.prefix.toUpperCase();
  const catLower = cfg.category.toLowerCase();
  const linkedProperties = catalog.filter((item) => {
    const itemPrefix = (item.prefix || '').toUpperCase();
    const itemCategory = (item.category || '').toLowerCase();
    const itemCode = (item.code || '').toUpperCase();
    return (
      itemPrefix === prefixUpper ||
      (Boolean(catLower) && itemCategory === catLower) ||
      itemCode.startsWith(`${prefixUpper}${cfg.separator || '-'}`) ||
      itemCode.startsWith(prefixUpper)
    );
  });
  const historyCount = history.filter((h) => h.prefix.toUpperCase() === prefixUpper).length;
  const activeCount = linkedProperties.filter((p) => p.status === 'active').length;

  return {
    id: cfg.id,
    prefix: cfg.prefix,
    categorySlug: cfg.category,
    title: cfg.title,
    isActive: cfg.isActive,
    totalPropertiesCount: linkedProperties.length,
    activePropertiesCount: activeCount,
    registryCount: historyCount,
    hasDependencies: linkedProperties.length > 0 || historyCount > 0,
    canDeleteDirectly: linkedProperties.length === 0,
    linkedProperties: linkedProperties.slice(0, 50).map((p) => ({
      id: p.id || p.code,
      code: p.code,
      title: p.title,
      status: p.status,
      category: p.category,
    })),
  };
}

export function serializeExpressPrefixConfig(
  cfg: StoredPrefixConfig,
  catalog: CodingCatalogLookupItem[],
  history: StoredCodeHistoryEntry[],
) {
  const deps = computeExpressPrefixDependencies(cfg, catalog, history);
  return {
    id: cfg.id,
    prefix: cfg.prefix,
    category: cfg.category,
    category_slug: cfg.category,
    title: cfg.title,
    title_fa: cfg.title,
    digitsCount: cfg.digitsCount,
    digits_count: cfg.digitsCount,
    nextSequence: cfg.nextSequence,
    next_sequence: cfg.nextSequence,
    separator: cfg.separator,
    pattern: cfg.pattern,
    suffix: cfg.suffix,
    includeYear: cfg.includeYear,
    include_year: cfg.includeYear,
    description: cfg.description,
    templateId: cfg.templateId ?? null,
    template_id: cfg.templateId ?? null,
    isActive: cfg.isActive,
    is_active: cfg.isActive,
    sampleCode: formatExpressPropertyCode({
      prefix: cfg.prefix,
      sequenceNumber: cfg.nextSequence,
      digitsCount: cfg.digitsCount,
      separator: cfg.separator,
      pattern: cfg.pattern,
      suffix: cfg.suffix,
      includeYear: cfg.includeYear,
      categorySlug: cfg.category,
    }),
    sample_code: formatExpressPropertyCode({
      prefix: cfg.prefix,
      sequenceNumber: cfg.nextSequence,
      digitsCount: cfg.digitsCount,
      separator: cfg.separator,
      pattern: cfg.pattern,
      suffix: cfg.suffix,
      includeYear: cfg.includeYear,
      categorySlug: cfg.category,
    }),
    usageCount: deps.totalPropertiesCount,
    usage_count: deps.totalPropertiesCount,
    createdAt: cfg.createdAt,
    updatedAt: cfg.updatedAt,
  };
}

export function serializeExpressCodingTemplate(tmpl: StoredCodingTemplate) {
  const sample = formatExpressPropertyCode({
    prefix: tmpl.prefixSuggestion || 'OFC',
    sequenceNumber: tmpl.startSequence,
    digitsCount: tmpl.digitsCount,
    separator: tmpl.separator,
    pattern: tmpl.pattern,
    suffix: tmpl.suffix,
    includeYear: tmpl.includeYear,
    categorySlug: tmpl.categorySlug,
  });
  return {
    id: tmpl.id,
    key: tmpl.key,
    name: tmpl.name,
    description: tmpl.description,
    prefixSuggestion: tmpl.prefixSuggestion,
    prefix_suggestion: tmpl.prefixSuggestion,
    categorySlug: tmpl.categorySlug,
    category_slug: tmpl.categorySlug,
    titleSuggestion: tmpl.titleSuggestion,
    title_suggestion: tmpl.titleSuggestion,
    separator: tmpl.separator,
    pattern: tmpl.pattern,
    digitsCount: tmpl.digitsCount,
    digits_count: tmpl.digitsCount,
    startSequence: tmpl.startSequence,
    start_sequence: tmpl.startSequence,
    suffix: tmpl.suffix,
    includeYear: tmpl.includeYear,
    include_year: tmpl.includeYear,
    isSystemDefault: tmpl.isSystemDefault,
    is_system_default: tmpl.isSystemDefault,
    isActive: tmpl.isActive,
    is_active: tmpl.isActive,
    sampleCode: sample,
    sample_code: sample,
    createdAt: tmpl.createdAt,
    updatedAt: tmpl.updatedAt,
  };
}

export function validateExpressTemplateDuplicate(
  templates: StoredCodingTemplate[],
  candidate: {
    name: string;
    prefixSuggestion: string;
    titleSuggestion: string;
    pattern: string;
    separator: string;
    digitsCount: number;
    includeYear: boolean;
    suffix: string;
  },
  excludeId?: string,
): string | null {
  const normName = normalizeTemplateName(candidate.name);
  if (!normName) {
    return 'نام قالب کدگذاری الزامی است.';
  }
  for (const existing of templates) {
    if (excludeId && existing.id === excludeId) continue;
    if (normalizeTemplateName(existing.name) === normName) {
      return 'قالب کدگذاری با این نام قبلا ثبت شده است.';
    }
    const sameStruct =
      existing.prefixSuggestion.toUpperCase() === candidate.prefixSuggestion.toUpperCase() &&
      existing.titleSuggestion.trim() === candidate.titleSuggestion.trim() &&
      existing.pattern === candidate.pattern &&
      existing.separator === candidate.separator &&
      existing.digitsCount === candidate.digitsCount &&
      existing.includeYear === candidate.includeYear &&
      existing.suffix.toUpperCase() === candidate.suffix.toUpperCase();
    if (sameStruct) {
      return 'یک قالب تکراری با همین ساختار و مشخصات قبلا ثبت شده است.';
    }
  }
  return null;
}

export function previewNextExpressPropertyCode(
  configs: StoredPrefixConfig[],
  history: StoredCodeHistoryEntry[],
  query: { category?: string; prefix?: string },
) {
  const qPrefix = (query.prefix || '').trim().toUpperCase();
  const qCat = (query.category || '').trim().toLowerCase();
  const activeConfigs = configs.filter((c) => !c.isDeleted);
  const cfg =
    (qPrefix ? activeConfigs.find((c) => c.prefix.toUpperCase() === qPrefix) : undefined) ||
    (qCat ? activeConfigs.find((c) => c.category.toLowerCase() === qCat) : undefined);

  if (!cfg) {
    const fallbackPrefix = (qPrefix || 'PRO').slice(0, 12);
    return {
      prefix: fallbackPrefix,
      categorySlug: qCat,
      nextSequence: 1001,
      code: formatExpressPropertyCode({
        prefix: fallbackPrefix,
        sequenceNumber: 1001,
        digitsCount: 4,
      }),
      configured: false,
    };
  }

  let seq = cfg.nextSequence;
  let candidate = '';
  for (let i = 0; i < 500; i += 1) {
    candidate = formatExpressPropertyCode({
      prefix: cfg.prefix,
      sequenceNumber: seq,
      digitsCount: cfg.digitsCount,
      separator: cfg.separator,
      pattern: cfg.pattern,
      suffix: cfg.suffix,
      includeYear: cfg.includeYear,
      categorySlug: cfg.category,
    });
    const used = history.some((h) => h.code.toUpperCase() === candidate.toUpperCase());
    if (!used) break;
    seq += 1;
  }

  return {
    id: cfg.id,
    prefix: cfg.prefix,
    categorySlug: cfg.category,
    title: cfg.title,
    digitsCount: cfg.digitsCount,
    nextSequence: seq,
    separator: cfg.separator,
    pattern: cfg.pattern,
    suffix: cfg.suffix,
    includeYear: cfg.includeYear,
    isActive: cfg.isActive,
    code: candidate,
    configured: true,
  };
}

export function allocateExpressPropertyCode(
  configs: StoredPrefixConfig[],
  history: StoredCodeHistoryEntry[],
  input: {
    category?: string;
    prefix?: string;
    code?: string;
    propertyId?: string;
    propertyTitle: string;
    actor: string;
  },
  now: string,
): { entry: StoredCodeHistoryEntry; updatedConfig?: StoredPrefixConfig } {
  const qPrefix = (input.prefix || '').trim().toUpperCase();
  const qCat = (input.category || '').trim().toLowerCase();
  const activeConfigs = configs.filter((c) => !c.isDeleted);
  const cfg =
    (qCat ? activeConfigs.find((c) => c.category.toLowerCase() === qCat) : undefined) ||
    (qPrefix ? activeConfigs.find((c) => c.prefix.toUpperCase() === qPrefix) : undefined);

  let allocatedCode = (input.code || '').trim().toUpperCase();
  let seqNum = cfg?.nextSequence ?? 1001;

  if (cfg) {
    while (
      history.some(
        (h) =>
          h.code.toUpperCase() ===
          formatExpressPropertyCode({
            prefix: cfg.prefix,
            sequenceNumber: seqNum,
            digitsCount: cfg.digitsCount,
            separator: cfg.separator,
            pattern: cfg.pattern,
            suffix: cfg.suffix,
            includeYear: cfg.includeYear,
            categorySlug: cfg.category,
          }).toUpperCase(),
      )
    ) {
      seqNum += 1;
    }
    if (!allocatedCode) {
      allocatedCode = formatExpressPropertyCode({
        prefix: cfg.prefix,
        sequenceNumber: seqNum,
        digitsCount: cfg.digitsCount,
        separator: cfg.separator,
        pattern: cfg.pattern,
        suffix: cfg.suffix,
        includeYear: cfg.includeYear,
        categorySlug: cfg.category,
      });
    }
    const numericMatch = allocatedCode.match(/(\d+)(?!.*\d)/);
    if (numericMatch) {
      const parsedSeq = Number(numericMatch[1]);
      if (Number.isFinite(parsedSeq) && parsedSeq >= cfg.nextSequence) {
        cfg.nextSequence = parsedSeq + 1;
      } else {
        cfg.nextSequence = Math.max(cfg.nextSequence, seqNum + 1);
      }
    } else {
      cfg.nextSequence = Math.max(cfg.nextSequence, seqNum + 1);
    }
    cfg.updatedAt = now;
  }

  const finalCode = allocatedCode || `${qPrefix || 'PRO'}-${seqNum}`;
  const entry: StoredCodeHistoryEntry = {
    id: `ch-${crypto.randomUUID().slice(0, 8)}`,
    code: finalCode,
    prefix: cfg?.prefix || qPrefix || finalCode.split(/[-_/.]/)[0] || 'PRO',
    sequenceNumber: seqNum,
    propertyId: input.propertyId,
    propertyTitle: input.propertyTitle.slice(0, 220),
    createdAt: now,
    createdBy: input.actor || 'مدیر سیستم',
  };

  if (!history.some((h) => h.code.toUpperCase() === finalCode.toUpperCase())) {
    history.unshift(entry);
  }
  return { entry, updatedConfig: cfg };
}
