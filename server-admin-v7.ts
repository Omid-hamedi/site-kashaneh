import crypto from 'node:crypto';

export const ADMIN_CRUD_ACTIONS = ['view', 'create', 'edit', 'delete'] as const;
export type AdminCrudAction = (typeof ADMIN_CRUD_ACTIONS)[number];

export const ADMIN_ACTION_KEYS = [
  'publish_bot',
  'export_reports',
  'batch_media_delete',
  'manage_seo',
  'manage_proxies',
  'republish_messages',
  'assign_roles',
  'view_audit_logs',
  'permanent_purge_data',
] as const;
export type AdminStandaloneActionKey = (typeof ADMIN_ACTION_KEYS)[number];

export const ADMIN_SUBSECTION_CATALOG: Record<string, string[]> = {
  properties: ['create_property', 'edit_property', 'delete_property', 'change_status', 'export_list'],
  content: ['homepage_cms', 'about_contact_cms', 'media_archive', 'media_batch_delete', 'seo_settings'],
  settings: ['site_settings', 'seo_settings', 'commission_settings', 'android_app', 'system_logs'],
  bots: ['bot_config', 'bot_publish', 'external_proxies'],
  ad_templates: ['create_template', 'edit_template', 'delete_template', 'live_preview'],
  messages: ['create_message', 'edit_message', 'republish_message', 'delete_message'],
  visibility: ['toggle_visibility', 'reset_visibility'],
  map_settings: ['styles', 'display', 'tools', 'providers'],
  data_purge: ['soft_delete', 'restore', 'permanent_delete', 'audit_logs'],
};

export interface StoredGranularPermissions {
  crud?: Record<string, Partial<Record<AdminCrudAction, boolean>>>;
  actions?: Partial<Record<AdminStandaloneActionKey, boolean>>;
  subsections?: Record<string, Record<string, boolean>>;
}

export interface StoredAdminRole {
  id: string;
  key: string;
  name: string;
  description: string;
  permissions: string[];
  crudPermissions: Record<string, Record<AdminCrudAction, boolean>>;
  actionPermissions: Record<AdminStandaloneActionKey, boolean>;
  subsectionPermissions: Record<string, Record<string, boolean>>;
  isSystemDefault: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StoredPanelLayoutGroup {
  id: string;
  title: string;
  collapsed?: boolean;
}

export interface StoredAdminPanelPreference {
  adminId: string;
  pinnedDrawers: string[];
  layoutConfig: {
    order: string[];
    hiddenSections: string[];
    groups: StoredPanelLayoutGroup[];
    drawerGroups: Record<string, string>;
    panelBackgroundColor: string;
  };
  updatedAt: string;
}

export interface StoredRoleAuditLog {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  target: string;
  details: string;
}

export interface StoredSeoSettings {
  siteTitleTemplate: string;
  defaultTitle: string;
  defaultDescription: string;
  defaultKeywords: string[];
  ogSiteName: string;
  defaultOgTitle: string;
  defaultOgDescription: string;
  ogDefaultImage: string;
  propertyTitlePattern: string;
  propertyDescriptionPattern: string;
  defaultSchemaType: string;
  enableSchemaMarkup: boolean;
  enableCanonicalUrls: boolean;
  autoGenerateSitemap: boolean;
  robotsTxt: string;
  googleSiteVerification?: string;
  lastSitemapGeneratedAt: string;
  indexedUrlsCount: number;
  updatedAt: string;
}

export function createDefaultSeoSettings(now: string): StoredSeoSettings {
  return {
    siteTitleTemplate: '%s | املاک کاشانه',
    defaultTitle: 'املاک کاشانه | خرید، فروش، رهن و اجاره ملک در تبریز',
    defaultDescription:
      'جستجوی تخصصی املاک در تبریز و آذربایجان شرقی شامل آپارتمان، خانه حیاط دار، مغازه، باغ و ویلا، زمین و کلنگی و سوله و کارخانه.',
    defaultKeywords: [
      'خرید آپارتمان در تبریز',
      'فروش خانه در تبریز',
      'رهن و اجاره آپارتمان در تبریز',
      'خرید زمین در تبریز',
      'خرید و فروش ملک در آذربایجان شرقی',
      'مشاور املاک در تبریز',
      'املاک کاشانه',
    ],
    ogSiteName: 'املاک کاشانه',
    defaultOgTitle: 'املاک کاشانه | مرجع تخصصی املاک تبریز و آذربایجان شرقی',
    defaultOgDescription:
      'مشاهده فایل های تایید شده مسکونی، تجاری، باغ و ویلا در تبریز با اطلاعات شفاف و مشاوره تخصصی.',
    ogDefaultImage: '',
    propertyTitlePattern: '{deal} {category} {area} {district} {city} | کاشانه',
    propertyDescriptionPattern: '{deal} {category} {area} در محدوده {district} {city}. {price}.',
    defaultSchemaType: 'RealEstateListing',
    enableSchemaMarkup: true,
    enableCanonicalUrls: true,
    autoGenerateSitemap: true,
    robotsTxt:
      'User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /admin/login\nDisallow: /login\nDisallow: /register\nDisallow: /signup\nDisallow: /forgot-password\nDisallow: /reset-password\nDisallow: /favorites\nDisallow: /compare\nDisallow: /my-requests\nDisallow: /shared/\nDisallow: /api/\nSitemap: /sitemap.xml',
    googleSiteVerification: '',
    lastSitemapGeneratedAt: now,
    indexedUrlsCount: 24,
    updatedAt: now,
  };
}

function buildDefaultCrudForKeys(
  enabledKeys: string[],
  allowDelete = true,
  allowWrite = true,
): Record<string, Record<AdminCrudAction, boolean>> {
  const map: Record<string, Record<AdminCrudAction, boolean>> = {};
  const set = new Set(enabledKeys);
  for (const key of set) {
    map[key] = {
      view: true,
      create: allowWrite,
      edit: allowWrite,
      delete: allowWrite && allowDelete,
    };
  }
  return map;
}

export function buildEmptyActionMap(defaultValue = false): Record<AdminStandaloneActionKey, boolean> {
  return {
    publish_bot: defaultValue,
    export_reports: defaultValue,
    batch_media_delete: defaultValue,
    manage_seo: defaultValue,
    manage_proxies: defaultValue,
    republish_messages: defaultValue,
    assign_roles: defaultValue,
    view_audit_logs: defaultValue,
    permanent_purge_data: defaultValue,
  };
}

export function ensureDefaultAdminRoles(existing: StoredAdminRole[] | undefined, now: string): StoredAdminRole[] {
  const list = Array.isArray(existing) ? [...existing] : [];
  const seeds: StoredAdminRole[] = [
    {
      id: 'role-sys-property-manager',
      key: 'property_manager',
      name: 'مدیر فایل ها و آگهی ها',
      description: 'دسترسی کامل به ثبت، ویرایش، رسانه ها، قالب های آگهی و مکان های ذخیره شده بدون دسترسی امنیتی مدیر اصلی.',
      permissions: ['overview', 'properties', 'saved_locations', 'coding', 'ad_templates', 'requests', 'panel_layout'],
      crudPermissions: buildDefaultCrudForKeys(
        ['overview', 'properties', 'saved_locations', 'coding', 'ad_templates', 'requests', 'panel_layout'],
        true,
        true,
      ),
      actionPermissions: {
        ...buildEmptyActionMap(false),
        publish_bot: true,
        export_reports: true,
      },
      subsectionPermissions: {
        properties: { create_property: true, edit_property: true, delete_property: true, change_status: true, export_list: true },
        ad_templates: { create_template: true, edit_template: true, delete_template: false, live_preview: true },
      },
      isSystemDefault: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'role-sys-seo-content',
      key: 'seo_content_specialist',
      name: 'کارشناس سئو و محتوا',
      description: 'مدیریت سئو سایت و املاک، آرشیو عکس و ویدیو، صفحات درباره ما و تماس و اطلاعیه ها.',
      permissions: ['overview', 'content', 'messages', 'visibility', 'settings', 'ad_templates', 'panel_layout'],
      crudPermissions: buildDefaultCrudForKeys(
        ['overview', 'content', 'messages', 'visibility', 'settings', 'ad_templates', 'panel_layout'],
        false,
        true,
      ),
      actionPermissions: {
        ...buildEmptyActionMap(false),
        manage_seo: true,
        republish_messages: true,
      },
      subsectionPermissions: {
        content: { homepage_cms: true, about_contact_cms: true, media_archive: true, media_batch_delete: false, seo_settings: true },
        settings: { site_settings: false, seo_settings: true, commission_settings: false, android_app: false, system_logs: false },
      },
      isSystemDefault: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'role-sys-advisor-viewer',
      key: 'advisor_viewer',
      name: 'مشاور املاک (مشاهده و هماهنگی)',
      description: 'مشاهده فایل ها، گزارش بازدیدها و پیش نمایش آگهی ها بدون امکان حذف فایل یا تغییر تنظیمات.',
      permissions: ['overview', 'properties', 'reports', 'ad_templates', 'panel_layout'],
      crudPermissions: buildDefaultCrudForKeys(['overview', 'properties', 'reports', 'ad_templates', 'panel_layout'], false, false),
      actionPermissions: buildEmptyActionMap(false),
      subsectionPermissions: {
        properties: { create_property: false, edit_property: false, delete_property: false, change_status: false, export_list: false },
        ad_templates: { create_template: false, edit_template: false, delete_template: false, live_preview: true },
      },
      isSystemDefault: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  for (const seed of seeds) {
    if (!list.some((r) => r.key === seed.key || r.id === seed.id)) {
      list.push(seed);
    }
  }
  return list;
}

export function sanitizeCrudMatrix(
  raw: unknown,
  allowedPermissionKeys: readonly string[],
): Record<string, Record<AdminCrudAction, boolean>> {
  const allowed = new Set(allowedPermissionKeys);
  const out: Record<string, Record<AdminCrudAction, boolean>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!allowed.has(key) || !val || typeof val !== 'object') continue;
    const rec = val as Record<string, unknown>;
    out[key] = {
      view: Boolean(rec.view),
      create: Boolean(rec.create),
      edit: Boolean(rec.edit),
      delete: Boolean(rec.delete),
    };
  }
  return out;
}

export function normalizeRoleNameForCompare(name: string): string {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ی')
    .toLowerCase();
}

export function sanitizeActionPermissions(raw: unknown): Record<AdminStandaloneActionKey, boolean> {
  const out = buildEmptyActionMap(false);
  if (!raw) return out;
  if (Array.isArray(raw)) {
    const selected = new Set(raw.map((x) => String(x || '').trim()));
    for (const key of ADMIN_ACTION_KEYS) {
      out[key] = selected.has(key);
    }
    return out;
  }
  if (typeof raw !== 'object') return out;
  const rec = raw as Record<string, unknown>;
  for (const key of ADMIN_ACTION_KEYS) {
    if (key in rec) {
      out[key] = Boolean(rec[key]);
    }
  }
  return out;
}

export function sanitizeSubsectionPermissions(raw: unknown): Record<string, Record<string, boolean>> {
  const out: Record<string, Record<string, boolean>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [mod, subs] of Object.entries(raw as Record<string, unknown>)) {
    const catalogList = ADMIN_SUBSECTION_CATALOG[mod];
    if (!catalogList || !subs) continue;
    const modOut: Record<string, boolean> = {};
    if (Array.isArray(subs)) {
      const selected = new Set(subs.map((x) => String(x || '').trim()));
      for (const subKey of catalogList) {
        modOut[subKey] = selected.has(subKey);
      }
    } else if (typeof subs === 'object') {
      for (const subKey of catalogList) {
        if (subKey in (subs as Record<string, unknown>)) {
          modOut[subKey] = Boolean((subs as Record<string, unknown>)[subKey]);
        }
      }
    }
    if (Object.keys(modOut).length > 0) out[mod] = modOut;
  }
  return out;
}

export interface ExpressEffectiveRbac {
  customRoleId: string | null;
  customRoleName: string | null;
  permissions: string[];
  crudPermissions: Record<string, Record<AdminCrudAction, boolean>>;
  actionPermissions: Record<AdminStandaloneActionKey, boolean>;
  subsectionPermissions: Record<string, Record<string, boolean>>;
}

export function resolveExpressAdminRbac(
  account: {
    isPrimaryAdmin: boolean;
    role: string;
    permissions: string[];
    customRoleId?: string | null;
    granularPermissions?: StoredGranularPermissions;
  },
  roles: StoredAdminRole[],
  allPermissionKeys: readonly string[],
): ExpressEffectiveRbac {
  if (account.isPrimaryAdmin || account.role === 'super_admin') {
    const fullCrud: Record<string, Record<AdminCrudAction, boolean>> = {};
    for (const k of allPermissionKeys) {
      fullCrud[k] = { view: true, create: true, edit: true, delete: true };
    }
    const fullSubs: Record<string, Record<string, boolean>> = {};
    for (const [mod, items] of Object.entries(ADMIN_SUBSECTION_CATALOG)) {
      fullSubs[mod] = Object.fromEntries(items.map((s) => [s, true]));
    }
    return {
      customRoleId: null,
      customRoleName: 'مدیر اصلی کل سامانه',
      permissions: [...allPermissionKeys],
      crudPermissions: fullCrud,
      actionPermissions: buildEmptyActionMap(true),
      subsectionPermissions: fullSubs,
    };
  }

  const assignedRole =
    account.customRoleId
      ? roles.find((r) => (r.id === account.customRoleId || r.key === account.customRoleId) && r.isActive)
      : undefined;

  const permSet = new Set<string>(account.permissions || []);
  if (assignedRole) {
    for (const p of assignedRole.permissions) {
      permSet.add(p);
    }
  }
  // Authenticated admins always have panel_layout for personalizing permitted sidebar items
  permSet.add('panel_layout');
  const permissions = allPermissionKeys.filter((k) => permSet.has(k));

  const crudPermissions: Record<string, Record<AdminCrudAction, boolean>> = {};
  const overrideCrud = account.granularPermissions?.crud || {};
  for (const key of permissions) {
    const roleCrud = assignedRole?.crudPermissions?.[key];
    const userCrud = overrideCrud[key];
    // Backward compatibility: if neither role nor user override sets explicit CRUD, allow all 4 on granted drawers
    const baseView = roleCrud ? Boolean(roleCrud.view) : true;
    const baseCreate = roleCrud ? Boolean(roleCrud.create) : true;
    const baseEdit = roleCrud ? Boolean(roleCrud.edit) : true;
    const baseDelete = roleCrud ? Boolean(roleCrud.delete) : true;
    crudPermissions[key] = {
      view: userCrud?.view !== undefined ? Boolean(userCrud.view) : baseView,
      create: userCrud?.create !== undefined ? Boolean(userCrud.create) : baseCreate,
      edit: userCrud?.edit !== undefined ? Boolean(userCrud.edit) : baseEdit,
      delete: userCrud?.delete !== undefined ? Boolean(userCrud.delete) : baseDelete,
    };
  }

  const actionPermissions = buildEmptyActionMap(false);
  const overrideActions = account.granularPermissions?.actions || {};
  for (const act of ADMIN_ACTION_KEYS) {
    if (act in overrideActions && overrideActions[act] !== undefined) {
      actionPermissions[act] = Boolean(overrideActions[act]);
    } else if (assignedRole && act in assignedRole.actionPermissions) {
      actionPermissions[act] = Boolean(assignedRole.actionPermissions[act]);
    } else {
      // Legacy compatibility defaults tied to drawer grants when no custom role restrictions apply
      if (act === 'publish_bot' && permSet.has('bots')) actionPermissions[act] = true;
      if (act === 'manage_seo' && (permSet.has('settings') || permSet.has('content'))) actionPermissions[act] = true;
      if (act === 'manage_proxies' && permSet.has('bots')) actionPermissions[act] = true;
      if (act === 'republish_messages' && permSet.has('messages')) actionPermissions[act] = true;
      if (act === 'export_reports' && permSet.has('reports')) actionPermissions[act] = true;
      if (act === 'batch_media_delete' && (permSet.has('content') || permSet.has('properties'))) {
        actionPermissions[act] = true;
      }
    }
  }

  const subsectionPermissions: Record<string, Record<string, boolean>> = {};
  const overrideSubs = account.granularPermissions?.subsections || {};
  for (const [mod, items] of Object.entries(ADMIN_SUBSECTION_CATALOG)) {
    const modGrant = permSet.has(mod);
    subsectionPermissions[mod] = {};
    for (const sub of items) {
      const ov = overrideSubs[mod]?.[sub];
      const rv = assignedRole?.subsectionPermissions?.[mod]?.[sub];
      subsectionPermissions[mod][sub] =
        ov !== undefined ? Boolean(ov) : rv !== undefined ? Boolean(rv) : modGrant;
    }
  }

  return {
    customRoleId: assignedRole ? assignedRole.id : null,
    customRoleName: assignedRole ? assignedRole.name : null,
    permissions,
    crudPermissions,
    actionPermissions,
    subsectionPermissions,
  };
}

export function normalizePanelBackgroundColor(
  raw: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, value: '' };
  const val = String(raw).trim();
  if (!val) return { ok: true, value: '' };
  const match = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.exec(val);
  if (!match) {
    return {
      ok: false,
      error: 'کد رنگ پس زمینه پنل نامعتبر است. لطفا کد HEX معتبر مثل #F3F5F7 وارد کنید.',
    };
  }
  const body =
    match[1].length === 3
      ? match[1]
          .split('')
          .map((c) => c + c)
          .join('')
      : match[1];
  return { ok: true, value: `#${body.toUpperCase()}` };
}

export function createDefaultPanelPreference(adminId: string, now: string): StoredAdminPanelPreference {
  return {
    adminId,
    pinnedDrawers: [],
    layoutConfig: {
      order: [],
      hiddenSections: [],
      groups: [],
      drawerGroups: {},
      panelBackgroundColor: '',
    },
    updatedAt: now,
  };
}

export function sanitizePanelPreferencePatch(
  current: StoredAdminPanelPreference,
  body: Record<string, unknown>,
  now: string,
): StoredAdminPanelPreference {
  const existingColorCheck = normalizePanelBackgroundColor(current.layoutConfig?.panelBackgroundColor);
  const next: StoredAdminPanelPreference = {
    adminId: current.adminId,
    pinnedDrawers: [...current.pinnedDrawers],
    layoutConfig: {
      order: [...current.layoutConfig.order],
      hiddenSections: [...current.layoutConfig.hiddenSections],
      groups: current.layoutConfig.groups.map((g) => ({ ...g })),
      drawerGroups: { ...current.layoutConfig.drawerGroups },
      panelBackgroundColor: existingColorCheck.ok ? existingColorCheck.value : '',
    },
    updatedAt: now,
  };

  const rawPinned = body.pinnedDrawers ?? body.pinned_drawers;
  if (Array.isArray(rawPinned)) {
    const seen = new Set<string>();
    next.pinnedDrawers = [];
    for (const item of rawPinned) {
      const val = String(item || '').trim();
      if (val && val.startsWith('/admin') && !seen.has(val)) {
        seen.add(val);
        next.pinnedDrawers.push(val);
      }
    }
  }

  const rawLayout = (body.layoutConfig ?? body.layout_config) as Record<string, unknown> | undefined;
  if (rawLayout && typeof rawLayout === 'object') {
    if (Array.isArray(rawLayout.order)) {
      const seen = new Set<string>();
      next.layoutConfig.order = [];
      for (const item of rawLayout.order) {
        const val = String(item || '').trim();
        if (val && val.startsWith('/admin') && !seen.has(val)) {
          seen.add(val);
          next.layoutConfig.order.push(val);
        }
      }
    }
    const rawHidden = rawLayout.hiddenSections ?? rawLayout.hidden_sections;
    if (Array.isArray(rawHidden)) {
      const seen = new Set<string>();
      next.layoutConfig.hiddenSections = [];
      for (const item of rawHidden) {
        const val = String(item || '').trim();
        // Safeguard: NEVER allow hiding panel-layout itself
        if (
          val &&
          val.startsWith('/admin') &&
          val !== '/admin/panel-layout' &&
          val !== 'panel_layout' &&
          !seen.has(val)
        ) {
          seen.add(val);
          next.layoutConfig.hiddenSections.push(val);
        }
      }
    }
    if (Array.isArray(rawLayout.groups)) {
      const cleanGroups: StoredPanelLayoutGroup[] = [];
      const seenIds = new Set<string>();
      for (const g of rawLayout.groups) {
        if (!g || typeof g !== 'object') continue;
        const rec = g as Record<string, unknown>;
        const id = String(rec.id || '').trim() || `grp-${crypto.randomUUID().slice(0, 6)}`;
        const title = String(rec.title || '').trim().slice(0, 60);
        if (!title || seenIds.has(id)) continue;
        seenIds.add(id);
        cleanGroups.push({ id, title, collapsed: Boolean(rec.collapsed) });
      }
      next.layoutConfig.groups = cleanGroups.slice(0, 16);
    }
    const rawDrawerGroups = rawLayout.drawerGroups ?? rawLayout.drawer_groups;
    if (rawDrawerGroups && typeof rawDrawerGroups === 'object') {
      const validGroupIds = new Set(next.layoutConfig.groups.map((g) => g.id));
      const cleanMap: Record<string, string> = {};
      for (const [route, gid] of Object.entries(rawDrawerGroups as Record<string, unknown>)) {
        const gStr = String(gid || '').trim();
        if (route.startsWith('/admin') && gStr && validGroupIds.has(gStr)) {
          cleanMap[route] = gStr;
        }
      }
      next.layoutConfig.drawerGroups = cleanMap;
    }
    if ('panelBackgroundColor' in rawLayout || 'panel_background_color' in rawLayout) {
      const rawColor =
        'panelBackgroundColor' in rawLayout
          ? rawLayout.panelBackgroundColor
          : rawLayout.panel_background_color;
      const checked = normalizePanelBackgroundColor(rawColor);
      if (checked.ok) {
        next.layoutConfig.panelBackgroundColor = checked.value;
      }
    }
  }

  return next;
}

const DEAL_LABEL_FA: Record<string, string> = {
  sale: 'فروش',
  presale: 'پیش فروش',
  rent: 'رهن و اجاره',
  mortgage: 'رهن کامل',
  partnership: 'مشارکت در ساخت',
};

const CAT_LABEL_FA: Record<string, string> = {
  apartment: 'آپارتمان',
  courtyard: 'حیاط و خانه ویلایی',
  shop: 'مغازه و تجاری',
  villa_garden: 'باغ و ویلا',
  land: 'زمین و کلنگی',
  industrial: 'سوله و صنعتی',
};

function formatTomanPlain(val: unknown): string {
  const n = Number(val || 0);
  if (!Number.isFinite(n) || n <= 0) return 'توافقی';
  return `${Math.round(n).toLocaleString('en-US')} تومان`;
}

export function analyzeExpressSeo(
  body: Record<string, unknown>,
  catalogRows: Array<{
    id?: string;
    code?: string;
    title?: string;
    slug?: string;
    seoTitle?: string;
    seoDescription?: string;
    description?: string;
  }>,
) {
  const cleanTitle = String(body.title ?? body.seoTitle ?? body.seo_title ?? '').trim();
  const cleanDesc = String(body.description ?? body.seoDescription ?? body.seo_description ?? '').trim();
  const cleanSlug = String(body.slug ?? '').trim();
  const rawKws = body.keywords ?? body.seoKeywords ?? body.seo_keywords;
  const cleanKeywords: string[] = Array.isArray(rawKws)
    ? rawKws.map((k) => String(k || '').trim()).filter(Boolean)
    : typeof rawKws === 'string'
      ? rawKws
          .split(/[،,]/)
          .map((k) => k.trim())
          .filter(Boolean)
      : [];
  const cleanOgTitle = String(body.ogTitle ?? body.og_title ?? '').trim();
  const cleanOgDesc = String(body.ogDescription ?? body.og_description ?? '').trim();
  const cleanOgImg = String(body.ogImageUrl ?? body.og_image_url ?? '').trim();
  const schemaType = String(body.schemaType ?? body.schema_type ?? 'RealEstateListing').trim() || 'RealEstateListing';
  const schemaEnabled = body.schemaEnabled !== false && body.schema_enabled !== false;
  const canonicalUrl = String(body.canonicalUrl ?? body.canonical_url ?? '').trim();
  const contentText = String(body.contentText ?? body.content_text ?? '').trim();
  const propertyId = String(body.propertyId ?? body.property_id ?? '').trim();
  const propertyCode = String(body.propertyCode ?? body.property_code ?? body.code ?? '').trim();

  const rawImgs = Array.isArray(body.images) ? (body.images as Array<Record<string, unknown>>) : [];

  const checks: Array<{
    id: string;
    label: string;
    passed: boolean;
    points: number;
    max_points: number;
    suggestion: string;
  }> = [];

  const tLen = cleanTitle.length;
  let tPts = 0;
  let tOk = false;
  let tMsg = 'عنوان سئو وارد نشده است.';
  if (tLen >= 30 && tLen <= 65) {
    tPts = 15;
    tOk = true;
    tMsg = 'طول عنوان سئو استاندارد (۳۰ تا ۶۵ کاراکتر) است.';
  } else if ((tLen >= 15 && tLen < 30) || (tLen > 65 && tLen <= 80)) {
    tPts = 9;
    tMsg = `طول عنوان (${tLen} کاراکتر) نزدیک به بازه استاندارد ۳۰ تا ۶۵ کاراکتر تنظیم شود.`;
  } else if (tLen > 0) {
    tPts = 4;
    tMsg = `طول عنوان (${tLen} کاراکتر) خیلی کوتاه یا بیش از حد طولانی است.`;
  }
  checks.push({ id: 'title_length', label: 'طول استاندارد عنوان سئو', passed: tOk, points: tPts, max_points: 15, suggestion: tMsg });

  const dLen = cleanDesc.length;
  let dPts = 0;
  let dOk = false;
  let dMsg = 'توضیحات متا (Meta Description) ثبت نشده است.';
  if (dLen >= 110 && dLen <= 165) {
    dPts = 15;
    dOk = true;
    dMsg = 'توضیحات متا در بازه استاندارد ۱۱۰ تا ۱۶۵ کاراکتر است.';
  } else if ((dLen >= 60 && dLen < 110) || (dLen > 165 && dLen <= 220)) {
    dPts = 9;
    dMsg = `توضیحات متا (${dLen} کاراکتر) بهتر است بین ۱۱۰ تا ۱۶۵ کاراکتر باشد.`;
  } else if (dLen > 0) {
    dPts = 4;
    dMsg = `توضیحات متا (${dLen} کاراکتر) کوتاه است یا در نتایج گوگل بریده می شود.`;
  }
  checks.push({ id: 'description_length', label: 'طول استاندارد توضیحات متا', passed: dOk, points: dPts, max_points: 15, suggestion: dMsg });

  let kPts = 0;
  let kOk = false;
  let kMsg = 'حداقل ۲ تا ۵ کلیدواژه سئو اضافه کنید.';
  if (cleanKeywords.length >= 3) {
    kPts = 10;
    kOk = true;
    kMsg = `${cleanKeywords.length} کلیدواژه هدفمند تعریف شده است.`;
  } else if (cleanKeywords.length >= 1) {
    kPts = 6;
    kMsg = 'توصیه می شود حداقل ۳ کلیدواژه مرتبط تعریف کنید.';
  }
  checks.push({ id: 'keywords_count', label: 'کلیدواژه های سئو', passed: kOk, points: kPts, max_points: 10, suggestion: kMsg });

  const haystack = `${cleanTitle} ${cleanDesc} ${contentText}`.toLowerCase();
  const matchedKws = cleanKeywords.filter((kw) => haystack.includes(kw.toLowerCase()));
  const primaryKw = cleanKeywords[0] || '';
  const inTitle = Boolean(primaryKw && cleanTitle.toLowerCase().includes(primaryKw.toLowerCase()));
  const inDesc = Boolean(primaryKw && cleanDesc.toLowerCase().includes(primaryKw.toLowerCase()));
  let kpPts = 0;
  let kpOk = false;
  let kpMsg = 'ابتدا کلیدواژه اصلی را مشخص کنید تا حضور آن سنجیده شود.';
  if (cleanKeywords.length > 0 && inTitle && inDesc) {
    kpPts = 10;
    kpOk = true;
    kpMsg = 'کلیدواژه اصلی هم در عنوان و هم در توضیحات متا حضور دارد.';
  } else if (matchedKws.length > 0) {
    kpPts = 6;
    kpMsg = 'کلیدواژه اصلی را هم در عنوان سئو و هم در توضیحات متا بیاورید.';
  } else if (cleanKeywords.length > 0) {
    kpPts = 2;
    kpMsg = 'کلیدواژه های انتخابی در متن عنوان و توضیحات دیده نمی شوند.';
  }
  checks.push({ id: 'keyword_presence', label: 'حضور کلیدواژه اصلی در متا', passed: kpOk, points: kpPts, max_points: 10, suggestion: kpMsg });

  const slugHasBadChars = Boolean(cleanSlug && /[\s?#&/\\]/.test(cleanSlug));
  let sPts = 0;
  let sOk = false;
  let sMsg = 'نشانی URL اختصاصی (Slug) ثبت نشده است.';
  if (cleanSlug && !slugHasBadChars && cleanSlug.length >= 3) {
    sPts = 10;
    sOk = true;
    sMsg = 'نشانی یکتای URL (Slug) تمیز و خوانا است.';
  } else if (cleanSlug) {
    sPts = 4;
    sMsg = 'در Slug نباید فاصله یا کاراکترهای خاص وجود داشته باشد (فقط خط تیره و حروف).';
  }
  checks.push({ id: 'slug_quality', label: 'ساختار استاندارد Slug', passed: sOk, points: sPts, max_points: 10, suggestion: sMsg });

  const ogParts = [Boolean(cleanOgTitle || cleanTitle), Boolean(cleanOgDesc || cleanDesc), Boolean(cleanOgImg)].filter(Boolean).length;
  let ogPts = 2;
  let ogOk = false;
  let ogMsg = 'تنظیمات Open Graph ناقص است.';
  if (ogParts === 3) {
    ogPts = 10;
    ogOk = true;
    ogMsg = 'عنوان، توضیح و تصویر Open Graph برای اشتراک گذاری کامل است.';
  } else if (ogParts >= 2) {
    ogPts = 6;
    ogMsg = 'برای نمایش بهتر در تلگرام و شبکه های اجتماعی تصویر یا عنوان OG را تکمیل کنید.';
  }
  checks.push({ id: 'open_graph', label: 'کارت اشتراک گذاری Open Graph', passed: ogOk, points: ogPts, max_points: 10, suggestion: ogMsg });

  const scOk = Boolean(schemaEnabled && schemaType);
  checks.push({
    id: 'schema_markup',
    label: 'داده ساختاریافته Schema.org',
    passed: scOk,
    points: scOk ? 10 : 0,
    max_points: 10,
    suggestion: scOk ? `نشانه گذاری ساختاریافته Schema (${schemaType}) فعال است.` : 'Schema Markup برای نمایش غنی گوگل فعال شود.',
  });

  const totalImgs = rawImgs.length;
  const withAlt = rawImgs.filter((img) => {
    const alt = String(img?.alt ?? img?.alt_text ?? '').trim();
    return Boolean(alt && alt !== 'تصویر ملک');
  }).length;
  let altPts = 5;
  let altOk = false;
  let altMsg = 'تصویری برای ارزیابی متن جایگزین (Alt) وجود ندارد.';
  if (totalImgs > 0) {
    if (withAlt === totalImgs) {
      altPts = 10;
      altOk = true;
      altMsg = `هر ${totalImgs} تصویر دارای متن Alt توصیفی هستند.`;
    } else {
      altPts = Math.max(2, Math.round((withAlt / totalImgs) * 10));
      altMsg = `${totalImgs - withAlt} تصویر از ${totalImgs} تصویر فاقد متن Alt توصیفی است.`;
    }
  }
  checks.push({ id: 'image_alt_coverage', label: 'پوشش متن Alt تصاویر', passed: altOk, points: altPts, max_points: 10, suggestion: altMsg });

  const duplicates: Array<{ field: string; code: string; matchTitle: string; message: string }> = [];
  const titleNorm = cleanTitle.toLowerCase();
  const descNorm = cleanDesc.toLowerCase();
  const slugNorm = cleanSlug.toLowerCase();

  for (const row of catalogRows) {
    const rId = String(row.id || '');
    const rCode = String(row.code || '');
    if ((propertyId && rId === propertyId) || (propertyCode && rCode.toLowerCase() === propertyCode.toLowerCase())) {
      continue;
    }
    const rTitle = String(row.seoTitle || row.title || '').trim().toLowerCase();
    const rDesc = String(row.seoDescription || row.description || '').trim().toLowerCase();
    const rSlug = String(row.slug || '').trim().toLowerCase();
    if (titleNorm && rTitle === titleNorm) {
      duplicates.push({ field: 'title', code: rCode, matchTitle: String(row.title || ''), message: `عنوان تکراری با ملک ${rCode}` });
    }
    if (descNorm && descNorm.length >= 30 && rDesc === descNorm) {
      duplicates.push({ field: 'description', code: rCode, matchTitle: String(row.title || ''), message: `توضیحات متا تکراری با ملک ${rCode}` });
    }
    if (slugNorm && rSlug === slugNorm) {
      duplicates.push({ field: 'slug', code: rCode, matchTitle: String(row.title || ''), message: `نشانی Slug تکراری با ملک ${rCode}` });
    }
  }

  const dupOk = duplicates.length === 0;
  checks.push({
    id: 'uniqueness',
    label: 'یکتا بودن عنوان، متا و Slug',
    passed: dupOk,
    points: dupOk ? 10 : 0,
    max_points: 10,
    suggestion: dupOk ? 'عنوان، توضیحات و Slug در مقایسه با سایر آگهی ها یکتا است.' : `${duplicates.length} مورد تکراری در مقایسه با سایر فایل ها شناسایی شد.`,
  });

  const totalScore = Math.max(0, Math.min(100, checks.reduce((acc, item) => acc + item.points, 0)));
  const combinedWords = `${cleanDesc} ${contentText}`.trim().split(/\s+/).filter(Boolean);
  const wordCount = combinedWords.length;
  let kwDensity = 0;
  if (primaryKw && wordCount > 0) {
    const escaped = primaryKw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matches = `${cleanDesc} ${contentText}`.toLowerCase().match(new RegExp(escaped.toLowerCase(), 'g'));
    kwDensity = matches ? Number(((matches.length / wordCount) * 100).toFixed(2)) : 0;
  }

  return {
    score: totalScore,
    grade: totalScore >= 80 ? 'excellent' : totalScore >= 55 ? 'good' : 'needs_work',
    title_length: tLen,
    description_length: dLen,
    word_count: wordCount,
    keyword_count: cleanKeywords.length,
    primary_keyword_density: kwDensity,
    images_total: totalImgs,
    images_with_alt: withAlt,
    duplicate_issues: duplicates.slice(0, 20),
    checks,
    canonical_effective: canonicalUrl,
  };
}

export function suggestExpressPropertySeo(body: Record<string, unknown>) {
  const title = String(body.title ?? '').trim();
  const category = String(body.category ?? 'apartment').trim();
  const dealType = String(body.dealType ?? body.deal_type ?? 'sale').trim();
  const city = String(body.city ?? 'تبریز').trim() || 'تبریز';
  const district = String(body.district ?? '').trim();
  const code = String(body.code ?? '').trim();
  const sizeVal = Math.round(Number(body.area || body.landArea || body.land_area || 0));

  const catLabel = CAT_LABEL_FA[category] || 'ملک';
  const dealLabel = DEAL_LABEL_FA[dealType] || 'معامله';
  const sizePart = sizeVal > 0 ? `${sizeVal} متری` : '';

  const priceText =
    dealType === 'mortgage'
      ? `رهن کامل ${formatTomanPlain(body.deposit)}`
      : dealType === 'rent'
        ? `ودیعه ${formatTomanPlain(body.deposit)} و اجاره ${formatTomanPlain(body.monthlyRent ?? body.monthly_rent)}`
        : `قیمت ${formatTomanPlain(body.price)}`;

  let suggestedTitle = `${dealLabel} ${catLabel} ${sizePart} ${district ? `در ${district}` : ''} ${city} | کاشانه`
    .replace(/\s+/g, ' ')
    .trim();
  if (suggestedTitle.length > 65 && title) {
    suggestedTitle = `${title.slice(0, 48)} | املاک کاشانه`;
  }

  const suggestedDesc = `${dealLabel} ${catLabel} ${sizePart} در محدوده ${district || city} ${city}${
    code ? ` با کد ${code}` : ''
  }. ${priceText}. مشاهده تصاویر واقعی، مشخصات فنی و هماهنگی بازدید در املاک کاشانه.`
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);

  const slugParts = [dealType, category, sizeVal > 0 ? String(sizeVal) : '', code.toLowerCase()].filter(Boolean);
  const suggestedSlug = slugParts.join('-') || 'kashaneh-property';

  const keywords = [
    `${dealLabel} ${catLabel} ${city}`,
    district ? `${catLabel} ${district}` : `${catLabel} ${city}`,
    `املاک کاشانه ${city}`,
    `${dealLabel} ملک ${district || city}`,
  ]
    .map((k) => k.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  return {
    seo_title: suggestedTitle,
    seo_description: suggestedDesc,
    seo_keywords: keywords,
    slug: suggestedSlug,
    og_title: suggestedTitle,
    og_description: suggestedDesc,
    schema_type: 'RealEstateListing',
  };
}
