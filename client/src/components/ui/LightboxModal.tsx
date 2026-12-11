import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bookmark,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  GraduationCap,
  Tag,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { MemoryItem, Reactions } from '../../types/memory';
import { FeedbackPanel } from './FeedbackPanel';
import { ambientAudio } from '../../utils/ambientAudio';

interface LightboxModalProps {
  memory: MemoryItem;
  isSaved: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleSave: (memoryId: string) => void;
  onReactionsUpdated: (memoryId: string, reactions: Reactions) => void;
  onCommentAdded: (memoryId: string) => void;
  onFilterByRegNo: (regNo: string) => void;
}

export function LightboxModal({
  memory,
  isSaved,
  hasPrev,
  hasNext,
  onClose,
  onPrev,
  onNext,
  onToggleSave,
  onReactionsUpdated,
  onCommentAdded,
  onFilterByRegNo,
}: LightboxModalProps) {
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    setZoom(1);
    return () => {
      ambientAudio.setVideoPlaying(false);
    };
  }, [memory.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && hasPrev) onPrev();
      if (e.key === 'ArrowRight' && hasNext) onNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onPrev, onNext, hasPrev, hasNext]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-xl sm:p-6"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.96, y: 14 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.96, y: 14 }}
        onClick={(e) => e.stopPropagation()}
        className="relative flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#0b1022] shadow-2xl lg:flex-row"
      >
        {/* Left: High-Resolution Image Zoom / Streaming Video Theatre */}
        <div className="relative flex flex-1 flex-col bg-[#05070e]">
          {/* Top Viewer Toolbar */}
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onFilterByRegNo(memory.registerNumber);
                  onClose();
                }}
                className="rounded-full border border-amber-400/35 bg-amber-400/15 px-3 py-1 font-mono text-xs font-semibold text-amber-200 transition hover:bg-amber-400/25"
                title="Jump to this student's 3D gallery"
              >
                {memory.registerNumber}
              </button>
              <span className="text-sm font-semibold text-white">{memory.uploaderName}</span>
            </div>

            <div className="flex items-center gap-2">
              {memory.mediaType === 'image' && (
                <>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(1, Number((z - 0.35).toFixed(2))))}
                    className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
                    title="Zoom Out"
                  >
                    <ZoomOut className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(3, Number((z + 0.35).toFixed(2))))}
                    className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
                    title="Zoom In"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => onToggleSave(memory.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  isSaved
                    ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                    : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                }`}
              >
                <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                <span>{isSaved ? 'Saved' : 'Save'}</span>
              </button>

              <a
                href={memory.downloadUrl}
                download={memory.originalFilename}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-[#090b14] transition hover:bg-amber-300"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Download Original</span>
              </a>

              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/15 hover:text-white lg:hidden"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Media Stage */}
          <div className="relative flex flex-1 items-center justify-center overflow-auto p-4">
            {memory.mediaType === 'video' ? (
              <video
                key={memory.id}
                src={memory.mediaUrl}
                poster={memory.thumbnailUrl}
                controls
                autoPlay
                playsInline
                onPlay={() => ambientAudio.setVideoPlaying(true)}
                onPause={() => ambientAudio.setVideoPlaying(false)}
                onEnded={() => ambientAudio.setVideoPlaying(false)}
                className="max-h-full max-w-full rounded-2xl shadow-2xl outline-none"
              />
            ) : (
              <img
                src={memory.mediaUrl}
                alt={memory.caption || memory.originalFilename}
                style={{ transform: `scale(${zoom})` }}
                className="max-h-full max-w-full rounded-xl object-contain transition-transform duration-200"
              />
            )}

            {/* Prev / Next Navigation Arrows */}
            {hasPrev && (
              <button
                type="button"
                onClick={onPrev}
                className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full border border-white/15 bg-black/60 p-2.5 text-white backdrop-blur-md transition hover:bg-amber-400 hover:text-black"
                aria-label="Previous memory"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}
            {hasNext && (
              <button
                type="button"
                onClick={onNext}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-white/15 bg-black/60 p-2.5 text-white backdrop-blur-md transition hover:bg-amber-400 hover:text-black"
                aria-label="Next memory"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            )}
          </div>

          {/* Bottom Caption Bar */}
          <div className="border-t border-white/10 bg-[#090d1c] px-5 py-3">
            <p className="text-sm text-amber-50">
              {memory.caption || memory.originalFilename}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Tag className="h-3 w-3 text-amber-400" />
                {memory.eventTag}
              </span>
              {memory.batch && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3 w-3 text-amber-400" />
                  Batch {memory.batch}
                </span>
              )}
              {memory.department && (
                <span className="inline-flex items-center gap-1">
                  <GraduationCap className="h-3 w-3 text-amber-400" />
                  {memory.department}
                </span>
              )}
              <span>
                {(memory.fileSize / (1024 * 1024)).toFixed(2)} MB · {memory.mediaType.toUpperCase()}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Per-Memory Feedback & Reactions Panel */}
        <div className="flex h-[340px] w-full flex-col border-t border-white/10 bg-[#0d1328] p-4 lg:h-full lg:w-[370px] lg:border-l lg:border-t-0">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-amber-100">Memory Feedback</h3>
            <button
              type="button"
              onClick={onClose}
              className="hidden rounded-xl border border-white/10 bg-white/5 p-1.5 text-slate-300 transition hover:bg-white/15 hover:text-white lg:inline-flex"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="min-h-0 flex-1">
            <FeedbackPanel
              memoryId={memory.id}
              initialReactions={memory.reactions}
              onReactionsUpdated={onReactionsUpdated}
              onCommentAdded={onCommentAdded}
            />
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
