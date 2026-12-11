import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  Maximize2,
  MessageCircle,
  Pause,
  Play,
} from 'lucide-react';
import type { MemoryItem, UploaderChapter } from '../../types/memory';

interface ShowcaseControlsProps {
  uploaders: UploaderChapter[];
  activeMemory: MemoryItem | null;
  activeMemoryIndex: number;
  totalMemories: number;
  isAutoPlaying: boolean;
  isSaved: boolean;
  onToggleAutoPlay: () => void;
  onPrevMemory: () => void;
  onNextMemory: () => void;
  onPrevUploader: () => void;
  onNextUploader: () => void;
  onJumpToIndex: (index: number) => void;
  onOpenLightbox: (memory: MemoryItem) => void;
  onToggleSave: (memoryId: string) => void;
}

/**
 * Bottom One-by-One Auto-Scrolling Uploader Showcase HUD.
 * Displays the current uploader's Name & Register Number alongside quick actions
 * (Pause/Resume, Prev/Next Uploader, Save, Download, Feedback/Lightbox).
 */
export function ShowcaseControls({
  uploaders,
  activeMemory,
  activeMemoryIndex,
  totalMemories,
  isAutoPlaying,
  isSaved,
  onToggleAutoPlay,
  onPrevMemory,
  onNextMemory,
  onPrevUploader,
  onNextUploader,
  onJumpToIndex,
  onOpenLightbox,
  onToggleSave,
}: ShowcaseControlsProps) {
  if (!activeMemory || totalMemories === 0) return null;

  const activeUploaderIdx = uploaders.findIndex((u) => u.registerNumber === activeMemory.registerNumber);
  const currentUploader = activeUploaderIdx >= 0 ? uploaders[activeUploaderIdx] : null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center p-3 sm:p-5">
      <div className="pointer-events-auto w-full max-w-4xl rounded-3xl border border-white/15 bg-[#090d1e]/85 p-3.5 shadow-2xl backdrop-blur-xl sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Active Uploader & Memory Identity */}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-amber-400/40 bg-amber-400/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-amber-200">
                {activeMemory.registerNumber}
              </span>
              <span className="truncate text-sm font-bold text-white">{activeMemory.uploaderName}</span>
              {currentUploader && (
                <span className="text-[11px] text-slate-400">
                  Uploader {activeUploaderIdx + 1} of {uploaders.length}
                </span>
              )}
            </div>
            <p className="mt-1 truncate text-xs text-slate-300">
              <span className="mr-1.5 text-amber-300">[{activeMemory.eventTag}]</span>
              {activeMemory.caption || activeMemory.originalFilename}
            </p>
          </div>

          {/* Transport Controls: Prev/Next Uploader + Memory + Pause/Resume */}
          <div className="flex items-center justify-between gap-1.5 sm:justify-center">
            <button
              type="button"
              onClick={onPrevUploader}
              className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
              title="Previous Uploader"
            >
              <ChevronsLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onPrevMemory}
              className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
              title="Previous Memory"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onToggleAutoPlay}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-[#090b14] transition hover:bg-amber-300"
            >
              {isAutoPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isAutoPlaying ? 'Pause' : 'Resume'}</span>
            </button>

            <button
              type="button"
              onClick={onNextMemory}
              className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
              title="Next Memory"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onNextUploader}
              className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
              title="Next Uploader"
            >
              <ChevronsRight className="h-4 w-4" />
            </button>
          </div>

          {/* Focused Memory Actions: Save, Download, Open Lightbox + Feedback */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleSave(activeMemory.id)}
              className={`rounded-xl border p-2 transition ${
                isSaved
                  ? 'border-rose-400/50 bg-rose-500/20 text-rose-300'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
              title={isSaved ? 'Remove from Saved' : 'Save memory'}
            >
              <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
            </button>

            <a
              href={activeMemory.downloadUrl}
              download={activeMemory.originalFilename}
              className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-amber-300"
              title="Download original quality"
            >
              <Download className="h-4 w-4" />
            </a>

            <button
              type="button"
              onClick={() => onOpenLightbox(activeMemory)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/35 bg-amber-400/15 px-3 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/25"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>View & Feedback</span>
              <Maximize2 className="h-3 w-3 opacity-80" />
            </button>
          </div>
        </div>

        {/* Scrubber Timeline */}
        <div className="mt-2.5 flex items-center gap-3">
          <span className="font-mono text-[10px] text-slate-400">
            {activeMemoryIndex + 1}/{totalMemories}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(0, totalMemories - 1)}
            value={activeMemoryIndex}
            onChange={(e) => onJumpToIndex(Number(e.target.value))}
            className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-amber-400"
            aria-label="Timeline scrubber"
          />
        </div>
      </div>
    </div>
  );
}
