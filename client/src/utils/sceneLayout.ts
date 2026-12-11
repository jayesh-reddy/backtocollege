import type { CameraMode, MemoryItem, UploaderChapter } from '../types/memory';

export interface PlacedMemory {
  memory: MemoryItem;
  uploaderIndex: number;
  globalIndex: number;
  position: [number, number, number];
  rotation: [number, number, number];
  cameraTarget: [number, number, number];
  cameraPos: [number, number, number];
}

export interface PlacedUploaderGate {
  uploader: UploaderChapter;
  uploaderIndex: number;
  firstMemoryIndex: number;
  position: [number, number, number];
}

export interface SceneLayout {
  placedMemories: PlacedMemory[];
  uploaderGates: PlacedUploaderGate[];
  avenueLength: number;
}

const AVENUE_START_Z = -18;
const MEMORY_STEP_Z = 9.5;
const UPLOADER_GAP_Z = 7.5;

/**
 * Computes deterministic 3D coordinates for every uploader station and memory frame
 * across both Avenue (one-by-one auto-scroll/orbit) and Curved Theatre Grid modes.
 */
export function computeSceneLayout(uploaders: UploaderChapter[], mode: CameraMode): SceneLayout {
  const placedMemories: PlacedMemory[] = [];
  const uploaderGates: PlacedUploaderGate[] = [];

  if (mode === 'grid') {
    const flatMemories: { memory: MemoryItem; uploaderIndex: number }[] = [];
    uploaders.forEach((u, uIdx) => {
      u.memories.forEach((m) => flatMemories.push({ memory: m, uploaderIndex: uIdx }));
    });

    const cols = 4;
    const colSpacing = 4.6;
    const rowSpacing = 4.4;
    const curveRadius = 18;

    flatMemories.forEach((entry, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const centeredCol = col - (cols - 1) / 2;
      const angle = (centeredCol * colSpacing) / curveRadius;
      const x = Math.sin(angle) * curveRadius;
      const z = -12 - (curveRadius - Math.cos(angle) * curveRadius) - Math.floor(row / 3) * 14;
      const localRow = row % 3;
      const y = 7.2 - localRow * rowSpacing;

      placedMemories.push({
        memory: entry.memory,
        uploaderIndex: entry.uploaderIndex,
        globalIndex: idx,
        position: [x, y, z],
        rotation: [0, -angle * 0.9, 0],
        cameraTarget: [x, y, z],
        cameraPos: [x * 0.6, y, z + 9.2],
      });
    });

    return { placedMemories, uploaderGates, avenueLength: 60 };
  }

  // Avenue / One-by-One Uploader Timeline Mode
  let cursorZ = AVENUE_START_Z;
  let globalIdx = 0;

  uploaders.forEach((uploader, uIdx) => {
    const gateZ = cursorZ;
    uploaderGates.push({
      uploader,
      uploaderIndex: uIdx,
      firstMemoryIndex: globalIdx,
      position: [0, 3.6, gateZ],
    });

    cursorZ -= UPLOADER_GAP_Z;

    uploader.memories.forEach((memory, mIdx) => {
      const side = (globalIdx + mIdx) % 2 === 0 ? -1 : 1;
      const x = side * 2.75;
      const y = 2.4 + ((globalIdx % 3) - 1) * 0.28;
      const z = cursorZ;
      const yaw = -side * 0.28;

      placedMemories.push({
        memory,
        uploaderIndex: uIdx,
        globalIndex: globalIdx,
        position: [x, y, z],
        rotation: [0, yaw, 0],
        cameraTarget: [x * 0.55, y, z],
        cameraPos: [x * 0.12, y + 0.25, z + 6.8],
      });

      cursorZ -= MEMORY_STEP_Z;
      globalIdx += 1;
    });

    cursorZ -= 4.5;
  });

  return {
    placedMemories,
    uploaderGates,
    avenueLength: Math.abs(cursorZ) + 25,
  };
}
