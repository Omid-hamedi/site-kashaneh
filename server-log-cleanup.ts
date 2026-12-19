import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';

export type LogCleanupInterval = 'weekly' | 'monthly' | 'yearly';

export interface LogCleanupSettings {
  autoCleanupEnabled: boolean;
  interval: LogCleanupInterval;
  batchSize: number;
  protectSecurityLogs: boolean;
  securityLogsRetentionMonths: number;
  lastRunAt: string | null;
  lastRunStatus: 'never' | 'success' | 'partial' | 'error';
  lastDeletedCount: number;
  nextScheduledRunAt: string | null;
  updatedAt: string;
}

export interface LogCleanupRunRecord {
  id: string;
  triggerType: 'manual' | 'scheduled';
  interval: LogCleanupInterval;
  cutoffDate: string;
  actorUsername: string;
  actorLabel: string;
  status: 'success' | 'partial' | 'error';
  totalDeleted: number;
  breakdown: Record<string, number>;
  securityLogsDeleted: number;
  durationMs: number;
  errorDetails: string;
  createdAt: string;
}

export interface LogCleanupStoreRef {
  usageLogs: Array<{ id?: string; createdAt?: string; timestamp?: string }>;
  idempotencyRecords: Array<{ id?: string; createdAt?: string }>;
  adTemplateAuditLogs: Array<{ id?: string; createdAt?: string; timestamp?: string }>;
  userLoginEvents: Array<{ id?: string; createdAt?: string; timestamp?: string }>;
  smsIrState?: {
    messageLogs?: Array<{ id?: string; createdAt?: string; sentAt?: string }>;
  };
  externalConnections?: {
    events?: Array<{ id?: string; createdAt?: string; timestamp?: string }>;
  };
  logCleanupSettings?: LogCleanupSettings;
  logCleanupRuns?: LogCleanupRunRecord[];
}

export interface LogCleanupExpressContext {
  getStore: () => LogCleanupStoreRef;
  saveStore: () => void;
  authorizeAdmin: (
    req: Request,
    res: Response,
    requiredPermissions: string | string[],
    options?: { crudAction?: 'view' | 'create' | 'edit' | 'delete' | false },
  ) => { account: { id: string; username: string; fullName: string; isPrimaryAdmin?: boolean } } | null;
}

const VALID_INTERVALS: LogCleanupInterval[] = ['weekly', 'monthly', 'yearly'];

export const PROTECTED_ENTITIES_LIST = [
  { key: 'admin_accounts', label: 'حساب های مدیران و کاربران سامانه', reason: 'حفظ دسترسی و هویت کاربران' },
  { key: 'properties', label: 'املاک، تصاویر، موقعیت ها و فایل های فعال', reason: 'داده های اصلی کسب و کار' },
  { key: 'confidential', label: 'اطلاعات محرمانه مالکان و لینک های اشتراک گذاری', reason: 'اسناد حساس و امنیتی' },
  { key: 'customer_requests', label: 'درخواست های مشتریان و سوابق مذاکره', reason: 'سوابق معاملاتی و مالی' },
  { key: 'confidential_access_logs', label: 'لاگ دسترسی به اطلاعات محرمانه', reason: 'سیاست نگهداری امنیتی دائم' },
  { key: 'data_purge_audit_logs', label: 'گزارش های ممیزی پاک سازی اطلاعات', reason: 'سابقه غیرقابل حذف ممیزی' },
  { key: 'role_audit_logs', label: 'لاگ تغییرات نقش ها و دسترسی ها', reason: 'ممیزی امنیتی کنترل دسترسی' },
  { key: 'log_cleanup_runs', label: 'تاریخچه اجرای پاک سازی لاگ ها', reason: 'هرگز توسط پاک سازی عادی حذف نمی شود' },
];

export function computeCutoffDate(interval: LogCleanupInterval, refDate: Date = new Date()): Date {
  const d = new Date(refDate.getTime());
  if (interval === 'weekly') {
    d.setDate(d.getDate() - 7);
    return d;
  }
  if (interval === 'monthly') {
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() - 1);
    const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, maxDay));
    return d;
  }
  // yearly
  const month = d.getMonth();
  const day = d.getDate();
  d.setFullYear(d.getFullYear() - 1);
  if (d.getMonth() !== month) {
    d.setDate(0);
  } else {
    d.setDate(day);
  }
  return d;
}

export function computeMonthsCutoff(months: number, refDate: Date = new Date()): Date {
  const safeMonths = Math.max(3, Math.min(60, Math.round(months || 12)));
  const d = new Date(refDate.getTime());
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() - safeMonths);
  const maxDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, maxDay));
  return d;
}

export function computeNextRunIso(settings: LogCleanupSettings, refDate: Date = new Date()): string | null {
  if (!settings.autoCleanupEnabled) return null;
  const base = settings.lastRunAt ? new Date(settings.lastRunAt) : refDate;
  const start = Number.isNaN(base.getTime()) ? refDate : base;
  const next = new Date(start.getTime());
  if (settings.interval === 'weekly') {
    next.setDate(next.getDate() + 7);
  } else if (settings.interval === 'monthly') {
    next.setMonth(next.getMonth() + 1);
  } else {
    next.setFullYear(next.getFullYear() + 1);
  }
  if (next.getTime() <= refDate.getTime()) {
    // Schedule soon (within 1 hour) if overdue
    return new Date(refDate.getTime() + 60 * 60 * 1000).toISOString();
  }
  return next.toISOString();
}

export function createDefaultLogCleanupSettings(nowIso: string = new Date().toISOString()): LogCleanupSettings {
  return {
    autoCleanupEnabled: false,
    interval: 'monthly',
    batchSize: 500,
    protectSecurityLogs: true,
    securityLogsRetentionMonths: 12,
    lastRunAt: null,
    lastRunStatus: 'never',
    lastDeletedCount: 0,
    nextScheduledRunAt: null,
    updatedAt: nowIso,
  };
}

export function ensureLogCleanupState(store: LogCleanupStoreRef): {
  settings: LogCleanupSettings;
  runs: LogCleanupRunRecord[];
} {
  const now = new Date().toISOString();
  if (!store.logCleanupSettings || typeof store.logCleanupSettings !== 'object') {
    store.logCleanupSettings = createDefaultLogCleanupSettings(now);
  } else {
    const cur = store.logCleanupSettings;
    store.logCleanupSettings = {
      autoCleanupEnabled: Boolean(cur.autoCleanupEnabled),
      interval: VALID_INTERVALS.includes(cur.interval) ? cur.interval : 'monthly',
      batchSize: Math.min(2000, Math.max(50, Number(cur.batchSize) || 500)),
      protectSecurityLogs: cur.protectSecurityLogs !== false,
      securityLogsRetentionMonths: Math.min(60, Math.max(3, Number(cur.securityLogsRetentionMonths) || 12)),
      lastRunAt: cur.lastRunAt || null,
      lastRunStatus:
        cur.lastRunStatus === 'success' || cur.lastRunStatus === 'partial' || cur.lastRunStatus === 'error'
          ? cur.lastRunStatus
          : 'never',
      lastDeletedCount: Number(cur.lastDeletedCount) || 0,
      nextScheduledRunAt: cur.nextScheduledRunAt || null,
      updatedAt: cur.updatedAt || now,
    };
  }
  store.logCleanupSettings.nextScheduledRunAt = computeNextRunIso(store.logCleanupSettings);
  if (!Array.isArray(store.logCleanupRuns)) {
    store.logCleanupRuns = [];
  }
  return { settings: store.logCleanupSettings, runs: store.logCleanupRuns };
}

function extractRecordDate(item: { createdAt?: string; timestamp?: string; sentAt?: string }): number | null {
  const raw = item.createdAt || item.timestamp || item.sentAt;
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

function countEligible<T extends { createdAt?: string; timestamp?: string; sentAt?: string }>(
  arr: T[] | undefined,
  cutoffMs: number,
): { total: number; eligible: number } {
  if (!Array.isArray(arr)) return { total: 0, eligible: 0 };
  let eligible = 0;
  for (const item of arr) {
    const ms = extractRecordDate(item);
    if (ms !== null && ms < cutoffMs) eligible += 1;
  }
  return { total: arr.length, eligible };
}

function pruneArrayBatched<T extends { createdAt?: string; timestamp?: string; sentAt?: string }>(
  arr: T[] | undefined,
  cutoffMs: number,
  batchSize: number,
): { kept: T[]; deleted: number } {
  if (!Array.isArray(arr) || arr.length === 0) return { kept: arr || [], deleted: 0 };
  const kept: T[] = [];
  let deleted = 0;
  for (let i = 0; i < arr.length; i += batchSize) {
    const slice = arr.slice(i, i + batchSize);
    for (const item of slice) {
      const ms = extractRecordDate(item);
      if (ms !== null && ms < cutoffMs) {
        deleted += 1;
      } else {
        kept.push(item);
      }
    }
  }
  return { kept, deleted };
}

export function buildLogCleanupSummary(store: LogCleanupStoreRef, intervalOverride?: LogCleanupInterval) {
  const { settings, runs } = ensureLogCleanupState(store);
  const effInterval = intervalOverride && VALID_INTERVALS.includes(intervalOverride)
    ? intervalOverride
    : settings.interval;
  const cutoff = computeCutoffDate(effInterval);
  const cutoffMs = cutoff.getTime();
  const secCutoff = computeMonthsCutoff(settings.securityLogsRetentionMonths);
  const secCutoffMs = secCutoff.getTime();

  const usage = countEligible(store.usageLogs, cutoffMs);
  const idem = countEligible(store.idempotencyRecords, cutoffMs);
  const adAudit = countEligible(store.adTemplateAuditLogs, cutoffMs);
  const sms = countEligible(store.smsIrState?.messageLogs, cutoffMs);
  const ext = countEligible(store.externalConnections?.events, cutoffMs);
  const loginEvents = countEligible(store.userLoginEvents, secCutoffMs);

  const operationalCategories = [
    { key: 'chatbot_usage_logs', label: 'لاگ های مصرف چت بات', total: usage.total, eligible: usage.eligible, protected: false },
    { key: 'idempotency_records', label: 'رکوردهای کنترل تکرار درخواست (Idempotency)', total: idem.total, eligible: idem.eligible, protected: false },
    { key: 'ad_template_audit_logs', label: 'لاگ های پیش نویس و قالب آگهی', total: adAudit.total, eligible: adAudit.eligible, protected: false },
    { key: 'sms_message_logs', label: 'لاگ های پیامک های ارسالی', total: sms.total, eligible: sms.eligible, protected: false },
    { key: 'external_connection_events', label: 'رویدادهای بررسی ارتباطات خارجی', total: ext.total, eligible: ext.eligible, protected: false },
  ];

  const securityCategories = [
    {
      key: 'user_login_events',
      label: 'رویدادهای ورود کاربران (سیاست امنیتی مجزا)',
      total: loginEvents.total,
      eligible: settings.protectSecurityLogs ? 0 : loginEvents.eligible,
      protected: settings.protectSecurityLogs,
      retentionMonths: settings.securityLogsRetentionMonths,
    },
  ];

  const totalLogsCount = operationalCategories.reduce((s, c) => s + c.total, 0) + loginEvents.total;
  const eligibleCount =
    operationalCategories.reduce((s, c) => s + c.eligible, 0) +
    (settings.protectSecurityLogs ? 0 : loginEvents.eligible);

  return {
    settings,
    intervalEvaluated: effInterval,
    cutoffDate: cutoff.toISOString(),
    securityCutoffDate: secCutoff.toISOString(),
    totalLogsCount,
    eligibleCount,
    operationalCategories,
    securityCategories,
    protectedEntities: PROTECTED_ENTITIES_LIST,
    recentRuns: runs.slice(0, 30),
    schedulerEngine: 'express-node-interval',
  };
}

let isCleanupRunning = false;

export function executeLogCleanup(
  store: LogCleanupStoreRef,
  options: {
    triggerType: 'manual' | 'scheduled';
    interval?: LogCleanupInterval;
    actorUsername: string;
    actorLabel: string;
    includeSecurityLogs?: boolean;
  },
): LogCleanupRunRecord {
  const { settings, runs } = ensureLogCleanupState(store);
  const startedAt = Date.now();
  const effInterval =
    options.interval && VALID_INTERVALS.includes(options.interval)
      ? options.interval
      : settings.interval;
  const cutoff = computeCutoffDate(effInterval);
  const cutoffMs = cutoff.getTime();
  const breakdown: Record<string, number> = {};
  let totalDeleted = 0;
  let securityLogsDeleted = 0;
  let status: LogCleanupRunRecord['status'] = 'success';
  let errorDetails = '';

  if (isCleanupRunning) {
    return {
      id: `lcr-${crypto.randomUUID().slice(0, 10)}`,
      triggerType: options.triggerType,
      interval: effInterval,
      cutoffDate: cutoff.toISOString(),
      actorUsername: options.actorUsername,
      actorLabel: options.actorLabel,
      status: 'error',
      totalDeleted: 0,
      breakdown: {},
      securityLogsDeleted: 0,
      durationMs: 0,
      errorDetails: 'یک عملیات پاک سازی دیگر در حال اجرا است. لطفا لحظاتی صبر کنید.',
      createdAt: new Date().toISOString(),
    };
  }

  isCleanupRunning = true;
  try {
    const u = pruneArrayBatched(store.usageLogs, cutoffMs, settings.batchSize);
    store.usageLogs = u.kept;
    breakdown.chatbot_usage_logs = u.deleted;
    totalDeleted += u.deleted;

    const idm = pruneArrayBatched(store.idempotencyRecords, cutoffMs, settings.batchSize);
    store.idempotencyRecords = idm.kept;
    breakdown.idempotency_records = idm.deleted;
    totalDeleted += idm.deleted;

    const ada = pruneArrayBatched(store.adTemplateAuditLogs, cutoffMs, settings.batchSize);
    store.adTemplateAuditLogs = ada.kept;
    breakdown.ad_template_audit_logs = ada.deleted;
    totalDeleted += ada.deleted;

    if (store.smsIrState?.messageLogs) {
      const sms = pruneArrayBatched(store.smsIrState.messageLogs, cutoffMs, settings.batchSize);
      store.smsIrState.messageLogs = sms.kept;
      breakdown.sms_message_logs = sms.deleted;
      totalDeleted += sms.deleted;
    }

    if (store.externalConnections?.events) {
      const ext = pruneArrayBatched(store.externalConnections.events, cutoffMs, settings.batchSize);
      store.externalConnections.events = ext.kept;
      breakdown.external_connection_events = ext.deleted;
      totalDeleted += ext.deleted;
    }

    // Security/audit login events strictly protected unless separate policy explicitly allows it
    const canCleanSecurity = !settings.protectSecurityLogs && options.includeSecurityLogs !== false;
    if (canCleanSecurity) {
      const secCutoffMs = computeMonthsCutoff(settings.securityLogsRetentionMonths).getTime();
      const le = pruneArrayBatched(store.userLoginEvents, secCutoffMs, settings.batchSize);
      store.userLoginEvents = le.kept;
      securityLogsDeleted = le.deleted;
      breakdown.user_login_events = le.deleted;
      totalDeleted += le.deleted;
    }
  } catch (err) {
    status = totalDeleted > 0 ? 'partial' : 'error';
    errorDetails = err instanceof Error ? err.message : 'خطای نامشخص هنگام پاک سازی لاگ ها';
  } finally {
    isCleanupRunning = false;
  }

  const now = new Date().toISOString();
  const run: LogCleanupRunRecord = {
    id: `lcr-${crypto.randomUUID().slice(0, 10)}`,
    triggerType: options.triggerType,
    interval: effInterval,
    cutoffDate: cutoff.toISOString(),
    actorUsername: options.actorUsername,
    actorLabel: options.actorLabel,
    status,
    totalDeleted,
    breakdown,
    securityLogsDeleted,
    durationMs: Date.now() - startedAt,
    errorDetails,
    createdAt: now,
  };

  // Persistent immutable execution log — NEVER purged by routine cleanup
  runs.unshift(run);
  if (runs.length > 200) {
    runs.length = 200;
  }

  settings.lastRunAt = now;
  settings.lastRunStatus = status;
  settings.lastDeletedCount = totalDeleted;
  settings.nextScheduledRunAt = computeNextRunIso(settings, new Date(now));
  settings.updatedAt = now;

  return run;
}

export function createLogCleanupScheduler(ctx: LogCleanupExpressContext) {
  let timer: ReturnType<typeof setInterval> | null = null;

  const tick = () => {
    try {
      const store = ctx.getStore();
      const { settings } = ensureLogCleanupState(store);
      if (!settings.autoCleanupEnabled || !settings.nextScheduledRunAt) return;
      const nextMs = Date.parse(settings.nextScheduledRunAt);
      if (!Number.isFinite(nextMs) || Date.now() < nextMs) return;

      executeLogCleanup(store, {
        triggerType: 'scheduled',
        interval: settings.interval,
        actorUsername: 'scheduler',
        actorLabel: 'زمان بند خودکار سامانه',
        includeSecurityLogs: !settings.protectSecurityLogs,
      });
      ctx.saveStore();
    } catch {
      // Never crash the server from background cleanup tick
    }
  };

  return {
    start() {
      if (timer) return;
      // Check every 30 minutes (idempotent & non-disruptive)
      timer = setInterval(tick, 30 * 60 * 1000);
    },
    stop() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    },
  };
}

export function registerExpressLogCleanupRoutes(app: Express, ctx: LogCleanupExpressContext): void {
  app.get('/api/v1/admin/log-cleanup/summary/', (req: Request, res: Response) => {
    if (!ctx.authorizeAdmin(req, res, 'settings', { crudAction: 'view' })) return;
    const rawInterval = String(req.query.interval || '').trim() as LogCleanupInterval;
    const interval = VALID_INTERVALS.includes(rawInterval) ? rawInterval : undefined;
    return res.json(buildLogCleanupSummary(ctx.getStore(), interval));
  });

  const updateSettingsHandler = (req: Request, res: Response) => {
    const auth = ctx.authorizeAdmin(req, res, 'settings', { crudAction: 'edit' });
    if (!auth) return;
    const store = ctx.getStore();
    const { settings } = ensureLogCleanupState(store);
    const body = (req.body || {}) as Record<string, unknown>;

    if (typeof body.autoCleanupEnabled === 'boolean') {
      settings.autoCleanupEnabled = body.autoCleanupEnabled;
    } else if (typeof body.auto_cleanup_enabled === 'boolean') {
      settings.autoCleanupEnabled = body.auto_cleanup_enabled;
    }

    const rawInterval = String(body.interval ?? '').trim() as LogCleanupInterval;
    if (VALID_INTERVALS.includes(rawInterval)) {
      settings.interval = rawInterval;
    }

    if (body.batchSize !== undefined || body.batch_size !== undefined) {
      const b = Number(body.batchSize ?? body.batch_size);
      if (Number.isFinite(b)) {
        settings.batchSize = Math.min(2000, Math.max(50, Math.round(b)));
      }
    }

    // Separate security/audit retention policy requires primary admin
    const wantsSecToggle =
      typeof body.protectSecurityLogs === 'boolean' || typeof body.protect_security_logs === 'boolean';
    if (wantsSecToggle) {
      const nextProtect =
        typeof body.protectSecurityLogs === 'boolean'
          ? body.protectSecurityLogs
          : Boolean(body.protect_security_logs);
      if (nextProtect !== settings.protectSecurityLogs && !auth.account.isPrimaryAdmin) {
        return res.status(403).json({
          detail: 'تغییر سیاست نگهداری لاگ های امنیتی فقط توسط مدیر اصلی سامانه مجاز است.',
        });
      }
      settings.protectSecurityLogs = nextProtect;
    }

    if (body.securityLogsRetentionMonths !== undefined || body.security_logs_retention_months !== undefined) {
      const m = Number(body.securityLogsRetentionMonths ?? body.security_logs_retention_months);
      if (Number.isFinite(m)) {
        settings.securityLogsRetentionMonths = Math.min(60, Math.max(3, Math.round(m)));
      }
    }

    settings.updatedAt = new Date().toISOString();
    settings.nextScheduledRunAt = computeNextRunIso(settings);
    ctx.saveStore();
    return res.json(buildLogCleanupSummary(store));
  };

  app.put('/api/v1/admin/log-cleanup/settings/', updateSettingsHandler);
  app.patch('/api/v1/admin/log-cleanup/settings/', updateSettingsHandler);

  app.post('/api/v1/admin/log-cleanup/run/', (req: Request, res: Response) => {
    const auth = ctx.authorizeAdmin(req, res, 'settings', { crudAction: 'delete' });
    if (!auth) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const rawInterval = String(body.interval || '').trim() as LogCleanupInterval;
    const interval = VALID_INTERVALS.includes(rawInterval) ? rawInterval : undefined;

    const store = ctx.getStore();
    const run = executeLogCleanup(store, {
      triggerType: 'manual',
      interval,
      actorUsername: auth.account.username,
      actorLabel: auth.account.fullName || auth.account.username,
      includeSecurityLogs: Boolean(body.includeSecurityLogs && auth.account.isPrimaryAdmin),
    });
    ctx.saveStore();
    return res.status(run.status === 'error' ? 409 : 200).json({
      run,
      summary: buildLogCleanupSummary(store, interval),
    });
  });

  app.get('/api/v1/admin/log-cleanup/runs/', (req: Request, res: Response) => {
    if (!ctx.authorizeAdmin(req, res, 'settings', { crudAction: 'view' })) return;
    const { runs } = ensureLogCleanupState(ctx.getStore());
    return res.json({ count: runs.length, results: runs.slice(0, 100) });
  });
}
