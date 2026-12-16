import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toDosTimeDate(date = new Date()): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);
  const dosTime = (hours << 11) | (minutes << 5) | seconds;
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  return { dosTime, dosDate };
}

export interface ZipInputFile {
  archiveName: string;
  data: Buffer;
  storeOnly?: boolean;
}

export function buildZipArchive(files: ZipInputFile[]): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;
  const { dosTime, dosDate } = toDosTimeDate();

  for (const file of files) {
    const nameBuf = Buffer.from(file.archiveName, 'utf8');
    const uncompressed = file.data;
    const checksum = crc32(uncompressed);

    let method = 0;
    let payload = uncompressed;
    if (!file.storeOnly && uncompressed.length > 64) {
      const deflated = zlib.deflateRawSync(uncompressed, { level: 6 });
      if (deflated.length < uncompressed.length) {
        method = 8;
        payload = deflated;
      }
    }

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(payload.length >>> 0, 18);
    localHeader.writeUInt32LE(uncompressed.length >>> 0, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuf, payload);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(payload.length >>> 0, 20);
    centralHeader.writeUInt32LE(uncompressed.length >>> 0, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset >>> 0, 42);

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDir = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length >>> 0, 12);
  eocd.writeUInt32LE(offset >>> 0, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDir, eocd]);
}

export interface ExpressZipPropertyCandidate {
  code?: string;
  images?: Array<{ id?: string; url: string; alt?: string; isPrimary?: boolean; order?: number }>;
  videoUrl?: string;
  videoTitle?: string;
}

export interface ExpressZipMediaCandidate {
  id: string;
  title: string;
  url: string;
  filename?: string;
  mediaType: 'image' | 'video';
  propertyCode?: string;
  isPrimary?: boolean;
  sortOrder?: number;
  isDeleted?: boolean;
}

export type BuildPropertyMediaZipResult =
  | {
      ok: true;
      zipBuffer: Buffer;
      fileCount: number;
      imageCount: number;
      videoCount: number;
      includedIds: string[];
    }
  | {
      ok: false;
      status: number;
      detail: string;
      missingFiles?: string[];
    };

function resolveContainedFile(baseDir: string, candidatePath: string): string | null {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(candidatePath);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  try {
    if (fs.existsSync(resolvedTarget) && fs.statSync(resolvedTarget).isFile()) {
      return resolvedTarget;
    }
  } catch {
    return null;
  }
  return null;
}

function normalizeUrlPath(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('data:')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).pathname;
    } catch {
      return trimmed;
    }
  }
  return trimmed.split('#')[0].split('?')[0];
}

function extensionFromMime(mime: string, fallbackExt: string): string {
  const clean = mime.toLowerCase().split(';')[0].trim();
  if (clean === 'image/jpeg' || clean === 'image/jpg') return '.jpg';
  if (clean === 'image/png') return '.png';
  if (clean === 'image/webp') return '.webp';
  if (clean === 'image/gif') return '.gif';
  if (clean === 'image/svg+xml') return '.svg';
  if (clean === 'video/mp4') return '.mp4';
  if (clean === 'video/webm') return '.webm';
  if (clean === 'video/quicktime') return '.mov';
  return fallbackExt;
}

function resolveMediaBytes(params: {
  url: string;
  filename?: string;
  mediaType: 'image' | 'video';
  uploadsDir: string;
  publicDir?: string;
  projectRoot?: string;
  archiveById: Map<string, ExpressZipMediaCandidate>;
}): { data: Buffer; ext: string; sourceKey: string } | null {
  const { url, filename, mediaType, uploadsDir, publicDir, projectRoot, archiveById } = params;
  const fallbackExt = mediaType === 'video' ? '.mp4' : '.jpg';

  if (url.startsWith('data:')) {
    const match = /^data:([^;,]+);base64,(.+)$/i.exec(url);
    if (!match) return null;
    try {
      const buf = Buffer.from(match[2], 'base64');
      if (buf.length === 0) return null;
      return {
        data: buf,
        ext: extensionFromMime(match[1], fallbackExt),
        sourceKey: `data:${match[1]}:${buf.length}:${match[2].slice(0, 24)}`,
      };
    } catch {
      return null;
    }
  }

  let diskPath: string | null = null;
  if (filename) {
    diskPath = resolveContainedFile(uploadsDir, path.join(uploadsDir, path.basename(filename)));
  }

  const cleanPath = normalizeUrlPath(url);
  if (!diskPath && cleanPath.startsWith('/uploads/')) {
    diskPath = resolveContainedFile(uploadsDir, path.join(uploadsDir, path.basename(cleanPath)));
  }

  if (!diskPath) {
    const apiMatch = /^\/api\/v1\/(?:admin\/)?media\/([^/]+)\//i.exec(cleanPath);
    if (apiMatch) {
      const linked = archiveById.get(apiMatch[1]);
      if (linked?.filename) {
        diskPath = resolveContainedFile(uploadsDir, path.join(uploadsDir, path.basename(linked.filename)));
      }
    }
  }

  const rootDir = projectRoot || (publicDir ? path.dirname(publicDir) : process.cwd());
  if (!diskPath && cleanPath.startsWith('/src/assets/')) {
    const srcAssetsDir = path.resolve(rootDir, 'src', 'assets');
    const rel = cleanPath.replace(/^\/src\/assets\/+/, '');
    diskPath = resolveContainedFile(srcAssetsDir, path.join(srcAssetsDir, rel));
    if (!diskPath && publicDir) {
      const altAssetsDir = path.resolve(publicDir, 'assets');
      diskPath = resolveContainedFile(altAssetsDir, path.join(altAssetsDir, rel));
    }
  }

  if (!diskPath && cleanPath.startsWith('/assets/')) {
    const rel = cleanPath.replace(/^\/assets\/+/, '');
    if (publicDir) {
      const pubAssets = path.resolve(publicDir, 'assets');
      diskPath = resolveContainedFile(pubAssets, path.join(pubAssets, rel));
    }
    if (!diskPath) {
      const distAssets = path.resolve(rootDir, 'dist', 'assets');
      diskPath = resolveContainedFile(distAssets, path.join(distAssets, rel));
    }
    if (!diskPath) {
      const srcAssets = path.resolve(rootDir, 'src', 'assets');
      diskPath = resolveContainedFile(srcAssets, path.join(srcAssets, rel));
    }
  }

  if (!diskPath) return null;
  try {
    const data = fs.readFileSync(diskPath);
    if (data.length === 0) return null;
    const ext = path.extname(diskPath).toLowerCase() || fallbackExt;
    return { data, ext, sourceKey: diskPath };
  } catch {
    return null;
  }
}

export function buildPropertyMediaZipBuffer(params: {
  propertyEntry: ExpressZipPropertyCandidate;
  archiveMedia: ExpressZipMediaCandidate[];
  uploadsDir: string;
  publicDir?: string;
  projectRoot?: string;
  selectedMediaIds?: string[];
}): BuildPropertyMediaZipResult {
  const { propertyEntry, archiveMedia, uploadsDir, publicDir, projectRoot, selectedMediaIds } = params;
  const propCodeLower = String(propertyEntry.code || '').trim().toLowerCase();
  const seenUrls = new Set<string>();
  const activeArchive = archiveMedia.filter((m) => !m.isDeleted);
  const archiveByUrl = new Map<string, ExpressZipMediaCandidate>();
  const archiveById = new Map<string, ExpressZipMediaCandidate>();
  for (const m of activeArchive) {
    archiveById.set(m.id, m);
    archiveByUrl.set(m.url, m);
    const norm = normalizeUrlPath(m.url);
    if (norm && !archiveByUrl.has(norm)) archiveByUrl.set(norm, m);
  }

  interface CandidateEntry {
    id: string;
    url: string;
    filename?: string;
    title: string;
    mediaType: 'image' | 'video';
    isPrimary: boolean;
    sortOrder: number;
  }
  const candidates: CandidateEntry[] = [];

  for (const [idx, img] of (propertyEntry.images ?? []).entries()) {
    const url = String(img?.url || '').trim();
    if (!url || seenUrls.has(url)) continue;
    seenUrls.add(url);
    const archived = archiveByUrl.get(url) ?? archiveByUrl.get(normalizeUrlPath(url));
    candidates.push({
      id: String(archived?.id || img?.id || `prop-img-${idx}`),
      url,
      filename: archived?.filename,
      title: archived?.title || img?.alt || `image-${idx + 1}`,
      mediaType: 'image',
      isPrimary: archived?.isPrimary ?? img?.isPrimary ?? idx === 0,
      sortOrder: typeof archived?.sortOrder === 'number' ? archived.sortOrder : (typeof img?.order === 'number' ? img.order : idx),
    });
  }

  const videoUrl = String(propertyEntry.videoUrl || '').trim();
  if (videoUrl && !seenUrls.has(videoUrl)) {
    seenUrls.add(videoUrl);
    const archived = archiveByUrl.get(videoUrl) ?? archiveByUrl.get(normalizeUrlPath(videoUrl));
    candidates.push({
      id: String(archived?.id || 'prop-video-0'),
      url: videoUrl,
      filename: archived?.filename,
      title: archived?.title || propertyEntry.videoTitle || 'video',
      mediaType: 'video',
      isPrimary: Boolean(archived?.isPrimary),
      sortOrder: typeof archived?.sortOrder === 'number' ? archived.sortOrder : 100,
    });
  }

  if (propCodeLower) {
    for (const m of activeArchive) {
      if ((m.propertyCode || '').trim().toLowerCase() !== propCodeLower) continue;
      if (!m.url || seenUrls.has(m.url)) continue;
      seenUrls.add(m.url);
      candidates.push({
        id: m.id,
        url: m.url,
        filename: m.filename,
        title: m.title || m.mediaType,
        mediaType: m.mediaType,
        isPrimary: Boolean(m.isPrimary),
        sortOrder: typeof m.sortOrder === 'number' ? m.sortOrder : candidates.length,
      });
    }
  }

  let orderedCandidates: CandidateEntry[];
  const hasExplicitSelection = Array.isArray(selectedMediaIds) && selectedMediaIds.length > 0;
  if (hasExplicitSelection) {
    const byId = new Map(candidates.map((c) => [c.id, c]));
    const selected: CandidateEntry[] = [];
    const seenIds = new Set<string>();
    for (const rawId of selectedMediaIds!) {
      const sid = String(rawId || '').trim();
      if (!sid) continue;
      const found = byId.get(sid);
      if (!found) {
        return {
          ok: false,
          status: 400,
          detail: 'شناسه رسانه انتخاب شده به این ملک تعلق ندارد.',
        };
      }
      if (!seenIds.has(sid)) {
        seenIds.add(sid);
        selected.push(found);
      }
    }
    orderedCandidates = selected;
  } else {
    orderedCandidates = [...candidates].sort((a, b) => {
      if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
      if (a.mediaType !== b.mediaType) return a.mediaType === 'image' ? -1 : 1;
      return a.sortOrder - b.sortOrder;
    });
  }

  const zipFiles: ZipInputFile[] = [];
  const usedSourceKeys = new Set<string>();
  const usedArchiveNames = new Set<string>();
  const includedIds: string[] = [];
  const missingFiles: string[] = [];
  let imageCount = 0;
  let videoCount = 0;

  for (const item of orderedCandidates) {
    // Synthetic UI demo anchors (e.g. #sample-video-101) are not physical files; ignore them in bulk mode
    if (item.url.startsWith('#')) {
      if (hasExplicitSelection && orderedCandidates.length === 1) {
        missingFiles.push(item.title || item.url);
      }
      continue;
    }

    const resolved = resolveMediaBytes({
      url: item.url,
      filename: item.filename,
      mediaType: item.mediaType,
      uploadsDir,
      publicDir,
      projectRoot,
      archiveById,
    });
    if (!resolved) {
      missingFiles.push(item.title || item.url);
      continue;
    }
    if (usedSourceKeys.has(resolved.sourceKey)) continue;
    usedSourceKeys.add(resolved.sourceKey);

    const idx = zipFiles.length + 1;
    const safeTitle =
      item.title
        .replace(/[^a-zA-Z0-9._-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48) || (item.mediaType === 'video' ? 'video' : 'image');
    let archiveName = `${String(idx).padStart(2, '0')}-${safeTitle}${resolved.ext}`;
    let dedup = 2;
    while (usedArchiveNames.has(archiveName)) {
      archiveName = `${String(idx).padStart(2, '0')}-${safeTitle.slice(0, 40)}-${dedup}${resolved.ext}`;
      dedup += 1;
    }
    usedArchiveNames.add(archiveName);

    zipFiles.push({
      archiveName,
      data: resolved.data,
      storeOnly: item.mediaType === 'video',
    });
    includedIds.push(item.id);
    if (item.mediaType === 'video') videoCount += 1;
    else imageCount += 1;
  }

  if (missingFiles.length > 0) {
    return {
      ok: false,
      status: zipFiles.length === 0 ? 404 : 422,
      detail: 'برخی از فایل های رسانه این ملک روی سرور یافت نشدند یا ناقص هستند.',
      missingFiles,
    };
  }

  if (zipFiles.length === 0) {
    return {
      ok: false,
      status: 404,
      detail: 'هیچ فایل رسانه ای قابل دانلود برای این ملک روی سرور یافت نشد.',
    };
  }

  return {
    ok: true,
    zipBuffer: buildZipArchive(zipFiles),
    fileCount: zipFiles.length,
    imageCount,
    videoCount,
    includedIds,
  };
}
