import { useMemo } from 'react';
import { Text, Sparkles } from '@react-three/drei';
import type { CameraMode, MemoryItem, UploaderChapter } from '../../types/memory';
import { computeSceneLayout } from '../../utils/sceneLayout';
import { MemoryFrame3D } from './MemoryFrame3D';

interface MemoryAvenue3DProps {
  uploaders: UploaderChapter[];
  cameraMode: CameraMode;
  activeMemoryIndex: number;
  savedIds: Set<string>;
  onSelectMemory: (memory: MemoryItem) => void;
  onJumpToIndex: (index: number) => void;
}

/**
 * Renders the 3D Campus Memory Avenue with one-by-one Uploader Milestone Gates
 * and virtualized 3D Memory Frames (only textures within ±12 frames load at once).
 */
export function MemoryAvenue3D({
  uploaders,
  cameraMode,
  activeMemoryIndex,
  savedIds,
  onSelectMemory,
  onJumpToIndex,
}: MemoryAvenue3DProps) {
  const layout = useMemo(() => computeSceneLayout(uploaders, cameraMode), [uploaders, cameraMode]);

  const floorLength = Math.max(120, layout.avenueLength + 40);

  return (
    <group>
      {/* Reflective Indigo Campus Avenue Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.35, -floorLength / 2 + 24]} receiveShadow>
        <planeGeometry args={[60, floorLength]} />
        <meshStandardMaterial color="#0b1021" roughness={0.28} metalness={0.65} />
      </mesh>

      {/* Luminous Golden Pathway Rails */}
      {cameraMode !== 'grid' && (
        <>
          <mesh position={[-1.4, -0.32, -floorLength / 2 + 12]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.07, floorLength]} />
            <meshBasicMaterial color="#f6b756" transparent opacity={0.55} />
          </mesh>
          <mesh position={[1.4, -0.32, -floorLength / 2 + 12]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.07, floorLength]} />
            <meshBasicMaterial color="#f6b756" transparent opacity={0.55} />
          </mesh>
        </>
      )}

      {/* One-by-One Uploader Chapter Gateway Plaques */}
      {cameraMode !== 'grid' &&
        layout.uploaderGates.map((gate) => {
          const isNear = Math.abs(gate.firstMemoryIndex - activeMemoryIndex) <= 14;
          if (!isNear) return null;

          return (
            <group
              key={gate.uploader.registerNumber}
              position={gate.position}
              onClick={(e) => {
                e.stopPropagation();
                onJumpToIndex(gate.firstMemoryIndex);
              }}
            >
              {/* Glowing Campus Arch Frame for this Uploader */}
              <mesh position={[0, -0.8, 0]}>
                <torusGeometry args={[4.2, 0.045, 16, 64, Math.PI]} />
                <meshStandardMaterial color="#f6b756" emissive="#f59e0b" emissiveIntensity={1.2} />
              </mesh>

              {/* Uploader Nameplate Banner */}
              <mesh position={[0, 1.55, 0]}>
                <boxGeometry args={[5.8, 1.25, 0.08]} />
                <meshStandardMaterial color="#111827" roughness={0.35} metalness={0.5} />
              </mesh>
              <mesh position={[0, 1.55, -0.01]}>
                <boxGeometry args={[5.9, 1.33, 0.04]} />
                <meshStandardMaterial color="#f6b756" emissive="#f59e0b" emissiveIntensity={0.7} />
              </mesh>

              <Text
                position={[0, 1.82, 0.06]}
                fontSize={0.34}
                color="#fff7e6"
                anchorX="center"
                anchorY="middle"
                maxWidth={5.2}
              >
                {gate.uploader.name}
              </Text>

              <Text
                position={[0, 1.32, 0.06]}
                fontSize={0.2}
                letterSpacing={0.12}
                color="#fbbf24"
                anchorX="center"
                anchorY="middle"
              >
                {`${gate.uploader.registerNumber}  ·  ${gate.uploader.memories.length} ${
                  gate.uploader.memories.length === 1 ? 'MEMORY' : 'MEMORIES'
                }${gate.uploader.batch ? `  ·  ${gate.uploader.batch}` : ''}`}
              </Text>
            </group>
          );
        })}

      {/* Virtualized 3D Memory Frames */}
      {layout.placedMemories.map((item) => {
        const distanceIdx = Math.abs(item.globalIndex - activeMemoryIndex);
        // Only render full frame within ±20 items (or all if small grid), load textures within ±12
        if (cameraMode !== 'grid' && distanceIdx > 22) return null;
        const isNearCamera = cameraMode === 'grid' ? distanceIdx <= 24 : distanceIdx <= 12;

        return (
          <MemoryFrame3D
            key={item.memory.id}
            memory={item.memory}
            position={item.position}
            rotation={item.rotation}
            isFocused={item.globalIndex === activeMemoryIndex}
            isNearCamera={isNearCamera}
            isSaved={savedIds.has(item.memory.id)}
            onSelect={onSelectMemory}
          />
        );
      })}

      {/* Subtle Ambient Firefly Dust along the Avenue */}
      <Sparkles
        count={70}
        position={[0, 3, (layout.placedMemories[activeMemoryIndex]?.position[2] ?? -24)]}
        scale={[16, 7, 28]}
        size={2.1}
        speed={0.3}
        color="#fde68a"
        opacity={0.55}
      />
    </group>
  );
}
