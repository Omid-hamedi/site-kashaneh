import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Type, type FunctionDeclaration } from '@google/genai';
import {
  type AdContactContext,
  type AdTemplateDealType,
  type AdTemplateFieldConfig,
  type AdTemplateLocationDisplayMode,
  type StoredAdTemplate,
  type StoredAdTemplateAuditLog,
  type StoredChatbotAdDraft,
  ConfidentialLeakDetectedError,
  assertNoConfidentialLeak,
  ensureDefaultAdTemplates,
  normalizeAdTemplateInput,
  renderAdWithTemplate,
  resolveAdTemplate,
  serializeAdTemplate,
  serializeChatbotAdDraft,
} from './server-ad-templates.ts';
import {
  type BotCatalogEntry,
  type BotPlatform,
  type StoredBotRuntimeConfig,
  type StoredPublicationJob,
  type TelegramProxyContextAccessor,
  executeExpressTelegramCall,
  isPlaceholderBotToken,
  resolveExpressBotEffectiveDestination,
  resolveExpressBotToken,
  resolvePlatformEnvConfig,
  resolveTelethonRuntimeSecrets,
  sanitizeBotTokenError,
  sanitizeTelethonError,
  sendRubikaReplyWithButtons,
  telegramHttpJsonRequest,
  telegramHttpMultipartRequest,
} from './server-bots.ts';
import { coarsenLatLng, isValidLatLng } from './src/lib/geoMath.ts';

export interface ChatbotActorContext {
  scopeKey: string;
  actorScope: 'admin' | 'customer' | 'guest';
  actorLabel: string;
  isAuthenticatedAdmin: boolean;
  isPrimaryAdmin: boolean;
  permissions: string[];
}

export interface ChatbotAdExecutionStore {
  adTemplates: StoredAdTemplate[];
  adTemplateAuditLogs: StoredAdTemplateAuditLog[];
  chatbotAdDrafts: StoredChatbotAdDraft[];
  catalogContext: BotCatalogEntry[];
  botRuntime: Record<BotPlatform, StoredBotRuntimeConfig>;
  botPublicationJobs: StoredPublicationJob[];
  siteSettings: Record<string, unknown>;
  aboutContactConfig: Record<string, unknown>;
}

export function canManageAdTemplates(actor: ChatbotActorContext): boolean {
  if (!actor.isAuthenticatedAdmin) return false;
  return actor.isPrimaryAdmin || actor.permissions.includes('ad_templates');
}

export function canPublishBotsFromChatbot(actor: ChatbotActorContext): boolean {
  if (!actor.isAuthenticatedAdmin) return false;
  return (
    actor.isPrimaryAdmin ||
    (actor.permissions.includes('bots') && actor.permissions.includes('properties'))
  );
}

export function canEditChatbotAdDraft(actor: ChatbotActorContext, draft: StoredChatbotAdDraft): boolean {
  if (!actor.isAuthenticatedAdmin) return false;
  if (actor.isPrimaryAdmin) return true;
  if (
    actor.permissions.includes('ad_templates') ||
    actor.permissions.includes('properties') ||
    actor.permissions.includes('bots')
  ) {
    return true;
  }
  return draft.actorLabel === actor.actorLabel;
}

export function recordAdTemplateAuditInStore(
  store: ChatbotAdExecutionStore,
  entry: Omit<StoredAdTemplateAuditLog, 'id' | 'createdAt'>,
): StoredAdTemplateAuditLog {
  const row: StoredAdTemplateAuditLog = {
    id: `adlog-${crypto.randomUUID().slice(0, 10)}`,
    createdAt: new Date().toISOString(),
    ...entry,
  };
  store.adTemplateAuditLogs.unshift(row);
  if (store.adTemplateAuditLogs.length > 300) {
    store.adTemplateAuditLogs.length = 300;
  }
  return row;
}

export function buildChatbotAdSystemPromptSection(
  store: ChatbotAdExecutionStore,
  actor: ChatbotActorContext,
): string {
  const active = store.adTemplates.filter((t) => !t.isDeleted && t.isActive);
  const summaryLines = active.map(
    (t) =>
      `- key=${t.key} | نام=${t.name} | دسته=${t.categorySlug || 'همه'} | معامله=${t.dealType} | پیش فرض=${t.isDefault ? 'بله' : 'خیر'}`,
  );
  const canManage = canManageAdTemplates(actor);
  const canPub = canPublishBotsFromChatbot(actor);
  return [
    'قالب های رسمی آگهی متصل به سامانه مرکزی:',
    ...summaryLines,
    `سطح دسترسی کاربر فعلی: ${actor.isAuthenticatedAdmin ? (actor.isPrimaryAdmin ? 'مدیر اصلی' : 'مدیر') : actor.actorScope === 'customer' ? 'کاربر عادی' : 'مهمان'}`,
    `- مجوز ایجاد/ویرایش قالب آگهی: ${canManage ? 'دارد' : 'ندارد (در صورت درخواست تغییر قالب باید محترمانه عدم دسترسی اعلام شود)'}`,
    `- مجوز انتشار آگهی در تلگرام و روبیکا: ${canPub ? 'دارد (فقط پس از درخواست و تایید صریح کاربر مجاز به انتشار هستید و هرگز خودکار منتشر نکنید)' : 'ندارد'}`,
    'قواعد مهم تولید آگهی:',
    '1. هر زمان کاربر مشخصات ملک یا کد ملک را داد و خواست متن آگهی آماده شود، حتما ابزار generate_property_ad_draft را صدا بزنید تا متن بر اساس قالب مرکزی ساخته شود.',
    '2. هیچ گاه همزمان با ساخت آگهی آن را در تلگرام یا روبیکا منتشر نکنید؛ ابتدا متن آماده شده را نمایش دهید.',
    '3. اگر مدیر مجاز خواست قالب جدید بسازد یا برچسب/فیلد قالب را تغییر دهد، ابزار create_ad_template یا update_ad_template را اجرا کنید.',
    '4. اگر مدیر مجاز پس از مشاهده پیش نویس به صورت صریح تایید کرد که در تلگرام یا روبیکا منتشر شود، ابزار publish_ad_draft_to_bot را با confirm=true صدا بزنید.',
    '5. تمام مشخصات فنی و عمومی ملک در همه دسته ها (آپارتمان، حیاط، باغ و ویلا، زمین، مغازه، سوله) از جمله طبقه، متراژ، کد ملک، محله، قیمت و اطلاعات تماس دفتر داده های مجاز آگهی هستند و هرگز به اشتباه به عنوان اطلاعات خصوصی رد نشوند.',
  ].join('\n');
}

export const GEMINI_CHATBOT_AD_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'list_ad_templates',
    description: 'نمایش لیست تمام قالب های رسمی آگهی در پایگاه داده مرکزی و فیلدهای آن ها',
    parameters: {
      type: Type.OBJECT,
      properties: {
        include_inactive: {
          type: Type.BOOLEAN,
          description: 'آیا قالب های غیرفعال هم نمایش داده شوند',
        },
      },
    },
  },
  {
    name: 'create_ad_template',
    description: 'ایجاد قالب آگهی جدید در سامانه مرکزی (فقط برای مدیر دارای مجوز ad_templates)',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'نام فارسی قالب آگهی' },
        category_slug: {
          type: Type.STRING,
          description: 'شناسه دسته ملک: apartment, courtyard, villa_garden, land, shop, industrial',
        },
        deal_type: {
          type: Type.STRING,
          description: 'نوع معامله: sale_presale, sale, presale, rent_mortgage, rent, mortgage, all',
        },
        header_text: { type: Type.STRING, description: 'تیتر بالای آگهی' },
        footer_text: { type: Type.STRING, description: 'متن پایانی آگهی' },
        is_default: { type: Type.BOOLEAN, description: 'تنظیم به عنوان قالب پیش فرض این دسته و معامله' },
        location_display_mode: {
          type: Type.STRING,
          description: 'حالت نمایش موقعیت: none، city_neighbourhood، approximate، link_only، exact_internal',
        },
        include_map_link: { type: Type.BOOLEAN, description: 'افزودن لینک نقشه در انتهای آگهی' },
        field_keys: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'لیست کلید فیلدهای قالب به ترتیب دلخواه مثل code, location, area, price, description, office_address, contact_links',
        },
      },
      required: ['name', 'category_slug', 'deal_type'],
    },
  },
  {
    name: 'update_ad_template',
    description: 'ویرایش نام، تیتر، وضعیت یا فیلدهای یک قالب آگهی موجود در سامانه مرکزی (فقط برای مدیر دارای مجوز ad_templates)',
    parameters: {
      type: Type.OBJECT,
      properties: {
        template_key_or_id: { type: Type.STRING, description: 'کلید یا شناسه قالب هدف مثل sale_apartment' },
        name: { type: Type.STRING },
        header_text: { type: Type.STRING },
        footer_text: { type: Type.STRING },
        is_active: { type: Type.BOOLEAN },
        is_default: { type: Type.BOOLEAN },
        location_display_mode: {
          type: Type.STRING,
          description: 'حالت نمایش موقعیت: none، city_neighbourhood، approximate، link_only، exact_internal',
        },
        include_map_link: { type: Type.BOOLEAN },
        add_field_key: { type: Type.STRING, description: 'کلید فیلد جدید برای افزودن به انتهای قالب' },
        add_field_label: { type: Type.STRING, description: 'برچسب فارسی فیلد جدید' },
        disable_field_key: { type: Type.STRING, description: 'کلید فیلدی که باید غیرفعال شود' },
        enable_field_key: { type: Type.STRING, description: 'کلید فیلدی که باید فعال شود' },
        rename_field_key: { type: Type.STRING, description: 'کلید فیلدی که برچسب آن تغییر می کند' },
        rename_field_label: { type: Type.STRING, description: 'برچسب جدید برای فیلد انتخاب شده' },
      },
      required: ['template_key_or_id'],
    },
  },
  {
    name: 'delete_ad_template',
    description: 'حذف قالب آگهی سفارشی (قالب های پایه سیستم قابل حذف نیستند و مدیر باید مجوز ad_templates داشته باشد)',
    parameters: {
      type: Type.OBJECT,
      properties: {
        template_key_or_id: { type: Type.STRING, description: 'کلید یا شناسه قالب' },
      },
      required: ['template_key_or_id'],
    },
  },
  {
    name: 'generate_property_ad_draft',
    description: 'تولید پیش نویس آگهی با قالب مرکزی بر اساس کد ملک یا مشخصات داده شده کاربر (بدون انتشار خودکار)',
    parameters: {
      type: Type.OBJECT,
      properties: {
        property_code: { type: Type.STRING, description: 'کد ملک موجود در سامانه در صورت اشاره کاربر' },
        template_key: { type: Type.STRING, description: 'کلید قالب خاص در صورت انتخاب صریح کاربر' },
        category_slug: {
          type: Type.STRING,
          description: 'نوع ملک: apartment, courtyard, villa_garden, land, shop, industrial',
        },
        deal_type: { type: Type.STRING, description: 'نوع معامله: sale, presale, rent, mortgage' },
        title: { type: Type.STRING },
        city: { type: Type.STRING },
        district: { type: Type.STRING },
        area: { type: Type.NUMBER },
        bedrooms: { type: Type.NUMBER },
        bathrooms: { type: Type.NUMBER },
        total_floors: { type: Type.NUMBER },
        year_built: { type: Type.NUMBER },
        has_elevator: { type: Type.BOOLEAN },
        has_parking: { type: Type.BOOLEAN },
        car_accessible_alley: { type: Type.BOOLEAN },
        habitable: { type: Type.BOOLEAN },
        has_villa: { type: Type.BOOLEAN },
        fruit_garden: { type: Type.BOOLEAN },
        plantable_land: { type: Type.BOOLEAN },
        water_channels_count: { type: Type.NUMBER },
        utilities: { type: Type.STRING },
        document_type: { type: Type.STRING },
        price: { type: Type.NUMBER },
        deposit: { type: Type.NUMBER },
        monthly_rent: { type: Type.NUMBER },
        full_mortgage: { type: Type.NUMBER },
        description: { type: Type.STRING },
        is_kolangi: { type: Type.BOOLEAN },
      },
    },
  },
  {
    name: 'revise_ad_draft',
    description: 'اصلاح و ذخیره متن جدید برای آخرین پیش نویس آگهی در همین گفتگو',
    parameters: {
      type: Type.OBJECT,
      properties: {
        draft_id: { type: Type.STRING, description: 'شناسه پیش نویس (اختیاری؛ در صورت نبود آخرین پیش نویس گفتگو استفاده می شود)' },
        edited_text: { type: Type.STRING, description: 'متن نهایی ویرایش شده آگهی' },
      },
      required: ['edited_text'],
    },
  },
  {
    name: 'publish_ad_draft_to_bot',
    description: 'انتشار پیش نویس آگهی در تلگرام، تلگرام مکمل (Telethon) یا روبیکا فقط در صورت درخواست و تایید صریح مدیر دارای مجوز',
    parameters: {
      type: Type.OBJECT,
      properties: {
        platform: { type: Type.STRING, description: 'telegram، telegram_supplemental یا rubika' },
        draft_id: { type: Type.STRING, description: 'شناسه پیش نویس آگهی' },
        confirm: { type: Type.BOOLEAN, description: 'باید حتما true باشد و کاربر صراحتا تایید کرده باشد' },
      },
      required: ['platform', 'confirm'],
    },
  },
];

export const OPENAI_CHATBOT_AD_TOOLS = GEMINI_CHATBOT_AD_TOOL_DECLARATIONS.map((fn) => ({
  type: 'function',
  function: {
    name: fn.name,
    description: fn.description,
    parameters: fn.parameters,
  },
}));

function hasExplicitPublishIntentInMessage(messageText: string, platform: string): boolean {
  const clean = messageText.toLowerCase();
  const hasConfirmVerb =
    clean.includes('تایید') ||
    clean.includes('منتشر کن') ||
    clean.includes('انتشار بده') ||
    clean.includes('بفرست') ||
    clean.includes('ارسال کن') ||
    clean.includes('پخش کن') ||
    clean.includes('بله منتشر');
  if (!hasConfirmVerb) return false;
  if (platform === 'telegram') {
    return clean.includes('تلگرام') || clean.includes('telegram') || clean.includes('کانال');
  }
  if (platform === 'telegram_supplemental') {
    return (
      clean.includes('تلگرام مکمل') ||
      clean.includes('telethon') ||
      clean.includes('مکمل') ||
      clean.includes('تلگرام') ||
      clean.includes('کانال')
    );
  }
  if (platform === 'rubika') {
    return clean.includes('روبیکا') || clean.includes('rubika') || clean.includes('کانال');
  }
  return false;
}

function platformFaLabel(platform: BotPlatform): string {
  if (platform === 'telegram') return 'تلگرام';
  if (platform === 'telegram_supplemental') return 'تلگرام مکمل (Telethon)';
  return 'روبیکا';
}

export interface DispatchMediaAttachment {
  mediaType: 'image' | 'video';
  filePath?: string;
}

async function sendTelegramPostWithOptionalMedia(params: {
  botToken: string;
  destination: string;
  caption: string;
  mediaFiles: DispatchMediaAttachment[];
  proxyAccessor: TelegramProxyContextAccessor;
  signal: AbortSignal;
}): Promise<string> {
  const { botToken, destination, caption, mediaFiles, proxyAccessor, signal } = params;
  const localFiles = mediaFiles.filter((m) => Boolean(m.filePath)).slice(0, 10);

  if (localFiles.length > 1) {
    const form = new FormData();
    form.append('chat_id', destination);
    const mediaMeta: Array<Record<string, unknown>> = [];
    for (let idx = 0; idx < localFiles.length; idx += 1) {
      const item = localFiles[idx];
      const fieldName = `file_${idx}`;
      const buf = await fs.readFile(item.filePath!);
      const filename = path.basename(item.filePath!) || `${fieldName}.jpg`;
      form.append(fieldName, new Blob([buf]), filename);
      mediaMeta.push({
        type: item.mediaType === 'video' ? 'video' : 'photo',
        media: `attach://${fieldName}`,
        ...(idx === 0 ? { caption: caption.slice(0, 1024) } : {}),
      });
    }
    form.append('media', JSON.stringify(mediaMeta));
    const resp = await executeExpressTelegramCall({
      operationName: 'publish_ad_media_group',
      idempotent: false,
      accessor: proxyAccessor,
      fn: (proxyUrl) =>
        telegramHttpMultipartRequest<{ ok?: boolean; result?: Array<{ message_id?: number }> }>({
          path: `/bot${botToken}/sendMediaGroup`,
          formData: form,
          proxyUrl,
          signal,
        }),
    });
    const first = Array.isArray(resp?.data?.result) ? resp.data.result[0] : undefined;
    return first?.message_id ? String(first.message_id) : '';
  }

  if (localFiles.length === 1) {
    const only = localFiles[0];
    const form = new FormData();
    form.append('chat_id', destination);
    form.append('caption', caption.slice(0, 1024));
    const buf = await fs.readFile(only.filePath!);
    const filename = path.basename(only.filePath!) || (only.mediaType === 'video' ? 'video.mp4' : 'photo.jpg');
    const isVideo = only.mediaType === 'video';
    form.append(isVideo ? 'video' : 'photo', new Blob([buf]), filename);
    const resp = await executeExpressTelegramCall({
      operationName: isVideo ? 'publish_ad_video' : 'publish_ad_photo',
      idempotent: false,
      accessor: proxyAccessor,
      fn: (proxyUrl) =>
        telegramHttpMultipartRequest<{ ok?: boolean; result?: { message_id?: number } }>({
          path: `/bot${botToken}/${isVideo ? 'sendVideo' : 'sendPhoto'}`,
          formData: form,
          proxyUrl,
          signal,
        }),
    });
    return resp?.data?.result?.message_id ? String(resp.data.result.message_id) : '';
  }

  const resp = await executeExpressTelegramCall({
    operationName: 'publish_ad',
    idempotent: false,
    accessor: proxyAccessor,
    fn: (proxyUrl) =>
      telegramHttpJsonRequest<{ ok?: boolean; result?: { message_id?: number } }>({
        path: `/bot${botToken}/sendMessage`,
        method: 'POST',
        body: {
          chat_id: destination,
          text: caption,
          disable_web_page_preview: true,
        },
        proxyUrl,
        signal,
      }),
  });
  return resp?.data?.result?.message_id ? String(resp.data.result.message_id) : '';
}

async function trySendTelegramLocationNonBlocking(params: {
  botToken: string;
  destination: string;
  latitude: number;
  longitude: number;
  proxyAccessor: TelegramProxyContextAccessor;
  signal: AbortSignal;
}): Promise<{ sent: boolean; warning?: string }> {
  const { botToken, destination, latitude, longitude, proxyAccessor, signal } = params;
  if (!isValidLatLng(latitude, longitude)) {
    return { sent: false, warning: 'مختصات مکانی معتبر برای ارسال روی نقشه تلگرام موجود نبود.' };
  }
  // Enforce public privacy: always coarsen coordinates before public channel dispatch
  const approx = coarsenLatLng(latitude, longitude);
  try {
    const resp = await executeExpressTelegramCall({
      operationName: 'publish_ad_location',
      idempotent: false,
      accessor: proxyAccessor,
      fn: (proxyUrl) =>
        telegramHttpJsonRequest<{ ok?: boolean; description?: string }>({
          path: `/bot${botToken}/sendLocation`,
          method: 'POST',
          body: {
            chat_id: destination,
            latitude: approx.lat,
            longitude: approx.lng,
            horizontal_accuracy: 600,
          },
          proxyUrl,
          signal,
        }),
    });
    if (resp.status >= 200 && resp.status < 300 && resp.data?.ok) {
      return { sent: true };
    }
    return {
      sent: false,
      warning: resp.data?.description || `خطای غیربحرانی ارسال موقعیت (HTTP ${resp.status})`,
    };
  } catch (err) {
    return {
      sent: false,
      warning: sanitizeBotTokenError(err instanceof Error ? err.message : String(err), botToken),
    };
  }
}

async function uploadRubikaMediaFile(params: {
  botToken: string;
  filePath: string;
  rubikaType: 'Image' | 'Video';
  signal: AbortSignal;
}): Promise<string> {
  const { botToken, filePath, rubikaType, signal } = params;
  const reqResp = await fetch(`https://botapi.rubika.ir/v3/${botToken}/requestSendFile`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: rubikaType }),
    signal,
  });
  const reqBody = (await reqResp.json().catch(() => ({}))) as {
    status?: string;
    status_det?: string;
    message?: string;
    upload_url?: string;
    data?: { upload_url?: string };
  };
  const reqStatus = String(reqBody.status || '').toUpperCase();
  if (!reqResp.ok || (reqStatus && reqStatus !== 'OK')) {
    throw new Error(
      sanitizeBotTokenError(
        String(reqBody.status_det || reqBody.message || `Rubika requestSendFile HTTP ${reqResp.status}`),
        botToken,
      ),
    );
  }
  const uploadUrl = String(reqBody.data?.upload_url || reqBody.upload_url || '').trim();
  if (!uploadUrl || !/^https?:\/\//i.test(uploadUrl)) {
    throw new Error('آدرس آپلود رسانه (upload_url) از سرویس روبیکا دریافت نشد.');
  }

  const buf = await fs.readFile(filePath);
  const filename = path.basename(filePath) || (rubikaType === 'Video' ? 'video.mp4' : 'photo.jpg');
  const form = new FormData();
  form.append('file', new Blob([buf]), filename);

  const upResp = await fetch(uploadUrl, {
    method: 'POST',
    body: form,
    signal,
  });
  const upBody = (await upResp.json().catch(() => ({}))) as {
    file_id?: string;
    data?: { file_id?: string };
  };
  if (!upResp.ok) {
    throw new Error(`آپلود رسانه در سرور روبیکا ناموفق بود (HTTP ${upResp.status}).`);
  }
  const fileId = String(upBody.data?.file_id || upBody.file_id || '').trim();
  if (!fileId) {
    throw new Error('شناسه فایل (file_id) پس از آپلود از سرویس روبیکا دریافت نشد.');
  }
  return fileId;
}

async function sendRubikaPostWithOptionalMedia(params: {
  botToken: string;
  destination: string;
  caption: string;
  mediaFiles: DispatchMediaAttachment[];
  signal: AbortSignal;
}): Promise<string> {
  const { botToken, destination, caption, mediaFiles, signal } = params;
  const localFiles = mediaFiles.filter((m) => Boolean(m.filePath)).slice(0, 10);

  if (localFiles.length > 0) {
    let firstMsgId = '';
    let captionSent = false;
    const captionFitsMedia = caption.length <= 1024;
    for (let idx = 0; idx < localFiles.length; idx += 1) {
      const item = localFiles[idx];
      const rubikaType: 'Image' | 'Video' = item.mediaType === 'video' ? 'Video' : 'Image';
      const fileId = await uploadRubikaMediaFile({
        botToken,
        filePath: item.filePath!,
        rubikaType,
        signal,
      });
      const payload: Record<string, unknown> = {
        chat_id: destination,
        file_id: fileId,
        type: rubikaType,
        disable_notification: false,
      };
      if (idx === 0 && caption && captionFitsMedia) {
        payload.caption = caption;
        captionSent = true;
      }
      const sendResp = await fetch(`https://botapi.rubika.ir/v3/${botToken}/sendFile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      });
      const sendBody = (await sendResp.json().catch(() => ({}))) as {
        status?: string;
        status_det?: string;
        message?: string;
        message_id?: string;
        data?: { message_id?: string };
      };
      const statusUpper = String(sendBody.status || '').toUpperCase();
      if (!sendResp.ok || (statusUpper && statusUpper !== 'OK')) {
        throw new Error(
          sanitizeBotTokenError(
            String(sendBody.status_det || sendBody.message || `Rubika sendFile HTTP ${sendResp.status}`),
            botToken,
          ),
        );
      }
      const mid = String(sendBody.data?.message_id || sendBody.message_id || '').trim();
      if (!firstMsgId && mid) firstMsgId = mid;
    }
    if (caption && !captionSent) {
      const textRes = await sendRubikaReplyWithButtons(
        botToken,
        destination,
        caption,
        signal,
        null,
        { allowDegradedFallback: false },
      );
      if (!firstMsgId && textRes.messageId) firstMsgId = textRes.messageId;
    }
    return firstMsgId;
  }

  const resp = await sendRubikaReplyWithButtons(
    botToken,
    destination,
    caption,
    signal,
    null,
    { allowDegradedFallback: false },
  );
  return resp.messageId || '';
}

async function trySendRubikaLocationNonBlocking(params: {
  botToken: string;
  destination: string;
  latitude: number;
  longitude: number;
  signal: AbortSignal;
}): Promise<{ sent: boolean; warning?: string }> {
  const { botToken, destination, latitude, longitude, signal } = params;
  try {
    const resp = await fetch(`https://botapi.rubika.ir/v3/${botToken}/sendLocation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: destination,
        latitude: String(Number(latitude.toFixed(2))),
        longitude: String(Number(longitude.toFixed(2))),
      }),
      signal,
    });
    const body = (await resp.json().catch(() => ({}))) as {
      status?: string;
      status_det?: string;
      message?: string;
    };
    const statusUpper = String(body.status || '').toUpperCase();
    if (!resp.ok || (statusUpper && statusUpper !== 'OK')) {
      return {
        sent: false,
        warning: sanitizeBotTokenError(
          String(body.status_det || body.message || `Rubika sendLocation HTTP ${resp.status}`),
          botToken,
        ),
      };
    }
    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      warning: sanitizeBotTokenError(err instanceof Error ? err.message : String(err), botToken),
    };
  }
}

export async function dispatchExpressBotTextPost(params: {
  store: ChatbotAdExecutionStore;
  platform: BotPlatform;
  caption: string;
  destinationOverride?: string;
  propertyId?: string;
  propertyCode?: string;
  propertyTitle?: string;
  actorLabel: string;
  proxyAccessor: TelegramProxyContextAccessor;
  mediaFiles?: DispatchMediaAttachment[];
  locationDisplayMode?: AdTemplateLocationDisplayMode;
  sendTelegramLocationPin?: boolean;
  publicLatitude?: number | null;
  publicLongitude?: number | null;
}): Promise<
  | {
      ok: true;
      externalMessageId: string;
      destination: string;
      locationSent?: boolean;
      locationWarning?: string;
      job: StoredPublicationJob;
    }
  | { ok: false; status: number; detail: string; job?: StoredPublicationJob }
> {
  const {
    store,
    platform,
    caption,
    destinationOverride,
    propertyId,
    propertyCode,
    propertyTitle,
    actorLabel,
    proxyAccessor,
    mediaFiles = [],
    locationDisplayMode = 'city_neighbourhood',
    sendTelegramLocationPin = false,
    publicLatitude = null,
    publicLongitude = null,
  } = params;
  assertNoConfidentialLeak(caption);

  const cfg = store.botRuntime[platform];
  const envCfg = resolvePlatformEnvConfig(platform);
  const encryptionSecret = proxyAccessor.getEncryptionSecret();
  const telethonSecrets =
    platform === 'telegram_supplemental'
      ? resolveTelethonRuntimeSecrets(cfg, encryptionSecret)
      : null;
  const botTokenInfo =
    platform !== 'telegram_supplemental'
      ? resolveExpressBotToken(cfg, encryptionSecret)
      : null;
  const effectiveToken = botTokenInfo?.token || '';
  const destination = resolveExpressBotEffectiveDestination(
    cfg,
    envCfg.defaultDestination,
    destinationOverride,
  );
  if (!destination) {
    return {
      ok: false,
      status: 400,
      detail: `هنوز کانالی برای ربات ${platformFaLabel(platform)} متصل نشده است. از بخش مرکزی مدیریت ربات ها یک کانال را متصل کنید.`,
    };
  }

  if (platform === 'telegram_supplemental') {
    if (!telethonSecrets?.credentialsReady) {
      const job: StoredPublicationJob = {
        id: `job-${crypto.randomUUID().slice(0, 8)}`,
        propertyId: propertyId || '',
        platform,
        propertyCode: propertyCode || '-',
        propertyTitle: propertyTitle || 'آگهی تولید شده',
        destination,
        status: 'failed',
        message: 'اطلاعات احراز هویت Telethon (API ID / API Hash و توکن یا Session) تکمیل نشده است.',
        timestamp: new Date().toISOString(),
      };
      store.botPublicationJobs.unshift(job);
      if (store.botPublicationJobs.length > 150) store.botPublicationJobs.length = 150;
      return { ok: false, status: 400, detail: job.message, job };
    }
    if (telethonSecrets.authMode === 'user_session' || isPlaceholderBotToken(telethonSecrets.botToken)) {
      const job: StoredPublicationJob = {
        id: `job-${crypto.randomUUID().slice(0, 8)}`,
        propertyId: propertyId || '',
        platform,
        propertyCode: propertyCode || '-',
        propertyTitle: propertyTitle || 'آگهی در صف تلگرام مکمل',
        destination,
        status: 'queued',
        message: 'در حالت Session کاربری، انتشار از طریق سرویس مستقل Python Telethon MTProto انجام می شود.',
        timestamp: new Date().toISOString(),
      };
      store.botPublicationJobs.unshift(job);
      if (store.botPublicationJobs.length > 150) store.botPublicationJobs.length = 150;
      return { ok: true, externalMessageId: '', destination, job };
    }
  } else if (!effectiveToken || isPlaceholderBotToken(effectiveToken)) {
    const job: StoredPublicationJob = {
      id: `job-${crypto.randomUUID().slice(0, 8)}`,
      propertyId: propertyId || '',
      platform,
      propertyCode: propertyCode || '-',
      propertyTitle: propertyTitle || 'آگهی تولید شده',
      destination,
      status: 'failed',
      message: 'توکن ربات در پنل مدیریت یا تنظیمات سرور ثبت نشده است.',
      timestamp: new Date().toISOString(),
    };
    store.botPublicationJobs.unshift(job);
    if (store.botPublicationJobs.length > 150) store.botPublicationJobs.length = 150;
    return { ok: false, status: 400, detail: job.message, job };
  }

  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 25000);
  try {
    let externalId = '';
    let locationSent = false;
    let locationWarning: string | undefined;

    if (platform === 'telegram') {
      externalId = await sendTelegramPostWithOptionalMedia({
        botToken: effectiveToken,
        destination,
        caption,
        mediaFiles,
        proxyAccessor,
        signal: ctrl.signal,
      });
    } else if (platform === 'telegram_supplemental') {
      externalId = await sendTelegramPostWithOptionalMedia({
        botToken: telethonSecrets!.botToken,
        destination,
        caption,
        mediaFiles,
        proxyAccessor,
        signal: ctrl.signal,
      });
    } else {
      externalId = await sendRubikaPostWithOptionalMedia({
        botToken: effectiveToken,
        destination,
        caption,
        mediaFiles,
        signal: ctrl.signal,
      });
    }

    // Non-blocking approximate location pin dispatch (only when mode permits approximate/link)
    const canSendLocPin =
      sendTelegramLocationPin &&
      (locationDisplayMode === 'approximate' || locationDisplayMode === 'link_only') &&
      typeof publicLatitude === 'number' &&
      typeof publicLongitude === 'number' &&
      isValidLatLng(publicLatitude, publicLongitude);
    if (canSendLocPin) {
      const approxLat = Number(publicLatitude!.toFixed(2));
      const approxLng = Number(publicLongitude!.toFixed(2));
      if (platform === 'rubika') {
        const locRes = await trySendRubikaLocationNonBlocking({
          botToken: effectiveToken,
          destination,
          latitude: approxLat,
          longitude: approxLng,
          signal: ctrl.signal,
        });
        locationSent = locRes.sent;
        locationWarning = locRes.warning;
      } else {
        const locToken = platform === 'telegram_supplemental' ? telethonSecrets!.botToken : effectiveToken;
        if (locToken && !isPlaceholderBotToken(locToken)) {
          const locRes = await trySendTelegramLocationNonBlocking({
            botToken: locToken,
            destination,
            latitude: approxLat,
            longitude: approxLng,
            proxyAccessor,
            signal: ctrl.signal,
          });
          locationSent = locRes.sent;
          locationWarning = locRes.warning;
        }
      }
    }

    const now = new Date().toISOString();
    cfg.lastPublishedAt = now;
    cfg.lastSuccessfulApiAt = now;
    cfg.lastErrorMessage = '';
    cfg.lastReport = `انتشار موفق ${propertyCode || 'آگهی'} در ${destination}${locationSent ? ' (همراه با پین تقریبی نقشه)' : ''}`;

    const job: StoredPublicationJob = {
      id: `job-${crypto.randomUUID().slice(0, 8)}`,
      propertyId: propertyId || '',
      platform,
      propertyCode: propertyCode || '-',
      propertyTitle: propertyTitle || 'آگهی منتشرشده',
      destination,
      status: 'success',
      message: locationWarning
        ? `انتشار موفق توسط ${actorLabel} (هشدار غیربحرانی موقعیت: ${locationWarning})`
        : `انتشار موفق توسط ${actorLabel}${locationSent ? ' + موقعیت تقریبی' : ''}`,
      externalMessageId: externalId,
      timestamp: now,
    };
    store.botPublicationJobs.unshift(job);
    if (store.botPublicationJobs.length > 150) store.botPublicationJobs.length = 150;
    return { ok: true, externalMessageId: externalId, destination, locationSent, locationWarning, job };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const safeErr =
      platform === 'telegram_supplemental' && telethonSecrets
        ? sanitizeTelethonError(rawMsg, {
            apiId: telethonSecrets.apiId,
            apiHash: telethonSecrets.apiHash,
            botToken: telethonSecrets.botToken,
            sessionString: telethonSecrets.sessionString,
            phoneNumber: telethonSecrets.phoneNumber,
          })
        : sanitizeBotTokenError(rawMsg, effectiveToken);
    const job: StoredPublicationJob = {
      id: `job-${crypto.randomUUID().slice(0, 8)}`,
      propertyId: propertyId || '',
      platform,
      propertyCode: propertyCode || '-',
      propertyTitle: propertyTitle || 'آگهی',
      destination,
      status: 'failed',
      message: safeErr,
      timestamp: new Date().toISOString(),
    };
    store.botPublicationJobs.unshift(job);
    if (store.botPublicationJobs.length > 150) store.botPublicationJobs.length = 150;
    cfg.lastErrorAt = new Date().toISOString();
    cfg.lastErrorMessage = safeErr;
    return { ok: false, status: 502, detail: safeErr, job };
  } finally {
    clearTimeout(timeout);
  }
}

export async function executeChatbotAdToolCall(params: {
  toolName: string;
  args: Record<string, unknown>;
  store: ChatbotAdExecutionStore;
  actor: ChatbotActorContext;
  conversationId: string;
  latestUserMessage: string;
  contactCtx: AdContactContext;
  proxyAccessor: TelegramProxyContextAccessor;
  persist: () => void;
}): Promise<{
  result: Record<string, unknown>;
  producedDraft?: StoredChatbotAdDraft;
}> {
  const { toolName, args, store, actor, conversationId, latestUserMessage, contactCtx, proxyAccessor, persist } = params;
  const now = new Date().toISOString();
  store.adTemplates = ensureDefaultAdTemplates(store.adTemplates, now);

  if (toolName === 'list_ad_templates') {
    const includeInactive = Boolean(args.include_inactive ?? false);
    const items = store.adTemplates
      .filter((t) => !t.isDeleted && (includeInactive || t.isActive))
      .map((t) => ({
        id: t.id,
        key: t.key,
        name: t.name,
        category_slug: t.categorySlug,
        deal_type: t.dealType,
        is_active: t.isActive,
        is_default: t.isDefault,
        is_system_core: t.isSystemCore,
        location_display_mode: t.locationDisplayMode,
        include_map_link: t.includeMapLink,
        fields: t.fieldsConfig.filter((f) => f.enabled).map((f) => `${f.fieldKey}:${f.label}`),
      }));
    return { result: { ok: true, count: items.length, templates: items } };
  }

  if (toolName === 'create_ad_template') {
    if (!canManageAdTemplates(actor)) {
      recordAdTemplateAuditInStore(store, {
        templateId: null,
        templateKey: String(args.name ?? 'custom'),
        templateName: String(args.name ?? ''),
        action: 'permission_denied',
        source: 'chatbot',
        actorType: actor.actorScope,
        actorLabel: actor.actorLabel,
        details: 'تلاش غیرمجاز برای ایجاد قالب آگهی از طریق چت بات',
      });
      persist();
      return {
        result: {
          ok: false,
          permission_denied: true,
          detail: 'شما مجوز ایجاد یا تغییر قالب های آگهی را ندارید.',
        },
      };
    }

    const fieldKeys = Array.isArray(args.field_keys) && args.field_keys.length > 0
      ? args.field_keys.map((x) => String(x))
      : ['code', 'location', 'area', 'price', 'description', 'office_address', 'contact_links'];

    const defaultFields = fieldKeys.map((fk, idx) => ({
      id: `${fk}_${idx}`,
      field_key: fk,
      label: fk === 'code' ? 'کد ملک'
        : fk === 'location' ? 'محدوده'
        : fk === 'area' ? 'متراژ'
        : fk === 'bedrooms' ? 'تعداد خواب'
        : fk === 'price' ? 'قیمت کل'
        : fk === 'deposit' ? 'رهن'
        : fk === 'monthly_rent' ? 'اجاره'
        : fk === 'full_mortgage' ? 'رهن کامل'
        : fk === 'description' ? 'توضیحات'
        : fk === 'office_address' ? 'آدرس دفتر'
        : fk === 'contact_links' ? 'راه های ارتباطی'
        : fk,
      enabled: true,
      show_label: fk !== 'contact_links' && fk !== 'divider',
      deal_scope: fk === 'price' ? 'sale_only' : (fk === 'deposit' || fk === 'monthly_rent') ? 'rent_only' : fk === 'full_mortgage' ? 'mortgage_only' : 'all',
    }));

    try {
      const normalized = normalizeAdTemplateInput(
        {
          name: args.name,
          category_slug: args.category_slug,
          deal_type: args.deal_type || 'sale_presale',
          header_text: args.header_text || `${String(args.name || '')} | املاک کاشانه`,
          footer_text: args.footer_text || '',
          is_default: Boolean(args.is_default),
          location_display_mode: args.location_display_mode,
          include_map_link: args.include_map_link,
          fields_config: defaultFields,
        },
        false,
      );
      let uniqueKey = normalized.key || `custom_${crypto.randomUUID().slice(0, 6)}`;
      let suffix = 2;
      while (store.adTemplates.some((t) => !t.isDeleted && t.key === uniqueKey)) {
        uniqueKey = `${normalized.key}_${suffix}`;
        suffix += 1;
      }
      if (normalized.isDefault && normalized.categorySlug) {
        for (const t of store.adTemplates) {
          if (t.categorySlug === normalized.categorySlug && t.dealType === normalized.dealType) {
            t.isDefault = false;
          }
        }
      }
      const created: StoredAdTemplate = {
        id: `adtmpl-${crypto.randomUUID().slice(0, 10)}`,
        key: uniqueKey,
        name: normalized.name!,
        description: normalized.description ?? '',
        categorySlug: normalized.categorySlug ?? '',
        dealType: (normalized.dealType ?? 'sale_presale') as AdTemplateDealType,
        isActive: true,
        isDefault: Boolean(normalized.isDefault),
        isSystemCore: false,
        headerText: normalized.headerText ?? '',
        footerText: normalized.footerText ?? '',
        dividerText: '------------------------',
        includeContactInfo: true,
        includeSocialLinks: true,
        includeSiteUrl: true,
        includeMedia: normalized.includeMedia ?? true,
        maxImages: normalized.maxImages ?? 5,
        includeVideo: normalized.includeVideo ?? false,
        mediaOrder: normalized.mediaOrder ?? 'primary_first',
        locationDisplayMode: normalized.locationDisplayMode ?? 'city_neighbourhood',
        includeMapLink: normalized.includeMapLink ?? false,
        fieldsConfig: normalized.fieldsConfig ?? [],
        sortOrder: 150,
        createdByLabel: actor.actorLabel,
        updatedByLabel: actor.actorLabel,
        createdAt: now,
        updatedAt: now,
      };
      store.adTemplates.push(created);
      recordAdTemplateAuditInStore(store, {
        templateId: created.id,
        templateKey: created.key,
        templateName: created.name,
        action: 'create',
        source: 'chatbot',
        actorType: 'admin',
        actorLabel: actor.actorLabel,
        details: `ایجاد قالب جدید از طریق چت بات: ${created.name}`,
        afterSnapshot: serializeAdTemplate(created),
      });
      persist();
      return { result: { ok: true, template: serializeAdTemplate(created) } };
    } catch (err) {
      return { result: { ok: false, detail: err instanceof Error ? err.message : String(err) } };
    }
  }

  if (toolName === 'update_ad_template') {
    if (!canManageAdTemplates(actor)) {
      recordAdTemplateAuditInStore(store, {
        templateId: null,
        templateKey: String(args.template_key_or_id ?? ''),
        templateName: '',
        action: 'permission_denied',
        source: 'chatbot',
        actorType: actor.actorScope,
        actorLabel: actor.actorLabel,
        details: 'تلاش غیرمجاز برای ویرایش قالب آگهی از طریق چت بات',
      });
      persist();
      return {
        result: {
          ok: false,
          permission_denied: true,
          detail: 'شما مجوز ویرایش قالب های آگهی را ندارید.',
        },
      };
    }
    const targetRef = String(args.template_key_or_id ?? '').trim();
    const target = store.adTemplates.find((t) => !t.isDeleted && (t.key === targetRef || t.id === targetRef));
    if (!target) {
      return { result: { ok: false, detail: 'قالب مورد نظر یافت نشد.' } };
    }
    const before = serializeAdTemplate(target);

    if (typeof args.name === 'string' && args.name.trim()) target.name = args.name.trim();
    if (typeof args.header_text === 'string') target.headerText = args.header_text.trim();
    if (typeof args.footer_text === 'string') target.footerText = args.footer_text.trim();
    if (typeof args.is_active === 'boolean') target.isActive = args.is_active;
    if (
      typeof args.location_display_mode === 'string' &&
      ['none', 'city_neighbourhood', 'approximate', 'link_only', 'exact_internal'].includes(
        args.location_display_mode.trim(),
      )
    ) {
      target.locationDisplayMode = args.location_display_mode.trim() as AdTemplateLocationDisplayMode;
    }
    if (typeof args.include_map_link === 'boolean') {
      target.includeMapLink = args.include_map_link;
    }
    if (args.is_default === true) {
      for (const other of store.adTemplates) {
        if (other.id !== target.id && other.categorySlug === target.categorySlug && other.dealType === target.dealType) {
          other.isDefault = false;
        }
      }
      target.isDefault = true;
    }

    if (typeof args.disable_field_key === 'string' && args.disable_field_key.trim()) {
      const f = target.fieldsConfig.find((item) => item.fieldKey === args.disable_field_key);
      if (f) f.enabled = false;
    }
    if (typeof args.enable_field_key === 'string' && args.enable_field_key.trim()) {
      const f = target.fieldsConfig.find((item) => item.fieldKey === args.enable_field_key);
      if (f) f.enabled = true;
    }
    if (typeof args.rename_field_key === 'string' && typeof args.rename_field_label === 'string' && args.rename_field_label.trim()) {
      const f = target.fieldsConfig.find((item) => item.fieldKey === args.rename_field_key);
      if (f) f.label = args.rename_field_label.trim();
    }
    if (typeof args.add_field_key === 'string' && args.add_field_key.trim()) {
      const fk = args.add_field_key.trim();
      const exists = target.fieldsConfig.find((item) => item.fieldKey === fk);
      if (exists) {
        exists.enabled = true;
        if (typeof args.add_field_label === 'string' && args.add_field_label.trim()) {
          exists.label = args.add_field_label.trim();
        }
      } else {
        const newField: AdTemplateFieldConfig = {
          id: `${fk}_${crypto.randomUUID().slice(0, 4)}`,
          fieldKey: fk,
          label: String(args.add_field_label || fk).trim(),
          enabled: true,
          showLabel: fk !== 'contact_links' && fk !== 'divider',
          prefixText: '',
          suffixText: '',
          staticValue: '',
          dealScope: 'all',
          booleanTrueText: 'دارد',
          booleanFalseText: 'ندارد',
          sourceType: 'auto',
        };
        target.fieldsConfig.push(newField);
      }
    }

    target.updatedByLabel = actor.actorLabel;
    target.updatedAt = now;
    recordAdTemplateAuditInStore(store, {
      templateId: target.id,
      templateKey: target.key,
      templateName: target.name,
      action: 'update',
      source: 'chatbot',
      actorType: 'admin',
      actorLabel: actor.actorLabel,
      details: `ویرایش قالب ${target.name} از طریق چت بات`,
      beforeSnapshot: before,
      afterSnapshot: serializeAdTemplate(target),
    });
    persist();
    return { result: { ok: true, template: serializeAdTemplate(target) } };
  }

  if (toolName === 'delete_ad_template') {
    if (!canManageAdTemplates(actor)) {
      return {
        result: { ok: false, permission_denied: true, detail: 'شما مجوز حذف قالب آگهی را ندارید.' },
      };
    }
    const targetRef = String(args.template_key_or_id ?? '').trim();
    const idx = store.adTemplates.findIndex((t) => !t.isDeleted && (t.key === targetRef || t.id === targetRef));
    if (idx === -1) return { result: { ok: false, detail: 'قالب یافت نشد.' } };
    const target = store.adTemplates[idx];
    if (target.isSystemCore) {
      return {
        result: {
          ok: false,
          permission_denied: true,
          detail: 'قالب های پایه سیستم قابل حذف نیستند؛ می توانید آن ها را ویرایش یا غیرفعال کنید.',
        },
      };
    }
    const before = serializeAdTemplate(target);
    store.adTemplates.splice(idx, 1);
    recordAdTemplateAuditInStore(store, {
      templateId: null,
      templateKey: target.key,
      templateName: target.name,
      action: 'delete',
      source: 'chatbot',
      actorType: 'admin',
      actorLabel: actor.actorLabel,
      details: `حذف قالب ${target.name} از طریق چت بات`,
      beforeSnapshot: before,
    });
    persist();
    return { result: { ok: true, deleted_key: target.key } };
  }

  if (toolName === 'generate_property_ad_draft') {
    const code = String(args.property_code ?? '').trim();
    const catalogItem = code
      ? store.catalogContext.find((c) => !c.isDeleted && c.code.toLowerCase() === code.toLowerCase())
      : undefined;

    const categorySlug = String(
      args.category_slug || catalogItem?.category || 'apartment',
    ).trim();
    const dealType = String(
      args.deal_type || catalogItem?.dealType || (args.full_mortgage ? 'mortgage' : args.monthly_rent ? 'rent' : 'sale'),
    ).trim();

    const mergedProp: Record<string, unknown> = {
      code: code || catalogItem?.code || 'KSH-DRAFT',
      slug: catalogItem?.slug || code || 'ksh-draft',
      title: String(args.title || catalogItem?.title || ''),
      category_slug: categorySlug,
      deal_type: dealType,
      province: catalogItem?.province || '',
      city: String(args.city || catalogItem?.city || 'تبریز'),
      district: String(args.district || catalogItem?.district || ''),
      public_location_label: catalogItem?.publicLocationLabel || '',
      location_selected: Boolean(catalogItem?.locationSelected),
      public_latitude: catalogItem?.publicLatitude ?? null,
      public_longitude: catalogItem?.publicLongitude ?? null,
      boundary_polygon: Array.isArray(catalogItem?.boundaryPolygon) ? catalogItem.boundaryPolygon : [],
      area: args.area ?? catalogItem?.area,
      bedrooms: args.bedrooms ?? catalogItem?.bedrooms,
      bathrooms: args.bathrooms ?? catalogItem?.bathrooms,
      total_floors: args.total_floors ?? catalogItem?.totalFloors,
      year_built: args.year_built ?? catalogItem?.yearBuilt,
      has_elevator: args.has_elevator ?? catalogItem?.hasElevator,
      has_parking: args.has_parking ?? catalogItem?.hasParking,
      car_accessible_alley: args.car_accessible_alley ?? catalogItem?.carAccessibleAlley,
      habitable: args.habitable ?? catalogItem?.habitable,
      has_villa: args.has_villa ?? catalogItem?.hasVilla,
      fruit_garden: args.fruit_garden ?? catalogItem?.fruitGarden,
      plantable_land: args.plantable_land ?? catalogItem?.plantableLand,
      water_channels_count: args.water_channels_count ?? catalogItem?.waterChannelsCount,
      utilities: args.utilities ?? catalogItem?.utilities,
      document_type: args.document_type ?? catalogItem?.documentType,
      description: String(args.description ?? catalogItem?.description ?? ''),
      features: catalogItem?.features ?? catalogItem?.equipment ?? [],
      subcategory: args.is_kolangi ? 'kolangi' : undefined,
      pricing: {
        price: args.price ?? catalogItem?.price ?? undefined,
        deposit: args.deposit ?? catalogItem?.deposit ?? undefined,
        monthly_rent: args.monthly_rent ?? catalogItem?.monthlyRent ?? undefined,
        full_mortgage: args.full_mortgage ?? (dealType === 'mortgage' ? (args.deposit ?? catalogItem?.deposit) : undefined),
      },
    };

    try {
      const tmpl = resolveAdTemplate(store.adTemplates, {
        categorySlug,
        dealType,
        propertyData: mergedProp,
        templateKey: typeof args.template_key === 'string' ? args.template_key : undefined,
      });
      const rendered = renderAdWithTemplate({
        template: tmpl,
        propertyData: mergedProp,
        contactCtx,
        includePrice: true,
      });
      const draft: StoredChatbotAdDraft = {
        id: `draft-${crypto.randomUUID().slice(0, 10)}`,
        conversationId,
        actorScope: actor.actorScope,
        actorLabel: actor.actorLabel,
        templateId: tmpl.id,
        templateKey: tmpl.key,
        templateName: tmpl.name,
        propertyId: catalogItem?.id ?? null,
        propertyCode: String(mergedProp.code || ''),
        categorySlug,
        dealType,
        inputPayload: mergedProp,
        renderedText: rendered.renderedText,
        editedText: '',
        status: 'draft',
        publishedPlatforms: [],
        createdAt: now,
        updatedAt: now,
      };
      store.chatbotAdDrafts.unshift(draft);
      if (store.chatbotAdDrafts.length > 200) store.chatbotAdDrafts.length = 200;

      recordAdTemplateAuditInStore(store, {
        templateId: tmpl.id,
        templateKey: tmpl.key,
        templateName: tmpl.name,
        action: 'chatbot_generate',
        source: 'chatbot',
        actorType: actor.actorScope,
        actorLabel: actor.actorLabel,
        details: `تولید پیش نویس آگهی با قالب ${tmpl.name} (${draft.propertyCode})`,
      });
      persist();
      return {
        result: {
          ok: true,
          draft: serializeChatbotAdDraft(draft),
          rendered_text: rendered.renderedText,
          note: 'پیش نویس آگهی با موفقیت آماده شد و هنوز در ربات منتشر نشده است.',
        },
        producedDraft: draft,
      };
    } catch (err) {
      return {
        result: {
          ok: false,
          detail: err instanceof ConfidentialLeakDetectedError || err instanceof Error ? err.message : String(err),
        },
      };
    }
  }

  if (toolName === 'revise_ad_draft') {
    const edited = String(args.edited_text ?? '').trim();
    if (!edited) return { result: { ok: false, detail: 'متن ویرایش شده نمی تواند خالی باشد.' } };
    const draftId = String(args.draft_id ?? '').trim();
    const draft = draftId
      ? store.chatbotAdDrafts.find((d) => d.id === draftId)
      : store.chatbotAdDrafts.find((d) => d.conversationId === conversationId);
    if (!draft) return { result: { ok: false, detail: 'پیش نویس آگهی در این گفتگو یافت نشد.' } };
    if (!canEditChatbotAdDraft(actor, draft)) {
      return { result: { ok: false, permission_denied: true, detail: 'مجوز ویرایش این پیش نویس را ندارید.' } };
    }
    try {
      assertNoConfidentialLeak(edited);
    } catch (err) {
      return { result: { ok: false, detail: err instanceof Error ? err.message : String(err) } };
    }
    draft.editedText = edited;
    draft.updatedAt = now;
    recordAdTemplateAuditInStore(store, {
      templateId: draft.templateId,
      templateKey: draft.templateKey,
      templateName: draft.templateName,
      action: 'chatbot_draft_edit',
      source: 'chatbot',
      actorType: actor.actorScope,
      actorLabel: actor.actorLabel,
      details: `ویرایش متن پیش نویس آگهی ${draft.propertyCode} در چت بات`,
    });
    persist();
    return {
      result: { ok: true, draft: serializeChatbotAdDraft(draft) },
      producedDraft: draft,
    };
  }

  if (toolName === 'publish_ad_draft_to_bot') {
    if (!canPublishBotsFromChatbot(actor)) {
      recordAdTemplateAuditInStore(store, {
        templateId: null,
        templateKey: '',
        templateName: '',
        action: 'permission_denied',
        source: 'chatbot',
        actorType: actor.actorScope,
        actorLabel: actor.actorLabel,
        details: 'تلاش غیرمجاز برای انتشار آگهی در ربات از طریق چت بات',
      });
      persist();
      return {
        result: {
          ok: false,
          permission_denied: true,
          detail: 'انتشار آگهی در تلگرام یا روبیکا فقط برای مدیران دارای مجوز ربات و املاک مجاز است.',
        },
      };
    }
    const platform = String(args.platform ?? '').trim().toLowerCase();
    if (platform !== 'telegram' && platform !== 'telegram_supplemental' && platform !== 'rubika') {
      return { result: { ok: false, detail: 'پلتفرم باید telegram، telegram_supplemental یا rubika باشد.' } };
    }
    if (args.confirm !== true || !hasExplicitPublishIntentInMessage(latestUserMessage, platform)) {
      return {
        result: {
          ok: false,
          needs_confirmation: true,
          detail: 'انتشار در ربات بدون درخواست و تایید صریح شما انجام نمی شود. لطفا پس از بررسی متن پیش نویس صراحتا تایید انتشار در تلگرام یا روبیکا را اعلام کنید.',
        },
      };
    }

    const draftId = String(args.draft_id ?? '').trim();
    const draft = draftId
      ? store.chatbotAdDrafts.find((d) => d.id === draftId)
      : store.chatbotAdDrafts.find((d) => d.conversationId === conversationId);
    if (!draft) {
      return { result: { ok: false, detail: 'ابتدا باید یک پیش نویس آگهی تولید شود.' } };
    }

    const caption = (draft.editedText || draft.renderedText).trim();
    const matchedProp = draft.propertyId
      ? store.catalogContext.find((c) => !c.isDeleted && (c.id === draft.propertyId || c.code === draft.propertyCode))
      : undefined;
    const matchedTmpl = store.adTemplates.find((t) => !t.isDeleted && t.id === draft.templateId);
    const dispatched = await dispatchExpressBotTextPost({
      store,
      platform: platform as BotPlatform,
      caption,
      propertyId: draft.propertyId ?? undefined,
      propertyCode: draft.propertyCode,
      propertyTitle: draft.templateName,
      actorLabel: actor.actorLabel,
      proxyAccessor,
      locationDisplayMode: matchedTmpl?.locationDisplayMode ?? 'city_neighbourhood',
      sendTelegramLocationPin: args.send_location === true || args.sendLocation === true,
      publicLatitude:
        typeof matchedProp?.publicLatitude === 'number'
          ? Number(matchedProp.publicLatitude.toFixed(2))
          : null,
      publicLongitude:
        typeof matchedProp?.publicLongitude === 'number'
          ? Number(matchedProp.publicLongitude.toFixed(2))
          : null,
    });
    if (!dispatched.ok) {
      persist();
      return { result: { ok: false, detail: dispatched.detail } };
    }
    if (!draft.publishedPlatforms.includes(platform)) {
      draft.publishedPlatforms.push(platform);
    }
    draft.status = 'published';
    draft.updatedAt = now;
    recordAdTemplateAuditInStore(store, {
      templateId: draft.templateId,
      templateKey: draft.templateKey,
      templateName: draft.templateName,
      action: 'chatbot_publish',
      source: 'chatbot',
      actorType: 'admin',
      actorLabel: actor.actorLabel,
      details: `انتشار تاییدشده در ${platform} (${dispatched.destination})`,
    });
    persist();
    return {
      result: {
        ok: true,
        platform,
        destination: dispatched.destination,
        external_message_id: dispatched.externalMessageId,
        draft: serializeChatbotAdDraft(draft),
      },
      producedDraft: draft,
    };
  }

  return { result: { ok: false, detail: `ابزار ناشناخته: ${toolName}` } };
}
