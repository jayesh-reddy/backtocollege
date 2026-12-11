import type { FeedbackComment, MemoryItem, Reactions, UploaderChapter } from '../types/memory';

const DB_NAME = 'back_to_college_static_v1';
const DB_VERSION = 1;
const STORE_MEMORIES = 'memories';
const STORE_MEDIA = 'media_blobs';
const STORE_FEEDBACK = 'feedback';
const STORE_SAVED = 'saved';
const SEEDED_FLAG = 'btc_static_seeded_v1';

interface StoredMemoryRecord {
  id: string;
  registerNumber: string;
  uploaderName: string;
  batch: string;
  department: string;
  eventTag: string;
  caption: string;
  mediaType: 'image' | 'video';
  mimeType: string;
  originalFilename: string;
  fileSize: number;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  reactions: Reactions;
  feedbackCount: number;
  createdAt: string;
}

const blobUrlCache = new Map<string, string>();

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MEMORIES)) {
        db.createObjectStore(STORE_MEMORIES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_FEEDBACK)) {
        db.createObjectStore(STORE_FEEDBACK, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SAVED)) {
        db.createObjectStore(STORE_SAVED, { keyPath: 'memoryId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbGetAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result || []) as T[]);
    req.onerror = () => reject(req.error);
  });
}

function idbGet<T>(db: IDBDatabase, storeName: string, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function idbPut(db: IDBDatabase, storeName: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function idbDelete(db: IDBDatabase, storeName: string, key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function renderSeedCanvasBlob(opts: {
  top: string;
  bottom: string;
  sun: string;
  label: string;
  seed: number;
}): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 448;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, opts.top);
  grad.addColorStop(1, opts.bottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Sun / stage spotlight glow
  const sx = canvas.width * (0.3 + ((opts.seed * 17) % 40) / 100);
  const sy = canvas.height * 0.34;
  const rad = ctx.createRadialGradient(sx, sy, 8, sx, sy, 210);
  rad.addColorStop(0, opts.sun);
  rad.addColorStop(1, 'rgba(255, 215, 130, 0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Bokeh lights
  for (let i = 0; i < 16; i++) {
    const bx = ((Math.sin(i * 12.9 + opts.seed) + 1) * 0.5) * canvas.width;
    const by = ((Math.cos(i * 7.3 + opts.seed) + 1) * 0.38) * canvas.height;
    const br = 10 + (i % 5) * 7;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 232, 175, 0.18)';
    ctx.fill();
  }

  // Campus horizon & silhouette
  ctx.fillStyle = '#090c1a';
  ctx.beginPath();
  ctx.moveTo(0, canvas.height);
  ctx.lineTo(0, canvas.height * 0.74);
  for (let x = 0; x <= canvas.width; x += 24) {
    const y = canvas.height * 0.74 + Math.sin(x * 0.015 + opts.seed) * 14;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(canvas.width, canvas.height);
  ctx.closePath();
  ctx.fill();

  // Campus Clocktower / Arch silhouette
  ctx.fillRect(canvas.width * 0.43, canvas.height * 0.43, 90, canvas.height * 0.35);
  ctx.fillRect(canvas.width * 0.468, canvas.height * 0.31, 40, canvas.height * 0.16);
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(canvas.width * 0.5, canvas.height * 0.39, 9, 0, Math.PI * 2);
  ctx.fill();

  return new Promise((resolve) => {
    canvas.toBlob((b) => resolve(b || new Blob([], { type: 'image/png' })), 'image/png');
  });
}

const STATIC_SEED_ENTRIES = [
  {
    id: 'seed-21cs101-1',
    registerNumber: '21CS101',
    uploaderName: 'Aarav Sharma',
    batch: '2021-2025',
    department: 'Computer Science',
    eventTag: 'Graduation',
    caption: 'Golden hour right under the Main Block clocktower after our final viva.',
    visual: { top: '#192248', bottom: '#f2914c', sun: 'rgba(255,224,145,0.85)', label: 'Graduation', seed: 1.4 },
    reactions: { heart: 18, laugh: 3, nostalgic: 14 },
    comments: [
      { authorName: 'Priya (21EC045)', comment: 'Still remember how loud we cheered when the last exam finished!' },
      { authorName: 'Prof. Menon', comment: 'Wishing the entire CSE batch all the very best ahead.' },
    ],
  },
  {
    id: 'seed-21cs101-2',
    registerNumber: '21CS101',
    uploaderName: 'Aarav Sharma',
    batch: '2021-2025',
    department: 'Computer Science',
    eventTag: 'Hostel',
    caption: '2:00 AM Maggie & hackathon debugging from Hostel Block C balcony.',
    visual: { top: '#0c1028', bottom: '#382c60', sun: 'rgba(255,198,110,0.75)', label: 'Hostel', seed: 2.8 },
    reactions: { heart: 12, laugh: 9, nostalgic: 21 },
    comments: [{ authorName: 'Rohan (22ME018)', comment: 'Block C terrace nights were undefeated.' }],
  },
  {
    id: 'seed-21ec045-1',
    registerNumber: '21EC045',
    uploaderName: 'Priya Nair',
    batch: '2021-2025',
    department: 'Electronics & Comm.',
    eventTag: 'Fest',
    caption: 'Main stage lights lighting up the entire amphitheatre during Culturals Night!',
    visual: { top: '#260e3e', bottom: '#d74a86', sun: 'rgba(255,210,130,0.8)', label: 'Fest', seed: 4.1 },
    reactions: { heart: 24, laugh: 6, nostalgic: 11 },
    comments: [{ authorName: 'Ananya (20IT088)', comment: 'Best pro-show night our campus ever hosted!' }],
  },
  {
    id: 'seed-21ec045-2',
    registerNumber: '21EC045',
    uploaderName: 'Priya Nair',
    batch: '2021-2025',
    department: 'Electronics & Comm.',
    eventTag: 'Farewell',
    caption: 'Lantern release on the cricket ground — signatures on every white shirt.',
    visual: { top: '#121632', bottom: '#944e5c', sun: 'rgba(255,194,102,0.85)', label: 'Farewell', seed: 5.7 },
    reactions: { heart: 31, laugh: 2, nostalgic: 27 },
    comments: [{ authorName: 'Aarav (21CS101)', comment: 'Not crying, just campus dust in my eyes.' }],
  },
  {
    id: 'seed-22me018-1',
    registerNumber: '22ME018',
    uploaderName: 'Rohan Verma',
    batch: '2022-2026',
    department: 'Mechanical Engg.',
    eventTag: 'Trip',
    caption: 'Sunrise viewpoint stop during the 3rd-year industrial tour road trip.',
    visual: { top: '#163658', bottom: '#f8b260', sun: 'rgba(255,240,178,0.85)', label: 'Trip', seed: 7.3 },
    reactions: { heart: 15, laugh: 7, nostalgic: 10 },
    comments: [{ authorName: 'Karthik (22ME004)', comment: 'Bus playlist was non-stop classics for 8 hours straight!' }],
  },
  {
    id: 'seed-22me018-2',
    registerNumber: '22ME018',
    uploaderName: 'Rohan Verma',
    batch: '2022-2026',
    department: 'Mechanical Engg.',
    eventTag: 'Campus',
    caption: 'Evening rain reflections along the banyan tree walkway after workshop lab.',
    visual: { top: '#102436', bottom: '#4c848a', sun: 'rgba(255,215,135,0.75)', label: 'Campus', seed: 8.9 },
    reactions: { heart: 9, laugh: 1, nostalgic: 13 },
    comments: [],
  },
  {
    id: 'seed-20it088-1',
    registerNumber: '20IT088',
    uploaderName: 'Ananya Iyer',
    batch: '2020-2024',
    department: 'Information Tech.',
    eventTag: 'Graduation',
    caption: 'Tossing convocation caps with the squad we survived 8 semesters with.',
    visual: { top: '#1e1a44', bottom: '#ec845c', sun: 'rgba(255,224,148,0.85)', label: 'Graduation', seed: 10.2 },
    reactions: { heart: 29, laugh: 5, nostalgic: 22 },
    comments: [{ authorName: 'Neha (20IT041)', comment: 'Forever grateful for this crew.' }],
  },
  {
    id: 'seed-20it088-2',
    registerNumber: '20IT088',
    uploaderName: 'Ananya Iyer',
    batch: '2020-2024',
    department: 'Information Tech.',
    eventTag: 'Fest',
    caption: 'Midnight DJ set and confetti storm at the Annual Tech & Cultural Fest.',
    visual: { top: '#120c2e', bottom: '#a43a98', sun: 'rgba(130,232,255,0.8)', label: 'Fest', seed: 11.6 },
    reactions: { heart: 19, laugh: 8, nostalgic: 16 },
    comments: [],
  },
];

async function ensureSeeded(db: IDBDatabase): Promise<void> {
  const existing = await idbGetAll<StoredMemoryRecord>(db, STORE_MEMORIES);
  if (existing.length > 0 || localStorage.getItem(SEEDED_FLAG) === '1') return;

  for (let i = 0; i < STATIC_SEED_ENTRIES.length; i++) {
    const item = STATIC_SEED_ENTRIES[i];
    const blob = await renderSeedCanvasBlob(item.visual);
    await idbPut(db, STORE_MEDIA, { key: `media:${item.id}`, blob });

    const createdAt = new Date(Date.now() - (STATIC_SEED_ENTRIES.length - i) * 3600 * 1000 * 6).toISOString();
    const record: StoredMemoryRecord = {
      id: item.id,
      registerNumber: item.registerNumber,
      uploaderName: item.uploaderName,
      batch: item.batch,
      department: item.department,
      eventTag: item.eventTag,
      caption: item.caption,
      mediaType: 'image',
      mimeType: 'image/png',
      originalFilename: `${item.registerNumber}-${item.eventTag.toLowerCase()}.png`,
      fileSize: blob.size,
      width: 640,
      height: 448,
      durationSeconds: null,
      reactions: item.reactions,
      feedbackCount: item.comments.length,
      createdAt,
    };
    await idbPut(db, STORE_MEMORIES, record);

    for (const c of item.comments) {
      await idbPut(db, STORE_FEEDBACK, {
        id: crypto.randomUUID(),
        memoryId: item.id,
        authorName: c.authorName,
        comment: c.comment,
        createdAt,
      });
    }
  }
  localStorage.setItem(SEEDED_FLAG, '1');
}

async function hydrateMemory(db: IDBDatabase, rec: StoredMemoryRecord): Promise<MemoryItem> {
  let mediaUrl = blobUrlCache.get(`media:${rec.id}`);
  if (!mediaUrl) {
    const mediaEntry = await idbGet<{ key: string; blob: Blob }>(db, STORE_MEDIA, `media:${rec.id}`);
    mediaUrl = mediaEntry ? URL.createObjectURL(mediaEntry.blob) : '';
    if (mediaUrl) blobUrlCache.set(`media:${rec.id}`, mediaUrl);
  }

  let thumbUrl = blobUrlCache.get(`thumb:${rec.id}`);
  if (!thumbUrl) {
    const thumbEntry = await idbGet<{ key: string; blob: Blob }>(db, STORE_MEDIA, `thumb:${rec.id}`);
    thumbUrl = thumbEntry ? URL.createObjectURL(thumbEntry.blob) : mediaUrl;
    if (thumbUrl) blobUrlCache.set(`thumb:${rec.id}`, thumbUrl);
  }

  return {
    ...rec,
    mediaUrl,
    thumbnailUrl: thumbUrl,
    downloadUrl: mediaUrl,
  };
}

function matchesFilters(
  rec: StoredMemoryRecord,
  params: { registerNumber?: string; search?: string; mediaType?: string; batch?: string; eventTag?: string }
) {
  if (params.registerNumber && rec.registerNumber.toUpperCase() !== params.registerNumber.trim().toUpperCase()) {
    return false;
  }
  if (params.mediaType && rec.mediaType !== params.mediaType) return false;
  if (params.batch && rec.batch !== params.batch) return false;
  if (params.eventTag && rec.eventTag.toLowerCase() !== params.eventTag.toLowerCase()) return false;
  if (params.search && params.search.trim()) {
    const q = params.search.trim().toLowerCase();
    const hay = `${rec.registerNumber} ${rec.uploaderName} ${rec.caption} ${rec.eventTag}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

export const offlineStore = {
  async fetchFilterOptions(): Promise<{ batches: string[]; eventTags: string[] }> {
    const db = await openDb();
    await ensureSeeded(db);
    const all = await idbGetAll<StoredMemoryRecord>(db, STORE_MEMORIES);
    const batches = Array.from(new Set(all.map((m) => m.batch).filter(Boolean))).sort().reverse();
    const eventTags = Array.from(new Set(all.map((m) => m.eventTag).filter(Boolean))).sort();
    return { batches, eventTags };
  },

  async fetchUploadersShowcase(params: {
    registerNumber?: string;
    search?: string;
    mediaType?: string;
    batch?: string;
    eventTag?: string;
  }): Promise<{ uploaders: UploaderChapter[]; totalUploaders: number; totalMemories: number }> {
    const db = await openDb();
    await ensureSeeded(db);
    const all = (await idbGetAll<StoredMemoryRecord>(db, STORE_MEMORIES))
      .filter((r) => matchesFilters(r, params))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    const map = new Map<string, UploaderChapter>();
    for (const rec of all) {
      const item = await hydrateMemory(db, rec);
      if (!map.has(rec.registerNumber)) {
        map.set(rec.registerNumber, {
          registerNumber: rec.registerNumber,
          name: rec.uploaderName,
          batch: rec.batch,
          department: rec.department,
          createdAt: rec.createdAt,
          memories: [],
        });
      }
      map.get(rec.registerNumber)!.memories.push(item);
    }

    const uploaders = Array.from(map.values());
    return {
      uploaders,
      totalUploaders: uploaders.length,
      totalMemories: all.length,
    };
  },

  async lookupUploaderByRegisterNumber(registerNumber: string): Promise<{ uploader: UploaderChapter }> {
    const clean = registerNumber.trim().toUpperCase();
    const res = await this.fetchUploadersShowcase({ registerNumber: clean });
    if (!res.uploaders.length) {
      throw new Error(`No memories found for Register Number "${clean}".`);
    }
    return { uploader: res.uploaders[0] };
  },

  async fetchSavedMemories(): Promise<{ items: MemoryItem[]; ids: string[] }> {
    const db = await openDb();
    await ensureSeeded(db);
    const savedRows = await idbGetAll<{ memoryId: string; createdAt: string }>(db, STORE_SAVED);
    const items: MemoryItem[] = [];
    for (const s of savedRows) {
      const rec = await idbGet<StoredMemoryRecord>(db, STORE_MEMORIES, s.memoryId);
      if (rec) items.push(await hydrateMemory(db, rec));
    }
    return { items, ids: items.map((m) => m.id) };
  },

  async toggleSaveMemory(memoryId: string): Promise<{ memoryId: string; saved: boolean }> {
    const db = await openDb();
    const existing = await idbGet(db, STORE_SAVED, memoryId);
    if (existing) {
      await idbDelete(db, STORE_SAVED, memoryId);
      return { memoryId, saved: false };
    }
    await idbPut(db, STORE_SAVED, { memoryId, createdAt: new Date().toISOString() });
    return { memoryId, saved: true };
  },

  async fetchMemoryFeedback(
    memoryId: string
  ): Promise<{ memoryId: string; reactions: Reactions; comments: FeedbackComment[] }> {
    const db = await openDb();
    const rec = await idbGet<StoredMemoryRecord>(db, STORE_MEMORIES, memoryId);
    const allFb = await idbGetAll<FeedbackComment>(db, STORE_FEEDBACK);
    const comments = allFb
      .filter((c) => c.memoryId === memoryId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return {
      memoryId,
      reactions: rec?.reactions || { heart: 0, laugh: 0, nostalgic: 0 },
      comments,
    };
  },

  async postMemoryFeedback(
    memoryId: string,
    payload: { authorName: string; comment: string }
  ): Promise<{ feedback: FeedbackComment }> {
    const db = await openDb();
    const entry: FeedbackComment = {
      id: crypto.randomUUID(),
      memoryId,
      authorName: payload.authorName.trim() || 'Anonymous Alumnus',
      comment: payload.comment.trim(),
      createdAt: new Date().toISOString(),
    };
    await idbPut(db, STORE_FEEDBACK, entry);
    const rec = await idbGet<StoredMemoryRecord>(db, STORE_MEMORIES, memoryId);
    if (rec) {
      rec.feedbackCount += 1;
      await idbPut(db, STORE_MEMORIES, rec);
    }
    return { feedback: entry };
  },

  async reactToMemory(
    memoryId: string,
    reactionType: 'heart' | 'laugh' | 'nostalgic'
  ): Promise<{ memoryId: string; reactions: Reactions }> {
    const db = await openDb();
    const rec = await idbGet<StoredMemoryRecord>(db, STORE_MEMORIES, memoryId);
    if (!rec) throw new Error('Memory not found');
    rec.reactions[reactionType] = (rec.reactions[reactionType] || 0) + 1;
    await idbPut(db, STORE_MEMORIES, rec);
    return { memoryId, reactions: rec.reactions };
  },

  async uploadMemory(
    payload: {
      file: File;
      thumbnailBlob: Blob | null;
      width: number | null;
      height: number | null;
      durationSeconds: number | null;
      registerNumber: string;
      name: string;
      batch: string;
      department: string;
      eventTag: string;
      caption: string;
    },
    onProgress: (percent: number) => void
  ): Promise<MemoryItem> {
    const db = await openDb();
    await ensureSeeded(db);
    onProgress(35);

    const id = crypto.randomUUID();
    const isVideo =
      payload.file.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(payload.file.name);

    await idbPut(db, STORE_MEDIA, { key: `media:${id}`, blob: payload.file });
    if (payload.thumbnailBlob) {
      await idbPut(db, STORE_MEDIA, { key: `thumb:${id}`, blob: payload.thumbnailBlob });
    }
    onProgress(80);

    const rec: StoredMemoryRecord = {
      id,
      registerNumber: payload.registerNumber.trim().toUpperCase(),
      uploaderName: payload.name.trim(),
      batch: payload.batch.trim(),
      department: payload.department.trim(),
      eventTag: payload.eventTag.trim() || 'Campus',
      caption: payload.caption.trim(),
      mediaType: isVideo ? 'video' : 'image',
      mimeType: payload.file.type || (isVideo ? 'video/mp4' : 'image/jpeg'),
      originalFilename: payload.file.name,
      fileSize: payload.file.size,
      width: payload.width,
      height: payload.height,
      durationSeconds: payload.durationSeconds,
      reactions: { heart: 0, laugh: 0, nostalgic: 0 },
      feedbackCount: 0,
      createdAt: new Date().toISOString(),
    };

    await idbPut(db, STORE_MEMORIES, rec);
    onProgress(100);
    return hydrateMemory(db, rec);
  },
};
