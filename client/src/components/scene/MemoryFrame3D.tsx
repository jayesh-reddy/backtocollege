import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import type { MemoryItem } from '../../types/memory';

interface MemoryFrame3DProps {
  memory: MemoryItem;
  position: [number, number, number];
  rotation: [number, number, number];
  isFocused: boolean;
  isNearCamera: boolean;
  isSaved: boolean;
  onSelect: (memory: MemoryItem) => void;
}

const textureCache = new Map<string, THREE.Texture>();

/**
 * Individual 3D Polaroid/Cinema Memory Frame with lazy virtualized texture loading.
 * Textures are only fetched/bound when within the active camera window so thousands
 * of uploads remain buttery smooth.
 */
export function MemoryFrame3D({
  memory,
  position,
  rotation,
  isFocused,
  isNearCamera,
  isSaved,
  onSelect,
}: MemoryFrame3DProps) {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  const [texture, setTexture] = useState<THREE.Texture | null>(() => textureCache.get(memory.thumbnailUrl) || null);

  useEffect(() => {
    if (!isNearCamera) return;
    const url = memory.thumbnailUrl;
    const cached = textureCache.get(url);
    if (cached) {
      setTexture(cached);
      return;
    }

    let cancelled = false;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      url,
      (tex) => {
        if (cancelled) return;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        textureCache.set(url, tex);
        setTexture(tex);
      },
      undefined,
      () => {
        // Silently keep gradient placeholder if thumbnail fails
      }
    );

    return () => {
      cancelled = true;
    };
  }, [isNearCamera, memory.thumbnailUrl]);

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    const targetScale = hovered ? 1.07 : isFocused ? 1.04 : 1.0;
    groupRef.current.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), Math.min(1, delta * 8));

    const bob = isFocused ? Math.sin(state.clock.elapsedTime * 1.8) * 0.06 : 0;
    groupRef.current.position.y = THREE.MathUtils.lerp(groupRef.current.position.y, position[1] + bob, Math.min(1, delta * 6));
  });

  const aspect = useMemo(() => {
    if (memory.width && memory.height && memory.width > 0 && memory.height > 0) {
      return Math.max(0.75, Math.min(1.65, memory.width / memory.height));
    }
    return 1.32;
  }, [memory.width, memory.height]);

  const photoW = aspect >= 1 ? 3.2 : 3.2 * aspect;
  const photoH = aspect >= 1 ? 3.2 / aspect : 3.2;
  const frameW = photoW + 0.42;
  const frameH = photoH + 0.88;

  const borderColor = isFocused ? '#fcd34d' : hovered ? '#fbbf24' : '#f5efe2';

  return (
    <group
      ref={groupRef}
      position={position}
      rotation={rotation}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(memory);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Polaroid Backing Card */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[frameW, frameH, 0.1]} />
        <meshStandardMaterial
          color={borderColor}
          roughness={0.35}
          metalness={isFocused ? 0.25 : 0.05}
          emissive={isFocused ? '#f59e0b' : '#000000'}
          emissiveIntensity={isFocused ? 0.16 : 0}
        />
      </mesh>

      {/* Media Canvas Plane */}
      <mesh position={[0, 0.2, 0.055]}>
        <planeGeometry args={[photoW, photoH]} />
        {texture ? (
          <meshBasicMaterial map={texture} toneMapped={false} />
        ) : (
          <meshStandardMaterial color="#1e293b" emissive="#334155" emissiveIntensity={0.35} />
        )}
      </mesh>

      {/* Video Badge / Play Emblem on Video Memories */}
      {memory.mediaType === 'video' && (
        <group position={[0, 0.2, 0.08]}>
          <mesh>
            <circleGeometry args={[0.36, 32]} />
            <meshBasicMaterial color="#090b14" transparent opacity={0.72} />
          </mesh>
          <mesh rotation={[0, 0, -Math.PI / 2]} position={[0.03, 0, 0.01]}>
            <coneGeometry args={[0.16, 0.26, 3]} />
            <meshBasicMaterial color="#fbbf24" />
          </mesh>
        </group>
      )}

      {/* Saved Ribbon Indicator */}
      {isSaved && (
        <mesh position={[frameW / 2 - 0.26, frameH / 2 - 0.18, 0.07]}>
          <boxGeometry args={[0.16, 0.26, 0.04]} />
          <meshStandardMaterial color="#f472b6" emissive="#ec4899" emissiveIntensity={0.8} />
        </mesh>
      )}

      {/* Polaroid Bottom Caption & Uploader Tag */}
      <Text
        position={[-frameW / 2 + 0.22, -frameH / 2 + 0.44, 0.06]}
        fontSize={0.145}
        maxWidth={frameW - 0.44}
        color="#1e293b"
        anchorX="left"
        anchorY="middle"
      >
        {`${memory.uploaderName} · ${memory.registerNumber}`}
      </Text>

      <Text
        position={[-frameW / 2 + 0.22, -frameH / 2 + 0.22, 0.06]}
        fontSize={0.115}
        maxWidth={frameW - 0.44}
        color="#64748b"
        anchorX="left"
        anchorY="middle"
      >
        {memory.eventTag + (memory.caption ? ` — ${memory.caption.slice(0, 42)}${memory.caption.length > 42 ? '…' : ''}` : '')}
      </Text>
    </group>
  );
}
