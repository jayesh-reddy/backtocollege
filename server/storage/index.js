import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOADS_ROOT = path.resolve(__dirname, '../uploads');
export const TEMP_UPLOADS_DIR = path.join(UPLOADS_ROOT, '.tmp');

const STORAGE_MODE = (
  process.env.STORAGE_MODE ||
  (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ? 'supabase'
    : process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID
      ? 's3'
      : 'local')
).toLowerCase();

let supabaseClient = null;
let s3Client = null;
let s3Sdk = null;

export async function initStorage() {
  fs.mkdirSync(UPLOADS_ROOT, { recursive: true });
  fs.mkdirSync(TEMP_UPLOADS_DIR, { recursive: true });

  if (STORAGE_MODE === 'supabase') {
    const { createClient } = await import('@supabase/supabase-js');
    supabaseClient = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    console.log(`[Storage] Using Supabase Storage bucket "${process.env.SUPABASE_STORAGE_BUCKET || 'college-memories'}"`);
  } else if (STORAGE_MODE === 's3') {
    s3Sdk = await import('@aws-sdk/client-s3');
    const presigner = await import('@aws-sdk/s3-request-presigner');
    s3Sdk = { ...s3Sdk, getSignedUrl: presigner.getSignedUrl };
    s3Client = new s3Sdk.S3Client({
      region: process.env.S3_REGION || 'us-east-1',
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: Boolean(process.env.S3_ENDPOINT),
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID,
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
      },
    });
    console.log(`[Storage] Using S3-compatible bucket "${process.env.S3_BUCKET}"`);
  } else {
    console.log(`[Storage] Using local streaming storage (${UPLOADS_ROOT})`);
  }
}

export function getStorageMode() {
  return STORAGE_MODE;
}

/**
 * Store a file from a temporary disk path into the configured storage backend.
 */
export async function saveFileFromDisk({ tempPath, key, contentType }) {
  const safeKey = key.replace(/^\/+/, '');

  if (STORAGE_MODE === 'supabase') {
    const bucket = process.env.SUPABASE_STORAGE_BUCKET || 'college-memories';
    const fileBuffer = await fs.promises.readFile(tempPath);
    const { error } = await supabaseClient.storage.from(bucket).upload(safeKey, fileBuffer, {
      contentType,
      upsert: true,
    });
    await fs.promises.unlink(tempPath).catch(() => {});
    if (error) throw error;
    return { key: safeKey, provider: 'supabase' };
  }

  if (STORAGE_MODE === 's3') {
    const bucket = process.env.S3_BUCKET;
    const stream = fs.createReadStream(tempPath);
    await s3Client.send(
      new s3Sdk.PutObjectCommand({
        Bucket: bucket,
        Key: safeKey,
        Body: stream,
        ContentType: contentType,
      })
    );
    await fs.promises.unlink(tempPath).catch(() => {});
    return { key: safeKey, provider: 's3' };
  }

  const destPath = path.join(UPLOADS_ROOT, safeKey);
  await fs.promises.mkdir(path.dirname(destPath), { recursive: true });
  await fs.promises.rename(tempPath, destPath);
  return { key: safeKey, provider: 'local' };
}

/**
 * Store an in-memory buffer (e.g. thumbnail or seeded asset).
 */
export async function saveBuffer({ buffer, key, contentType }) {
  const safeKey = key.replace(/^\/+/, '');

  if (STORAGE_MODE === 'supabase') {
    const bucket = process.env.SUPABASE_STORAGE_BUCKET || 'college-memories';
    const { error } = await supabaseClient.storage.from(bucket).upload(safeKey, buffer, {
      contentType,
      upsert: true,
    });
    if (error) throw error;
    return { key: safeKey, provider: 'supabase' };
  }

  if (STORAGE_MODE === 's3') {
    await s3Client.send(
      new s3Sdk.PutObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: safeKey,
        Body: buffer,
        ContentType: contentType,
      })
    );
    return { key: safeKey, provider: 's3' };
  }

  const destPath = path.join(UPLOADS_ROOT, safeKey);
  await fs.promises.mkdir(path.dirname(destPath), { recursive: true });
  await fs.promises.writeFile(destPath, buffer);
  return { key: safeKey, provider: 'local' };
}

/**
 * Stream media with HTTP Range support (for smooth video seeking) or original-quality download.
 */
export async function streamStorageObject(req, res, { storageKey, mimeType, originalFilename, download = false }) {
  const safeKey = storageKey.replace(/^\/+/, '');

  if (STORAGE_MODE === 'supabase') {
    const bucket = process.env.SUPABASE_STORAGE_BUCKET || 'college-memories';
    const options = download ? { download: originalFilename || true } : undefined;
    const { data, error } = await supabaseClient.storage.from(bucket).createSignedUrl(safeKey, 3600, options);
    if (error || !data?.signedUrl) {
      return res.status(404).json({ error: 'Media object not found in Supabase Storage' });
    }
    return res.redirect(302, data.signedUrl);
  }

  if (STORAGE_MODE === 's3') {
    if (process.env.S3_PUBLIC_BASE_URL && !download) {
      return res.redirect(302, `${process.env.S3_PUBLIC_BASE_URL.replace(/\/$/, '')}/${safeKey}`);
    }
    const cmd = new s3Sdk.GetObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: safeKey,
      ResponseContentDisposition: download
        ? `attachment; filename="${encodeURIComponent(originalFilename || path.basename(safeKey))}"`
        : undefined,
    });
    const signedUrl = await s3Sdk.getSignedUrl(s3Client, cmd, { expiresIn: 3600 });
    return res.redirect(302, signedUrl);
  }

  const filePath = path.resolve(UPLOADS_ROOT, safeKey);
  if (!filePath.startsWith(UPLOADS_ROOT) || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Media file not found' });
  }

  const stat = await fs.promises.stat(filePath);
  const fileSize = stat.size;
  const contentType = mimeType || 'application/octet-stream';

  if (download) {
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${(originalFilename || path.basename(safeKey)).replace(/"/g, '')}"`
    );
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', fileSize);
    return fs.createReadStream(filePath).pipe(res);
  }

  const range = req.headers.range;
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : Math.min(start + 1024 * 1024 * 2 - 1, fileSize - 1);

    if (Number.isNaN(start) || start >= fileSize || end >= fileSize || start > end) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`);
      return res.end();
    }

    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': contentType,
    });
    return fs.createReadStream(filePath, { start, end }).pipe(res);
  }

  res.writeHead(200, {
    'Content-Length': fileSize,
    'Content-Type': contentType,
  });
  return fs.createReadStream(filePath).pipe(res);
}
