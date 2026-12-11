export type MediaType = 'image' | 'video';
export type ReactionType = 'heart' | 'laugh' | 'nostalgic';
export type CameraMode = 'auto-scroll' | 'orbit' | 'grid';
export type SceneStage = 'entry' | 'flying' | 'gallery';

export interface Reactions {
  heart: number;
  laugh: number;
  nostalgic: number;
}

export interface MemoryItem {
  id: string;
  registerNumber: string;
  uploaderName: string;
  batch: string;
  department: string;
  eventTag: string;
  caption: string;
  mediaType: MediaType;
  mimeType: string;
  originalFilename: string;
  fileSize: number;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  mediaUrl: string;
  thumbnailUrl: string;
  downloadUrl: string;
  reactions: Reactions;
  feedbackCount: number;
  createdAt: string;
}

export interface UploaderChapter {
  registerNumber: string;
  name: string;
  batch: string;
  department: string;
  createdAt: string;
  memories: MemoryItem[];
}

export interface FeedbackComment {
  id: string;
  memoryId: string;
  authorName: string;
  comment: string;
  createdAt: string;
}

export interface MemoryFilters {
  registerNumber: string;
  search: string;
  mediaType: '' | 'image' | 'video';
  batch: string;
  eventTag: string;
}

export interface UploadMetadata {
  registerNumber: string;
  name: string;
  batch: string;
  department: string;
  eventTag: string;
  caption: string;
}
