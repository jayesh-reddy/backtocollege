import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import {
  fetchFilterOptions,
  fetchSavedMemories,
  fetchUploadersShowcase,
  lookupUploaderByRegisterNumber,
  resolveTransport,
  toggleSaveMemory,
  type SyncTransport,
} from './api/client';
import type { CameraMode, MemoryFilters, MemoryItem, Reactions, SceneStage, UploaderChapter } from './types/memory';
import { BackToCollegeCanvas } from './components/scene/BackToCollegeCanvas';
import { EntryOverlay } from './components/ui/EntryOverlay';
import { TopHud } from './components/ui/TopHud';
import { ShowcaseControls } from './components/ui/ShowcaseControls';
import { UploadModal } from './components/ui/UploadModal';
import { LightboxModal } from './components/ui/LightboxModal';
import { SavedDrawer } from './components/ui/SavedDrawer';
import { CloudSyncModal } from './components/ui/CloudSyncModal';
import { ambientAudio } from './utils/ambientAudio';

const EMPTY_FILTERS: MemoryFilters = {
  registerNumber: '',
  search: '',
  mediaType: '',
  batch: '',
  eventTag: '',
};

export default function App() {
  const [stage, setStage] = useState<SceneStage>('entry');
  const [cameraMode, setCameraMode] = useState<CameraMode>('auto-scroll');
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);

  const [uploaders, setUploaders] = useState<UploaderChapter[]>([]);
  const [batches, setBatches] = useState<string[]>([]);
  const [eventTags, setEventTags] = useState<string[]>([]);
  const [filters, setFilters] = useState<MemoryFilters>(EMPTY_FILTERS);
  const [studentModeRegNo, setStudentModeRegNo] = useState<string | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [activeMemoryIndex, setActiveMemoryIndex] = useState(0);
  const [lightboxMemory, setLightboxMemory] = useState<MemoryItem | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isSavedOpen, setIsSavedOpen] = useState(false);
  const [isCloudSetupOpen, setIsCloudSetupOpen] = useState(false);
  const [transport, setTransport] = useState<SyncTransport | null>(null);
  const [savedItems, setSavedItems] = useState<MemoryItem[]>([]);
  const [isMusicOn, setIsMusicOn] = useState(false);

  const loadGalleryData = useCallback(async (activeFilters: MemoryFilters) => {
    try {
      const [showcaseRes, filterRes] = await Promise.all([
        fetchUploadersShowcase(activeFilters),
        fetchFilterOptions(),
      ]);
      setUploaders(showcaseRes.uploaders);
      setBatches(filterRes.batches);
      setEventTags(filterRes.eventTags);
    } catch (err) {
      console.error('Failed to load showcase:', err);
    }
  }, []);

  const loadSaved = useCallback(async () => {
    try {
      const res = await fetchSavedMemories();
      setSavedItems(res.items);
    } catch {
      // Ignore initial failure if backend is booting
    }
  }, []);

  useEffect(() => {
    void loadGalleryData(filters);
  }, [filters, loadGalleryData]);

  useEffect(() => {
    void loadSaved();
    void resolveTransport().then(setTransport);
  }, [loadSaved]);

  const flatMemories = useMemo(() => {
    const all: MemoryItem[] = [];
    for (const u of uploaders) {
      for (const m of u.memories) {
        all.push(m);
      }
    }
    return all;
  }, [uploaders]);

  const savedIds = useMemo(() => new Set(savedItems.map((m) => m.id)), [savedItems]);

  // Keep activeMemoryIndex within bounds when filters change
  useEffect(() => {
    if (flatMemories.length === 0) {
      setActiveMemoryIndex(0);
    } else if (activeMemoryIndex >= flatMemories.length) {
      setActiveMemoryIndex(0);
    }
  }, [flatMemories.length, activeMemoryIndex]);

  const activeMemory = flatMemories[activeMemoryIndex] || null;

  const handleEnterMemories = () => {
    setLookupError(null);
    setStudentModeRegNo(null);
    setFilters(EMPTY_FILTERS);
    setActiveMemoryIndex(0);
    setCameraMode('auto-scroll');
    setIsAutoPlaying(true);
    setStage('flying');
  };

  const handleLookupRegisterNumber = async (regNo: string) => {
    const normalized = regNo.trim().toUpperCase();
    if (!normalized) return;
    try {
      const { uploader } = await lookupUploaderByRegisterNumber(normalized);
      if (!uploader.memories.length) {
        setLookupError(`Student ${uploader.name} (${uploader.registerNumber}) has no uploaded memories yet.`);
        return;
      }
      setLookupError(null);
      setStudentModeRegNo(uploader.registerNumber);
      setFilters({ ...EMPTY_FILTERS, registerNumber: uploader.registerNumber });
      setActiveMemoryIndex(0);
      setCameraMode('auto-scroll');
      setIsAutoPlaying(true);
      setStage((prev) => (prev === 'entry' ? 'flying' : 'gallery'));
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : `No memories found for ${normalized}`);
    }
  };

  const handleExitStudentMode = () => {
    setStudentModeRegNo(null);
    setFilters((prev) => ({ ...prev, registerNumber: '' }));
    setActiveMemoryIndex(0);
  };

  const handleToggleMusic = () => {
    const next = !isMusicOn;
    setIsMusicOn(next);
    ambientAudio.setEnabled(next);
  };

  const handleToggleSave = async (memoryId: string) => {
    try {
      await toggleSaveMemory(memoryId);
      await loadSaved();
    } catch (err) {
      console.error(err);
    }
  };

  const handleReactionsUpdated = (memoryId: string, reactions: Reactions) => {
    setUploaders((prev) =>
      prev.map((u) => ({
        ...u,
        memories: u.memories.map((m) => (m.id === memoryId ? { ...m, reactions } : m)),
      }))
    );
    setLightboxMemory((prev) => (prev && prev.id === memoryId ? { ...prev, reactions } : prev));
  };

  const handleCommentAdded = (memoryId: string) => {
    setUploaders((prev) =>
      prev.map((u) => ({
        ...u,
        memories: u.memories.map((m) => (m.id === memoryId ? { ...m, feedbackCount: m.feedbackCount + 1 } : m)),
      }))
    );
  };

  const handleUploadComplete = async (_uploaded: MemoryItem[], uploaderRegNo: string) => {
    setIsUploadOpen(false);
    setStudentModeRegNo(null);
    const nextFilters = { ...EMPTY_FILTERS };
    setFilters(nextFilters);
    const res = await fetchUploadersShowcase(nextFilters);
    setUploaders(res.uploaders);
    const filterRes = await fetchFilterOptions();
    setBatches(filterRes.batches);
    setEventTags(filterRes.eventTags);

    // Jump straight into the One-by-One Auto-Scrolling Showcase focused on the uploader's new memories!
    const flat: MemoryItem[] = [];
    res.uploaders.forEach((u) => u.memories.forEach((m) => flat.push(m)));
    const firstUploaderMemIdx = flat.findIndex((m) => m.registerNumber === uploaderRegNo);
    setActiveMemoryIndex(firstUploaderMemIdx >= 0 ? firstUploaderMemIdx : 0);
    setCameraMode('auto-scroll');
    setIsAutoPlaying(true);
    setStage((prev) => (prev === 'entry' ? 'flying' : 'gallery'));
  };

  const handlePrevUploader = () => {
    if (!activeMemory || uploaders.length === 0) return;
    const currentUIdx = uploaders.findIndex((u) => u.registerNumber === activeMemory.registerNumber);
    const targetUIdx = (currentUIdx - 1 + uploaders.length) % uploaders.length;
    const targetReg = uploaders[targetUIdx].registerNumber;
    const idx = flatMemories.findIndex((m) => m.registerNumber === targetReg);
    if (idx >= 0) setActiveMemoryIndex(idx);
  };

  const handleNextUploader = () => {
    if (!activeMemory || uploaders.length === 0) return;
    const currentUIdx = uploaders.findIndex((u) => u.registerNumber === activeMemory.registerNumber);
    const targetUIdx = (currentUIdx + 1) % uploaders.length;
    const targetReg = uploaders[targetUIdx].registerNumber;
    const idx = flatMemories.findIndex((m) => m.registerNumber === targetReg);
    if (idx >= 0) setActiveMemoryIndex(idx);
  };

  const lightboxIndex = lightboxMemory ? flatMemories.findIndex((m) => m.id === lightboxMemory.id) : -1;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#090b14] text-[#fff7e6]">
      {/* Fullscreen Interactive 3D World */}
      <BackToCollegeCanvas
        stage={stage}
        cameraMode={cameraMode}
        uploaders={uploaders}
        allMemories={flatMemories}
        activeMemoryIndex={activeMemoryIndex}
        isAutoPlaying={isAutoPlaying}
        isModalOpen={Boolean(lightboxMemory || isUploadOpen || isSavedOpen || isCloudSetupOpen)}
        savedIds={savedIds}
        onReachGallery={() => setStage('gallery')}
        onAdvanceMemory={() =>
          setActiveMemoryIndex((idx) => (flatMemories.length ? (idx + 1) % flatMemories.length : 0))
        }
        onSelectMemory={(mem) => {
          const idx = flatMemories.findIndex((m) => m.id === mem.id);
          if (idx >= 0) setActiveMemoryIndex(idx);
          setLightboxMemory(mem);
        }}
        onJumpToIndex={(idx) => setActiveMemoryIndex(idx)}
      />

      {/* Pre-Opening Hero Entry Overlay */}
      <AnimatePresence>
        {stage === 'entry' && (
          <EntryOverlay
            totalMemories={flatMemories.length}
            totalUploaders={uploaders.length}
            lookupError={lookupError}
            transport={transport}
            onEnterMemories={handleEnterMemories}
            onLookupRegisterNumber={handleLookupRegisterNumber}
            onOpenUpload={() => setIsUploadOpen(true)}
            onOpenCloudSetup={() => setIsCloudSetupOpen(true)}
          />
        )}
      </AnimatePresence>

      {/* Main Gallery Top HUD & Bottom Showcase Controls */}
      {stage === 'gallery' && (
        <>
          <TopHud
            cameraMode={cameraMode}
            filters={filters}
            batches={batches}
            eventTags={eventTags}
            savedCount={savedItems.length}
            isMusicOn={isMusicOn}
            studentModeRegNo={studentModeRegNo}
            transport={transport}
            onChangeCameraMode={(m) => setCameraMode(m)}
            onUpdateFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
            onLookupRegisterNumber={handleLookupRegisterNumber}
            onExitStudentMode={handleExitStudentMode}
            onOpenSaved={() => setIsSavedOpen(true)}
            onToggleMusic={handleToggleMusic}
            onOpenUpload={() => setIsUploadOpen(true)}
            onOpenCloudSetup={() => setIsCloudSetupOpen(true)}
            onReturnToPortal={() => setStage('entry')}
          />

          {flatMemories.length === 0 ? (
            <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center p-4">
              <div className="pointer-events-auto rounded-3xl border border-white/15 bg-[#0b1022]/90 p-7 text-center shadow-2xl backdrop-blur-xl">
                <p className="font-display text-lg font-bold text-amber-100">No matching memories found</p>
                <p className="mt-1 text-xs text-slate-400">
                  Try clearing your filters or be the first to upload a memory!
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setStudentModeRegNo(null);
                      setFilters(EMPTY_FILTERS);
                    }}
                    className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
                  >
                    Reset Filters
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsUploadOpen(true)}
                    className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-[#090b14] hover:bg-amber-300"
                  >
                    Upload Now
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <ShowcaseControls
              uploaders={uploaders}
              activeMemory={activeMemory}
              activeMemoryIndex={activeMemoryIndex}
              totalMemories={flatMemories.length}
              isAutoPlaying={isAutoPlaying}
              isSaved={activeMemory ? savedIds.has(activeMemory.id) : false}
              onToggleAutoPlay={() => {
                setCameraMode('auto-scroll');
                setIsAutoPlaying((p) => !p);
              }}
              onPrevMemory={() =>
                setActiveMemoryIndex((i) => (i - 1 + flatMemories.length) % flatMemories.length)
              }
              onNextMemory={() => setActiveMemoryIndex((i) => (i + 1) % flatMemories.length)}
              onPrevUploader={handlePrevUploader}
              onNextUploader={handleNextUploader}
              onJumpToIndex={(idx) => setActiveMemoryIndex(idx)}
              onOpenLightbox={(m) => setLightboxMemory(m)}
              onToggleSave={handleToggleSave}
            />
          )}
        </>
      )}

      {/* Lightbox / Theatre Modal */}
      <AnimatePresence>
        {lightboxMemory && (
          <LightboxModal
            memory={lightboxMemory}
            isSaved={savedIds.has(lightboxMemory.id)}
            hasPrev={lightboxIndex > 0}
            hasNext={lightboxIndex >= 0 && lightboxIndex < flatMemories.length - 1}
            onClose={() => setLightboxMemory(null)}
            onPrev={() => {
              if (lightboxIndex > 0) {
                const nextMem = flatMemories[lightboxIndex - 1];
                setActiveMemoryIndex(lightboxIndex - 1);
                setLightboxMemory(nextMem);
              }
            }}
            onNext={() => {
              if (lightboxIndex < flatMemories.length - 1) {
                const nextMem = flatMemories[lightboxIndex + 1];
                setActiveMemoryIndex(lightboxIndex + 1);
                setLightboxMemory(nextMem);
              }
            }}
            onToggleSave={handleToggleSave}
            onReactionsUpdated={handleReactionsUpdated}
            onCommentAdded={handleCommentAdded}
            onFilterByRegNo={handleLookupRegisterNumber}
          />
        )}
      </AnimatePresence>

      {/* Multi-File Upload Modal */}
      <AnimatePresence>
        {isUploadOpen && (
          <UploadModal
            onClose={() => setIsUploadOpen(false)}
            onUploadComplete={handleUploadComplete}
          />
        )}
      </AnimatePresence>

      {/* Personal Saved Collection Drawer */}
      <AnimatePresence>
        {isSavedOpen && (
          <SavedDrawer
            items={savedItems}
            onClose={() => setIsSavedOpen(false)}
            onOpenMemory={(m) => {
              const idx = flatMemories.findIndex((x) => x.id === m.id);
              if (idx >= 0) setActiveMemoryIndex(idx);
              setLightboxMemory(m);
            }}
            onRemoveSaved={handleToggleSave}
          />
        )}
      </AnimatePresence>

      {/* Multi-Device Cloud Sync Setup Helper */}
      <AnimatePresence>
        {isCloudSetupOpen && (
          <CloudSyncModal
            transport={transport || 'browser'}
            onClose={() => setIsCloudSetupOpen(false)}
            onConnected={(next) => {
              setTransport(next);
              void loadGalleryData(filters);
              void loadSaved();
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
