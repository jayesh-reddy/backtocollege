import type { FeedbackComment, MemoryItem, Reactions, UploaderChapter } from '../types/memory';
import { offlineStore } from './offlineStore';

const VISITOR_STORAGE_KEY = 'btc_visitor_id';
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

let backendAvailablePromise: Promise<boolean> | null = null;

/**
 * Determines whether a live backend API is available.
 * - If VITE_API_BASE_URL is configured, always uses the remote backend.
 * - On github.io static hosting without VITE_API_BASE_URL, uses browser IndexedDB mode cleanly.
 * - On localhost / self-hosted servers, checks /api/health once.
 */
async function isBackendAvailable(): Promise<boolean> {
  if (API_BASE) return true;
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('github.io')) {
    return false;
  }
  if (!backendAvailablePromise) {
    backendAvailablePromise = fetch('/api/health', { method: 'GET' })
      .then((res) => res.ok && (res.headers.get('content-type') || '').includes('application/json'))
      .catch(() => false);
  }
  return backendAvailablePromise;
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
  if (!(await isBackendAvailable())) {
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
  if (!(await isBackendAvailable())) {
    return offlineStore.fetchFilterOptions();
  }
  return fetchJson('/api/memories/filters');
}

export async function fetchUploadersShowcase(params: {
  registerNumber?: string;
  search?: string;
  mediaType?: string;
  batch?: string;
  eventTag?: string;
}): Promise<{ uploaders: UploaderChapter[]; totalUploaders: number; totalMemories: number }> {
  if (!(await isBackendAvailable())) {
    return offlineStore.fetchUploadersShowcase(params);
  }
  const qs = new URLSearchParams();
  if (params.registerNumber) qs.set('registerNumber', params.registerNumber);
  if (params.search) qs.set('search', params.search);
  if (params.mediaType) qs.set('mediaType', params.mediaType);
  if (params.batch) qs.set('batch', params.batch);
  if (params.eventTag) qs.set('eventTag', params.eventTag);
  return fetchJson(`/api/uploaders/showcase?${qs.toString()}`);
}

export async function lookupUploaderByRegisterNumber(registerNumber: string): Promise<{ uploader: UploaderChapter }> {
  if (!(await isBackendAvailable())) {
    return offlineStore.lookupUploaderByRegisterNumber(registerNumber);
  }
  return fetchJson(`/api/uploaders/${encodeURIComponent(registerNumber.trim().toUpperCase())}`);
}

export async function fetchSavedMemories(): Promise<{ items: MemoryItem[]; ids: string[] }> {
  if (!(await isBackendAvailable())) {
    return offlineStore.fetchSavedMemories();
  }
  return fetchJson('/api/memories/saved');
}

export async function toggleSaveMemory(memoryId: string): Promise<{ memoryId: string; saved: boolean }> {
  if (!(await isBackendAvailable())) {
    return offlineStore.toggleSaveMemory(memoryId);
  }
  return fetchJson(`/api/memories/${memoryId}/save`, { method: 'POST' });
}

export async function fetchMemoryFeedback(
  memoryId: string
): Promise<{ memoryId: string; reactions: Reactions; comments: FeedbackComment[] }> {
  if (!(await isBackendAvailable())) {
    return offlineStore.fetchMemoryFeedback(memoryId);
  }
  return fetchJson(`/api/memories/${memoryId}/feedback`);
}

export async function postMemoryFeedback(
  memoryId: string,
  payload: { authorName: string; comment: string }
): Promise<{ feedback: FeedbackComment }> {
  if (!(await isBackendAvailable())) {
    return offlineStore.postMemoryFeedback(memoryId, payload);
  }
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
  if (!(await isBackendAvailable())) {
    return offlineStore.reactToMemory(memoryId, reactionType);
  }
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
 * Upload a single memory file with real XHR progress tracking (or IndexedDB in static mode).
 */
export async function uploadMemoryWithProgress(
  payload: UploadFilePayload,
  onProgress: (percent: number) => void
): Promise<MemoryItem> {
  if (!(await isBackendAvailable())) {
    return offlineStore.uploadMemory(payload, onProgress);
  }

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
