import { useState, type FormEvent } from 'react';
import {
  Bookmark,
  Cloud,
  Compass,
  Filter,
  Grid3X3,
  HardDrive,
  Music,
  PlayCircle,
  Search,
  Sparkles,
  Upload,
  VolumeX,
  X,
} from 'lucide-react';
import type { SyncTransport } from '../../api/client';
import type { CameraMode, MemoryFilters } from '../../types/memory';

interface TopHudProps {
  cameraMode: CameraMode;
  filters: MemoryFilters;
  batches: string[];
  eventTags: string[];
  savedCount: number;
  isMusicOn: boolean;
  studentModeRegNo: string | null;
  transport: SyncTransport | null;
  onChangeCameraMode: (mode: CameraMode) => void;
  onUpdateFilters: (next: Partial<MemoryFilters>) => void;
  onLookupRegisterNumber: (regNo: string) => void;
  onExitStudentMode: () => void;
  onOpenSaved: () => void;
  onToggleMusic: () => void;
  onOpenUpload: () => void;
  onOpenCloudSetup: () => void;
  onReturnToPortal: () => void;
}

export function TopHud({
  cameraMode,
  filters,
  batches,
  eventTags,
  savedCount,
  isMusicOn,
  studentModeRegNo,
  transport,
  onChangeCameraMode,
  onUpdateFilters,
  onLookupRegisterNumber,
  onExitStudentMode,
  onOpenSaved,
  onToggleMusic,
  onOpenUpload,
  onOpenCloudSetup,
  onReturnToPortal,
}: TopHudProps) {
  const [regQuery, setRegQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const handleRegLookup = (e: FormEvent) => {
    e.preventDefault();
    if (!regQuery.trim()) return;
    onLookupRegisterNumber(regQuery.trim().toUpperCase());
  };

  const activeFilterCount =
    (filters.search ? 1 : 0) +
    (filters.mediaType ? 1 : 0) +
    (filters.batch ? 1 : 0) +
    (filters.eventTag ? 1 : 0);

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-col gap-2 p-3 sm:p-4">
      <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-white/15 bg-[#090d1e]/80 px-3.5 py-2.5 shadow-xl backdrop-blur-xl">
        {/* Brand + Portal Return */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onReturnToPortal}
            className="flex items-center gap-2 rounded-xl px-2 py-1 text-left transition hover:bg-white/5"
            title="Return to 3D Entry Portal"
          >
            <Sparkles className="h-4 w-4 text-amber-400" />
            <span className="font-display text-sm font-bold tracking-wide text-amber-100 sm:text-base">
              Back to <span className="text-amber-400">COLLEGE</span>
            </span>
          </button>

          {studentModeRegNo && (
            <div className="flex items-center gap-1.5 rounded-full border border-amber-400/45 bg-amber-400/15 px-3 py-1 text-xs font-semibold text-amber-200">
              <span className="font-mono">{studentModeRegNo}</span>
              <span className="hidden sm:inline">3D Mode</span>
              <button
                type="button"
                onClick={onExitStudentMode}
                className="ml-1 rounded-full p-0.5 hover:bg-amber-400/25"
                title="Back to all uploaders"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        {/* Register Number 3D Quick Lookup */}
        <form onSubmit={handleRegLookup} className="hidden items-center gap-1.5 md:flex">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={regQuery}
              onChange={(e) => setRegQuery(e.target.value.toUpperCase())}
              placeholder="Reg No. 3D View..."
              className="w-40 rounded-xl border border-white/15 bg-white/5 py-1.5 pl-8 pr-2.5 font-mono text-xs uppercase text-white placeholder:font-sans placeholder:normal-case placeholder:text-slate-400 focus:border-amber-400/60 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={!regQuery.trim()}
            className="rounded-xl border border-amber-400/35 bg-amber-400/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/25 disabled:opacity-40"
          >
            Go
          </button>
        </form>

        {/* Camera Mode Switcher */}
        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-black/30 p-1">
          {[
            { id: 'auto-scroll' as CameraMode, label: 'Auto Tour', icon: PlayCircle },
            { id: 'orbit' as CameraMode, label: 'Free Orbit', icon: Compass },
            { id: 'grid' as CameraMode, label: 'Theatre Grid', icon: Grid3X3 },
          ].map(({ id, label, icon: Icon }) => {
            const active = cameraMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChangeCameraMode(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  active ? 'bg-amber-400 text-[#090b14]' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Right Action Buttons */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowFilters((s) => !s)}
            className={`relative inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              showFilters || activeFilterCount > 0
                ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Filter</span>
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-amber-400 px-1.5 text-[10px] font-bold text-black">
                {activeFilterCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSaved}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
            title="Saved Collection"
          >
            <Bookmark className="h-3.5 w-3.5 text-rose-400" />
            <span className="hidden sm:inline">Saved</span>
            <span className="font-mono text-[11px] text-amber-200">{savedCount}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMusic}
            className={`rounded-xl border p-2 transition ${
              isMusicOn
                ? 'border-amber-400/50 bg-amber-400/20 text-amber-200'
                : 'border-white/15 bg-white/5 text-slate-400 hover:text-white'
            }`}
            title={isMusicOn ? 'Mute nostalgic ambient music' : 'Play nostalgic ambient music'}
          >
            {isMusicOn ? <Music className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenCloudSetup}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
              transport === 'browser'
                ? 'border-amber-400/50 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25'
                : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
            }`}
            title={transport === 'browser' ? 'Setup multi-device cloud sync' : 'Multi-device cloud sync active'}
          >
            {transport === 'browser' ? <HardDrive className="h-3.5 w-3.5" /> : <Cloud className="h-3.5 w-3.5" />}
            <span className="hidden xl:inline">{transport === 'browser' ? 'Enable Sync' : 'Cloud Sync'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-rose-300 px-3.5 py-1.5 text-xs font-bold text-[#090b14] shadow-md transition hover:brightness-105"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload</span>
          </button>
        </div>
      </div>

      {/* Expandable Search & Filter Drawer */}
      {showFilters && (
        <div className="pointer-events-auto mx-auto flex w-full max-w-4xl flex-wrap items-center gap-2.5 rounded-2xl border border-white/15 bg-[#090d1e]/90 p-3 shadow-2xl backdrop-blur-xl">
          <div className="relative min-w-[180px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => onUpdateFilters({ search: e.target.value })}
              placeholder="Search name, reg no, or caption..."
              className="w-full rounded-xl border border-white/15 bg-white/5 py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
            />
          </div>

          <select
            value={filters.mediaType}
            onChange={(e) => onUpdateFilters({ mediaType: e.target.value as '' | 'image' | 'video' })}
            className="rounded-xl border border-white/15 bg-[#121833] px-3 py-2 text-xs text-white focus:border-amber-400/60 focus:outline-none"
          >
            <option value="">All Media</option>
            <option value="image">Images Only</option>
            <option value="video">Videos Only</option>
          </select>

          <select
            value={filters.batch}
            onChange={(e) => onUpdateFilters({ batch: e.target.value })}
            className="rounded-xl border border-white/15 bg-[#121833] px-3 py-2 text-xs text-white focus:border-amber-400/60 focus:outline-none"
          >
            <option value="">All Batches</option>
            {batches.map((b) => (
              <option key={b} value={b}>
                Batch {b}
              </option>
            ))}
          </select>

          <select
            value={filters.eventTag}
            onChange={(e) => onUpdateFilters({ eventTag: e.target.value })}
            className="rounded-xl border border-white/15 bg-[#121833] px-3 py-2 text-xs text-white focus:border-amber-400/60 focus:outline-none"
          >
            <option value="">All Events</option>
            {eventTags.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={() =>
                onUpdateFilters({
                  search: '',
                  mediaType: '',
                  batch: '',
                  eventTag: '',
                })
              }
              className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
            >
              Reset
            </button>
          )}
        </div>
      )}
    </header>
  );
}
