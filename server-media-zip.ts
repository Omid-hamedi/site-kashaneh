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
  images?: Array<{ id?: string; url: string; alt?: string }>;
  videoUrl?: string;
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

export function buildPropertyMediaZipBuffer(params: {
  propertyEntry: ExpressZipPropertyCandidate;
  archiveMedia: ExpressZipMediaCandidate[];
  uploadsDir: string;
  publicDir?: string;
}): { zipBuffer: Buffer; fileCount: number } | null {
  const { propertyEntry, archiveMedia, uploadsDir, publicDir } = params;
  const propCodeLower = String(propertyEntry.code || '').trim().toLowerCase();
  const seenUrls = new Set<string>();
  const archiveByUrl = new Map(archiveMedia.filter((m) => !m.isDeleted).map((m) => [m.url, m]));

  interface CandidateEntry {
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
    const archived = archiveByUrl.get(url);
    candidates.push({
      url,
      filename: archived?.filename,
      title: archived?.title || img?.alt || `image-${idx + 1}`,
      mediaType: 'image',
      isPrimary: archived?.isPrimary ?? idx === 0,
      sortOrder: typeof archived?.sortOrder === 'number' ? archived.sortOrder : idx,
    });
  }

  const videoUrl = String(propertyEntry.videoUrl || '').trim();
  if (videoUrl && !seenUrls.has(videoUrl)) {
    seenUrls.add(videoUrl);
    const archived = archiveByUrl.get(videoUrl);
    candidates.push({
      url: videoUrl,
      filename: archived?.filename,
      title: archived?.title || 'video',
      mediaType: 'video',
      isPrimary: Boolean(archived?.isPrimary),
      sortOrder: typeof archived?.sortOrder === 'number' ? archived.sortOrder : 100,
    });
  }

  if (propCodeLower) {
    for (const m of archiveMedia) {
      if (m.isDeleted) continue;
      if ((m.propertyCode || '').trim().toLowerCase() !== propCodeLower) continue;
      if (!m.url || seenUrls.has(m.url)) continue;
      seenUrls.add(m.url);
      candidates.push({
        url: m.url,
        filename: m.filename,
        title: m.title || m.mediaType,
        mediaType: m.mediaType,
        isPrimary: Boolean(m.isPrimary),
        sortOrder: typeof m.sortOrder === 'number' ? m.sortOrder : candidates.length,
      });
    }
  }

  candidates.sort((a, b) => {
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    if (a.mediaType !== b.mediaType) return a.mediaType === 'image' ? -1 : 1;
    return a.sortOrder - b.sortOrder;
  });

  const zipFiles: ZipInputFile[] = [];
  const usedDiskPaths = new Set<string>();
  const usedArchiveNames = new Set<string>();

  for (const item of candidates) {
    let diskPath: string | null = null;
    if (item.filename) {
      diskPath = resolveContainedFile(uploadsDir, path.join(uploadsDir, path.basename(item.filename)));
    }
    if (!diskPath && item.url.startsWith('/uploads/')) {
      diskPath = resolveContainedFile(uploadsDir, path.join(uploadsDir, path.basename(item.url)));
    }
    if (!diskPath && publicDir && item.url.startsWith('/assets/')) {
      const rel = item.url.replace(/^\/+/, '');
      diskPath = resolveContainedFile(publicDir, path.join(publicDir, rel));
    }
    if (!diskPath || usedDiskPaths.has(diskPath)) continue;
    usedDiskPaths.add(diskPath);

    const idx = zipFiles.length + 1;
    const ext = path.extname(diskPath).toLowerCase() || (item.mediaType === 'video' ? '.mp4' : '.jpg');
    const safeTitle =
      item.title
        .replace(/[^a-zA-Z0-9._-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48) || (item.mediaType === 'video' ? 'video' : 'image');
    let archiveName = `${String(idx).padStart(2, '0')}-${safeTitle}${ext}`;
    let dedup = 2;
    while (usedArchiveNames.has(archiveName)) {
      archiveName = `${String(idx).padStart(2, '0')}-${safeTitle.slice(0, 40)}-${dedup}${ext}`;
      dedup += 1;
    }
    usedArchiveNames.add(archiveName);

    zipFiles.push({
      archiveName,
      data: fs.readFileSync(diskPath),
      storeOnly: item.mediaType === 'video',
    });
  }

  if (zipFiles.length === 0) {
    return null;
  }

  return {
    zipBuffer: buildZipArchive(zipFiles),
    fileCount: zipFiles.length,
  };
}
