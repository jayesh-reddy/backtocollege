import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { CameraMode, SceneStage, UploaderChapter } from '../../types/memory';
import { computeSceneLayout } from '../../utils/sceneLayout';

interface CameraRigProps {
  stage: SceneStage;
  cameraMode: CameraMode;
  uploaders: UploaderChapter[];
  activeMemoryIndex: number;
  isAutoPlaying: boolean;
  isModalOpen: boolean;
  onReachGallery: () => void;
  onAdvanceMemory: () => void;
}

/**
 * Orchestrates smooth cinematic camera flight from the Entry Portal through the
 * Campus Archway into the Memory Avenue, plus Auto-Scroll, Free Orbit, and Grid modes.
 */
export function CameraRig({
  stage,
  cameraMode,
  uploaders,
  activeMemoryIndex,
  isAutoPlaying,
  isModalOpen,
  onReachGallery,
  onAdvanceMemory,
}: CameraRigProps) {
  const { camera } = useThree();
  const orbitRef = useRef<OrbitControlsImpl>(null);
  const lookTargetRef = useRef(new THREE.Vector3(0, 4.2, 4));
  const flightProgressRef = useRef(0);
  const autoScrollTimerRef = useRef(0);
  const keysPressed = useRef<Set<string>>(new Set());

  const layout = useMemo(() => computeSceneLayout(uploaders, cameraMode), [uploaders, cameraMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => keysPressed.current.add(e.key.toLowerCase());
    const onKeyUp = (e: KeyboardEvent) => keysPressed.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Reset flight progress when entering flying state
  useEffect(() => {
    if (stage === 'flying') {
      flightProgressRef.current = 0;
    }
  }, [stage]);

  // Reset auto-scroll timer when user manually changes index
  useEffect(() => {
    autoScrollTimerRef.current = 0;
  }, [activeMemoryIndex]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);

    // 1. Pre-Opening Hero Entry Scene: gentle cinematic drift around "Back to COLLEGE"
    if (stage === 'entry') {
      const t = state.clock.elapsedTime;
      const targetCam = new THREE.Vector3(Math.sin(t * 0.25) * 1.1, 4.2 + Math.cos(t * 0.35) * 0.25, 16.2);
      const targetLook = new THREE.Vector3(0, 4.3, 2.0);
      camera.position.lerp(targetCam, dt * 2.5);
      lookTargetRef.current.lerp(targetLook, dt * 3.0);
      camera.lookAt(lookTargetRef.current);
      return;
    }

    // 2. Smooth 3D Portal Flight transition through the glowing archway
    if (stage === 'flying') {
      flightProgressRef.current = Math.min(1, flightProgressRef.current + dt * 0.62);
      const p = flightProgressRef.current;
      const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;

      const firstMem = layout.placedMemories[activeMemoryIndex] || layout.placedMemories[0];
      const destPos = firstMem ? new THREE.Vector3(...firstMem.cameraPos) : new THREE.Vector3(0, 2.8, -14);
      const destLook = firstMem ? new THREE.Vector3(...firstMem.cameraTarget) : new THREE.Vector3(0, 2.5, -24);

      const startPos = new THREE.Vector3(0, 3.6, 15.5);
      const midPos = new THREE.Vector3(0, 2.5, -2.5);

      const pos = new THREE.Vector3();
      if (eased < 0.45) {
        pos.lerpVectors(startPos, midPos, eased / 0.45);
      } else {
        pos.lerpVectors(midPos, destPos, (eased - 0.45) / 0.55);
      }

      camera.position.copy(pos);
      lookTargetRef.current.lerp(destLook, dt * 5);
      camera.lookAt(lookTargetRef.current);

      if (p >= 1) {
        onReachGallery();
      }
      return;
    }

    // 3. Gallery Mode
    if (cameraMode === 'auto-scroll') {
      const active = layout.placedMemories[activeMemoryIndex];
      if (active) {
        const targetPos = new THREE.Vector3(...active.cameraPos);
        const targetLook = new THREE.Vector3(...active.cameraTarget);
        camera.position.lerp(targetPos, dt * 2.6);
        lookTargetRef.current.lerp(targetLook, dt * 3.4);
        camera.lookAt(lookTargetRef.current);
      }

      if (isAutoPlaying && !isModalOpen && layout.placedMemories.length > 1) {
        autoScrollTimerRef.current += dt;
        if (autoScrollTimerRef.current >= 4.4) {
          autoScrollTimerRef.current = 0;
          onAdvanceMemory();
        }
      }
      return;
    }

    // 4. Orbit / Walkthrough keyboard WASD movement assist
    if (cameraMode === 'orbit' && orbitRef.current) {
      const moveSpeed = 10 * dt;
      const forward = new THREE.Vector3();
      camera.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();
      const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();

      const move = new THREE.Vector3();
      if (keysPressed.current.has('w') || keysPressed.current.has('arrowup')) move.add(forward);
      if (keysPressed.current.has('s') || keysPressed.current.has('arrowdown')) move.sub(forward);
      if (keysPressed.current.has('d') || keysPressed.current.has('arrowright')) move.add(right);
      if (keysPressed.current.has('a') || keysPressed.current.has('arrowleft')) move.sub(right);

      if (move.lengthSq() > 0) {
        move.normalize().multiplyScalar(moveSpeed);
        camera.position.add(move);
        orbitRef.current.target.add(move);
      }
    }
  });

  if (stage === 'gallery' && (cameraMode === 'orbit' || cameraMode === 'grid')) {
    const active = layout.placedMemories[activeMemoryIndex];
    const defaultTarget: [number, number, number] =
      cameraMode === 'grid' ? [0, 3.5, -14] : active ? active.cameraTarget : [0, 2.5, -24];

    return (
      <OrbitControls
        ref={orbitRef}
        makeDefault
        target={defaultTarget}
        enableDamping
        dampingFactor={0.07}
        maxDistance={42}
        minDistance={3}
        maxPolarAngle={Math.PI * 0.54}
        minPolarAngle={Math.PI * 0.22}
      />
    );
  }

  return null;
}
