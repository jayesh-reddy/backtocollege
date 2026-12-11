import type { FeedbackComment, MemoryItem, Reactions, UploaderChapter } from '../types/memory';

const VISITOR_STORAGE_KEY = 'btc_visitor_id';

export function getVisitorId(): string {
  let id = localStorage.getItem(VISITOR_STORAGE_KEY);
  if (!id) {
    id = `visitor-${crypto.randomUUID()}`;
    localStorage.setItem(VISITOR_STORAGE_KEY, id);
  }
  return id;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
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
  return fetchJson('/api/memories/filters');
}

export async function fetchUploadersShowcase(params: {
  registerNumber?: string;
  search?: string;
  mediaType?: string;
  batch?: string;
  eventTag?: string;
}): Promise<{ uploaders: UploaderChapter[]; totalUploaders: number; totalMemories: number }> {
  const qs = new URLSearchParams();
  if (params.registerNumber) qs.set('registerNumber', params.registerNumber);
  if (params.search) qs.set('search', params.search);
  if (params.mediaType) qs.set('mediaType', params.mediaType);
  if (params.batch) qs.set('batch', params.batch);
  if (params.eventTag) qs.set('eventTag', params.eventTag);
  return fetchJson(`/api/uploaders/showcase?${qs.toString()}`);
}

export async function lookupUploaderByRegisterNumber(registerNumber: string): Promise<{ uploader: UploaderChapter }> {
  return fetchJson(`/api/uploaders/${encodeURIComponent(registerNumber.trim().toUpperCase())}`);
}

export async function fetchSavedMemories(): Promise<{ items: MemoryItem[]; ids: string[] }> {
  return fetchJson('/api/memories/saved');
}

export async function toggleSaveMemory(memoryId: string): Promise<{ memoryId: string; saved: boolean }> {
  return fetchJson(`/api/memories/${memoryId}/save`, { method: 'POST' });
}

export async function fetchMemoryFeedback(
  memoryId: string
): Promise<{ memoryId: string; reactions: Reactions; comments: FeedbackComment[] }> {
  return fetchJson(`/api/memories/${memoryId}/feedback`);
}

export async function postMemoryFeedback(
  memoryId: string,
  payload: { authorName: string; comment: string }
): Promise<{ feedback: FeedbackComment }> {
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
 * Upload a single memory file with real XHR progress tracking.
 */
export function uploadMemoryWithProgress(
  payload: UploadFilePayload,
  onProgress: (percent: number) => void
): Promise<MemoryItem> {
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
    xhr.open('POST', '/api/memories/upload');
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
