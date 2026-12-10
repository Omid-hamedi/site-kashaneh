import type { TelegramProxyEndpoint, TelegramProxyProtocol } from '../types/kashaneh';

export interface ParsedProxyCandidate {
  tempId: string;
  name: string;
  protocol: TelegramProxyProtocol;
  host: string;
  port: string;
  username: string;
  password: string;
  secret: string;
  priority: number;
  rawSource: string;
  detectedFormatLabel: string;
  botApiSupported: boolean;
  selected: boolean;
  validationError: string | null;
  duplicateReason: 'existing' | 'batch' | null;
}

export interface ProxyParseBatchResult {
  candidates: ParsedProxyCandidate[];
  detectedCount: number;
  ignoredLinesCount: number;
}

const VALID_PROTOCOLS: TelegramProxyProtocol[] = ['socks5h', 'socks5', 'http', 'https', 'mtproto'];

const PRIVATE_OR_INTERNAL_HOSTS = new Set([
  'db',
  'postgres',
  'postgresql',
  'redis',
  'web',
  'nginx',
  'frontend',
  'celery',
  'celery_worker',
  'celery_beat',
  'telegram_bot',
  'rubika_bot',
  'metadata',
  'metadata.google.internal',
  '169.254.169.254',
]);

const INTERNAL_SUFFIXES = ['.internal', '.local', '.localhost', '.localdomain', '.invalid', '.arpa'];

function isValidHostString(rawHost: string): boolean {
  const host = rawHost.trim().replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host.length > 253) return false;
  if (host.includes('://') || host.includes('/') || host.includes('@') || /\s/.test(host)) {
    return false;
  }
  if (PRIVATE_OR_INTERNAL_HOSTS.has(host) || INTERNAL_SUFFIXES.some((sfx) => host.endsWith(sfx))) {
    return false;
  }
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
    return false;
  }
  // IPv4 quick validation
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    const octets = host.split('.').map((n) => Number(n));
    if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) return false;
    const [a, b] = octets;
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return false;
    }
    return true;
  }
  // IPv6 quick validation
  if (host.includes(':')) {
    return /^[0-9a-f:]+$/i.test(host);
  }
  // Domain validation
  return host.includes('.') && /^[a-z0-9.-]+$/i.test(host) && !host.startsWith('.') && !host.endsWith('.');
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function makeDefaultProxyName(protocol: TelegramProxyProtocol, host: string, port: string): string {
  const prefix =
    protocol === 'mtproto'
      ? 'MTProto'
      : protocol === 'socks5h'
        ? 'SOCKS5h'
        : protocol === 'socks5'
          ? 'SOCKS5'
          : protocol === 'https'
            ? 'HTTPS'
            : 'HTTP';
  const cleanHost = host.trim() || 'نامشخص';
  const cleanPort = port.trim() || '?';
  return `${prefix} - ${cleanHost}:${cleanPort}`.slice(0, 120);
}

function inferProtocolFromPort(port: string): TelegramProxyProtocol {
  const num = Number(port);
  if (num === 443) return 'https';
  if (num === 80 || num === 8080 || num === 3128 || num === 8888) return 'http';
  return 'socks5h';
}

export function validateParsedProxyCandidate(candidate: ParsedProxyCandidate): string | null {
  const cleanProto = candidate.protocol;
  if (!VALID_PROTOCOLS.includes(cleanProto)) {
    return 'پروتکل پروکسی معتبر نیست.';
  }
  const cleanHost = candidate.host.trim().replace(/^\[|\]$/g, '');
  if (!cleanHost) {
    return 'آدرس سرور یا دامنه استخراج نشد.';
  }
  if (!isValidHostString(cleanHost)) {
    return 'نشانی سرور نامعتبر است یا به آدرس داخلی/مسدود شده اشاره دارد.';
  }
  const portNum = Number(candidate.port);
  if (!candidate.port.trim() || !Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
    return 'شماره پورت باید عددی بین ۱ تا ۶۵۵۳۵ باشد.';
  }
  if (cleanProto === 'mtproto') {
    const cleanSecret = candidate.secret.trim();
    if (!cleanSecret) {
      return 'کلید Secret برای پروکسی MTProto یافت نشد.';
    }
    if (cleanSecret.length < 6 || cleanSecret.length > 256 || /\s/.test(cleanSecret)) {
      return 'فرمت کلید Secret برای پروکسی MTProto معتبر نیست.';
    }
  }
  if (candidate.username.length > 120) {
    return 'نام کاربری پروکسی بسیار طولانی است.';
  }
  return null;
}

export function buildCandidateDedupeKey(candidate: {
  protocol: string;
  host: string;
  port: string | number;
  username?: string;
}): string {
  const proto = String(candidate.protocol || '').trim().toLowerCase();
  const normProto = proto === 'socks5' ? 'socks5h' : proto;
  const normHost = String(candidate.host || '').trim().replace(/^\[|\]$/g, '').toLowerCase();
  const normPort = String(candidate.port || '').trim();
  const normUser = normProto === 'mtproto' ? '' : String(candidate.username || '').trim();
  return `${normProto}|${normHost}|${normPort}|${normUser}`;
}

export function recomputeParsedCandidates(
  candidates: ParsedProxyCandidate[],
  existingProxies: TelegramProxyEndpoint[]
): ParsedProxyCandidate[] {
  const existingKeys = new Set(
    existingProxies.map((p) =>
      buildCandidateDedupeKey({
        protocol: p.protocol,
        host: p.host,
        port: p.port,
        username: '',
      })
    )
  );
  const existingHostProtoKeys = new Set(
    existingProxies.map(
      (p) =>
        `${String(p.protocol).toLowerCase() === 'socks5' ? 'socks5h' : String(p.protocol).toLowerCase()}|${p.host
          .trim()
          .toLowerCase()}|${p.port}`
    )
  );

  const seenBatchKeys = new Set<string>();
  return candidates.map((item) => {
    const botApiSupported = item.protocol !== 'mtproto';
    const validationError = validateParsedProxyCandidate(item);
    const fullKey = buildCandidateDedupeKey(item);
    const hostProtoKey = `${item.protocol === 'socks5' ? 'socks5h' : item.protocol}|${item.host
      .trim()
      .replace(/^\[|\]$/g, '')
      .toLowerCase()}|${item.port.trim()}`;

    let duplicateReason: 'existing' | 'batch' | null = null;
    if (!validationError) {
      if (existingKeys.has(fullKey) || existingHostProtoKeys.has(hostProtoKey)) {
        duplicateReason = 'existing';
      } else if (seenBatchKeys.has(hostProtoKey)) {
        duplicateReason = 'batch';
      } else {
        seenBatchKeys.add(hostProtoKey);
      }
    }

    return {
      ...item,
      botApiSupported,
      validationError,
      duplicateReason,
      selected: validationError || duplicateReason ? false : item.selected,
    };
  });
}

function createCandidate(
  partial: {
    protocol: TelegramProxyProtocol;
    host: string;
    port: string;
    username?: string;
    password?: string;
    secret?: string;
    name?: string;
    rawSource: string;
    detectedFormatLabel: string;
  },
  index: number
): ParsedProxyCandidate {
  const cleanHost = partial.host.trim().replace(/^\[|\]$/g, '').toLowerCase();
  const cleanPort = partial.port.trim();
  const proto = partial.protocol;
  const candidate: ParsedProxyCandidate = {
    tempId: `imp-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
    name: (partial.name || '').trim() || makeDefaultProxyName(proto, cleanHost, cleanPort),
    protocol: proto,
    host: cleanHost,
    port: cleanPort,
    username: proto === 'mtproto' ? '' : (partial.username || '').trim(),
    password: proto === 'mtproto' ? '' : partial.password || '',
    secret: proto === 'mtproto' ? (partial.secret || '').trim() : '',
    priority: 10 + index * 5,
    rawSource: partial.rawSource,
    detectedFormatLabel: partial.detectedFormatLabel,
    botApiSupported: proto !== 'mtproto',
    selected: true,
    validationError: null,
    duplicateReason: null,
  };
  candidate.validationError = validateParsedProxyCandidate(candidate);
  if (candidate.validationError) {
    candidate.selected = false;
  }
  return candidate;
}

function parseTelegramShareUrl(rawUrl: string, index: number): ParsedProxyCandidate | null {
  const cleaned = rawUrl.replace(/&amp;/gi, '&').trim();
  let normalizedUrl = cleaned;
  if (/^(t\.me|telegram\.me)\/(proxy|socks)/i.test(cleaned)) {
    normalizedUrl = `https://${cleaned}`;
  } else if (/^tg:\/\//i.test(cleaned)) {
    normalizedUrl = cleaned.replace(/^tg:\/\//i, 'https://tg.internal/');
  }

  try {
    const u = new URL(normalizedUrl);
    const pathname = u.pathname.replace(/\/+$/, '').toLowerCase();
    const isTgProxy =
      (u.hostname === 'tg.internal' && (pathname === '/proxy' || pathname === '/mtproto')) ||
      ((u.hostname === 't.me' || u.hostname === 'telegram.me' || u.hostname === 'www.t.me') &&
        pathname === '/proxy');
    const isTgSocks =
      (u.hostname === 'tg.internal' && pathname === '/socks') ||
      ((u.hostname === 't.me' || u.hostname === 'telegram.me' || u.hostname === 'www.t.me') &&
        pathname === '/socks');

    if (isTgProxy) {
      const server = u.searchParams.get('server') || u.searchParams.get('host') || '';
      const port = u.searchParams.get('port') || '443';
      const secret = u.searchParams.get('secret') || '';
      return createCandidate(
        {
          protocol: 'mtproto',
          host: server,
          port,
          secret,
          rawSource: cleaned,
          detectedFormatLabel: cleaned.toLowerCase().startsWith('tg://')
            ? 'لینک tg://proxy (MTProto)'
            : 'لینک t.me/proxy (MTProto)',
        },
        index
      );
    }

    if (isTgSocks) {
      const server = u.searchParams.get('server') || u.searchParams.get('host') || '';
      const port = u.searchParams.get('port') || '1080';
      const user = u.searchParams.get('user') || u.searchParams.get('username') || '';
      const pass = u.searchParams.get('pass') || u.searchParams.get('password') || '';
      return createCandidate(
        {
          protocol: 'socks5h',
          host: server,
          port,
          username: user,
          password: pass,
          rawSource: cleaned,
          detectedFormatLabel: cleaned.toLowerCase().startsWith('tg://')
            ? 'لینک tg://socks (SOCKS5)'
            : 'لینک t.me/socks (SOCKS5)',
        },
        index
      );
    }
  } catch {
    return null;
  }
  return null;
}

function parseStandardProxyUrl(rawUrl: string, index: number): ParsedProxyCandidate | null {
  const cleaned = rawUrl.replace(/&amp;/gi, '&').trim();
  const schemeMatch = cleaned.match(/^(socks5h|socks5|socks|https|http):\/\//i);
  if (!schemeMatch) return null;

  const rawScheme = schemeMatch[1].toLowerCase();
  const protocol: TelegramProxyProtocol =
    rawScheme === 'socks' ? 'socks5h' : (rawScheme as TelegramProxyProtocol);

  try {
    const normalizedForUrl =
      rawScheme === 'socks5h' || rawScheme === 'socks5' || rawScheme === 'socks'
        ? cleaned.replace(/^(socks5h|socks5|socks):\/\//i, 'http://')
        : cleaned;
    const u = new URL(normalizedForUrl);
    if (!u.hostname) return null;

    const queryUser = u.searchParams.get('user') || u.searchParams.get('username') || '';
    const queryPass = u.searchParams.get('pass') || u.searchParams.get('password') || '';
    const username = u.username ? safeDecodeURIComponent(u.username) : queryUser;
    const password = u.password ? safeDecodeURIComponent(u.password) : queryPass;
    const port =
      u.port ||
      (protocol === 'https' ? '443' : protocol === 'http' ? '8080' : '1080');

    return createCandidate(
      {
        protocol,
        host: u.hostname,
        port,
        username,
        password,
        rawSource: cleaned,
        detectedFormatLabel: `لینک ${protocol.toUpperCase()}`,
      },
      index
    );
  } catch {
    return null;
  }
}

function parsePlainTextLine(line: string, startIndex: number): ParsedProxyCandidate[] {
  const trimmed = line.trim();
  if (!trimmed) return [];

  // Format: one or more socks5://... / tg://proxy?... / https://t.me/proxy?... embedded on the line
  const embeddedUrls = trimmed.match(
    /(?:tg:\/\/(?:proxy|mtproto|socks)\?[^\s<>"']+|https?:\/\/(?:t\.me|telegram\.me|www\.t\.me)\/(?:proxy|socks)\?[^\s<>"']+|(?:t\.me|telegram\.me)\/(?:proxy|socks)\?[^\s<>"']+|(?:socks5h?|socks|https?):\/\/[^\s<>"']+)/gi
  );
  if (embeddedUrls && embeddedUrls.length > 0) {
    const urlCandidates: ParsedProxyCandidate[] = [];
    for (const rawTok of embeddedUrls) {
      const cleanToken = rawTok.replace(/[),.;]+$/, '');
      const tg = parseTelegramShareUrl(cleanToken, startIndex + urlCandidates.length);
      if (tg) {
        urlCandidates.push(tg);
        continue;
      }
      const std = parseStandardProxyUrl(cleanToken, startIndex + urlCandidates.length);
      if (std) {
        urlCandidates.push(std);
      }
    }
    if (urlCandidates.length > 0) return urlCandidates;
  }

  // Strip common list bullets like "1)", "-", "*"
  const normalized = trimmed.replace(/^(?:\d+[.)-]\s*|[-*•]\s*)/, '').trim();

  // Format: [protocol] host:port user:pass OR user:pass@host:port OR host:port:user:pass
  let explicitProto: TelegramProxyProtocol | null = null;
  let rest = normalized;
  const protoPrefixMatch = normalized.match(/^(socks5h|socks5|socks|https|http|mtproto)[:\s]+(.+)$/i);
  if (protoPrefixMatch && !normalized.includes('://')) {
    const rawP = protoPrefixMatch[1].toLowerCase();
    explicitProto = rawP === 'socks' ? 'socks5h' : (rawP as TelegramProxyProtocol);
    rest = protoPrefixMatch[2].trim();
  }

  // Defer labeled KV lines (e.g. "Port: 443", "Server: ...") to multi-line block parser
  if (/^(?:server|host|ip|address|port|secret|user|username|login|pass|password|pwd|type|protocol|proto|name|title|label|سرور|آدرس|میزبان|پورت|سکرت|کلید|کاربر|نام کاربری|رمز|رمز عبور|کلمه عبور|نوع|پروتکل|عنوان|نام)\s*[:=]\s*.+$/i.test(normalized)) {
    return [];
  }

  // user:pass@host:port (without scheme)
  const atMatch = rest.match(/^([^:@\s]+):([^@\s]*)@(\[[^\]]+\]|[^:\s/]+):(\d{1,5})$/);
  if (atMatch) {
    const [, user, pass, host, port] = atMatch;
    const protocol = explicitProto || inferProtocolFromPort(port);
    return [
      createCandidate(
        {
          protocol,
          host,
          port,
          username: user,
          password: pass,
          rawSource: trimmed,
          detectedFormatLabel: 'متن استاندارد user:pass@host:port',
        },
        startIndex
      ),
    ];
  }

  // host:port:username:password
  const fourPartMatch = rest.match(/^(\[[^\]]+\]|[a-zA-Z0-9.-]+):(\d{1,5}):([^:\s]+):([^\s]+)$/);
  if (fourPartMatch) {
    const [, host, port, user, pass] = fourPartMatch;
    const protocol = explicitProto || inferProtocolFromPort(port);
    return [
      createCandidate(
        {
          protocol,
          host,
          port,
          username: user,
          password: pass,
          rawSource: trimmed,
          detectedFormatLabel: 'متن ساده host:port:user:pass',
        },
        startIndex
      ),
    ];
  }

  // host:port (plain)
  const hostPortMatch = rest.match(/^(\[[^\]]+\]|[a-zA-Z0-9.-]+):(\d{1,5})$/);
  if (hostPortMatch) {
    const [, host, port] = hostPortMatch;
    if (host.includes('.') || host.includes(':')) {
      const protocol = explicitProto || inferProtocolFromPort(port);
      return [
        createCandidate(
          {
            protocol,
            host,
            port,
            rawSource: trimmed,
            detectedFormatLabel: 'متن ساده host:port',
          },
          startIndex
        ),
      ];
    }
  }

  // Space/comma/pipe separated tokens: host port [user pass] [secret]
  const tokens = rest.split(/[\s,|]+/).filter(Boolean);
  if (
    tokens.length >= 2 &&
    tokens.length <= 4 &&
    /^\d{1,5}$/.test(tokens[1]) &&
    !tokens[0].endsWith(':') &&
    (tokens[0].includes('.') || tokens[0].includes(':'))
  ) {
    const [host, port, t3 = '', t4 = ''] = tokens;
    const protocol = explicitProto || (t3 && !t4 && t3.length >= 16 ? 'mtproto' : inferProtocolFromPort(port));
    return [
      createCandidate(
        {
          protocol,
          host,
          port,
          username: protocol === 'mtproto' ? '' : t3,
          password: protocol === 'mtproto' ? '' : t4,
          secret: protocol === 'mtproto' ? t3 : '',
          rawSource: trimmed,
          detectedFormatLabel: 'متن جداسازی شده با فاصله',
        },
        startIndex
      ),
    ];
  }

  return [];
}

function parseLabeledBlocks(lines: string[], startIndex: number): ParsedProxyCandidate[] {
  const results: ParsedProxyCandidate[] = [];
  let block: {
    host?: string;
    port?: string;
    username?: string;
    password?: string;
    secret?: string;
    protocol?: TelegramProxyProtocol;
    name?: string;
    rawLines: string[];
  } = { rawLines: [] };

  const flush = () => {
    if (block.host && block.port) {
      const protocol: TelegramProxyProtocol =
        block.protocol ||
        (block.secret ? 'mtproto' : inferProtocolFromPort(block.port));
      results.push(
        createCandidate(
          {
            protocol,
            host: block.host,
            port: block.port,
            username: block.username,
            password: block.password,
            secret: block.secret,
            name: block.name,
            rawSource: block.rawLines.join(' | '),
            detectedFormatLabel:
              protocol === 'mtproto'
                ? 'بلوک متنی MTProto'
                : 'بلوک متنی مشخصات پروکسی',
          },
          startIndex + results.length
        )
      );
    }
    block = { rawLines: [] };
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flush();
      continue;
    }
    const kv = line.match(/^([^:=]+)\s*[:=]\s*(.+)$/);
    if (!kv) {
      continue;
    }
    const key = kv[1].trim().toLowerCase();
    const val = kv[2].trim();
    if (!val) continue;

    if (/^(server|host|ip|address|سرور|آدرس|میزبان)$/.test(key)) {
      if (block.host) flush();
      block.host = val;
      block.rawLines.push(line);
    } else if (/^(port|پورت)$/.test(key)) {
      block.port = val.replace(/[^\d]/g, '');
      block.rawLines.push(line);
    } else if (/^(secret|سکرت|کلید|mtproto secret)$/.test(key)) {
      block.secret = val;
      block.protocol = 'mtproto';
      block.rawLines.push(line);
    } else if (/^(user|username|login|نام کاربری|کاربر)$/.test(key)) {
      block.username = val;
      block.rawLines.push(line);
    } else if (/^(pass|password|pwd|رمز|رمز عبور|کلمه عبور)$/.test(key)) {
      block.password = val;
      block.rawLines.push(line);
    } else if (/^(type|protocol|proto|نوع|پروتکل)$/.test(key)) {
      const pLower = val.toLowerCase();
      if (pLower.includes('mtproto')) block.protocol = 'mtproto';
      else if (pLower.includes('socks5h')) block.protocol = 'socks5h';
      else if (pLower.includes('socks')) block.protocol = 'socks5h';
      else if (pLower.includes('https')) block.protocol = 'https';
      else if (pLower.includes('http')) block.protocol = 'http';
      block.rawLines.push(line);
    } else if (/^(name|title|label|عنوان|نام)$/.test(key)) {
      block.name = val;
      block.rawLines.push(line);
    }
  }
  flush();
  return results;
}

export function extractProxiesFromText(
  rawText: string,
  existingProxies: TelegramProxyEndpoint[] = []
): ProxyParseBatchResult {
  const normalized = (rawText || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return { candidates: [], detectedCount: 0, ignoredLinesCount: 0 };
  }

  const lines = normalized.split('\n');
  const extracted: ParsedProxyCandidate[] = [];
  const unmatchedLines: string[] = [];

  for (const line of lines) {
    const cleanLine = line.trim();
    if (!cleanLine) {
      unmatchedLines.push('');
      continue;
    }
    const parsedLine = parsePlainTextLine(cleanLine, extracted.length);
    if (parsedLine.length > 0) {
      extracted.push(...parsedLine);
    } else {
      unmatchedLines.push(cleanLine);
    }
  }

  // Try extracting key-value blocks from remaining lines (e.g. "Server: ...\nPort: ...\nSecret: ...")
  const blockExtracted = parseLabeledBlocks(unmatchedLines, extracted.length);
  extracted.push(...blockExtracted);

  const nonEmptyLines = lines.filter((l) => l.trim().length > 0).length;
  const computed = recomputeParsedCandidates(extracted, existingProxies);
  return {
    candidates: computed,
    detectedCount: computed.length,
    ignoredLinesCount: Math.max(0, nonEmptyLines - extracted.length),
  };
}
