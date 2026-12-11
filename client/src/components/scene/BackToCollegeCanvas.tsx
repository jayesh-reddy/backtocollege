import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import type { CameraMode, MemoryItem, SceneStage, UploaderChapter } from '../../types/memory';
import { EntryPortal3D } from './EntryPortal3D';
import { MemoryAvenue3D } from './MemoryAvenue3D';
import { CameraRig } from './CameraRig';

interface BackToCollegeCanvasProps {
  stage: SceneStage;
  cameraMode: CameraMode;
  uploaders: UploaderChapter[];
  allMemories: MemoryItem[];
  activeMemoryIndex: number;
  isAutoPlaying: boolean;
  isModalOpen: boolean;
  savedIds: Set<string>;
  onReachGallery: () => void;
  onAdvanceMemory: () => void;
  onSelectMemory: (memory: MemoryItem) => void;
  onJumpToIndex: (index: number) => void;
}

export function BackToCollegeCanvas({
  stage,
  cameraMode,
  uploaders,
  allMemories,
  activeMemoryIndex,
  isAutoPlaying,
  isModalOpen,
  savedIds,
  onReachGallery,
  onAdvanceMemory,
  onSelectMemory,
  onJumpToIndex,
}: BackToCollegeCanvasProps) {
  return (
    <Canvas
      className="h-full w-full"
      dpr={[1, 2]}
      camera={{ position: [0, 4.2, 16.5], fov: 50, near: 0.1, far: 280 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <color attach="background" args={['#090b14']} />
      <fog attach="fog" args={['#090b14', 18, 72]} />

      {/* Warm Nostalgic Night-Campus Lighting */}
      <ambientLight intensity={0.65} color="#dbeafe" />
      <hemisphereLight args={['#fde68a', '#1e1b4b', 0.8]} />
      <directionalLight position={[12, 18, 12]} intensity={1.15} color="#ffd98e" />
      <directionalLight position={[-12, 10, -10]} intensity={0.65} color="#f472b6" />

      <Stars radius={95} depth={55} count={2400} factor={3.2} saturation={0.35} fade speed={0.4} />

      <Suspense fallback={null}>
        <EntryPortal3D memories={allMemories} isFlying={stage === 'flying'} />

        {stage !== 'entry' && (
          <MemoryAvenue3D
            uploaders={uploaders}
            cameraMode={cameraMode}
            activeMemoryIndex={activeMemoryIndex}
            savedIds={savedIds}
            onSelectMemory={onSelectMemory}
            onJumpToIndex={onJumpToIndex}
          />
        )}

        <CameraRig
          stage={stage}
          cameraMode={cameraMode}
          uploaders={uploaders}
          activeMemoryIndex={activeMemoryIndex}
          isAutoPlaying={isAutoPlaying}
          isModalOpen={isModalOpen}
          onReachGallery={onReachGallery}
          onAdvanceMemory={onAdvanceMemory}
        />
      </Suspense>
    </Canvas>
  );
}
