import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { addFeedback, incrementReaction, initDb, insertMemory, listMemories } from './index.js';
import { initStorage, saveBuffer } from '../storage/index.js';

// CRC32 table for valid PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/**
 * Generates an atmospheric, nostalgic 800x560 campus-themed PNG buffer using pure Node zlib.
 */
function renderAtmosphericPng({ topColor, bottomColor, sunColor, silhouetteType, seed }) {
  const width = 480;
  const height = 336;
  const raw = Buffer.alloc((width * 4 + 1) * height);

  const lerp = (a, b, t) => a + (b - a) * t;
  const hash = (n) => {
    const x = Math.sin(n * 12.9898 + seed * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };

  // Precompute bokeh particles
  const bokeh = Array.from({ length: 12 }, (_, i) => {
    const r = 8 + hash(i * 3 + 3) * 22;
    return {
      x: hash(i * 3 + 1) * width,
      y: hash(i * 3 + 2) * height * 0.78,
      r,
      r2: r * r,
      alpha: 0.16 + hash(i * 5 + 7) * 0.25,
    };
  });

  const sunX = width * (0.28 + hash(91) * 0.44);
  const sunY = height * (0.28 + hash(92) * 0.22);

  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter type None
    const ty = y / height;

    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 4;
      const tx = x / width;

      // Sky gradient + subtle horizontal warmth
      let r = lerp(topColor[0], bottomColor[0], Math.pow(ty, 0.85));
      let g = lerp(topColor[1], bottomColor[1], Math.pow(ty, 0.85));
      let b = lerp(topColor[2], bottomColor[2], Math.pow(ty, 0.85));

      // Sun / stage spotlight glow
      const dx = x - sunX;
      const dy = y - sunY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const glow = Math.exp(-dist / 165) * 0.85;
      r = Math.min(255, r + sunColor[0] * glow);
      g = Math.min(255, g + sunColor[1] * glow);
      b = Math.min(255, b + sunColor[2] * glow);

      // Bokeh lights (fast squared-distance check)
      for (let k = 0; k < bokeh.length; k++) {
        const bk = bokeh[k];
        const bdx = x - bk.x;
        const bdy = y - bk.y;
        const bd2 = bdx * bdx + bdy * bdy;
        if (bd2 < bk.r2) {
          const soft = Math.pow(1 - Math.sqrt(bd2) / bk.r, 1.8) * bk.alpha;
          r = lerp(r, sunColor[0], soft);
          g = lerp(g, sunColor[1], soft);
          b = lerp(b, sunColor[2], soft);
        }
      }

      // Campus architectural / hill silhouettes near bottom
      const wave =
        Math.sin(tx * 6.2 + seed) * 18 +
        Math.cos(tx * 13.0 + seed * 2) * 8;
      let horizonY = height * 0.74 + wave;

      if (silhouetteType === 'arch') {
        if (tx > 0.41 && tx < 0.59 && ty > 0.42) {
          horizonY = Math.min(horizonY, height * 0.42);
        }
        if (tx > 0.477 && tx < 0.523 && ty > 0.30) {
          horizonY = Math.min(horizonY, height * 0.30);
        }
        if ((tx > 0.2 && tx < 0.39) || (tx > 0.61 && tx < 0.8)) {
          horizonY = Math.min(horizonY, height * 0.60);
        }
      } else if (silhouetteType === 'stage') {
        if (tx > 0.22 && tx < 0.78 && ty > 0.66) {
          horizonY = Math.min(horizonY, height * 0.66);
        }
        if ((tx > 0.26 && tx < 0.295) || (tx > 0.705 && tx < 0.74)) {
          horizonY = Math.min(horizonY, height * 0.40);
        }
      } else if (silhouetteType === 'hostel') {
        if (tx > 0.14 && tx < 0.86 && ty > 0.50) {
          horizonY = Math.min(horizonY, height * 0.50);
        }
      }

      if (y >= horizonY) {
        r *= 0.18;
        g *= 0.18;
        b *= 0.24;

        if (silhouetteType === 'hostel' && ty > 0.54 && ty < 0.85) {
          const wx = (x - 68) % 28;
          const wy = (y - 180) % 24;
          if (wx > 5 && wx < 17 && wy > 5 && wy < 14 && hash(Math.floor(x / 28) * 19 + Math.floor(y / 24)) > 0.35) {
            r = 255;
            g = 212;
            b = 128;
          }
        }
      }

      // Subtle nostalgic film vignette
      const vx = (tx - 0.5) * 2;
      const vy = (ty - 0.5) * 2;
      const vig = Math.max(0.55, 1 - (vx * vx + vy * vy) * 0.28);

      raw[idx] = Math.max(0, Math.min(255, Math.round(r * vig)));
      raw[idx + 1] = Math.max(0, Math.min(255, Math.round(g * vig)));
      raw[idx + 2] = Math.max(0, Math.min(255, Math.round(b * vig)));
      raw[idx + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 6 });

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

const SEED_ITEMS = [
  {
    registerNumber: '21CS101',
    uploaderName: 'Aarav Sharma',
    batch: '2021-2025',
    department: 'Computer Science',
    eventTag: 'Graduation',
    caption: 'Golden hour right under the Main Block clocktower after our final viva.',
    visual: { topColor: [25, 34, 72], bottomColor: [242, 145, 76], sunColor: [255, 224, 145], silhouetteType: 'arch', seed: 1.4 },
    reactions: { heart: 18, nostalgic: 14, laugh: 3 },
    comments: [
      { authorName: 'Priya (21EC045)', comment: 'Still remember how loud we cheered when the last exam finished!' },
      { authorName: 'Prof. Menon', comment: 'Wishing the entire CSE batch all the very best ahead.' },
    ],
  },
  {
    registerNumber: '21CS101',
    uploaderName: 'Aarav Sharma',
    batch: '2021-2025',
    department: 'Computer Science',
    eventTag: 'Hostel',
    caption: '2:00 AM Maggie & hackathon debugging from Hostel Block C balcony.',
    visual: { topColor: [12, 16, 40], bottomColor: [56, 44, 96], sunColor: [255, 198, 110], silhouetteType: 'hostel', seed: 2.8 },
    reactions: { heart: 12, nostalgic: 21, laugh: 9 },
    comments: [
      { authorName: 'Rohan (22ME018)', comment: 'Block C terrace nights were undefeated.' },
    ],
  },
  {
    registerNumber: '21EC045',
    uploaderName: 'Priya Nair',
    batch: '2021-2025',
    department: 'Electronics & Comm.',
    eventTag: 'Fest',
    caption: 'Main stage lights lighting up the entire amphitheatre during Culturals Night!',
    visual: { topColor: [38, 14, 62], bottomColor: [215, 74, 134], sunColor: [255, 210, 130], silhouetteType: 'stage', seed: 4.1 },
    reactions: { heart: 24, nostalgic: 11, laugh: 6 },
    comments: [
      { authorName: 'Ananya (20IT088)', comment: 'Best pro-show night our campus ever hosted!' },
    ],
  },
  {
    registerNumber: '21EC045',
    uploaderName: 'Priya Nair',
    batch: '2021-2025',
    department: 'Electronics & Comm.',
    eventTag: 'Farewell',
    caption: 'Lantern release on the cricket ground — signatures on every white shirt.',
    visual: { topColor: [18, 22, 50], bottomColor: [148, 78, 92], sunColor: [255, 194, 102], silhouetteType: 'arch', seed: 5.7 },
    reactions: { heart: 31, nostalgic: 27, laugh: 2 },
    comments: [
      { authorName: 'Aarav (21CS101)', comment: 'Not crying, just campus dust in my eyes.' },
    ],
  },
  {
    registerNumber: '22ME018',
    uploaderName: 'Rohan Verma',
    batch: '2022-2026',
    department: 'Mechanical Engg.',
    eventTag: 'Trip',
    caption: 'Sunrise viewpoint stop during the 3rd-year industrial tour road trip.',
    visual: { topColor: [22, 54, 88], bottomColor: [248, 178, 96], sunColor: [255, 240, 178], silhouetteType: 'hills', seed: 7.3 },
    reactions: { heart: 15, nostalgic: 10, laugh: 7 },
    comments: [
      { authorName: 'Karthik (22ME004)', comment: 'Bus playlist was non-stop classics for 8 hours straight!' },
    ],
  },
  {
    registerNumber: '22ME018',
    uploaderName: 'Rohan Verma',
    batch: '2022-2026',
    department: 'Mechanical Engg.',
    eventTag: 'Campus',
    caption: 'Evening rain reflections along the banyan tree walkway after workshop lab.',
    visual: { topColor: [16, 36, 54], bottomColor: [76, 132, 138], sunColor: [255, 215, 135], silhouetteType: 'arch', seed: 8.9 },
    reactions: { heart: 9, nostalgic: 13, laugh: 1 },
    comments: [],
  },
  {
    registerNumber: '20IT088',
    uploaderName: 'Ananya Iyer',
    batch: '2020-2024',
    department: 'Information Tech.',
    eventTag: 'Graduation',
    caption: 'Tossing convocation caps with the squad we survived 8 semesters with.',
    visual: { topColor: [30, 26, 68], bottomColor: [236, 132, 92], sunColor: [255, 224, 148], silhouetteType: 'arch', seed: 10.2 },
    reactions: { heart: 29, nostalgic: 22, laugh: 5 },
    comments: [
      { authorName: 'Neha (20IT041)', comment: 'Forever grateful for this crew.' },
    ],
  },
  {
    registerNumber: '20IT088',
    uploaderName: 'Ananya Iyer',
    batch: '2020-2024',
    department: 'Information Tech.',
    eventTag: 'Fest',
    caption: 'Midnight DJ set and confetti storm at the Annual Tech & Cultural Fest.',
    visual: { topColor: [18, 12, 46], bottomColor: [164, 58, 152], sunColor: [130, 232, 255], silhouetteType: 'stage', seed: 11.6 },
    reactions: { heart: 19, nostalgic: 16, laugh: 8 },
    comments: [],
  },
];

export async function seedIfEmpty() {
  const existing = await listMemories({ page: 1, limit: 1 });
  if (existing.total > 0) {
    return false;
  }

  console.log('[Seed] Populating initial Back to COLLEGE nostalgic campus memories...');
  for (let i = 0; i < SEED_ITEMS.length; i++) {
    const item = SEED_ITEMS[i];
    const id = crypto.randomUUID();
    const pngBuffer = renderAtmosphericPng(item.visual);
    const key = `originals/${item.registerNumber}/${id}.png`;
    const saved = await saveBuffer({
      buffer: pngBuffer,
      key,
      contentType: 'image/png',
    });

    const createdAt = new Date(Date.now() - (SEED_ITEMS.length - i) * 3600 * 1000 * 6).toISOString();
    await insertMemory({
      id,
      registerNumber: item.registerNumber,
      uploaderName: item.uploaderName,
      batch: item.batch,
      department: item.department,
      eventTag: item.eventTag,
      caption: item.caption,
      mediaType: 'image',
      mimeType: 'image/png',
      originalFilename: `${item.registerNumber}-${item.eventTag.toLowerCase()}.png`,
      fileSize: pngBuffer.length,
      width: 480,
      height: 336,
      storageKey: saved.key,
      thumbnailKey: saved.key,
      storageProvider: saved.provider,
      createdAt,
    });

    for (const [reactionType, count] of Object.entries(item.reactions)) {
      if (count > 0) {
        await incrementReaction({ memoryId: id, reactionType, delta: count });
      }
    }

    for (const fb of item.comments) {
      await addFeedback({ memoryId: id, authorName: fb.authorName, comment: fb.comment });
    }
  }

  console.log(`[Seed] Seeded ${SEED_ITEMS.length} campus memories across 4 students.`);
  return true;
}

// Allow running directly via `npm run seed`
const isDirectRun = process.argv[1] && process.argv[1].endsWith('seed.js');
if (isDirectRun) {
  import('dotenv/config')
    .then(async () => {
      await initDb();
      await initStorage();
      await seedIfEmpty();
      process.exit(0);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
