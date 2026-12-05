import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import {
  useGLTF,
  useAnimations,
  Environment,
  ContactShadows,
  OrbitControls,
} from '@react-three/drei';
import * as THREE from 'three';
import { AppState } from '../types';

interface AvatarProps {
  state: AppState;
  speechPulse?: number;
  compact?: boolean;
  onAvatarClick?: () => void;
}

interface ModelProps {
  state: AppState;
  speechPulse: number;
}

class CanvasErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode; fallback: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

const Model: React.FC<ModelProps> = ({ state, speechPulse }) => {
  const group = useRef<THREE.Group>(null);
  const { scene, animations } = useGLTF('/avatar.glb');
  const { actions } = useAnimations(animations, group);

  // Cache key skeleton bones for subtle procedural expressions
  const bones = useMemo(() => {
    const head = scene.getObjectByName('mixamorig_Head') as THREE.Object3D | undefined;
    const neck = scene.getObjectByName('mixamorig_Neck') as THREE.Object3D | undefined;
    const spine = scene.getObjectByName('mixamorig_Spine1') as THREE.Object3D | undefined;
    return { head, neck, spine };
  }, [scene]);

  const pulseBoostRef = useRef(0);
  useEffect(() => {
    if (speechPulse > 0) {
      pulseBoostRef.current = 1;
    }
  }, [speechPulse]);

  useEffect(() => {
    Object.values(actions).forEach((action) => action?.stop());
    const currentAction = actions['mixamo.com'] || Object.values(actions)[0];
    if (currentAction) {
      currentAction.reset().fadeIn(0.4).play();
    }
    return () => {
      if (currentAction) currentAction.fadeOut(0.4);
    };
  }, [actions]);

  useFrame((frameState, delta) => {
    const t = frameState.clock.getElapsedTime();
    const currentAction = actions['mixamo.com'] || Object.values(actions)[0];

    // Adjust animation playback speed subtly by state
    if (currentAction) {
      const targetSpeed =
        state === AppState.TALKING
          ? 1.12
          : state === AppState.THINKING
          ? 0.72
          : state === AppState.LISTENING
          ? 0.9
          : 0.95;
      currentAction.timeScale = THREE.MathUtils.lerp(
        currentAction.timeScale,
        targetSpeed,
        delta * 4
      );
    }

    // Decay speech pulse boost smoothly
    pulseBoostRef.current = Math.max(0, pulseBoostRef.current - delta * 3.2);

    // Subtle procedural head/neck/spine offsets layered over Mixamo animation
    const pointerX = frameState.pointer.x;
    const pointerY = frameState.pointer.y;

    let targetHeadYaw = pointerX * 0.18;
    let targetHeadPitch = -pointerY * 0.1;
    let targetHeadRoll = 0;

    if (state === AppState.LISTENING) {
      targetHeadPitch = 0.08;
      targetHeadRoll = 0.08;
      targetHeadYaw = pointerX * 0.08;
    } else if (state === AppState.THINKING) {
      targetHeadYaw = Math.sin(t * 1.4) * 0.14;
      targetHeadPitch = -0.1 + Math.cos(t * 2) * 0.04;
      targetHeadRoll = -0.06;
    } else if (state === AppState.TALKING) {
      const cadence =
        Math.sin(t * 7.5) * 0.06 +
        Math.sin(t * 13) * 0.03 +
        pulseBoostRef.current * 0.08;
      targetHeadPitch = cadence;
      targetHeadYaw = Math.sin(t * 2.2) * 0.1 + pointerX * 0.08;
      targetHeadRoll = Math.cos(t * 3.1) * 0.04;
    }

    if (bones.head) {
      bones.head.rotation.y = THREE.MathUtils.lerp(
        bones.head.rotation.y,
        targetHeadYaw,
        delta * 4
      );
      bones.head.rotation.x = THREE.MathUtils.lerp(
        bones.head.rotation.x,
        targetHeadPitch,
        delta * 5
      );
      bones.head.rotation.z = THREE.MathUtils.lerp(
        bones.head.rotation.z,
        targetHeadRoll,
        delta * 4
      );
    }

    if (bones.neck) {
      bones.neck.rotation.y = THREE.MathUtils.lerp(
        bones.neck.rotation.y,
        targetHeadYaw * 0.4,
        delta * 3
      );
    }

    if (group.current) {
      // Gentle levitation/breathing feel
      const targetY = -1.5 + Math.sin(t * 1.6) * 0.02;
      group.current.position.y = THREE.MathUtils.lerp(
        group.current.position.y,
        targetY,
        delta * 4
      );
    }
  });

  return (
    <group ref={group} dispose={null} position={[0, -1.5, 0]}>
      <primitive object={scene} />
    </group>
  );
};

const GeminiOrbParticles: React.FC<{ state: AppState }> = ({ state }) => {
  const ringRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!ringRef.current) return;
    const t = clock.getElapsedTime();
    const speed =
      state === AppState.THINKING
        ? 2.2
        : state === AppState.TALKING
        ? 1.2
        : state === AppState.LISTENING
        ? 0.9
        : 0.35;
    ringRef.current.rotation.y = t * speed;
    ringRef.current.rotation.z = Math.sin(t * 0.6) * 0.12;
  });

  const colors = ['#4285F4', '#9B72CB', '#D96570', '#34A853'];
  const radius = 1.15;

  return (
    <group ref={ringRef} position={[0, 0.15, 0]}>
      {colors.map((color, idx) => {
        const angle = (idx / colors.length) * Math.PI * 2;
        return (
          <mesh
            key={color}
            position={[Math.cos(angle) * radius, Math.sin(angle * 2) * 0.12, Math.sin(angle) * radius]}
          >
            <sphereGeometry args={[state === AppState.THINKING ? 0.045 : 0.028, 12, 12]} />
            <meshBasicMaterial color={color} transparent opacity={state === AppState.IDLE ? 0.45 : 0.9} />
          </mesh>
        );
      })}
    </group>
  );
};

const FallbackOrb: React.FC<{ state: AppState }> = ({ state }) => (
  <div className="w-40 h-40 rounded-full bg-gradient-to-tr from-blue-500 via-purple-500 to-pink-500 animate-pulse shadow-[0_0_50px_rgba(99,102,241,0.5)] flex items-center justify-center">
    <span className="text-xs font-mono tracking-widest uppercase text-white/90">{state}</span>
  </div>
);

const STATE_RING_CLASSES: Record<AppState, string> = {
  [AppState.IDLE]:
    'bg-indigo-500/5 border-indigo-400/20 shadow-[0_0_50px_rgba(99,102,241,0.2)]',
  [AppState.LISTENING]:
    'bg-rose-500/15 border-rose-400/50 shadow-[0_0_70px_rgba(244,63,94,0.45)] scale-[1.03]',
  [AppState.THINKING]:
    'bg-violet-500/15 border-violet-400/50 shadow-[0_0_75px_rgba(167,139,250,0.5)] animate-pulse',
  [AppState.TALKING]:
    'bg-cyan-400/15 border-cyan-400/50 shadow-[0_0_70px_rgba(34,211,238,0.45)]',
};

const STATE_BADGE_CLASSES: Record<AppState, string> = {
  [AppState.IDLE]: 'text-indigo-200/70 bg-white/5 border-white/10',
  [AppState.LISTENING]: 'text-rose-200 bg-rose-500/20 border-rose-400/30',
  [AppState.THINKING]: 'text-violet-200 bg-violet-500/20 border-violet-400/30',
  [AppState.TALKING]: 'text-cyan-200 bg-cyan-500/20 border-cyan-400/30',
};

const STATE_LABELS: Record<AppState, string> = {
  [AppState.IDLE]: 'Ready',
  [AppState.LISTENING]: 'Listening...',
  [AppState.THINKING]: 'Gemini Thinking...',
  [AppState.TALKING]: 'Speaking',
};

const Avatar: React.FC<AvatarProps> = ({
  state,
  speechPulse = 0,
  compact = false,
  onAvatarClick,
}) => {
  const sizeClass = compact
    ? 'w-56 h-56 sm:w-64 sm:h-64 lg:w-72 lg:h-72'
    : 'w-72 h-72 sm:w-80 sm:h-80 md:w-96 md:h-96';

  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      <div
        onClick={onAvatarClick}
        title={onAvatarClick ? 'Drag to rotate • Click to speak' : 'Drag to rotate avatar'}
        className={`relative flex items-center justify-center ${sizeClass} z-20 cursor-grab active:cursor-grabbing`}
      >
        {/* Gemini-inspired reactive aura ring */}
        <div
          className={`absolute inset-2 rounded-full border transition-all duration-500 pointer-events-none ${STATE_RING_CLASSES[state]}`}
        />

        {/* Rotating subtle outer dashed ring when active */}
        {state !== AppState.IDLE && (
          <div className="absolute inset-0 rounded-full border border-dashed border-white/20 animate-[spin_10s_linear_infinite] pointer-events-none" />
        )}

        <CanvasErrorBoundary fallback={<FallbackOrb state={state} />}>
          <Canvas camera={{ position: [0, 0.1, 3.8], fov: 42 }}>
            <ambientLight intensity={0.75} />
            <directionalLight position={[2, 3, 5]} intensity={1.15} />
            <pointLight
              position={[-2, 1, 2]}
              intensity={0.7}
              color={
                state === AppState.LISTENING
                  ? '#fb7185'
                  : state === AppState.TALKING
                  ? '#22d3ee'
                  : '#818cf8'
              }
            />
            <Environment preset="city" />

            <React.Suspense fallback={null}>
              <Model state={state} speechPulse={speechPulse} />
              <GeminiOrbParticles state={state} />
            </React.Suspense>

            <ContactShadows position={[0, -1.5, 0]} opacity={0.45} scale={5} blur={2.2} />
            <OrbitControls
              enablePan={false}
              enableZoom={true}
              minDistance={2.6}
              maxDistance={5.4}
              minPolarAngle={Math.PI / 3}
              maxPolarAngle={Math.PI / 1.75}
            />
          </Canvas>
        </CanvasErrorBoundary>
      </div>

      {/* State Pill & Speech Equalizer */}
      <div
        className={`mt-2 inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[11px] font-mono tracking-wider uppercase backdrop-blur-md transition-colors ${STATE_BADGE_CLASSES[state]}`}
      >
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            state === AppState.LISTENING
              ? 'bg-rose-400 animate-ping'
              : state === AppState.THINKING
              ? 'bg-violet-400 animate-pulse'
              : state === AppState.TALKING
              ? 'bg-cyan-400 animate-pulse'
              : 'bg-emerald-400'
          }`}
        />
        <span>{STATE_LABELS[state]}</span>
        {state === AppState.TALKING && (
          <span className="flex items-end gap-0.5 h-3 ml-1">
            <span className="w-0.5 h-2 bg-cyan-300 animate-[bounce_0.7s_infinite]" />
            <span className="w-0.5 h-3 bg-cyan-300 animate-[bounce_0.5s_infinite]" />
            <span className="w-0.5 h-1.5 bg-cyan-300 animate-[bounce_0.8s_infinite]" />
          </span>
        )}
      </div>
    </div>
  );
};

useGLTF.preload('/avatar.glb');

export default Avatar;
