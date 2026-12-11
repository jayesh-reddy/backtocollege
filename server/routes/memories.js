import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import multer from 'multer';
import {
  getFilterOptions,
  getMemoryById,
  insertMemory,
  listMemories,
  listSavedMemories,
  toggleSavedMemory,
} from '../db/index.js';
import { saveFileFromDisk, streamStorageObject, TEMP_UPLOADS_DIR } from '../storage/index.js';

const router = express.Router();

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_MIME = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const ALLOWED_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.mp4', '.webm', '.mov']);

const maxFileSize = Number(process.env.MAX_FILE_SIZE_BYTES || 524288000); // 500MB

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdirSync(TEMP_UPLOADS_DIR, { recursive: true });
      cb(null, TEMP_UPLOADS_DIR);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: {
    fileSize: maxFileSize,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    if (
      file.fieldname === 'thumbnail' ||
      ALLOWED_IMAGE_MIME.has(mime) ||
      ALLOWED_VIDEO_MIME.has(mime) ||
      ALLOWED_EXT.has(ext)
    ) {
      return cb(null, true);
    }
    return cb(new Error('Unsupported file format. Allowed: JPG, PNG, WebP, MP4, WebM, MOV.'));
  },
});

function detectMediaType(file) {
  const mime = (file.mimetype || '').toLowerCase();
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (mime.startsWith('video/') || ['.mp4', '.webm', '.mov'].includes(ext)) {
    return 'video';
  }
  return 'image';
}

function getVisitorId(req) {
  return String(req.headers['x-visitor-id'] || req.query.visitorId || req.body?.visitorId || 'default-visitor').slice(0, 128);
}

router.get('/', async (req, res, next) => {
  try {
    const data = await listMemories({
      registerNumber: req.query.registerNumber,
      search: req.query.search,
      mediaType: req.query.mediaType,
      batch: req.query.batch,
      eventTag: req.query.eventTag,
      page: req.query.page,
      limit: req.query.limit,
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/filters', async (_req, res, next) => {
  try {
    const options = await getFilterOptions();
    res.json(options);
  } catch (err) {
    next(err);
  }
});

router.get('/saved', async (req, res, next) => {
  try {
    const visitorId = getVisitorId(req);
    const items = await listSavedMemories(visitorId);
    res.json({ items, ids: items.map((m) => m.id) });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/upload',
  upload.fields([
    { name: 'file', maxCount: 1 },
    { name: 'thumbnail', maxCount: 1 },
  ]),
  async (req, res, next) => {
    const mainFile = req.files?.file?.[0];
    const thumbFile = req.files?.thumbnail?.[0];

    const cleanupTemps = async () => {
      if (mainFile?.path) await fs.promises.unlink(mainFile.path).catch(() => {});
      if (thumbFile?.path) await fs.promises.unlink(thumbFile.path).catch(() => {});
    };

    try {
      const registerNumber = String(req.body.registerNumber || '')
        .trim()
        .toUpperCase()
        .replace(/\s+/g, '');
      const name = String(req.body.name || '').trim();

      if (!registerNumber || !/^[A-Z0-9_-]{3,32}$/.test(registerNumber)) {
        await cleanupTemps();
        return res.status(400).json({
          error: 'Valid Register Number is required (3-32 alphanumeric characters, e.g., 21CS101).',
        });
      }
      if (!name || name.length < 2) {
        await cleanupTemps();
        return res.status(400).json({ error: 'Uploader Name is required (at least 2 characters).' });
      }
      if (!mainFile) {
        await cleanupTemps();
        return res.status(400).json({ error: 'No media file received.' });
      }

      const id = crypto.randomUUID();
      const mediaType = detectMediaType(mainFile);
      const ext = path.extname(mainFile.originalname || '').toLowerCase() || (mediaType === 'video' ? '.mp4' : '.jpg');
      const storageKey = `originals/${registerNumber}/${id}${ext}`;

      const stored = await saveFileFromDisk({
        tempPath: mainFile.path,
        key: storageKey,
        contentType: mainFile.mimetype || (mediaType === 'video' ? 'video/mp4' : 'image/jpeg'),
      });

      let thumbnailKey = null;
      if (thumbFile) {
        const thumbExt = path.extname(thumbFile.originalname || '').toLowerCase() || '.webp';
        const thumbTarget = `thumbnails/${registerNumber}/${id}${thumbExt}`;
        const storedThumb = await saveFileFromDisk({
          tempPath: thumbFile.path,
          key: thumbTarget,
          contentType: thumbFile.mimetype || 'image/webp',
        });
        thumbnailKey = storedThumb.key;
      }

      const created = await insertMemory({
        id,
        registerNumber,
        uploaderName: name,
        batch: req.body.batch || '',
        department: req.body.department || '',
        eventTag: req.body.eventTag || 'Campus',
        caption: req.body.caption || '',
        mediaType,
        mimeType: mainFile.mimetype || (mediaType === 'video' ? 'video/mp4' : 'image/jpeg'),
        originalFilename: mainFile.originalname || `memory${ext}`,
        fileSize: mainFile.size,
        width: req.body.width ? Number(req.body.width) : null,
        height: req.body.height ? Number(req.body.height) : null,
        durationSeconds: req.body.durationSeconds ? Number(req.body.durationSeconds) : null,
        storageKey: stored.key,
        thumbnailKey,
        storageProvider: stored.provider,
      });

      res.status(201).json({ memory: created });
    } catch (err) {
      await cleanupTemps();
      next(err);
    }
  }
);

router.get('/:id', async (req, res, next) => {
  try {
    const memory = await getMemoryById(req.params.id);
    if (!memory) return res.status(404).json({ error: 'Memory not found' });
    res.json({ memory });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/save', async (req, res, next) => {
  try {
    const memory = await getMemoryById(req.params.id);
    if (!memory) return res.status(404).json({ error: 'Memory not found' });
    const visitorId = getVisitorId(req);
    const result = await toggleSavedMemory({ visitorId, memoryId: memory.id });
    res.json({ memoryId: memory.id, ...result });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/media', async (req, res, next) => {
  try {
    const memory = await getMemoryById(req.params.id);
    if (!memory) return res.status(404).json({ error: 'Memory not found' });
    await streamStorageObject(req, res, {
      storageKey: memory.storageKey,
      mimeType: memory.mimeType,
      originalFilename: memory.originalFilename,
      download: false,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/thumbnail', async (req, res, next) => {
  try {
    const memory = await getMemoryById(req.params.id);
    if (!memory) return res.status(404).json({ error: 'Memory not found' });
    await streamStorageObject(req, res, {
      storageKey: memory.thumbnailKey || memory.storageKey,
      mimeType: memory.thumbnailKey ? 'image/jpeg' : memory.mimeType,
      originalFilename: memory.originalFilename,
      download: false,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/download', async (req, res, next) => {
  try {
    const memory = await getMemoryById(req.params.id);
    if (!memory) return res.status(404).json({ error: 'Memory not found' });
    await streamStorageObject(req, res, {
      storageKey: memory.storageKey,
      mimeType: memory.mimeType,
      originalFilename: memory.originalFilename,
      download: true,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
