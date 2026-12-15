import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';

export interface StoredFaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoredLegalContentItem {
  id: string;
  docType: 'privacy' | 'terms';
  title: string;
  summary: string;
  content: string;
  isActive: boolean;
  sortOrder: number;
  versionLabel: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredSiteContentState {
  faqs: StoredFaqItem[];
  legal: StoredLegalContentItem[];
}

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'h2',
  'h3',
  'ul',
  'ol',
  'li',
  'blockquote',
  'a',
]);

export function sanitizeSiteRichHtml(raw: string): string {
  const input = String(raw || '').trim();
  if (!input) return '';
  if (!/[<>]/.test(input)) return input;

  // Strip dangerous container tags and their contents first
  let cleaned = input
    .replace(/<(script|style|iframe|object|embed|svg|form)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|svg|form)[^>]*\/?>/gi, '');

  // Strip all event handler / style attributes and validate tags
  cleaned = cleaned.replace(/<(\/?)([a-zA-Z0-9]+)([^>]*)>/g, (_match, slash: string, tagName: string, attrs: string) => {
    const tag = tagName.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return '';
    if (slash === '/') {
      return tag === 'br' ? '' : `</${tag}>`;
    }
    if (tag === 'br') return '<br>';
    if (tag === 'a') {
      const hrefMatch = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const rawHref = (hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? '').trim();
      const safeHref =
        rawHref.startsWith('/') || /^https?:\/\/[^\s"'<>]+$/i.test(rawHref) ? rawHref : '';
      return safeHref ? `<a href="${safeHref.replace(/"/g, '&quot;')}">` : '<a>';
    }
    return `<${tag}>`;
  });

  return cleaned.trim();
}

export function createInitialSiteContentState(nowIsoStr: string): StoredSiteContentState {
  return {
    faqs: [
      {
        id: 'faq-1',
        category: 'ساختار و دسته بندی',
        question: 'دسته بندی املاک در سامانه کاشانه چگونه است؟',
        answer:
          'املاک کاشانه از ۶ دسته اصلی تشکیل شده است: آپارتمان، حیاط، مغازه، باغ و ویلا، زمین و کلنگی، و سوله و کارخانه. نوع معامله پیش خرید تنها برای دسته آپارتمان نمایش داده می شود.',
        isActive: true,
        sortOrder: 1,
        createdAt: nowIsoStr,
        updatedAt: nowIsoStr,
      },
      {
        id: 'faq-2',
        category: 'ثبت آگهی توسط کاربر',
        question: 'آیا پس از ثبت درخواست آگهی توسط کاربر، ملک فورا در سایت منتشر می شود؟',
        answer:
          'خیر. ارسال فرم ثبت آگهی به معنای ثبت درخواست بررسی است. کارشناسان و مدیران سامانه پس از بررسی مدارک و هماهنگی با متقاضی، نسبت به تایید و تبدیل درخواست به آگهی عمومی اقدام می کنند.',
        isActive: true,
        sortOrder: 2,
        createdAt: nowIsoStr,
        updatedAt: nowIsoStr,
      },
      {
        id: 'faq-3',
        category: 'حریم خصوصی مالکان',
        question: 'چرا آدرس دقیق و شماره مالک در صفحه عمومی ملک نمایش داده نمی شود؟',
        answer:
          'به منظور حفظ حریم خصوصی مالکان و امنیت معاملات، آدرس دقیق، شماره تماس شخصی مالک و یادداشت های مذاکرات فقط در بخش اطلاعات محرمانه پنل مدیریت نگهداری می شوند و در صفحات عمومی صرفا محدوده تقریبی نمایش داده می شود.',
        isActive: true,
        sortOrder: 3,
        createdAt: nowIsoStr,
        updatedAt: nowIsoStr,
      },
    ],
    legal: [
      {
        id: 'privacy-1',
        docType: 'privacy',
        title: '۱. اطلاعات گردآوری شده',
        summary: 'داده های ضروری ثبت نام، جستجو و ارتباط با مشاوران',
        content:
          '<p>کاشانه تنها اطلاعات ضروری برای ارائه خدمات جستجو، احراز هویت و ارتباط با مشاوران شامل نام، شماره تماس، ایمیل و فهرست املاک نشان شده را ذخیره می کند.</p>',
        isActive: true,
        sortOrder: 1,
        versionLabel: 'آذر ۱۴۰۴',
        createdAt: nowIsoStr,
        updatedAt: nowIsoStr,
      },
      {
        id: 'privacy-2',
        docType: 'privacy',
        title: '۲. امنیت و نگهداری داده ها',
        summary: 'مدیریت رمزنگاری شده نشست ها و منع واگذاری به غیر',
        content:
          '<p>نشست های کاربری با توکن های رمزنگاری شده مدیریت می شوند و اطلاعات شخصی کاربران به هیچ عنوان به اشخاص ثالث یا شرکت های تبلیغاتی واگذار یا فروخته نمی شود.</p>',
        isActive: true,
        sortOrder: 2,
        versionLabel: 'آذر ۱۴۰۴',
        createdAt: nowIsoStr,
        updatedAt: nowIsoStr,
      },
      {
        id: 'privacy-3',
        docType: 'privacy',
        title: '۳. حریم خصوصی مالکان',
        summary: 'تفکیک اطلاعات محرمانه ملک از صفحه عمومی',
        content:
          '<p>نشانی دقیق پلاک ثبتی و شماره تماس شخصی مالکان در صفحات عمومی منتشر نمی شود و بازدید حضوری صرفا با هماهنگی مشاور مسئول فایل صورت می پذیرد.</p>',
        isActive: true,
        sortOrder: 3,
        versionLabel: 'آذر ۱۴۰۴',
        createdAt: nowIsoStr,
        updatedAt: nowIsoStr,
      },
      {
        id: 'privacy-4',
        docType: 'privacy',
        title: '۴. درخواست حذف اطلاعات',
        summary: 'حق کاربر برای ویرایش یا حذف حساب کاربری',
        content:
          '<p>کاربران می توانند در هر زمان از طریق پشتیبانی رسمی کاشانه درخواست بروزرسانی یا حذف کامل اطلاعات حساب کاربری خود را ارسال کنند.</p>',
        isActive: true,
        sortOrder: 4,
        versionLabel: 'آذر ۱۴۰۴',
        createdAt: nowIsoStr,
        updatedAt: nowIsoStr,
      },
      {
        id: 'terms-1',
        docType: 'terms',
        title: '۱. پذیرش قوانین',
        summary: 'شرایط استفاده از خدمات وب سایت و سامانه کاشانه',
        content:
          '<p>استفاده از خدمات وب سایت کاشانه، ثبت نام در سامانه یا برقراری ارتباط با مشاوران به معنای مطالعه و پذیرش کامل قوانین مندرج در این صفحه است.</p>',
        isActive: true,
        sortOrder: 1,
        versionLabel: 'آذر ۱۴۰۴',
        createdAt: nowIsoStr,
        updatedAt: nowIsoStr,
      },
      {
        id: 'terms-2',
        docType: 'terms',
        title: '۲. صحت اطلاعات املاک',
        summary: 'بررسی کارشناسی و استعلام نهایی پیش از عقد قرارداد',
        content:
          '<p>تمامی فایل های منتشر شده توسط کارشناسان کاشانه بررسی می شوند؛ با این حال قیمت ها و وضعیت موجودی ملک تا لحظه امضای قرارداد قطعی امکان تغییر دارد و استعلام نهایی پیش از عقد قرارداد الزامی است.</p>',
        isActive: true,
        sortOrder: 2,
        versionLabel: 'آذر ۱۴۰۴',
        createdAt: nowIsoStr,
        updatedAt: nowIsoStr,
      },
      {
        id: 'terms-3',
        docType: 'terms',
        title: '۳. حقوق مالکیت معنوی',
        summary: 'حفاظت از محتوا، تصاویر اختصاصی و ساختار نرم افزاری',
        content:
          '<p>تمامی تصاویر اختصاصی، متون تخصصی، کدهای نرم افزاری و طراحی رابط کاربری متعلق به مجموعه کاشانه است و هرگونه کپی برداری تجاری بدون مجوز کتبی ممنوع خواهد بود.</p>',
        isActive: true,
        sortOrder: 3,
        versionLabel: 'آذر ۱۴۰۴',
        createdAt: nowIsoStr,
        updatedAt: nowIsoStr,
      },
      {
        id: 'terms-4',
        docType: 'terms',
        title: '۴. مسئولیت حساب کاربری',
        summary: 'محرمانگی رمز عبور و گزارش دسترسی غیرمجاز',
        content:
          '<p>حفظ محرمانگی رمز عبور و اطلاعات دسترسی حساب کاربری بر عهده کاربر است و در صورت مشاهده دسترسی غیرمجاز باید بلافاصله مراتب به پشتیبانی کاشانه اطلاع داده شود.</p>',
        isActive: true,
        sortOrder: 4,
        versionLabel: 'آذر ۱۴۰۴',
        createdAt: nowIsoStr,
        updatedAt: nowIsoStr,
      },
    ],
  };
}

export function ensureSiteContentState(
  existing: Partial<StoredSiteContentState> | undefined,
  nowIsoStr: string
): StoredSiteContentState {
  const defaults = createInitialSiteContentState(nowIsoStr);
  return {
    faqs:
      Array.isArray(existing?.faqs) && existing.faqs.length > 0
        ? existing.faqs
        : defaults.faqs,
    legal:
      Array.isArray(existing?.legal) && existing.legal.length > 0
        ? existing.legal
        : defaults.legal,
  };
}

function serializeFaq(item: StoredFaqItem) {
  return {
    id: item.id,
    category: item.category,
    question: item.question,
    answer: item.answer,
    is_active: item.isActive,
    sort_order: item.sortOrder,
    created_at: item.createdAt,
    updated_at: item.updatedAt,
  };
}

function serializeLegal(item: StoredLegalContentItem) {
  return {
    id: item.id,
    doc_type: item.docType,
    title: item.title,
    summary: item.summary,
    content: item.content,
    is_active: item.isActive,
    sort_order: item.sortOrder,
    version_label: item.versionLabel,
    created_at: item.createdAt,
    updated_at: item.updatedAt,
  };
}

export function registerSiteContentRoutes(deps: {
  app: Express;
  getState: () => StoredSiteContentState;
  saveStore: () => void;
  authorizeAdmin: (req: Request, res: Response, permission: 'content') => unknown;
}) {
  const { app, getState, saveStore, authorizeAdmin } = deps;

  app.get('/api/v1/content/public/', (req: Request, res: Response) => {
    const state = getState();
    const docType = String(req.query.doc_type ?? '').trim().toLowerCase();
    const faqs = [...state.faqs]
      .filter((f) => f.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(serializeFaq);
    const privacy = [...state.legal]
      .filter((l) => l.docType === 'privacy' && l.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(serializeLegal);
    const terms = [...state.legal]
      .filter((l) => l.docType === 'terms' && l.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(serializeLegal);

    if (docType === 'faq') return res.json({ faqs });
    if (docType === 'privacy') return res.json({ privacy });
    if (docType === 'terms') return res.json({ terms });
    return res.json({ faqs, privacy, terms });
  });

  app.get('/api/v1/admin/site-content/faqs/', (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'content')) return;
    const state = getState();
    const items = [...state.faqs].sort((a, b) => a.sortOrder - b.sortOrder).map(serializeFaq);
    return res.json({ results: items });
  });

  app.post('/api/v1/admin/site-content/faqs/', (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'content')) return;
    const state = getState();
    const body = (req.body || {}) as Record<string, unknown>;
    const category = String(body.category ?? 'عمومی').trim() || 'عمومی';
    const question = String(body.question ?? '').trim();
    const answer = sanitizeSiteRichHtml(String(body.answer ?? ''));
    if (!question) return res.status(400).json({ detail: 'متن سوال الزامی است.' });
    if (!answer) return res.status(400).json({ detail: 'پاسخ سوال نمی تواند خالی باشد.' });
    const maxOrder = state.faqs.reduce((m, item) => Math.max(m, item.sortOrder || 0), 0);
    const now = new Date().toISOString();
    const item: StoredFaqItem = {
      id: `faq-${crypto.randomUUID().slice(0, 8)}`,
      category,
      question,
      answer,
      isActive: body.is_active !== undefined ? Boolean(body.is_active) : true,
      sortOrder: Number(body.sort_order ?? maxOrder + 1) || maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    };
    state.faqs.push(item);
    saveStore();
    return res.status(201).json(serializeFaq(item));
  });

  app.post('/api/v1/admin/site-content/faqs/reorder/', (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'content')) return;
    const state = getState();
    const orderedIds = Array.isArray(req.body?.ordered_ids) ? (req.body.ordered_ids as string[]) : [];
    orderedIds.forEach((id, idx) => {
      const target = state.faqs.find((f) => f.id === String(id));
      if (target) {
        target.sortOrder = idx + 1;
        target.updatedAt = new Date().toISOString();
      }
    });
    saveStore();
    const items = [...state.faqs].sort((a, b) => a.sortOrder - b.sortOrder).map(serializeFaq);
    return res.json({ results: items });
  });

  const handleUpdateFaq = (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'content')) return;
    const state = getState();
    const item = state.faqs.find((f) => f.id === req.params.faqId);
    if (!item) return res.status(404).json({ detail: 'سوال مورد نظر یافت نشد.' });
    const body = (req.body || {}) as Record<string, unknown>;
    if (body.category !== undefined) item.category = String(body.category).trim() || item.category;
    if (body.question !== undefined) {
      const q = String(body.question).trim();
      if (!q) return res.status(400).json({ detail: 'متن سوال الزامی است.' });
      item.question = q;
    }
    if (body.answer !== undefined) {
      const a = sanitizeSiteRichHtml(String(body.answer));
      if (!a) return res.status(400).json({ detail: 'پاسخ سوال نمی تواند خالی باشد.' });
      item.answer = a;
    }
    if (body.is_active !== undefined) item.isActive = Boolean(body.is_active);
    if (body.sort_order !== undefined) item.sortOrder = Math.max(1, Number(body.sort_order) || 1);
    item.updatedAt = new Date().toISOString();
    saveStore();
    return res.json(serializeFaq(item));
  };

  app.patch('/api/v1/admin/site-content/faqs/:faqId/', handleUpdateFaq);
  app.put('/api/v1/admin/site-content/faqs/:faqId/', handleUpdateFaq);

  app.delete('/api/v1/admin/site-content/faqs/:faqId/', (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'content')) return;
    const state = getState();
    const idx = state.faqs.findIndex((f) => f.id === req.params.faqId);
    if (idx === -1) return res.status(404).json({ detail: 'سوال مورد نظر یافت نشد.' });
    state.faqs.splice(idx, 1);
    saveStore();
    return res.json({ deleted: true, id: req.params.faqId });
  });

  app.get('/api/v1/admin/site-content/legal/', (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'content')) return;
    const state = getState();
    const docType = String(req.query.doc_type ?? '').trim().toLowerCase();
    const filtered = state.legal.filter((l) => !docType || l.docType === docType);
    const items = [...filtered].sort((a, b) => a.sortOrder - b.sortOrder).map(serializeLegal);
    return res.json({ results: items });
  });

  app.post('/api/v1/admin/site-content/legal/', (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'content')) return;
    const state = getState();
    const body = (req.body || {}) as Record<string, unknown>;
    const docType = String(body.doc_type ?? '').trim().toLowerCase();
    if (docType !== 'privacy' && docType !== 'terms') {
      return res.status(400).json({ detail: 'نوع سند باید privacy یا terms باشد.' });
    }
    const title = String(body.title ?? '').trim();
    const content = sanitizeSiteRichHtml(String(body.content ?? ''));
    if (!title) return res.status(400).json({ detail: 'عنوان بخش الزامی است.' });
    if (!content) return res.status(400).json({ detail: 'محتوای بخش نمی تواند خالی باشد.' });
    const sameDoc = state.legal.filter((l) => l.docType === docType);
    const maxOrder = sameDoc.reduce((m, item) => Math.max(m, item.sortOrder || 0), 0);
    const now = new Date().toISOString();
    const item: StoredLegalContentItem = {
      id: `${docType}-${crypto.randomUUID().slice(0, 8)}`,
      docType,
      title,
      summary: String(body.summary ?? '').trim(),
      content,
      isActive: body.is_active !== undefined ? Boolean(body.is_active) : true,
      sortOrder: Number(body.sort_order ?? maxOrder + 1) || maxOrder + 1,
      versionLabel: String(body.version_label ?? 'آذر ۱۴۰۴').trim() || 'آذر ۱۴۰۴',
      createdAt: now,
      updatedAt: now,
    };
    state.legal.push(item);
    saveStore();
    return res.status(201).json(serializeLegal(item));
  });

  app.post('/api/v1/admin/site-content/legal/reorder/', (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'content')) return;
    const state = getState();
    const orderedIds = Array.isArray(req.body?.ordered_ids) ? (req.body.ordered_ids as string[]) : [];
    const docType = String(req.body?.doc_type ?? '').trim().toLowerCase();
    orderedIds.forEach((id, idx) => {
      const target = state.legal.find(
        (l) => l.id === String(id) && (!docType || l.docType === docType)
      );
      if (target) {
        target.sortOrder = idx + 1;
        target.updatedAt = new Date().toISOString();
      }
    });
    saveStore();
    const filtered = state.legal.filter((l) => !docType || l.docType === docType);
    const items = [...filtered].sort((a, b) => a.sortOrder - b.sortOrder).map(serializeLegal);
    return res.json({ results: items });
  });

  const handleUpdateLegal = (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'content')) return;
    const state = getState();
    const item = state.legal.find((l) => l.id === req.params.itemId);
    if (!item) return res.status(404).json({ detail: 'بند مورد نظر یافت نشد.' });
    const body = (req.body || {}) as Record<string, unknown>;
    if (body.doc_type === 'privacy' || body.doc_type === 'terms') {
      item.docType = body.doc_type;
    }
    if (body.title !== undefined) {
      const t = String(body.title).trim();
      if (!t) return res.status(400).json({ detail: 'عنوان بخش الزامی است.' });
      item.title = t;
    }
    if (body.summary !== undefined) item.summary = String(body.summary).trim();
    if (body.content !== undefined) {
      const c = sanitizeSiteRichHtml(String(body.content));
      if (!c) return res.status(400).json({ detail: 'محتوای بخش نمی تواند خالی باشد.' });
      item.content = c;
    }
    if (body.is_active !== undefined) item.isActive = Boolean(body.is_active);
    if (body.sort_order !== undefined) item.sortOrder = Math.max(1, Number(body.sort_order) || 1);
    if (body.version_label !== undefined) {
      item.versionLabel = String(body.version_label).trim() || item.versionLabel;
    }
    item.updatedAt = new Date().toISOString();
    saveStore();
    return res.json(serializeLegal(item));
  };

  app.patch('/api/v1/admin/site-content/legal/:itemId/', handleUpdateLegal);
  app.put('/api/v1/admin/site-content/legal/:itemId/', handleUpdateLegal);

  app.delete('/api/v1/admin/site-content/legal/:itemId/', (req: Request, res: Response) => {
    if (!authorizeAdmin(req, res, 'content')) return;
    const state = getState();
    const idx = state.legal.findIndex((l) => l.id === req.params.itemId);
    if (idx === -1) return res.status(404).json({ detail: 'بند مورد نظر یافت نشد.' });
    state.legal.splice(idx, 1);
    saveStore();
    return res.json({ deleted: true, id: req.params.itemId });
  });
}
