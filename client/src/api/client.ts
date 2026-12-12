import type { FeedbackComment, MemoryItem, Reactions, UploaderChapter } from '../types/memory';
import { offlineStore } from './offlineStore';
import {
  checkSupabaseSchemaReady,
  isSupabaseConfigured,
  isSupabaseExplicitlyConfigured,
  supabaseStore,
} from './supabaseStore';

const VISITOR_STORAGE_KEY = 'btc_visitor_id';
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export type SyncTransport = 'api' | 'supabase' | 'browser';

let resolvedTransportPromise: Promise<SyncTransport> | null = null;

/**
 * Determines which persistence transport is active:
 * 1. Remote or local Express API server (`VITE_API_BASE_URL` or `/api/health` on localhost)
 * 2. Direct Supabase PostgreSQL + Storage (when configured & schema.sql tables exist — works across all devices on GitHub Pages!)
 * 3. Browser IndexedDB fallback (only if neither backend nor Supabase schema is ready yet)
 */
export async function refreshTransport(): Promise<SyncTransport> {
  resolvedTransportPromise = null;
  await checkSupabaseSchemaReady(true);
  return resolveTransport();
}

export async function resolveTransport(): Promise<SyncTransport> {
  if (API_BASE) return 'api';
  if (isSupabaseExplicitlyConfigured()) {
    const ready = await checkSupabaseSchemaReady();
    return ready ? 'supabase' : 'browser';
  }
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('github.io')) {
    if (isSupabaseConfigured() && (await checkSupabaseSchemaReady())) {
      return 'supabase';
    }
    return 'browser';
  }
  if (!resolvedTransportPromise) {
    resolvedTransportPromise = fetch('/api/health', { method: 'GET' })
      .then(async (res) => {
        if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
          return 'api';
        }
        if (isSupabaseConfigured() && (await checkSupabaseSchemaReady())) {
          return 'supabase';
        }
        return 'browser';
      })
      .catch(async () => {
        if (isSupabaseConfigured() && (await checkSupabaseSchemaReady())) {
          return 'supabase';
        }
        return 'browser';
      });
  }
  return resolvedTransportPromise;
}

export function getVisitorId(): string {
  let id = localStorage.getItem(VISITOR_STORAGE_KEY);
  if (!id) {
    id = `visitor-${crypto.randomUUID()}`;
    localStorage.setItem(VISITOR_STORAGE_KEY, id);
  }
  return id;
}

function resolveApiUrl(path: string): string {
  return API_BASE ? `${API_BASE}${path}` : path;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(resolveApiUrl(url), {
    ...init,
    headers: {
      'x-visitor-id': getVisitorId(),
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchMemories(params: {
  registerNumber?: string;
  search?: string;
  mediaType?: string;
  batch?: string;
  eventTag?: string;
  page?: number;
  limit?: number;
}): Promise<{ items: MemoryItem[]; total: number; page: number; limit: number; hasMore: boolean }> {
  const transport = await resolveTransport();
  if (transport === 'supabase') {
    const showcase = await supabaseStore.fetchUploadersShowcase(params);
    const items = showcase.uploaders.flatMap((u) => u.memories);
    return { items, total: items.length, page: 1, limit: items.length || 48, hasMore: false };
  }
  if (transport === 'browser') {
    const showcase = await offlineStore.fetchUploadersShowcase(params);
    const items = showcase.uploaders.flatMap((u) => u.memories);
    return { items, total: items.length, page: 1, limit: items.length || 48, hasMore: false };
  }

  const qs = new URLSearchParams();
  if (params.registerNumber) qs.set('registerNumber', params.registerNumber);
  if (params.search) qs.set('search', params.search);
  if (params.mediaType) qs.set('mediaType', params.mediaType);
  if (params.batch) qs.set('batch', params.batch);
  if (params.eventTag) qs.set('eventTag', params.eventTag);
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  return fetchJson(`/api/memories?${qs.toString()}`);
}

export async function fetchFilterOptions(): Promise<{ batches: string[]; eventTags: string[] }> {
  const transport = await resolveTransport();
  if (transport === 'supabase') return supabaseStore.fetchFilterOptions();
  if (transport === 'browser') return offlineStore.fetchFilterOptions();
  return fetchJson('/api/memories/filters');
}

export async function fetchUploadersShowcase(params: {
  registerNumber?: string;
  search?: string;
  mediaType?: string;
  batch?: string;
  eventTag?: string;
}): Promise<{ uploaders: UploaderChapter[]; totalUploaders: number; totalMemories: number }> {
  const transport = await resolveTransport();
  if (transport === 'supabase') return supabaseStore.fetchUploadersShowcase(params);
  if (transport === 'browser') return offlineStore.fetchUploadersShowcase(params);

  const qs = new URLSearchParams();
  if (params.registerNumber) qs.set('registerNumber', params.registerNumber);
  if (params.search) qs.set('search', params.search);
  if (params.mediaType) qs.set('mediaType', params.mediaType);
  if (params.batch) qs.set('batch', params.batch);
  if (params.eventTag) qs.set('eventTag', params.eventTag);
  return fetchJson(`/api/uploaders/showcase?${qs.toString()}`);
}

export async function lookupUploaderByRegisterNumber(registerNumber: string): Promise<{ uploader: UploaderChapter }> {
  const transport = await resolveTransport();
  if (transport === 'supabase') return supabaseStore.lookupUploaderByRegisterNumber(registerNumber);
  if (transport === 'browser') return offlineStore.lookupUploaderByRegisterNumber(registerNumber);
  return fetchJson(`/api/uploaders/${encodeURIComponent(registerNumber.trim().toUpperCase())}`);
}

export async function fetchSavedMemories(): Promise<{ items: MemoryItem[]; ids: string[] }> {
  const transport = await resolveTransport();
  if (transport === 'supabase') return supabaseStore.fetchSavedMemories(getVisitorId());
  if (transport === 'browser') return offlineStore.fetchSavedMemories();
  return fetchJson('/api/memories/saved');
}

export async function toggleSaveMemory(memoryId: string): Promise<{ memoryId: string; saved: boolean }> {
  const transport = await resolveTransport();
  if (transport === 'supabase') return supabaseStore.toggleSaveMemory(getVisitorId(), memoryId);
  if (transport === 'browser') return offlineStore.toggleSaveMemory(memoryId);
  return fetchJson(`/api/memories/${memoryId}/save`, { method: 'POST' });
}

export async function fetchMemoryFeedback(
  memoryId: string
): Promise<{ memoryId: string; reactions: Reactions; comments: FeedbackComment[] }> {
  const transport = await resolveTransport();
  if (transport === 'supabase') return supabaseStore.fetchMemoryFeedback(memoryId);
  if (transport === 'browser') return offlineStore.fetchMemoryFeedback(memoryId);
  return fetchJson(`/api/memories/${memoryId}/feedback`);
}

export async function postMemoryFeedback(
  memoryId: string,
  payload: { authorName: string; comment: string }
): Promise<{ feedback: FeedbackComment }> {
  const transport = await resolveTransport();
  if (transport === 'supabase') return supabaseStore.postMemoryFeedback(memoryId, payload);
  if (transport === 'browser') return offlineStore.postMemoryFeedback(memoryId, payload);
  return fetchJson(`/api/memories/${memoryId}/feedback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function reactToMemory(
  memoryId: string,
  reactionType: 'heart' | 'laugh' | 'nostalgic'
): Promise<{ memoryId: string; reactions: Reactions }> {
  const transport = await resolveTransport();
  if (transport === 'supabase') return supabaseStore.reactToMemory(memoryId, reactionType);
  if (transport === 'browser') return offlineStore.reactToMemory(memoryId, reactionType);
  return fetchJson(`/api/memories/${memoryId}/react`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reactionType }),
  });
}

export interface UploadFilePayload {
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
}

/**
 * Upload a single memory file with real XHR progress tracking across Express API,
 * direct Supabase Cloud Storage, or browser IndexedDB.
 */
export async function uploadMemoryWithProgress(
  payload: UploadFilePayload,
  onProgress: (percent: number) => void
): Promise<MemoryItem> {
  const transport = await resolveTransport();
  if (transport === 'supabase') return supabaseStore.uploadMemory(payload, onProgress);
  if (transport === 'browser') return offlineStore.uploadMemory(payload, onProgress);

  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('registerNumber', payload.registerNumber.trim().toUpperCase());
    formData.append('name', payload.name.trim());
    formData.append('batch', payload.batch.trim());
    formData.append('department', payload.department.trim());
    formData.append('eventTag', payload.eventTag.trim() || 'Campus');
    formData.append('caption', payload.caption.trim());
    if (payload.width) formData.append('width', String(payload.width));
    if (payload.height) formData.append('height', String(payload.height));
    if (payload.durationSeconds) formData.append('durationSeconds', String(payload.durationSeconds));

    formData.append('file', payload.file, payload.file.name);
    if (payload.thumbnailBlob) {
      formData.append('thumbnail', payload.thumbnailBlob, 'thumb.webp');
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', resolveApiUrl('/api/memories/upload'));
    xhr.setRequestHeader('x-visitor-id', getVisitorId());

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300 && data.memory) {
          onProgress(100);
          resolve(data.memory as MemoryItem);
        } else {
          reject(new Error(data.error || `Upload failed (${xhr.status})`));
        }
      } catch {
        reject(new Error('Unexpected server response during upload'));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading file'));
    xhr.send(formData);
  });
}
