import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Cloud,
  Film,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  Trash2,
  UploadCloud,
  UserCheck,
  X,
} from 'lucide-react';
import { resolveTransport, uploadMemoryWithProgress, type SyncTransport } from '../../api/client';
import { extractMediaThumbnail } from '../../utils/mediaThumb';
import type { MemoryItem } from '../../types/memory';

interface UploadModalProps {
  onClose: () => void;
  onUploadComplete: (uploaded: MemoryItem[], registerNumber: string) => void;
}

interface QueuedFile {
  id: string;
  file: File;
  mediaType: 'image' | 'video';
  previewUrl: string;
  thumbnailBlob: Blob | null;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  caption: string;
  progress: number;
  status: 'ready' | 'uploading' | 'done' | 'error';
  error?: string;
}

const EVENT_TAGS = ['Campus', 'Farewell', 'Fest', 'Graduation', 'Hostel', 'Trip', 'Classroom', 'Sports'];

export function UploadModal({ onClose, onUploadComplete }: UploadModalProps) {
  // Step 1: Mandatory Uploader Identification (Register Number + Name)
  const [step, setStep] = useState<'identify' | 'files'>('identify');
  const [registerNumber, setRegisterNumber] = useState('');
  const [name, setName] = useState('');
  const [batch, setBatch] = useState('2021-2025');
  const [department, setDepartment] = useState('');
  const [eventTag, setEventTag] = useState('Campus');
  const [defaultCaption, setDefaultCaption] = useState('');
  const [idError, setIdError] = useState<string | null>(null);

  // Step 2: Drag & Drop Multi-File Queue
  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [transport, setTransport] = useState<SyncTransport | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void resolveTransport().then(setTransport);
  }, []);

  const handleVerifyIdentity = (e: FormEvent) => {
    e.preventDefault();
    const cleanReg = registerNumber.trim().toUpperCase().replace(/\s+/g, '');
    const cleanName = name.trim();

    if (!/^[A-Z0-9_-]{3,32}$/.test(cleanReg)) {
      setIdError('Please enter a valid Register Number (3-32 letters/numbers, e.g. 21CS101).');
      return;
    }
    if (cleanName.length < 2) {
      setIdError('Please enter your full Name (at least 2 characters).');
      return;
    }

    setRegisterNumber(cleanReg);
    setName(cleanName);
    setIdError(null);
    setStep('files');
  };

  const addFilesToQueue = async (files: FileList | File[]) => {
    const validExt = /\.(jpe?g|png|webp|mp4|webm|mov)$/i;
    const incoming = Array.from(files).filter(
      (f) => f.type.startsWith('image/') || f.type.startsWith('video/') || validExt.test(f.name)
    );
    if (incoming.length === 0) return;

    const prepared: QueuedFile[] = await Promise.all(
      incoming.map(async (file) => {
        const meta = await extractMediaThumbnail(file);
        const isVideo = file.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(file.name);
        return {
          id: crypto.randomUUID(),
          file,
          mediaType: isVideo ? 'video' : 'image',
          previewUrl: meta.previewUrl,
          thumbnailBlob: meta.thumbnailBlob,
          width: meta.width,
          height: meta.height,
          durationSeconds: meta.durationSeconds,
          caption: defaultCaption,
          progress: 0,
          status: 'ready',
        };
      })
    );

    setQueue((prev) => [...prev, ...prepared]);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      void addFilesToQueue(e.dataTransfer.files);
    }
  };

  const handleUploadAll = async () => {
    if (queue.length === 0 || isUploading) return;
    setIsUploading(true);
    const createdMemories: MemoryItem[] = [];

    for (const item of queue) {
      if (item.status === 'done') continue;
      setQueue((prev) =>
        prev.map((q) => (q.id === item.id ? { ...q, status: 'uploading', progress: 5, error: undefined } : q))
      );

      try {
        const uploaded = await uploadMemoryWithProgress(
          {
            file: item.file,
            thumbnailBlob: item.thumbnailBlob,
            width: item.width,
            height: item.height,
            durationSeconds: item.durationSeconds,
            registerNumber,
            name,
            batch,
            department,
            eventTag,
            caption: item.caption || defaultCaption,
          },
          (percent) => {
            setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, progress: percent } : q)));
          }
        );

        createdMemories.push(uploaded);
        setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: 'done', progress: 100 } : q)));
      } catch (err) {
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? { ...q, status: 'error', error: err instanceof Error ? err.message : 'Upload failed' }
              : q
          )
        );
      }
    }

    setIsUploading(false);
    if (createdMemories.length > 0) {
      onUploadComplete(createdMemories, registerNumber);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-lg"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, y: 16 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.95, y: 16 }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-amber-300/20 bg-[#0b1022] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-amber-100">
              {step === 'identify' ? 'Identify Uploader' : 'Upload College Memories'}
            </h2>
            <p className="text-xs text-slate-400">
              {step === 'identify'
                ? 'Enter your Register Number & Name before uploading photos or videos.'
                : `Uploading as ${name} (${registerNumber})`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {transport && (
          <div
            className={`flex items-center gap-2 border-b border-white/10 px-6 py-2 text-[11px] ${
              transport === 'browser'
                ? 'bg-amber-500/10 text-amber-200'
                : 'bg-emerald-500/10 text-emerald-200'
            }`}
          >
            {transport === 'browser' ? (
              <>
                <HardDrive className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Browser-only storage active (visible on this device). Configure{' '}
                  <code className="font-mono">VITE_SUPABASE_URL</code> &{' '}
                  <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> in GitHub Repo Variables to sync across all devices.
                </span>
              </>
            ) : (
              <>
                <Cloud className="h-3.5 w-3.5 shrink-0" />
                <span>Cloud sync active — uploaded photos & videos will be visible to everyone on all devices.</span>
              </>
            )}
          </div>
        )}

        {/* Step 1: Uploader Identification */}
        {step === 'identify' ? (
          <form onSubmit={handleVerifyIdentity} className="space-y-4 overflow-y-auto p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-amber-200">
                  Register Number <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={registerNumber}
                  onChange={(e) => setRegisterNumber(e.target.value.toUpperCase())}
                  placeholder="e.g. 21CS101"
                  className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 font-mono text-sm uppercase text-white placeholder:font-sans placeholder:normal-case placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-amber-200">
                  Full Name <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Aarav Sharma"
                  className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">Batch / Year</label>
                <input
                  type="text"
                  value={batch}
                  onChange={(e) => setBatch(e.target.value)}
                  placeholder="e.g. 2021-2025"
                  className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">Department</label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="e.g. Computer Science"
                  className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">Event / Tag</label>
                <select
                  value={eventTag}
                  onChange={(e) => setEventTag(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#121833] px-3.5 py-2.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                >
                  {EVENT_TAGS.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Default Caption (optional)</label>
              <input
                type="text"
                value={defaultCaption}
                onChange={(e) => setDefaultCaption(e.target.value)}
                placeholder="Write the story behind these memories..."
                className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>

            {idError && <p className="text-xs text-rose-300">{idError}</p>}

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-rose-300 px-6 py-3 text-sm font-bold text-[#090b14] shadow-lg transition hover:brightness-105"
              >
                <UserCheck className="h-4 w-4" />
                <span>Continue to Upload Files</span>
              </button>
            </div>
          </form>
        ) : (
          /* Step 2: Drag & Drop Media Uploader */
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-6">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-7 text-center transition ${
                isDragging
                  ? 'border-amber-400 bg-amber-400/15'
                  : 'border-white/20 bg-white/[0.03] hover:border-amber-400/50 hover:bg-white/[0.06]'
              }`}
            >
              <UploadCloud className="mb-2.5 h-9 w-9 text-amber-300" />
              <p className="text-sm font-semibold text-amber-50">
                Drag & drop images or videos here, or click to browse
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Supports JPG, PNG, WebP images & MP4, WebM, MOV videos (multi-file upload)
              </p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,.jpg,.jpeg,.png,.webp,.mp4,.webm,.mov"
                onChange={(e) => {
                  if (e.target.files?.length) void addFilesToQueue(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </div>

            {queue.length > 0 && (
              <div className="space-y-2.5">
                {queue.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3"
                  >
                    <div className="relative h-14 w-16 shrink-0 overflow-hidden rounded-xl bg-black/50">
                      <img src={item.previewUrl} alt={item.file.name} className="h-full w-full object-cover" />
                      <span className="absolute bottom-1 right-1 rounded bg-black/75 p-0.5 text-amber-300">
                        {item.mediaType === 'video' ? (
                          <Film className="h-3 w-3" />
                        ) : (
                          <ImageIcon className="h-3 w-3" />
                        )}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-semibold text-white">{item.file.name}</p>
                        <span className="text-[11px] text-slate-400">
                          {(item.file.size / (1024 * 1024)).toFixed(2)} MB
                        </span>
                      </div>

                      <input
                        type="text"
                        disabled={item.status === 'uploading' || item.status === 'done'}
                        value={item.caption}
                        onChange={(e) =>
                          setQueue((prev) =>
                            prev.map((q) => (q.id === item.id ? { ...q, caption: e.target.value } : q))
                          )
                        }
                        placeholder="Add caption for this memory..."
                        className="mt-1.5 w-full rounded-lg border border-white/10 bg-black/30 px-2.5 py-1 text-[11px] text-slate-200 placeholder:text-slate-500 focus:border-amber-400/50 focus:outline-none"
                      />

                      {(item.status === 'uploading' || item.status === 'done') && (
                        <div className="mt-2 flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-400 transition-all duration-200"
                              style={{ width: `${item.progress}%` }}
                            />
                          </div>
                          <span className="font-mono text-[10px] text-amber-200">{item.progress}%</span>
                        </div>
                      )}

                      {item.error && <p className="mt-1 text-[11px] text-rose-300">{item.error}</p>}
                    </div>

                    <div className="shrink-0">
                      {item.status === 'done' ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                      ) : item.status === 'uploading' ? (
                        <Loader2 className="h-5 w-5 animate-spin text-amber-300" />
                      ) : (
                        <button
                          type="button"
                          onClick={() => setQueue((prev) => prev.filter((q) => q.id !== item.id))}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-rose-300"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-white/10 pt-4">
              <button
                type="button"
                disabled={isUploading}
                onClick={() => setStep('identify')}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-slate-300 transition hover:bg-white/10 disabled:opacity-40"
              >
                Edit Info
              </button>

              <button
                type="button"
                disabled={queue.length === 0 || isUploading}
                onClick={handleUploadAll}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-rose-300 px-6 py-2.5 text-sm font-bold text-[#090b14] shadow-lg transition hover:brightness-105 disabled:opacity-40"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Uploading Memories...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="h-4 w-4" />
                    <span>Upload {queue.length} {queue.length === 1 ? 'File' : 'Files'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
