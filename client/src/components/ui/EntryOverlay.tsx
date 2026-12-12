import { useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Cloud, HardDrive, Search, Sparkles, Upload } from 'lucide-react';
import type { SyncTransport } from '../../api/client';

interface EntryOverlayProps {
  totalMemories: number;
  totalUploaders: number;
  lookupError: string | null;
  transport: SyncTransport | null;
  onEnterMemories: () => void;
  onLookupRegisterNumber: (regNo: string) => void;
  onOpenUpload: () => void;
  onOpenCloudSetup: () => void;
}

/**
 * Pre-opening hero overlay sitting cleanly over the 3D Entry Portal.
 * Offers "Enter Memories", direct Register Number 3D lookup, and quick Upload access.
 */
export function EntryOverlay({
  totalMemories,
  totalUploaders,
  lookupError,
  transport,
  onEnterMemories,
  onLookupRegisterNumber,
  onOpenUpload,
  onOpenCloudSetup,
}: EntryOverlayProps) {
  const [regInput, setRegInput] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!regInput.trim()) return;
    onLookupRegisterNumber(regInput.trim().toUpperCase());
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.04 }}
      transition={{ duration: 0.6 }}
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-8"
    >
      {/* Top subtle status & quick upload */}
      <div className="pointer-events-auto flex items-center justify-between gap-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/25 bg-[#0e1326]/75 px-4 py-1.5 text-xs font-medium text-amber-200 backdrop-blur-md">
          <Sparkles className="h-3.5 w-3.5 text-amber-400" />
          <span>
            {totalMemories} Memories Preserved · {totalUploaders} Students
          </span>
        </div>

        <div className="flex items-center gap-2">
          {transport && (
            <button
              type="button"
              onClick={onOpenCloudSetup}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold backdrop-blur-md transition ${
                transport === 'browser'
                  ? 'border-amber-400/50 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                  : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
              }`}
            >
              {transport === 'browser' ? <HardDrive className="h-3.5 w-3.5" /> : <Cloud className="h-3.5 w-3.5" />}
              <span>{transport === 'browser' ? 'Enable Multi-Device Sync' : 'Cloud Synced'}</span>
            </button>
          )}

          <button
            onClick={onOpenUpload}
            className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/15 px-4 py-2 text-xs font-semibold text-amber-200 backdrop-blur-md transition hover:bg-amber-400/25"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload Memories</span>
          </button>
        </div>
      </div>

      {/* Bottom Interactive Entry Controls (leaves center 3D "Back to COLLEGE" title unobstructed!) */}
      <div className="pointer-events-auto mx-auto mb-2 flex w-full max-w-2xl flex-col items-center gap-4">
        <div className="w-full rounded-3xl border border-white/15 bg-[#0b1022]/80 p-5 shadow-2xl shadow-black/60 backdrop-blur-xl sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            {/* Primary CTA: Enter Memories Portal Flight */}
            <button
              onClick={onEnterMemories}
              className="group flex flex-1 items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-amber-400 via-amber-300 to-rose-300 px-6 py-3.5 text-sm font-bold text-[#0b1022] shadow-lg shadow-amber-500/25 transition hover:scale-[1.02] active:scale-[0.99]"
            >
              <span>Enter Memories</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </button>

            {/* Register Number 3D Viewer Lookup */}
            <form onSubmit={handleSubmit} className="flex flex-[1.2] items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-300/70" />
                <input
                  type="text"
                  value={regInput}
                  onChange={(e) => setRegInput(e.target.value.toUpperCase())}
                  placeholder="Enter Register No. (e.g. 21CS101)"
                  aria-label="Register Number lookup"
                  className="w-full rounded-2xl border border-white/15 bg-white/5 py-3.5 pl-10 pr-3 font-mono text-xs uppercase tracking-wider text-amber-50 placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-amber-400/60 focus:outline-none focus:ring-2 focus:ring-amber-400/20"
                />
              </div>
              <button
                type="submit"
                disabled={!regInput.trim()}
                className="rounded-2xl border border-amber-300/35 bg-amber-400/15 px-4 py-3.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/25 disabled:cursor-not-allowed disabled:opacity-40"
              >
                3D View
              </button>
            </form>
          </div>

          {lookupError && (
            <p className="mt-3 text-center text-xs text-rose-300">{lookupError}</p>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-400">
            <span>Quick try:</span>
            {['21CS101', '21EC045', '22ME018', '20IT088'].map((sampleReg) => (
              <button
                key={sampleReg}
                type="button"
                onClick={() => onLookupRegisterNumber(sampleReg)}
                className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 font-mono text-[10px] text-amber-200/90 transition hover:border-amber-400/40 hover:bg-amber-400/15"
              >
                {sampleReg}
              </button>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
