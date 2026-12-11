import { motion } from 'framer-motion';
import { Bookmark, Download, Eye, Film, Trash2, X } from 'lucide-react';
import type { MemoryItem } from '../../types/memory';

interface SavedDrawerProps {
  items: MemoryItem[];
  onClose: () => void;
  onOpenMemory: (memory: MemoryItem) => void;
  onRemoveSaved: (memoryId: string) => void;
}

export function SavedDrawer({ items, onClose, onOpenMemory, onRemoveSaved }: SavedDrawerProps) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.aside
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 260 }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col border-l border-white/15 bg-[#0b1022] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2">
            <Bookmark className="h-5 w-5 text-rose-400" />
            <div>
              <h2 className="font-display text-base font-bold text-amber-100">Saved Collection</h2>
              <p className="text-xs text-slate-400">{items.length} bookmarked memories</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-xs text-slate-400">
              Click <strong>Save</strong> on any 3D memory or inside the Lightbox to collect your favorite campus moments here.
            </div>
          ) : (
            items.map((m) => (
              <div
                key={m.id}
                className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-2.5 transition hover:border-amber-400/35"
              >
                <div
                  onClick={() => {
                    onOpenMemory(m);
                    onClose();
                  }}
                  className="relative h-16 w-20 shrink-0 cursor-pointer overflow-hidden rounded-xl bg-black/40"
                >
                  <img src={m.thumbnailUrl} alt={m.caption || m.originalFilename} className="h-full w-full object-cover" />
                  {m.mediaType === 'video' && (
                    <span className="absolute bottom-1 right-1 rounded bg-black/75 p-0.5 text-amber-300">
                      <Film className="h-3 w-3" />
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-amber-100">
                    {m.uploaderName} <span className="font-mono text-[10px] text-amber-300">({m.registerNumber})</span>
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-300">{m.caption || m.originalFilename}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onOpenMemory(m);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[10px] font-semibold text-white hover:bg-white/20"
                    >
                      <Eye className="h-3 w-3" />
                      View
                    </button>
                    <a
                      href={m.downloadUrl}
                      download={m.originalFilename}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-400/15 px-2 py-1 text-[10px] font-semibold text-amber-200 hover:bg-amber-400/25"
                    >
                      <Download className="h-3 w-3" />
                      Download
                    </a>
                    <button
                      type="button"
                      onClick={() => onRemoveSaved(m.id)}
                      className="ml-auto rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-rose-300"
                      title="Remove from Saved"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </motion.aside>
    </motion.div>
  );
}
