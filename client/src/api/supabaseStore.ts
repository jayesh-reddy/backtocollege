import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { FeedbackComment, MemoryItem, Reactions, UploaderChapter } from '../types/memory';

const DEFAULT_SUPABASE_URL = 'https://mifesxmhosybydcqoibi.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_9ED1fHeTzhBQXZhxqVxVmQ_nMemhwYA';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/$/, '');
const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  DEFAULT_SUPABASE_PUBLISHABLE_KEY;
const STORAGE_BUCKET = import.meta.env.VITE_SUPABASE_STORAGE_BUCKET || 'college-memories';

let client: SupabaseClient | null = null;
let schemaReadyPromise: Promise<boolean> | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

export function isSupabaseExplicitlyConfigured(): boolean {
  return Boolean(
    import.meta.env.VITE_SUPABASE_URL &&
      (import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
  );
}

/**
 * Verifies that `public.memories` exists in Supabase (i.e. supabase/schema.sql has been run).
 */
export async function checkSupabaseSchemaReady(forceRefresh = false): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  if (forceRefresh) schemaReadyPromise = null;
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      try {
        const sb = getClient();
        const { error } = await sb.from('memories').select('id').limit(1);
        return !error;
      } catch {
        return false;
      }
    })();
  }
  return schemaReadyPromise;
}

function getClient(): SupabaseClient {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return client;
}

function publicObjectUrl(key: string, downloadFilename?: string): string {
  const safeKey = key.replace(/^\/+/, '');
  const base = `${SUPABASE_URL}/storage/v1/object/public/${STORAGE_BUCKET}/${safeKey}`;
  return downloadFilename ? `${base}?download=${encodeURIComponent(downloadFilename)}` : base;
}

interface MemoryRow {
  id: string;
  register_number: string;
  uploader_name: string;
  batch: string;
  department: string;
  event_tag: string;
  caption: string;
  media_type: 'image' | 'video';
  mime_type: string;
  original_filename: string;
  file_size: number;
  width: number | null;
  height: number | null;
  duration_seconds: number | null;
  storage_key: string;
  thumbnail_key: string | null;
  created_at: string;
}

function mapMemoryRow(
  row: MemoryRow,
  reactionsMap: Map<string, Reactions>,
  feedbackCountMap: Map<string, number>
): MemoryItem {
  return {
    id: row.id,
    registerNumber: row.register_number,
    uploaderName: row.uploader_name,
    batch: row.batch || '',
    department: row.department || '',
    eventTag: row.event_tag || 'Campus',
    caption: row.caption || '',
    mediaType: row.media_type,
    mimeType: row.mime_type,
    originalFilename: row.original_filename,
    fileSize: Number(row.file_size || 0),
    width: row.width ? Number(row.width) : null,
    height: row.height ? Number(row.height) : null,
    durationSeconds: row.duration_seconds ? Number(row.duration_seconds) : null,
    mediaUrl: publicObjectUrl(row.storage_key),
    thumbnailUrl: publicObjectUrl(row.thumbnail_key || row.storage_key),
    downloadUrl: publicObjectUrl(row.storage_key, row.original_filename),
    reactions: reactionsMap.get(row.id) || { heart: 0, laugh: 0, nostalgic: 0 },
    feedbackCount: feedbackCountMap.get(row.id) || 0,
    createdAt: row.created_at,
  };
}

async function fetchReactionsAndCounts(memoryIds: string[]): Promise<{
  reactionsMap: Map<string, Reactions>;
  feedbackCountMap: Map<string, number>;
}> {
  const reactionsMap = new Map<string, Reactions>();
  const feedbackCountMap = new Map<string, number>();
  if (memoryIds.length === 0) return { reactionsMap, feedbackCountMap };

  const sb = getClient();
  const [{ data: rxRows }, { data: fbRows }] = await Promise.all([
    sb.from('memory_reactions').select('memory_id, reaction_type, count').in('memory_id', memoryIds),
    sb.from('memory_feedback').select('memory_id').in('memory_id', memoryIds),
  ]);

  for (const r of rxRows || []) {
    const cur = reactionsMap.get(r.memory_id) || { heart: 0, laugh: 0, nostalgic: 0 };
    const rType = r.reaction_type as keyof Reactions;
    if (rType === 'heart' || rType === 'laugh' || rType === 'nostalgic') {
      cur[rType] = Number(r.count || 0);
    }
    reactionsMap.set(r.memory_id, cur);
  }

  for (const f of fbRows || []) {
    feedbackCountMap.set(f.memory_id, (feedbackCountMap.get(f.memory_id) || 0) + 1);
  }

  return { reactionsMap, feedbackCountMap };
}

function uploadBlobWithXhr(key: string, blob: Blob, contentType: string, onProgress?: (pct: number) => void): Promise<void> {
  const safeKey = key.replace(/^\/+/, '');
  const endpoint = `${SUPABASE_URL}/storage/v1/object/${STORAGE_BUCKET}/${safeKey}`;

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint);
    xhr.setRequestHeader('apikey', SUPABASE_ANON_KEY);
    if (SUPABASE_ANON_KEY.startsWith('eyJ')) {
      xhr.setRequestHeader('Authorization', `Bearer ${SUPABASE_ANON_KEY}`);
    }
    xhr.setRequestHeader('x-upsert', 'true');
    xhr.setRequestHeader('Content-Type', contentType || 'application/octet-stream');

    if (onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          onProgress(Math.min(95, Math.round((e.loaded / e.total) * 95)));
        }
      };
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`Storage upload failed (${xhr.status}): ${xhr.responseText}`));
      }
    };
    xhr.onerror = () => reject(new Error('Network error uploading to Supabase Storage'));
    xhr.send(blob);
  });
}

export const supabaseStore = {
  async fetchFilterOptions(): Promise<{ batches: string[]; eventTags: string[] }> {
    const sb = getClient();
    const { data, error } = await sb.from('memories').select('batch, event_tag');
    if (error) throw new Error(error.message);

    const batches = Array.from(new Set((data || []).map((r) => r.batch).filter(Boolean))).sort().reverse();
    const eventTags = Array.from(new Set((data || []).map((r) => r.event_tag).filter(Boolean))).sort();
    return { batches, eventTags };
  },

  async fetchUploadersShowcase(params: {
    registerNumber?: string;
    search?: string;
    mediaType?: string;
    batch?: string;
    eventTag?: string;
  }): Promise<{ uploaders: UploaderChapter[]; totalUploaders: number; totalMemories: number }> {
    const sb = getClient();
    let query = sb.from('memories').select('*').order('created_at', { ascending: true });

    if (params.registerNumber?.trim()) {
      query = query.eq('register_number', params.registerNumber.trim().toUpperCase());
    }
    if (params.mediaType === 'image' || params.mediaType === 'video') {
      query = query.eq('media_type', params.mediaType);
    }
    if (params.batch?.trim() && params.batch !== 'ALL') {
      query = query.eq('batch', params.batch.trim());
    }
    if (params.eventTag?.trim() && params.eventTag !== 'ALL') {
      query = query.ilike('event_tag', params.eventTag.trim());
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    let rows = (data || []) as MemoryRow[];
    if (params.search?.trim()) {
      const q = params.search.trim().toLowerCase();
      rows = rows.filter((r) =>
        `${r.register_number} ${r.uploader_name} ${r.caption} ${r.event_tag}`.toLowerCase().includes(q)
      );
    }

    const { reactionsMap, feedbackCountMap } = await fetchReactionsAndCounts(rows.map((r) => r.id));

    const uploaderMap = new Map<string, UploaderChapter>();
    for (const row of rows) {
      const mem = mapMemoryRow(row, reactionsMap, feedbackCountMap);
      if (!uploaderMap.has(row.register_number)) {
        uploaderMap.set(row.register_number, {
          registerNumber: row.register_number,
          name: row.uploader_name,
          batch: row.batch || '',
          department: row.department || '',
          createdAt: row.created_at,
          memories: [],
        });
      }
      uploaderMap.get(row.register_number)!.memories.push(mem);
    }

    const uploaders = Array.from(uploaderMap.values());
    return {
      uploaders,
      totalUploaders: uploaders.length,
      totalMemories: rows.length,
    };
  },

  async lookupUploaderByRegisterNumber(registerNumber: string): Promise<{ uploader: UploaderChapter }> {
    const regNo = registerNumber.trim().toUpperCase();
    const res = await this.fetchUploadersShowcase({ registerNumber: regNo });
    if (res.uploaders.length > 0) return { uploader: res.uploaders[0] };

    const sb = getClient();
    const { data } = await sb.from('uploaders').select('*').eq('register_number', regNo).maybeSingle();
    if (!data) {
      throw new Error(`No memories found for Register Number "${regNo}".`);
    }
    return {
      uploader: {
        registerNumber: data.register_number,
        name: data.name,
        batch: data.batch || '',
        department: data.department || '',
        createdAt: data.created_at,
        memories: [],
      },
    };
  },

  async fetchSavedMemories(visitorId: string): Promise<{ items: MemoryItem[]; ids: string[] }> {
    const sb = getClient();
    const { data: savedRows, error } = await sb
      .from('saved_memories')
      .select('memory_id, created_at')
      .eq('visitor_id', visitorId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);

    const ids = (savedRows || []).map((s) => s.memory_id);
    if (ids.length === 0) return { items: [], ids: [] };

    const { data: memRows, error: memErr } = await sb.from('memories').select('*').in('id', ids);
    if (memErr) throw new Error(memErr.message);

    const rows = (memRows || []) as MemoryRow[];
    const { reactionsMap, feedbackCountMap } = await fetchReactionsAndCounts(rows.map((r) => r.id));
    const byId = new Map(rows.map((r) => [r.id, mapMemoryRow(r, reactionsMap, feedbackCountMap)]));
    const items = ids.map((id) => byId.get(id)).filter((x): x is MemoryItem => Boolean(x));

    return { items, ids: items.map((m) => m.id) };
  },

  async toggleSaveMemory(visitorId: string, memoryId: string): Promise<{ memoryId: string; saved: boolean }> {
    const sb = getClient();
    const { data: existing } = await sb
      .from('saved_memories')
      .select('memory_id')
      .eq('visitor_id', visitorId)
      .eq('memory_id', memoryId)
      .maybeSingle();

    if (existing) {
      await sb.from('saved_memories').delete().eq('visitor_id', visitorId).eq('memory_id', memoryId);
      return { memoryId, saved: false };
    }

    const { error } = await sb.from('saved_memories').insert({
      visitor_id: visitorId,
      memory_id: memoryId,
    });
    if (error) throw new Error(error.message);
    return { memoryId, saved: true };
  },

  async fetchMemoryFeedback(
    memoryId: string
  ): Promise<{ memoryId: string; reactions: Reactions; comments: FeedbackComment[] }> {
    const sb = getClient();
    const [{ reactionsMap }, { data: commentsData, error }] = await Promise.all([
      fetchReactionsAndCounts([memoryId]),
      sb
        .from('memory_feedback')
        .select('id, memory_id, author_name, comment, created_at')
        .eq('memory_id', memoryId)
        .order('created_at', { ascending: false }),
    ]);

    if (error) throw new Error(error.message);

    const comments: FeedbackComment[] = (commentsData || []).map((c) => ({
      id: c.id,
      memoryId: c.memory_id,
      authorName: c.author_name || 'Anonymous Alumnus',
      comment: c.comment,
      createdAt: c.created_at,
    }));

    return {
      memoryId,
      reactions: reactionsMap.get(memoryId) || { heart: 0, laugh: 0, nostalgic: 0 },
      comments,
    };
  },

  async postMemoryFeedback(
    memoryId: string,
    payload: { authorName: string; comment: string }
  ): Promise<{ feedback: FeedbackComment }> {
    const sb = getClient();
    const { data, error } = await sb
      .from('memory_feedback')
      .insert({
        memory_id: memoryId,
        author_name: payload.authorName.trim() || 'Anonymous Alumnus',
        comment: payload.comment.trim(),
      })
      .select('id, memory_id, author_name, comment, created_at')
      .single();

    if (error || !data) throw new Error(error?.message || 'Failed to post feedback');

    return {
      feedback: {
        id: data.id,
        memoryId: data.memory_id,
        authorName: data.author_name || 'Anonymous Alumnus',
        comment: data.comment,
        createdAt: data.created_at,
      },
    };
  },

  async reactToMemory(
    memoryId: string,
    reactionType: 'heart' | 'laugh' | 'nostalgic'
  ): Promise<{ memoryId: string; reactions: Reactions }> {
    const sb = getClient();
    const { error } = await sb.rpc('increment_memory_reaction', {
      p_memory_id: memoryId,
      p_reaction_type: reactionType,
    });
    if (error) throw new Error(error.message);

    const { reactionsMap } = await fetchReactionsAndCounts([memoryId]);
    return {
      memoryId,
      reactions: reactionsMap.get(memoryId) || { heart: 0, laugh: 0, nostalgic: 0 },
    };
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
    const sb = getClient();
    const regNo = payload.registerNumber.trim().toUpperCase().replace(/\s+/g, '');
    const cleanName = payload.name.trim();
    const id = crypto.randomUUID();
    const isVideo = payload.file.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(payload.file.name);
    const extMatch = /\.([a-z0-9]+)$/i.exec(payload.file.name);
    const ext = extMatch ? `.${extMatch[1].toLowerCase()}` : isVideo ? '.mp4' : '.jpg';

    const storageKey = `originals/${regNo}/${id}${ext}`;
    await uploadBlobWithXhr(
      storageKey,
      payload.file,
      payload.file.type || (isVideo ? 'video/mp4' : 'image/jpeg'),
      onProgress
    );

    let thumbnailKey: string | null = null;
    if (payload.thumbnailBlob) {
      thumbnailKey = `thumbnails/${regNo}/${id}.webp`;
      await uploadBlobWithXhr(thumbnailKey, payload.thumbnailBlob, 'image/webp');
    }

    const { error: upErr } = await sb.from('uploaders').upsert(
      {
        register_number: regNo,
        name: cleanName,
        batch: payload.batch.trim(),
        department: payload.department.trim(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'register_number' }
    );
    if (upErr) throw new Error(upErr.message);

    const { data: row, error: insErr } = await sb
      .from('memories')
      .insert({
        id,
        register_number: regNo,
        uploader_name: cleanName,
        batch: payload.batch.trim(),
        department: payload.department.trim(),
        event_tag: payload.eventTag.trim() || 'Campus',
        caption: payload.caption.trim(),
        media_type: isVideo ? 'video' : 'image',
        mime_type: payload.file.type || (isVideo ? 'video/mp4' : 'image/jpeg'),
        original_filename: payload.file.name,
        file_size: payload.file.size,
        width: payload.width,
        height: payload.height,
        duration_seconds: payload.durationSeconds,
        storage_key: storageKey,
        thumbnail_key: thumbnailKey,
        storage_provider: 'supabase',
      })
      .select('*')
      .single();

    if (insErr || !row) throw new Error(insErr?.message || 'Failed to save memory metadata');
    onProgress(100);
    return mapMemoryRow(row as MemoryRow, new Map(), new Map());
  },
};
