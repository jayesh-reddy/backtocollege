import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Float, Sparkles, Text } from '@react-three/drei';
import * as THREE from 'three';
import type { MemoryItem } from '../../types/memory';

interface EntryPortal3DProps {
  memories: MemoryItem[];
  isFlying: boolean;
}

/**
 * Cinematic pre-opening 3D Campus Entry Portal featuring the hero
 * "Back to COLLEGE" title, glowing archway rings, campus pillars, and floating frames.
 */
export function EntryPortal3D({ memories, isFlying }: EntryPortal3DProps) {
  const portalGroupRef = useRef<THREE.Group>(null);
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const ring3Ref = useRef<THREE.Mesh>(null);

  const floatingFrames = useMemo(() => {
    const count = 8;
    return Array.from({ length: count }, (_, idx) => {
      const angle = (idx / count) * Math.PI * 2;
      const radius = 5.6 + (idx % 2) * 1.4;
      const y = 2.6 + Math.sin(idx * 1.7) * 1.6;
      const z = 4 - idx * 1.1;
      const mem = memories[idx % Math.max(1, memories.length)];
      return {
        id: `portal-frame-${idx}`,
        position: [Math.cos(angle) * radius, y, z] as [number, number, number],
        rotation: [0, -angle * 0.35, (idx % 2 === 0 ? 1 : -1) * 0.08] as [number, number, number],
        color: idx % 3 === 0 ? '#f6b756' : idx % 3 === 1 ? '#f472b6' : '#60a5fa',
        label: mem ? mem.eventTag : 'Memories',
      };
    });
  }, [memories]);

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    if (ring1Ref.current) ring1Ref.current.rotation.z = t * 0.14;
    if (ring2Ref.current) ring2Ref.current.rotation.z = -t * 0.2;
    if (ring3Ref.current) ring3Ref.current.rotation.z = t * 0.1;

    if (portalGroupRef.current && isFlying) {
      portalGroupRef.current.scale.lerp(new THREE.Vector3(1.12, 1.12, 1.12), Math.min(1, delta * 2.5));
    }
  });

  return (
    <group ref={portalGroupRef} position={[0, 0, 2]}>
      {/* Warm celebratory spotlight on the Hero Title */}
      <pointLight position={[0, 5.5, 9]} intensity={45} distance={30} color="#ffd084" />
      <pointLight position={[0, 2.5, -2]} intensity={35} distance={26} color="#f472b6" />

      {/* Hero 3D Title: Back to COLLEGE */}
      <Float speed={1.5} rotationIntensity={0.05} floatIntensity={0.25}>
        <group position={[0, 4.9, 5.2]}>
          <Text
            fontSize={0.62}
            letterSpacing={0.24}
            color="#ffd98e"
            anchorX="center"
            anchorY="middle"
            position={[0, 0.92, 0]}
            outlineWidth={0.015}
            outlineColor="#451a03"
          >
            BACK TO
            <meshStandardMaterial
              color="#ffd98e"
              emissive="#f6b756"
              emissiveIntensity={1.1}
              roughness={0.2}
              metalness={0.5}
            />
          </Text>

          <Text
            fontSize={1.45}
            letterSpacing={0.12}
            color="#fff7e6"
            anchorX="center"
            anchorY="middle"
            position={[0, -0.05, 0]}
            outlineWidth={0.035}
            outlineColor="#78350f"
          >
            COLLEGE
            <meshStandardMaterial
              color="#fff7e6"
              emissive="#fbbf24"
              emissiveIntensity={0.85}
              roughness={0.18}
              metalness={0.65}
            />
          </Text>

          <Text
            fontSize={0.22}
            letterSpacing={0.16}
            color="#cbd5e1"
            anchorX="center"
            anchorY="middle"
            position={[0, -1.02, 0]}
          >
            3D CAMPUS MEMORY ARCHIVE · PHOTOS & VIDEOS
          </Text>
        </group>
      </Float>

      {/* Luminous Campus Archway / Portal Rings */}
      <group position={[0, 2.4, -2.5]}>
        <mesh ref={ring1Ref}>
          <torusGeometry args={[4.4, 0.08, 24, 96]} />
          <meshStandardMaterial
            color="#f6b756"
            emissive="#f59e0b"
            emissiveIntensity={1.6}
            roughness={0.2}
            metalness={0.8}
          />
        </mesh>

        <mesh ref={ring2Ref} position={[0, 0, -1.6]}>
          <torusGeometry args={[3.9, 0.05, 20, 96]} />
          <meshStandardMaterial
            color="#f472b6"
            emissive="#ec4899"
            emissiveIntensity={1.4}
            roughness={0.25}
            metalness={0.7}
          />
        </mesh>

        <mesh ref={ring3Ref} position={[0, 0, -3.2]}>
          <torusGeometry args={[3.5, 0.05, 20, 96]} />
          <meshStandardMaterial
            color="#93c5fd"
            emissive="#3b82f6"
            emissiveIntensity={1.2}
            roughness={0.25}
            metalness={0.7}
          />
        </mesh>

        {/* Classical Campus Gateway Pillars flanking the Arch */}
        {[-4.9, 4.9].map((xPos, i) => (
          <group key={i} position={[xPos, -0.6, 0.2]}>
            <mesh position={[0, 0, 0]}>
              <boxGeometry args={[0.75, 5.2, 0.75]} />
              <meshStandardMaterial color="#1e243d" roughness={0.5} metalness={0.35} />
            </mesh>
            {/* Glowing Lantern Cap on Pillar */}
            <mesh position={[0, 2.9, 0]}>
              <sphereGeometry args={[0.32, 20, 20]} />
              <meshStandardMaterial color="#fde68a" emissive="#f59e0b" emissiveIntensity={2.0} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Floating Ambient Memory Silhouettes around the Portal */}
      {floatingFrames.map((f, idx) => (
        <Float key={f.id} speed={1.2 + (idx % 3) * 0.35} rotationIntensity={0.22} floatIntensity={0.45}>
          <group position={f.position} rotation={f.rotation}>
            <mesh>
              <boxGeometry args={[1.45, 1.75, 0.06]} />
              <meshStandardMaterial color="#f8f2e4" roughness={0.4} metalness={0.1} />
            </mesh>
            <mesh position={[0, 0.14, 0.036]}>
              <planeGeometry args={[1.24, 1.24]} />
              <meshStandardMaterial
                color={f.color}
                emissive={f.color}
                emissiveIntensity={0.45}
                roughness={0.3}
              />
            </mesh>
          </group>
        </Float>
      ))}

      {/* Golden Nostalgic Fireflies inside the Entry Scene */}
      <Sparkles count={90} scale={[16, 10, 18]} size={2.6} speed={0.45} color="#ffd98e" opacity={0.85} />
    </group>
  );
}
