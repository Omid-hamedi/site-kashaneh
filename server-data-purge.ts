import crypto from 'node:crypto';
import type { StoredAdTemplate } from './server-ad-templates.ts';
import type {
  StoredAnnouncementMessage,
  StoredAnnouncementUserState,
} from './server-cms-extras.ts';
import type { StoredCodeHistoryEntry, StoredPrefixConfig } from './server-coding.ts';
import {
  type DataPurgeEntityType,
  type PropertyStoreSlice,
  type StoredCustomerRequest,
  type StoredDataPurgeAuditLog,
  type StoredPropertyConfidential,
  type StoredPropertyRecord,
  syncCatalogContextFromProperties,
} from './server-properties.ts';

export interface StoredMediaForPurge {
  id: string;
  title: string;
  alt: string;
  url: string;
  filename: string;
  mediaType: 'image' | 'video';
  fileType: string;
  dimensions: string;
  sizeBytes: number;
  sizeLabel: string;
  scope: string;
  propertyCode?: string;
  isPrimary?: boolean;
  sortOrder?: number;
  contentHash?: string;
  uploadedAt: string;
  isDeleted?: boolean;
  deletedAt?: string | null;
  deletedBy?: string;
  deleteReason?: string;
  previousStateSnapshot?: Record<string, unknown> | null;
}

export interface StoredSavedLocationForPurge {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  description: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  isDeleted?: boolean;
  deletedAt?: string | null;
  deletedBy?: string;
  deleteReason?: string;
  previousStateSnapshot?: Record<string, unknown> | null;
}

export type SoftDeletableAdTemplate = StoredAdTemplate & {
  isDeleted?: boolean;
  deletedAt?: string | null;
  deletedBy?: string;
  deleteReason?: string;
  previousStateSnapshot?: Record<string, unknown> | null;
};

export type SoftDeletableAnnouncement = StoredAnnouncementMessage & {
  isDeleted?: boolean;
  deletedAt?: string | null;
  deletedBy?: string;
  deleteReason?: string;
  previousStateSnapshot?: Record<string, unknown> | null;
};

export type SoftDeletablePrefixConfig = StoredPrefixConfig & {
  isDeleted?: boolean;
  deletedAt?: string | null;
  deletedBy?: string;
  deleteReason?: string;
  previousStateSnapshot?: Record<string, unknown> | null;
};

export interface DataPurgeExpressStore extends PropertyStoreSlice {
  properties: StoredPropertyRecord[];
  propertyConfidentials: Record<string, StoredPropertyConfidential>;
  customerRequests: StoredCustomerRequest[];
  media: StoredMediaForPurge[];
  announcements: SoftDeletableAnnouncement[];
  announcementStates: StoredAnnouncementUserState[];
  savedLocations: StoredSavedLocationForPurge[];
  adTemplates: SoftDeletableAdTemplate[];
  prefixConfigs: SoftDeletablePrefixConfig[];
  codeHistory: StoredCodeHistoryEntry[];
  botPublicationJobs: Array<{
    propertyId: string;
    propertyCode: string;
    [key: string]: unknown;
  }>;
  siteSettings: {
    brandLogoUrl: string;
    faviconUrl: string;
    [key: string]: unknown;
  };
  aboutContactConfig: {
    aboutOfficeImageUrl: string;
    aboutManagementImageUrl: string;
    [key: string]: unknown;
  };
  seoSettings: {
    ogDefaultImage: string;
    indexedUrlsCount: number;
  };
  dataPurgeAuditLogs: StoredDataPurgeAuditLog[];
}

export interface DataPurgeActor {
  id: string;
  username: string;
  fullName: string;
}

export interface DataPurgeTargetRef {
  entityType: DataPurgeEntityType;
  entityId: string;
}

export interface DependencyCheckResult {
  entityType: DataPurgeEntityType;
  entityTypeLabel: string;
  entityId: string;
  entityLabel: string;
  isDeleted: boolean;
  canPermanentDelete: boolean;
  blockingDependencies: Array<{ code: string; title: string; count: number }>;
  warnings: Array<{ code: string; title: string; count?: number }>;
}

export const DATA_PURGE_ENTITY_LABELS: Record<DataPurgeEntityType, string> = {
  property: 'آگهی ملک',
  customer_request: 'درخواست مشتری',
  media_asset: 'فایل رسانه',
  announcement: 'پیام و اطلاعیه',
  saved_location: 'موقعیت مکانی ذخیره شده',
  ad_template: 'قالب آگهی',
  coding_rule: 'قانون کدگذاری',
};

export const PERMANENT_CONFIRM_PHRASES = new Set([
  'حذف دائمی',
  'CONFIRM_PERMANENT_DELETE',
]);

function nowIso(): string {
  return new Date().toISOString();
}

export function normalizePurgeTargetRefs(raw: unknown): DataPurgeTargetRef[] {
  if (!Array.isArray(raw)) return [];
  const validTypes = new Set<string>(Object.keys(DATA_PURGE_ENTITY_LABELS));
  const seen = new Set<string>();
  const out: DataPurgeTargetRef[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const entityType = String(rec.entityType ?? rec.entity_type ?? '').trim() as DataPurgeEntityType;
    const entityId = String(rec.entityId ?? rec.entity_id ?? rec.id ?? '').trim();
    if (!validTypes.has(entityType) || !entityId) continue;
    const key = `${entityType}:${entityId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ entityType, entityId });
  }
  return out;
}

function appendPurgeAuditLog(
  store: DataPurgeExpressStore,
  entry: Omit<StoredDataPurgeAuditLog, 'id' | 'createdAt'>,
): StoredDataPurgeAuditLog {
  const created: StoredDataPurgeAuditLog = {
    id: `dplog-${crypto.randomUUID().slice(0, 10)}`,
    ...entry,
    createdAt: nowIso(),
  };
  store.dataPurgeAuditLogs.unshift(created);
  if (store.dataPurgeAuditLogs.length > 500) {
    store.dataPurgeAuditLogs.length = 500;
  }
  return created;
}

function isMediaUsedInCms(store: DataPurgeExpressStore, url: string): string[] {
  if (!url) return [];
  const usages: string[] = [];
  if (store.siteSettings.brandLogoUrl === url) usages.push('لوگوی برند سایت');
  if (store.siteSettings.faviconUrl === url) usages.push('آیکون اختصاصی سایت');
  if (store.aboutContactConfig.aboutOfficeImageUrl === url) usages.push('تصویر دفتر در درباره ما');
  if (store.aboutContactConfig.aboutManagementImageUrl === url) usages.push('تصویر مدیریت در درباره ما');
  if (store.seoSettings.ogDefaultImage === url) usages.push('تصویر پیش فرض Open Graph سئو');
  return usages;
}

export function analyzeDataPurgeDependencies(
  store: DataPurgeExpressStore,
  entityType: DataPurgeEntityType,
  entityId: string,
): DependencyCheckResult | null {
  const entityTypeLabel = DATA_PURGE_ENTITY_LABELS[entityType];
  const blockingDependencies: Array<{ code: string; title: string; count: number }> = [];
  const warnings: Array<{ code: string; title: string; count?: number }> = [];

  if (entityType === 'property') {
    const prop = store.properties.find((p) => p.id === entityId || p.code === entityId);
    if (!prop) return null;
    if (!prop.isDeleted) {
      blockingDependencies.push({
        code: 'NOT_IN_RECYCLE_BIN',
        title: 'ملک ابتدا باید به سطل بازیافت منتقل شود.',
        count: 1,
      });
    }
    const linkedReqs = store.customerRequests.filter(
      (r) => !r.isDeleted && r.convertedPropertyId === prop.id,
    );
    if (linkedReqs.length > 0) {
      blockingDependencies.push({
        code: 'CONVERTED_REQUEST_LINKED',
        title: 'درخواست مشتری فعال به این ملک متصل است. ابتدا درخواست مرتبط را پاک سازی کنید.',
        count: linkedReqs.length,
      });
    }
    const ownedMediaCount = store.media.filter(
      (m) => (m.propertyCode || '').trim().toLowerCase() === prop.code.toLowerCase(),
    ).length;
    if (ownedMediaCount > 0 || (prop.images?.length || 0) > 0 || prop.videoUrl) {
      warnings.push({
        code: 'PHYSICAL_MEDIA_PURGE',
        title: 'تمامی تصاویر و ویدئوی اختصاصی این آگهی از دیسک حذف خواهند شد.',
        count: Math.max(ownedMediaCount, prop.images?.length || 0),
      });
    }
    const jobCount = store.botPublicationJobs.filter(
      (j) => j.propertyId === prop.id || j.propertyCode === prop.code,
    ).length;
    if (jobCount > 0) {
      warnings.push({
        code: 'BOT_PUBLICATION_JOBS',
        title: 'سابقه انتشار در ربات ها برای ارجاع غیرفعال می شود.',
        count: jobCount,
      });
    }
    warnings.push({
      code: 'CODE_REGISTRY_PRESERVED',
      title: `کد اختصاصی ${prop.code} در تاریخچه کدگذاری حفظ می شود تا دوباره صادر نشود.`,
    });

    return {
      entityType,
      entityTypeLabel,
      entityId: prop.id,
      entityLabel: `${prop.code} - ${prop.title}`,
      isDeleted: Boolean(prop.isDeleted),
      canPermanentDelete: Boolean(prop.isDeleted) && blockingDependencies.length === 0,
      blockingDependencies,
      warnings,
    };
  }

  if (entityType === 'customer_request') {
    const req = store.customerRequests.find((r) => r.id === entityId || r.trackingCode === entityId);
    if (!req) return null;
    if (!req.isDeleted) {
      blockingDependencies.push({
        code: 'NOT_IN_RECYCLE_BIN',
        title: 'درخواست ابتدا باید به سطل بازیافت منتقل شود.',
        count: 1,
      });
    }
    if (
      req.convertedPropertyId &&
      store.properties.some((p) => !p.isDeleted && p.id === req.convertedPropertyId)
    ) {
      warnings.push({
        code: 'LINKED_PROPERTY_REMAINS',
        title: 'آگهی تبدیل شده از این درخواست در سامانه باقی می ماند و ارتباط آن آزاد می شود.',
      });
    }
    return {
      entityType,
      entityTypeLabel,
      entityId: req.id,
      entityLabel: `${req.trackingCode} - ${req.requesterName}`,
      isDeleted: Boolean(req.isDeleted),
      canPermanentDelete: Boolean(req.isDeleted) && blockingDependencies.length === 0,
      blockingDependencies,
      warnings,
    };
  }

  if (entityType === 'media_asset') {
    const m = store.media.find((item) => item.id === entityId);
    if (!m) return null;
    if (!m.isDeleted) {
      blockingDependencies.push({
        code: 'NOT_IN_RECYCLE_BIN',
        title: 'فایل رسانه ابتدا باید به سطل بازیافت منتقل شود.',
        count: 1,
      });
    }
    const activeProps = store.properties.filter(
      (p) =>
        !p.isDeleted &&
        ((m.propertyCode && p.code.toLowerCase() === m.propertyCode.toLowerCase()) ||
          p.images.some((img) => img.url === m.url) ||
          p.videoUrl === m.url),
    );
    if (activeProps.length > 0) {
      blockingDependencies.push({
        code: 'MEDIA_USED_IN_PROPERTIES',
        title: `در ${activeProps.length} آگهی فعال یا در انتظار استفاده شده است.`,
        count: activeProps.length,
      });
    }
    const cmsUsages = isMediaUsedInCms(store, m.url);
    if (cmsUsages.length > 0) {
      blockingDependencies.push({
        code: 'MEDIA_USED_IN_CMS',
        title: `در تنظیمات ظاهری سایت استفاده شده است (${cmsUsages.join('، ')}).`,
        count: cmsUsages.length,
      });
    }
    warnings.push({
      code: 'DISK_FILE_DELETE',
      title: 'فایل فیزیکی از پوشه ذخیره سازی سرور حذف خواهد شد.',
    });
    return {
      entityType,
      entityTypeLabel,
      entityId: m.id,
      entityLabel: m.title || m.filename,
      isDeleted: Boolean(m.isDeleted),
      canPermanentDelete: Boolean(m.isDeleted) && blockingDependencies.length === 0,
      blockingDependencies,
      warnings,
    };
  }

  if (entityType === 'announcement') {
    const ann = store.announcements.find((a) => a.id === entityId);
    if (!ann) return null;
    if (!ann.isDeleted) {
      blockingDependencies.push({
        code: 'NOT_IN_RECYCLE_BIN',
        title: 'اطلاعیه ابتدا باید به سطل بازیافت منتقل شود.',
        count: 1,
      });
    }
    return {
      entityType,
      entityTypeLabel,
      entityId: ann.id,
      entityLabel: ann.title,
      isDeleted: Boolean(ann.isDeleted),
      canPermanentDelete: Boolean(ann.isDeleted) && blockingDependencies.length === 0,
      blockingDependencies,
      warnings,
    };
  }

  if (entityType === 'saved_location') {
    const loc = store.savedLocations.find((l) => l.id === entityId);
    if (!loc) return null;
    if (!loc.isDeleted) {
      blockingDependencies.push({
        code: 'NOT_IN_RECYCLE_BIN',
        title: 'موقعیت مکانی ابتدا باید به سطل بازیافت منتقل شود.',
        count: 1,
      });
    }
    return {
      entityType,
      entityTypeLabel,
      entityId: loc.id,
      entityLabel: loc.name,
      isDeleted: Boolean(loc.isDeleted),
      canPermanentDelete: Boolean(loc.isDeleted) && blockingDependencies.length === 0,
      blockingDependencies,
      warnings,
    };
  }

  if (entityType === 'ad_template') {
    const tmpl = store.adTemplates.find((t) => t.id === entityId || t.key === entityId);
    if (!tmpl) return null;
    if (!tmpl.isDeleted) {
      blockingDependencies.push({
        code: 'NOT_IN_RECYCLE_BIN',
        title: 'قالب ابتدا باید به سطل بازیافت منتقل شود.',
        count: 1,
      });
    }
    if (tmpl.isSystemCore) {
      blockingDependencies.push({
        code: 'SYSTEM_CORE_TEMPLATE',
        title: 'قالب های پایه سیستم قابل حذف دائمی نیستند.',
        count: 1,
      });
    }
    return {
      entityType,
      entityTypeLabel,
      entityId: tmpl.id,
      entityLabel: `${tmpl.name} (${tmpl.key})`,
      isDeleted: Boolean(tmpl.isDeleted),
      canPermanentDelete: Boolean(tmpl.isDeleted) && blockingDependencies.length === 0,
      blockingDependencies,
      warnings,
    };
  }

  if (entityType === 'coding_rule') {
    const cfg = store.prefixConfigs.find(
      (c) => c.id === entityId || c.prefix.toLowerCase() === entityId.toLowerCase(),
    );
    if (!cfg) return null;
    if (!cfg.isDeleted) {
      blockingDependencies.push({
        code: 'NOT_IN_RECYCLE_BIN',
        title: 'قانون کدگذاری ابتدا باید به سطل بازیافت منتقل شود.',
        count: 1,
      });
    }
    const usedProps = store.properties.filter(
      (p) =>
        !p.isDeleted &&
        ((p.prefix || '').toLowerCase() === cfg.prefix.toLowerCase() ||
          p.category === cfg.category),
    );
    if (usedProps.length > 0) {
      blockingDependencies.push({
        code: 'CODING_RULE_USED_IN_PROPERTIES',
        title: `در ${usedProps.length} ملک فعال یا موجود استفاده شده است.`,
        count: usedProps.length,
      });
    }
    return {
      entityType,
      entityTypeLabel,
      entityId: cfg.id,
      entityLabel: `${cfg.prefix} - ${cfg.title}`,
      isDeleted: Boolean(cfg.isDeleted),
      canPermanentDelete: Boolean(cfg.isDeleted) && blockingDependencies.length === 0,
      blockingDependencies,
      warnings,
    };
  }

  return null;
}

export function getDataPurgeSummary(store: DataPurgeExpressStore) {
  const byType: Record<
    DataPurgeEntityType,
    { label: string; activeCount: number; recycleBinCount: number }
  > = {
    property: {
      label: DATA_PURGE_ENTITY_LABELS.property,
      activeCount: store.properties.filter((p) => !p.isDeleted).length,
      recycleBinCount: store.properties.filter((p) => Boolean(p.isDeleted)).length,
    },
    customer_request: {
      label: DATA_PURGE_ENTITY_LABELS.customer_request,
      activeCount: store.customerRequests.filter((r) => !r.isDeleted).length,
      recycleBinCount: store.customerRequests.filter((r) => Boolean(r.isDeleted)).length,
    },
    media_asset: {
      label: DATA_PURGE_ENTITY_LABELS.media_asset,
      activeCount: store.media.filter((m) => !m.isDeleted).length,
      recycleBinCount: store.media.filter((m) => Boolean(m.isDeleted)).length,
    },
    announcement: {
      label: DATA_PURGE_ENTITY_LABELS.announcement,
      activeCount: store.announcements.filter((a) => !a.isDeleted).length,
      recycleBinCount: store.announcements.filter((a) => Boolean(a.isDeleted)).length,
    },
    saved_location: {
      label: DATA_PURGE_ENTITY_LABELS.saved_location,
      activeCount: store.savedLocations.filter((l) => !l.isDeleted).length,
      recycleBinCount: store.savedLocations.filter((l) => Boolean(l.isDeleted)).length,
    },
    ad_template: {
      label: DATA_PURGE_ENTITY_LABELS.ad_template,
      activeCount: store.adTemplates.filter((t) => !t.isDeleted).length,
      recycleBinCount: store.adTemplates.filter((t) => Boolean(t.isDeleted)).length,
    },
    coding_rule: {
      label: DATA_PURGE_ENTITY_LABELS.coding_rule,
      activeCount: store.prefixConfigs.filter((c) => !c.isDeleted).length,
      recycleBinCount: store.prefixConfigs.filter((c) => Boolean(c.isDeleted)).length,
    },
  };

  const totalActive = Object.values(byType).reduce((acc, s) => acc + s.activeCount, 0);
  const totalRecycleBin = Object.values(byType).reduce((acc, s) => acc + s.recycleBinCount, 0);

  return {
    totalActive,
    totalRecycleBin,
    auditLogsCount: store.dataPurgeAuditLogs.length,
    byType,
  };
}

export function listDataPurgeCandidates(
  store: DataPurgeExpressStore,
  filters?: { entityType?: string; search?: string },
) {
  const typeFilter = (filters?.entityType || '').trim();
  const q = (filters?.search || '').trim().toLowerCase();
  const includeType = (t: DataPurgeEntityType) => !typeFilter || typeFilter === 'all' || typeFilter === t;

  const items: Array<{
    entityType: DataPurgeEntityType;
    entityTypeLabel: string;
    entityId: string;
    label: string;
    subLabel: string;
    status: string;
    canSoftDelete: boolean;
    blockReason: string;
    createdAt: string;
    updatedAt: string;
  }> = [];

  if (includeType('property')) {
    for (const p of store.properties) {
      if (p.isDeleted) continue;
      items.push({
        entityType: 'property',
        entityTypeLabel: DATA_PURGE_ENTITY_LABELS.property,
        entityId: p.id,
        label: `${p.code} - ${p.title}`,
        subLabel: `${p.city} / ${p.district} | دسته ${p.category}`,
        status: p.status,
        canSoftDelete: true,
        blockReason: '',
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      });
    }
  }

  if (includeType('customer_request')) {
    for (const r of store.customerRequests) {
      if (r.isDeleted) continue;
      items.push({
        entityType: 'customer_request',
        entityTypeLabel: DATA_PURGE_ENTITY_LABELS.customer_request,
        entityId: r.id,
        label: `${r.trackingCode} - ${r.requesterName}`,
        subLabel: `${r.city} / ${r.district} | ${r.requesterPhone}`,
        status: r.status,
        canSoftDelete: true,
        blockReason: '',
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      });
    }
  }

  if (includeType('media_asset')) {
    for (const m of store.media) {
      if (m.isDeleted) continue;
      items.push({
        entityType: 'media_asset',
        entityTypeLabel: DATA_PURGE_ENTITY_LABELS.media_asset,
        entityId: m.id,
        label: m.title || m.filename,
        subLabel: `${m.mediaType === 'video' ? 'ویدئو' : 'تصویر'} | ${m.sizeLabel}${m.propertyCode ? ` | ملک ${m.propertyCode}` : ''}`,
        status: m.scope,
        canSoftDelete: true,
        blockReason: '',
        createdAt: m.uploadedAt,
        updatedAt: m.uploadedAt,
      });
    }
  }

  if (includeType('announcement')) {
    for (const a of store.announcements) {
      if (a.isDeleted) continue;
      items.push({
        entityType: 'announcement',
        entityTypeLabel: DATA_PURGE_ENTITY_LABELS.announcement,
        entityId: a.id,
        label: a.title,
        subLabel: `${a.messageType} | ${a.displayMode}`,
        status: a.isActive ? 'active' : 'inactive',
        canSoftDelete: true,
        blockReason: '',
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
      });
    }
  }

  if (includeType('saved_location')) {
    for (const l of store.savedLocations) {
      if (l.isDeleted) continue;
      items.push({
        entityType: 'saved_location',
        entityTypeLabel: DATA_PURGE_ENTITY_LABELS.saved_location,
        entityId: l.id,
        label: l.name,
        subLabel: l.description || `${l.latitude}, ${l.longitude}`,
        status: 'saved',
        canSoftDelete: true,
        blockReason: '',
        createdAt: l.createdAt,
        updatedAt: l.updatedAt,
      });
    }
  }

  if (includeType('ad_template')) {
    for (const t of store.adTemplates) {
      if (t.isDeleted) continue;
      items.push({
        entityType: 'ad_template',
        entityTypeLabel: DATA_PURGE_ENTITY_LABELS.ad_template,
        entityId: t.id,
        label: `${t.name} (${t.key})`,
        subLabel: `دسته: ${t.categorySlug || 'همه'} | معامله: ${t.dealType}`,
        status: t.isActive ? 'active' : 'inactive',
        canSoftDelete: !t.isSystemCore,
        blockReason: t.isSystemCore ? 'قالب های پایه سیستم قابل انتقال به سطل بازیافت نیستند.' : '',
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
      });
    }
  }

  if (includeType('coding_rule')) {
    for (const c of store.prefixConfigs) {
      if (c.isDeleted) continue;
      items.push({
        entityType: 'coding_rule',
        entityTypeLabel: DATA_PURGE_ENTITY_LABELS.coding_rule,
        entityId: c.id,
        label: `${c.prefix} - ${c.title}`,
        subLabel: `دسته: ${c.category} | الگو: ${c.pattern}`,
        status: c.isActive ? 'active' : 'inactive',
        canSoftDelete: true,
        blockReason: '',
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      });
    }
  }

  const filtered = q
    ? items.filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.subLabel.toLowerCase().includes(q) ||
          item.entityId.toLowerCase().includes(q),
      )
    : items;

  filtered.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  return filtered;
}

export function listDataPurgeRecycleBin(
  store: DataPurgeExpressStore,
  filters?: { entityType?: string; search?: string; deletedBy?: string },
) {
  const typeFilter = (filters?.entityType || '').trim();
  const q = (filters?.search || '').trim().toLowerCase();
  const actorFilter = (filters?.deletedBy || '').trim().toLowerCase();
  const includeType = (t: DataPurgeEntityType) => !typeFilter || typeFilter === 'all' || typeFilter === t;

  const items: Array<{
    entityType: DataPurgeEntityType;
    entityTypeLabel: string;
    entityId: string;
    label: string;
    subLabel: string;
    deletedAt: string | null;
    deletedBy: string;
    deleteReason: string;
    previousStateSnapshot: Record<string, unknown> | null;
    dependencyAnalysis: DependencyCheckResult | null;
  }> = [];

  const pushIfMatch = (
    entityType: DataPurgeEntityType,
    entityId: string,
    label: string,
    subLabel: string,
    deletedAt: string | null | undefined,
    deletedBy: string | undefined,
    deleteReason: string | undefined,
    snapshot: Record<string, unknown> | null | undefined,
  ) => {
    const item = {
      entityType,
      entityTypeLabel: DATA_PURGE_ENTITY_LABELS[entityType],
      entityId,
      label,
      subLabel,
      deletedAt: deletedAt || null,
      deletedBy: deletedBy || '',
      deleteReason: deleteReason || '',
      previousStateSnapshot: snapshot || null,
      dependencyAnalysis: analyzeDataPurgeDependencies(store, entityType, entityId),
    };
    if (actorFilter && !item.deletedBy.toLowerCase().includes(actorFilter)) return;
    if (
      q &&
      !item.label.toLowerCase().includes(q) &&
      !item.subLabel.toLowerCase().includes(q) &&
      !item.deleteReason.toLowerCase().includes(q)
    ) {
      return;
    }
    items.push(item);
  };

  if (includeType('property')) {
    for (const p of store.properties) {
      if (!p.isDeleted) continue;
      pushIfMatch('property', p.id, `${p.code} - ${p.title}`, `${p.city} / ${p.district}`, p.deletedAt, p.deletedBy, p.deleteReason, p.previousStateSnapshot);
    }
  }
  if (includeType('customer_request')) {
    for (const r of store.customerRequests) {
      if (!r.isDeleted) continue;
      pushIfMatch('customer_request', r.id, `${r.trackingCode} - ${r.requesterName}`, `${r.city} / ${r.district}`, r.deletedAt, r.deletedBy, r.deleteReason, r.previousStateSnapshot);
    }
  }
  if (includeType('media_asset')) {
    for (const m of store.media) {
      if (!m.isDeleted) continue;
      pushIfMatch('media_asset', m.id, m.title || m.filename, `${m.sizeLabel}${m.propertyCode ? ` | ${m.propertyCode}` : ''}`, m.deletedAt, m.deletedBy, m.deleteReason, m.previousStateSnapshot);
    }
  }
  if (includeType('announcement')) {
    for (const a of store.announcements) {
      if (!a.isDeleted) continue;
      pushIfMatch('announcement', a.id, a.title, `${a.messageType} | ${a.displayMode}`, a.deletedAt, a.deletedBy, a.deleteReason, a.previousStateSnapshot);
    }
  }
  if (includeType('saved_location')) {
    for (const l of store.savedLocations) {
      if (!l.isDeleted) continue;
      pushIfMatch('saved_location', l.id, l.name, `${l.latitude}, ${l.longitude}`, l.deletedAt, l.deletedBy, l.deleteReason, l.previousStateSnapshot);
    }
  }
  if (includeType('ad_template')) {
    for (const t of store.adTemplates) {
      if (!t.isDeleted) continue;
      pushIfMatch('ad_template', t.id, `${t.name} (${t.key})`, `دسته: ${t.categorySlug || 'همه'}`, t.deletedAt, t.deletedBy, t.deleteReason, t.previousStateSnapshot);
    }
  }
  if (includeType('coding_rule')) {
    for (const c of store.prefixConfigs) {
      if (!c.isDeleted) continue;
      pushIfMatch('coding_rule', c.id, `${c.prefix} - ${c.title}`, `دسته: ${c.category}`, c.deletedAt, c.deletedBy, c.deleteReason, c.previousStateSnapshot);
    }
  }

  items.sort((a, b) => (String(a.deletedAt || '') < String(b.deletedAt || '') ? 1 : -1));
  return items;
}

export function softDeleteDataPurgeEntities(
  store: DataPurgeExpressStore,
  actor: DataPurgeActor,
  targets: DataPurgeTargetRef[],
  reason: string,
) {
  const ts = nowIso();
  const cleanReason = reason.trim() || 'انتقال به سطل بازیافت از بخش مدیریت پاک سازی اطلاعات';
  const moved: Array<{ entityType: DataPurgeEntityType; entityId: string; label: string }> = [];
  const errors: Array<{ entityType: DataPurgeEntityType; entityId: string; detail: string }> = [];

  for (const target of targets) {
    const { entityType, entityId } = target;
    if (entityType === 'property') {
      const prop = store.properties.find((p) => p.id === entityId || p.code === entityId);
      if (!prop || prop.isDeleted) {
        errors.push({ entityType, entityId, detail: 'آگهی ملک فعال یافت نشد یا قبلا حذف شده است.' });
        continue;
      }
      prop.previousStateSnapshot = {
        status: prop.status,
        isFeatured: prop.isFeatured,
        deletionCountdownDays: prop.deletionCountdownDays,
        deletionDeadlineAt: prop.deletionDeadlineAt,
      };
      prop.isDeleted = true;
      prop.deletedAt = ts;
      prop.deletedBy = actor.username;
      prop.deleteReason = cleanReason;
      prop.updatedAt = ts;
      prop.version = (prop.version || 1) + 1;

      const label = `${prop.code} - ${prop.title}`;
      moved.push({ entityType, entityId: prop.id, label });
      appendPurgeAuditLog(store, {
        entityType,
        entityId: prop.id,
        entityLabel: label,
        actionType: 'soft_delete',
        actorId: actor.id,
        actorUsername: actor.username,
        actorLabel: actor.fullName || actor.username,
        reason: cleanReason,
        secondaryConfirmed: false,
        confirmationPhrase: '',
        beforeSnapshot: prop.previousStateSnapshot,
        afterSnapshot: { isDeleted: true, deletedAt: ts },
        removedFiles: [],
        status: 'success',
        errorMessage: '',
      });
      continue;
    }

    if (entityType === 'customer_request') {
      const req = store.customerRequests.find((r) => r.id === entityId || r.trackingCode === entityId);
      if (!req || req.isDeleted) {
        errors.push({ entityType, entityId, detail: 'درخواست یافت نشد یا قبلا در سطل بازیافت است.' });
        continue;
      }
      req.previousStateSnapshot = { status: req.status };
      req.isDeleted = true;
      req.deletedAt = ts;
      req.deletedBy = actor.username;
      req.deleteReason = cleanReason;
      req.updatedAt = ts;
      const label = `${req.trackingCode} - ${req.requesterName}`;
      moved.push({ entityType, entityId: req.id, label });
      appendPurgeAuditLog(store, {
        entityType,
        entityId: req.id,
        entityLabel: label,
        actionType: 'soft_delete',
        actorId: actor.id,
        actorUsername: actor.username,
        actorLabel: actor.fullName || actor.username,
        reason: cleanReason,
        secondaryConfirmed: false,
        confirmationPhrase: '',
        beforeSnapshot: req.previousStateSnapshot,
        afterSnapshot: { isDeleted: true, deletedAt: ts },
        removedFiles: [],
        status: 'success',
        errorMessage: '',
      });
      continue;
    }

    if (entityType === 'media_asset') {
      const m = store.media.find((item) => item.id === entityId);
      if (!m || m.isDeleted) {
        errors.push({ entityType, entityId, detail: 'فایل رسانه یافت نشد یا قبلا در سطل بازیافت است.' });
        continue;
      }
      m.previousStateSnapshot = { scope: m.scope, propertyCode: m.propertyCode || '' };
      m.isDeleted = true;
      m.deletedAt = ts;
      m.deletedBy = actor.username;
      m.deleteReason = cleanReason;
      const label = m.title || m.filename;
      moved.push({ entityType, entityId: m.id, label });
      appendPurgeAuditLog(store, {
        entityType,
        entityId: m.id,
        entityLabel: label,
        actionType: 'soft_delete',
        actorId: actor.id,
        actorUsername: actor.username,
        actorLabel: actor.fullName || actor.username,
        reason: cleanReason,
        secondaryConfirmed: false,
        confirmationPhrase: '',
        beforeSnapshot: m.previousStateSnapshot,
        afterSnapshot: { isDeleted: true, deletedAt: ts },
        removedFiles: [],
        status: 'success',
        errorMessage: '',
      });
      continue;
    }

    if (entityType === 'announcement') {
      const a = store.announcements.find((item) => item.id === entityId);
      if (!a || a.isDeleted) {
        errors.push({ entityType, entityId, detail: 'اطلاعیه یافت نشد یا قبلا حذف شده است.' });
        continue;
      }
      a.previousStateSnapshot = { isActive: a.isActive };
      a.isDeleted = true;
      a.deletedAt = ts;
      a.deletedBy = actor.username;
      a.deleteReason = cleanReason;
      a.updatedAt = ts;
      moved.push({ entityType, entityId: a.id, label: a.title });
      appendPurgeAuditLog(store, {
        entityType,
        entityId: a.id,
        entityLabel: a.title,
        actionType: 'soft_delete',
        actorId: actor.id,
        actorUsername: actor.username,
        actorLabel: actor.fullName || actor.username,
        reason: cleanReason,
        secondaryConfirmed: false,
        confirmationPhrase: '',
        beforeSnapshot: a.previousStateSnapshot,
        afterSnapshot: { isDeleted: true, deletedAt: ts },
        removedFiles: [],
        status: 'success',
        errorMessage: '',
      });
      continue;
    }

    if (entityType === 'saved_location') {
      const l = store.savedLocations.find((item) => item.id === entityId);
      if (!l || l.isDeleted) {
        errors.push({ entityType, entityId, detail: 'موقعیت مکانی یافت نشد یا قبلا حذف شده است.' });
        continue;
      }
      l.previousStateSnapshot = { name: l.name };
      l.isDeleted = true;
      l.deletedAt = ts;
      l.deletedBy = actor.username;
      l.deleteReason = cleanReason;
      l.updatedAt = ts;
      moved.push({ entityType, entityId: l.id, label: l.name });
      appendPurgeAuditLog(store, {
        entityType,
        entityId: l.id,
        entityLabel: l.name,
        actionType: 'soft_delete',
        actorId: actor.id,
        actorUsername: actor.username,
        actorLabel: actor.fullName || actor.username,
        reason: cleanReason,
        secondaryConfirmed: false,
        confirmationPhrase: '',
        beforeSnapshot: l.previousStateSnapshot,
        afterSnapshot: { isDeleted: true, deletedAt: ts },
        removedFiles: [],
        status: 'success',
        errorMessage: '',
      });
      continue;
    }

    if (entityType === 'ad_template') {
      const t = store.adTemplates.find((item) => item.id === entityId || item.key === entityId);
      if (!t || t.isDeleted) {
        errors.push({ entityType, entityId, detail: 'قالب آگهی یافت نشد یا قبلا در سطل بازیافت است.' });
        continue;
      }
      if (t.isSystemCore) {
        errors.push({ entityType, entityId, detail: 'قالب های پایه سیستم قابل انتقال به سطل بازیافت نیستند.' });
        continue;
      }
      t.previousStateSnapshot = { isActive: t.isActive, isDefault: t.isDefault, key: t.key };
      t.isDeleted = true;
      t.deletedAt = ts;
      t.deletedBy = actor.username;
      t.deleteReason = cleanReason;
      t.updatedAt = ts;
      const label = `${t.name} (${t.key})`;
      moved.push({ entityType, entityId: t.id, label });
      appendPurgeAuditLog(store, {
        entityType,
        entityId: t.id,
        entityLabel: label,
        actionType: 'soft_delete',
        actorId: actor.id,
        actorUsername: actor.username,
        actorLabel: actor.fullName || actor.username,
        reason: cleanReason,
        secondaryConfirmed: false,
        confirmationPhrase: '',
        beforeSnapshot: t.previousStateSnapshot,
        afterSnapshot: { isDeleted: true, deletedAt: ts },
        removedFiles: [],
        status: 'success',
        errorMessage: '',
      });
      continue;
    }

    if (entityType === 'coding_rule') {
      const c = store.prefixConfigs.find(
        (item) => item.id === entityId || item.prefix.toLowerCase() === entityId.toLowerCase(),
      );
      if (!c || c.isDeleted) {
        errors.push({ entityType, entityId, detail: 'قانون کدگذاری یافت نشد یا قبلا در سطل بازیافت است.' });
        continue;
      }
      c.previousStateSnapshot = { isActive: c.isActive, prefix: c.prefix, category: c.category };
      c.isDeleted = true;
      c.deletedAt = ts;
      c.deletedBy = actor.username;
      c.deleteReason = cleanReason;
      c.updatedAt = ts;
      const label = `${c.prefix} - ${c.title}`;
      moved.push({ entityType, entityId: c.id, label });
      appendPurgeAuditLog(store, {
        entityType,
        entityId: c.id,
        entityLabel: label,
        actionType: 'soft_delete',
        actorId: actor.id,
        actorUsername: actor.username,
        actorLabel: actor.fullName || actor.username,
        reason: cleanReason,
        secondaryConfirmed: false,
        confirmationPhrase: '',
        beforeSnapshot: c.previousStateSnapshot,
        afterSnapshot: { isDeleted: true, deletedAt: ts },
        removedFiles: [],
        status: 'success',
        errorMessage: '',
      });
    }
  }

  syncCatalogContextFromProperties(store);
  return { moved, errors };
}

export function restoreDataPurgeEntities(
  store: DataPurgeExpressStore,
  actor: DataPurgeActor,
  targets: DataPurgeTargetRef[],
) {
  const ts = nowIso();
  const restored: Array<{ entityType: DataPurgeEntityType; entityId: string; label: string }> = [];
  const errors: Array<{ entityType: DataPurgeEntityType; entityId: string; detail: string; code?: string }> = [];

  for (const target of targets) {
    const { entityType, entityId } = target;
    if (entityType === 'property') {
      const prop = store.properties.find((p) => p.id === entityId || p.code === entityId);
      if (!prop || !prop.isDeleted) {
        errors.push({ entityType, entityId, detail: 'آگهی ملک در سطل بازیافت یافت نشد.' });
        continue;
      }
      const conflict = store.properties.find(
        (other) =>
          other.id !== prop.id &&
          !other.isDeleted &&
          (other.code.toLowerCase() === prop.code.toLowerCase() ||
            other.slug.toLowerCase() === prop.slug.toLowerCase()),
      );
      if (conflict) {
        const msg = `تداخل یکتایی هنگام بازگرداندن: کد یا نشانی ملک (${prop.code}) هم اکنون فعال است.`;
        errors.push({ entityType, entityId: prop.id, detail: msg, code: 'UNIQUE_CONFLICT' });
        appendPurgeAuditLog(store, {
          entityType,
          entityId: prop.id,
          entityLabel: `${prop.code} - ${prop.title}`,
          actionType: 'restore',
          actorId: actor.id,
          actorUsername: actor.username,
          actorLabel: actor.fullName || actor.username,
          reason: 'تداخل کد یا slug',
          secondaryConfirmed: false,
          confirmationPhrase: '',
          beforeSnapshot: { isDeleted: true },
          afterSnapshot: null,
          removedFiles: [],
          status: 'blocked',
          errorMessage: msg,
        });
        continue;
      }

      const snap = prop.previousStateSnapshot || {};
      if (typeof snap.status === 'string') {
        prop.status = snap.status as StoredPropertyRecord['status'];
      }
      if (typeof snap.isFeatured === 'boolean') {
        prop.isFeatured = snap.isFeatured;
      }
      prop.isDeleted = false;
      prop.deletedAt = null;
      prop.deletedBy = '';
      prop.deleteReason = '';
      prop.previousStateSnapshot = null;
      prop.updatedAt = ts;
      prop.version = (prop.version || 1) + 1;

      const label = `${prop.code} - ${prop.title}`;
      restored.push({ entityType, entityId: prop.id, label });
      appendPurgeAuditLog(store, {
        entityType,
        entityId: prop.id,
        entityLabel: label,
        actionType: 'restore',
        actorId: actor.id,
        actorUsername: actor.username,
        actorLabel: actor.fullName || actor.username,
        reason: 'بازگرداندن از سطل بازیافت',
        secondaryConfirmed: false,
        confirmationPhrase: '',
        beforeSnapshot: { isDeleted: true },
        afterSnapshot: { isDeleted: false, status: prop.status },
        removedFiles: [],
        status: 'success',
        errorMessage: '',
      });
      continue;
    }

    if (entityType === 'customer_request') {
      const req = store.customerRequests.find((r) => r.id === entityId || r.trackingCode === entityId);
      if (!req || !req.isDeleted) {
        errors.push({ entityType, entityId, detail: 'درخواست در سطل بازیافت یافت نشد.' });
        continue;
      }
      const snap = req.previousStateSnapshot || {};
      if (typeof snap.status === 'string') {
        req.status = snap.status as StoredCustomerRequest['status'];
      }
      req.isDeleted = false;
      req.deletedAt = null;
      req.deletedBy = '';
      req.deleteReason = '';
      req.previousStateSnapshot = null;
      req.updatedAt = ts;
      const label = `${req.trackingCode} - ${req.requesterName}`;
      restored.push({ entityType, entityId: req.id, label });
      appendPurgeAuditLog(store, {
        entityType,
        entityId: req.id,
        entityLabel: label,
        actionType: 'restore',
        actorId: actor.id,
        actorUsername: actor.username,
        actorLabel: actor.fullName || actor.username,
        reason: 'بازگرداندن از سطل بازیافت',
        secondaryConfirmed: false,
        confirmationPhrase: '',
        beforeSnapshot: { isDeleted: true },
        afterSnapshot: { isDeleted: false, status: req.status },
        removedFiles: [],
        status: 'success',
        errorMessage: '',
      });
      continue;
    }

    if (entityType === 'media_asset') {
      const m = store.media.find((item) => item.id === entityId);
      if (!m || !m.isDeleted) {
        errors.push({ entityType, entityId, detail: 'فایل رسانه در سطل بازیافت یافت نشد.' });
        continue;
      }
      m.isDeleted = false;
      m.deletedAt = null;
      m.deletedBy = '';
      m.deleteReason = '';
      m.previousStateSnapshot = null;
      const label = m.title || m.filename;
      restored.push({ entityType, entityId: m.id, label });
      appendPurgeAuditLog(store, {
        entityType,
        entityId: m.id,
        entityLabel: label,
        actionType: 'restore',
        actorId: actor.id,
        actorUsername: actor.username,
        actorLabel: actor.fullName || actor.username,
        reason: 'بازگرداندن از سطل بازیافت',
        secondaryConfirmed: false,
        confirmationPhrase: '',
        beforeSnapshot: { isDeleted: true },
        afterSnapshot: { isDeleted: false },
        removedFiles: [],
        status: 'success',
        errorMessage: '',
      });
      continue;
    }

    if (entityType === 'announcement') {
      const a = store.announcements.find((item) => item.id === entityId);
      if (!a || !a.isDeleted) {
        errors.push({ entityType, entityId, detail: 'اطلاعیه در سطل بازیافت یافت نشد.' });
        continue;
      }
      const snap = a.previousStateSnapshot || {};
      if (typeof snap.isActive === 'boolean') a.isActive = snap.isActive;
      a.isDeleted = false;
      a.deletedAt = null;
      a.deletedBy = '';
      a.deleteReason = '';
      a.previousStateSnapshot = null;
      a.updatedAt = ts;
      restored.push({ entityType, entityId: a.id, label: a.title });
      appendPurgeAuditLog(store, {
        entityType,
        entityId: a.id,
        entityLabel: a.title,
        actionType: 'restore',
        actorId: actor.id,
        actorUsername: actor.username,
        actorLabel: actor.fullName || actor.username,
        reason: 'بازگرداندن از سطل بازیافت',
        secondaryConfirmed: false,
        confirmationPhrase: '',
        beforeSnapshot: { isDeleted: true },
        afterSnapshot: { isDeleted: false, isActive: a.isActive },
        removedFiles: [],
        status: 'success',
        errorMessage: '',
      });
      continue;
    }

    if (entityType === 'saved_location') {
      const l = store.savedLocations.find((item) => item.id === entityId);
      if (!l || !l.isDeleted) {
        errors.push({ entityType, entityId, detail: 'موقعیت مکانی در سطل بازیافت یافت نشد.' });
        continue;
      }
      l.isDeleted = false;
      l.deletedAt = null;
      l.deletedBy = '';
      l.deleteReason = '';
      l.previousStateSnapshot = null;
      l.updatedAt = ts;
      restored.push({ entityType, entityId: l.id, label: l.name });
      appendPurgeAuditLog(store, {
        entityType,
        entityId: l.id,
        entityLabel: l.name,
        actionType: 'restore',
        actorId: actor.id,
        actorUsername: actor.username,
        actorLabel: actor.fullName || actor.username,
        reason: 'بازگرداندن از سطل بازیافت',
        secondaryConfirmed: false,
        confirmationPhrase: '',
        beforeSnapshot: { isDeleted: true },
        afterSnapshot: { isDeleted: false },
        removedFiles: [],
        status: 'success',
        errorMessage: '',
      });
      continue;
    }

    if (entityType === 'ad_template') {
      const t = store.adTemplates.find((item) => item.id === entityId || item.key === entityId);
      if (!t || !t.isDeleted) {
        errors.push({ entityType, entityId, detail: 'قالب آگهی در سطل بازیافت یافت نشد.' });
        continue;
      }
      if (store.adTemplates.some((other) => other.id !== t.id && !other.isDeleted && other.key === t.key)) {
        errors.push({
          entityType,
          entityId: t.id,
          detail: `تداخل کلید قالب (${t.key}) با قالب فعال موجود وجود دارد.`,
          code: 'UNIQUE_CONFLICT',
        });
        continue;
      }
      const snap = t.previousStateSnapshot || {};
      if (typeof snap.isActive === 'boolean') t.isActive = snap.isActive;
      if (typeof snap.isDefault === 'boolean') t.isDefault = snap.isDefault;
      t.isDeleted = false;
      t.deletedAt = null;
      t.deletedBy = '';
      t.deleteReason = '';
      t.previousStateSnapshot = null;
      t.updatedAt = ts;
      const label = `${t.name} (${t.key})`;
      restored.push({ entityType, entityId: t.id, label });
      appendPurgeAuditLog(store, {
        entityType,
        entityId: t.id,
        entityLabel: label,
        actionType: 'restore',
        actorId: actor.id,
        actorUsername: actor.username,
        actorLabel: actor.fullName || actor.username,
        reason: 'بازگرداندن از سطل بازیافت',
        secondaryConfirmed: false,
        confirmationPhrase: '',
        beforeSnapshot: { isDeleted: true },
        afterSnapshot: { isDeleted: false },
        removedFiles: [],
        status: 'success',
        errorMessage: '',
      });
      continue;
    }

    if (entityType === 'coding_rule') {
      const c = store.prefixConfigs.find(
        (item) => item.id === entityId || item.prefix.toLowerCase() === entityId.toLowerCase(),
      );
      if (!c || !c.isDeleted) {
        errors.push({ entityType, entityId, detail: 'قانون کدگذاری در سطل بازیافت یافت نشد.' });
        continue;
      }
      const conflict = store.prefixConfigs.find(
        (other) =>
          other.id !== c.id &&
          !other.isDeleted &&
          (other.prefix.toUpperCase() === c.prefix.toUpperCase() ||
            other.category.toLowerCase() === c.category.toLowerCase()),
      );
      if (conflict) {
        errors.push({
          entityType,
          entityId: c.id,
          detail: `تداخل پیشوند یا دسته (${c.prefix}) با قانون فعال موجود وجود دارد.`,
          code: 'UNIQUE_CONFLICT',
        });
        continue;
      }
      const snap = c.previousStateSnapshot || {};
      if (typeof snap.isActive === 'boolean') c.isActive = snap.isActive;
      c.isDeleted = false;
      c.deletedAt = null;
      c.deletedBy = '';
      c.deleteReason = '';
      c.previousStateSnapshot = null;
      c.updatedAt = ts;
      const label = `${c.prefix} - ${c.title}`;
      restored.push({ entityType, entityId: c.id, label });
      appendPurgeAuditLog(store, {
        entityType,
        entityId: c.id,
        entityLabel: label,
        actionType: 'restore',
        actorId: actor.id,
        actorUsername: actor.username,
        actorLabel: actor.fullName || actor.username,
        reason: 'بازگرداندن از سطل بازیافت',
        secondaryConfirmed: false,
        confirmationPhrase: '',
        beforeSnapshot: { isDeleted: true },
        afterSnapshot: { isDeleted: false },
        removedFiles: [],
        status: 'success',
        errorMessage: '',
      });
    }
  }

  syncCatalogContextFromProperties(store);
  return { restored, errors };
}

export function permanentlyDeleteDataPurgeEntities(
  store: DataPurgeExpressStore,
  actor: DataPurgeActor,
  targets: DataPurgeTargetRef[],
  options: {
    secondaryConfirmed: boolean;
    confirmationPhrase: string;
    reason?: string;
    deletePhysicalFile: (filename: string) => boolean;
  },
) {
  const phrase = options.confirmationPhrase.trim();
  const cleanReason = (options.reason || '').trim() || 'حذف دائمی از بخش مدیریت پاک سازی اطلاعات';

  if (!options.secondaryConfirmed || !PERMANENT_CONFIRM_PHRASES.has(phrase)) {
    const first = targets[0];
    appendPurgeAuditLog(store, {
      entityType: first?.entityType || 'property',
      entityId: first?.entityId || 'batch',
      entityLabel: `${targets.length} مورد انتخابی`,
      actionType: 'permanent_delete',
      actorId: actor.id,
      actorUsername: actor.username,
      actorLabel: actor.fullName || actor.username,
      reason: cleanReason,
      secondaryConfirmed: Boolean(options.secondaryConfirmed),
      confirmationPhrase: phrase,
      beforeSnapshot: null,
      afterSnapshot: null,
      removedFiles: [],
      status: 'blocked',
      errorMessage: 'تایید ثانویه و عبارت «حذف دائمی» به درستی وارد نشده است.',
    });
    return {
      ok: false as const,
      statusCode: 400,
      detail: 'برای حذف دائمی، تایید هشدار و وارد کردن عبارت دقیق «حذف دائمی» الزامی است.',
      deleted: [],
      blocked: [],
    };
  }

  const deleted: Array<{
    entityType: DataPurgeEntityType;
    entityId: string;
    label: string;
    removedFiles: string[];
  }> = [];
  const blocked: Array<{
    entityType: DataPurgeEntityType;
    entityId: string;
    detail: string;
    dependencies?: DependencyCheckResult;
  }> = [];

  for (const target of targets) {
    const deps = analyzeDataPurgeDependencies(store, target.entityType, target.entityId);
    if (!deps) {
      blocked.push({
        entityType: target.entityType,
        entityId: target.entityId,
        detail: 'مورد انتخاب شده در پایگاه داده یافت نشد.',
      });
      continue;
    }
    if (!deps.isDeleted) {
      const msg = 'حذف دائمی فقط برای رکوردهایی مجاز است که ابتدا به سطل بازیافت منتقل شده باشند.';
      blocked.push({
        entityType: target.entityType,
        entityId: deps.entityId,
        detail: msg,
        dependencies: deps,
      });
      appendPurgeAuditLog(store, {
        entityType: target.entityType,
        entityId: deps.entityId,
        entityLabel: deps.entityLabel,
        actionType: 'permanent_delete',
        actorId: actor.id,
        actorUsername: actor.username,
        actorLabel: actor.fullName || actor.username,
        reason: cleanReason,
        secondaryConfirmed: true,
        confirmationPhrase: phrase,
        beforeSnapshot: null,
        afterSnapshot: null,
        removedFiles: [],
        status: 'blocked',
        errorMessage: msg,
      });
      continue;
    }
    if (!deps.canPermanentDelete || deps.blockingDependencies.length > 0) {
      const msg = deps.blockingDependencies.map((b) => b.title).join(' | ');
      blocked.push({
        entityType: target.entityType,
        entityId: deps.entityId,
        detail: msg,
        dependencies: deps,
      });
      appendPurgeAuditLog(store, {
        entityType: target.entityType,
        entityId: deps.entityId,
        entityLabel: deps.entityLabel,
        actionType: 'permanent_delete',
        actorId: actor.id,
        actorUsername: actor.username,
        actorLabel: actor.fullName || actor.username,
        reason: cleanReason,
        secondaryConfirmed: true,
        confirmationPhrase: phrase,
        beforeSnapshot: null,
        afterSnapshot: null,
        removedFiles: [],
        status: 'blocked',
        errorMessage: msg,
      });
      continue;
    }

    const removedFiles: string[] = [];
    let beforeSnapshot: Record<string, unknown> = {};

    if (target.entityType === 'property') {
      const idx = store.properties.findIndex((p) => p.id === deps.entityId);
      if (idx === -1) continue;
      const [prop] = store.properties.splice(idx, 1);
      beforeSnapshot = { id: prop.id, code: prop.code, title: prop.title, category: prop.category };
      delete store.propertyConfidentials[prop.id];
      delete store.propertyLocations[prop.id];

      const propCodeLower = prop.code.toLowerCase();
      const remainingMedia: StoredMediaForPurge[] = [];
      for (const m of store.media) {
        const ownedByProp =
          (m.propertyCode || '').trim().toLowerCase() === propCodeLower ||
          prop.images.some((img) => img.url === m.url) ||
          prop.videoUrl === m.url;
        if (!ownedByProp) {
          remainingMedia.push(m);
          continue;
        }
        const sharedElsewhere =
          isMediaUsedInCms(store, m.url).length > 0 ||
          store.properties.some(
            (other) =>
              other.images.some((img) => img.url === m.url) || other.videoUrl === m.url,
          );
        if (sharedElsewhere) {
          if ((m.propertyCode || '').trim().toLowerCase() === propCodeLower) {
            m.propertyCode = undefined;
          }
          remainingMedia.push(m);
          continue;
        }
        if (m.filename && options.deletePhysicalFile(m.filename)) {
          removedFiles.push(m.filename);
        }
      }
      store.media = remainingMedia;
    } else if (target.entityType === 'customer_request') {
      const idx = store.customerRequests.findIndex((r) => r.id === deps.entityId);
      if (idx === -1) continue;
      const [req] = store.customerRequests.splice(idx, 1);
      beforeSnapshot = {
        id: req.id,
        trackingCode: req.trackingCode,
        requesterName: req.requesterName,
      };
    } else if (target.entityType === 'media_asset') {
      const idx = store.media.findIndex((m) => m.id === deps.entityId);
      if (idx === -1) continue;
      const [m] = store.media.splice(idx, 1);
      beforeSnapshot = { id: m.id, title: m.title, url: m.url, filename: m.filename };
      if (m.filename && options.deletePhysicalFile(m.filename)) {
        removedFiles.push(m.filename);
      }
    } else if (target.entityType === 'announcement') {
      const idx = store.announcements.findIndex((a) => a.id === deps.entityId);
      if (idx === -1) continue;
      const [ann] = store.announcements.splice(idx, 1);
      beforeSnapshot = { id: ann.id, title: ann.title };
      store.announcementStates = store.announcementStates.filter((s) => s.messageId !== ann.id);
    } else if (target.entityType === 'saved_location') {
      const idx = store.savedLocations.findIndex((l) => l.id === deps.entityId);
      if (idx === -1) continue;
      const [loc] = store.savedLocations.splice(idx, 1);
      beforeSnapshot = { id: loc.id, name: loc.name };
    } else if (target.entityType === 'ad_template') {
      const idx = store.adTemplates.findIndex((t) => t.id === deps.entityId);
      if (idx === -1) continue;
      const [tmpl] = store.adTemplates.splice(idx, 1);
      beforeSnapshot = { id: tmpl.id, key: tmpl.key, name: tmpl.name };
    } else if (target.entityType === 'coding_rule') {
      const idx = store.prefixConfigs.findIndex((c) => c.id === deps.entityId);
      if (idx === -1) continue;
      const [cfg] = store.prefixConfigs.splice(idx, 1);
      beforeSnapshot = { id: cfg.id, prefix: cfg.prefix, title: cfg.title };
    }

    deleted.push({
      entityType: target.entityType,
      entityId: deps.entityId,
      label: deps.entityLabel,
      removedFiles,
    });
    appendPurgeAuditLog(store, {
      entityType: target.entityType,
      entityId: deps.entityId,
      entityLabel: deps.entityLabel,
      actionType: 'permanent_delete',
      actorId: actor.id,
      actorUsername: actor.username,
      actorLabel: actor.fullName || actor.username,
      reason: cleanReason,
      secondaryConfirmed: true,
      confirmationPhrase: phrase,
      beforeSnapshot,
      afterSnapshot: null,
      removedFiles,
      status: 'success',
      errorMessage: '',
    });
  }

  syncCatalogContextFromProperties(store);
  if (deleted.length === 0 && blocked.length > 0) {
    return {
      ok: false as const,
      statusCode: 409,
      detail: blocked[0].detail,
      deleted,
      blocked,
    };
  }
  return {
    ok: true as const,
    statusCode: 200,
    detail: `${deleted.length} مورد به صورت دائمی پاک سازی شد.`,
    deleted,
    blocked,
  };
}
