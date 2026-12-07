"use client";

import React, {
  Component,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type {
  CameraViewPreset,
  PrayerGender,
  PrayerStage,
} from "@/types/prayer";
import type { PrayerAtmosphere } from "@/lib/prayerGeometryCache";
import { SajadahEnvironment3D } from "./SajadahEnvironment3D";
import { PrayerHumanoidRig3D } from "./PrayerHumanoidRig3D";

export interface PrayerSceneCanvasProps {
  stage: PrayerStage;
  gender: PrayerGender;
  atmosphere: PrayerAtmosphere;
  cameraPreset: CameraViewPreset;
  resetSignal: number;
}

const CAMERA_PRESETS: Record<
  CameraViewPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  "three-quarter": {
    pos: [2.05, 1.52, 2.65],
    target: [0, 0.78, 0.04],
  },
  side: {
    pos: [2.75, 1.15, 0.04],
    target: [0, 0.78, 0.04],
  },
  front: {
    pos: [0.0, 1.25, 2.85],
    target: [0, 0.78, 0.04],
  },
  top: {
    pos: [0.0, 3.1, 0.62],
    target: [0, 0.2, 0.02],
  },
};

interface CameraRigProps {
  cameraPreset: CameraViewPreset;
  resetSignal: number;
}

function CameraRigController({ cameraPreset, resetSignal }: CameraRigProps) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);

  const desiredPosRef = useRef<THREE.Vector3>(
    new THREE.Vector3(...CAMERA_PRESETS["three-quarter"].pos)
  );
  const desiredTargetRef = useRef<THREE.Vector3>(
    new THREE.Vector3(...CAMERA_PRESETS["three-quarter"].target)
  );
  const transitionActiveRef = useRef<boolean>(false);
  const hasMountedRef = useRef<boolean>(false);

  useEffect(() => {
    const preset = CAMERA_PRESETS[cameraPreset];
    desiredPosRef.current.set(preset.pos[0], preset.pos[1], preset.pos[2]);
    desiredTargetRef.current.set(
      preset.target[0],
      preset.target[1],
      preset.target[2]
    );

    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }

    transitionActiveRef.current = true;
  }, [cameraPreset, resetSignal]);

  const handleControlsStart = useCallback(() => {
    transitionActiveRef.current = false;
  }, []);

  useFrame((state, rawDelta) => {
    if (!transitionActiveRef.current) return;
    const controls = controlsRef.current;
    if (!controls) return;

    const delta = Math.min(rawDelta, 0.05);
    const lambda = 6.5;
    const cam = state.camera;

    const nx = THREE.MathUtils.damp(
      cam.position.x,
      desiredPosRef.current.x,
      lambda,
      delta
    );
    const ny = THREE.MathUtils.damp(
      cam.position.y,
      desiredPosRef.current.y,
      lambda,
      delta
    );
    const nz = THREE.MathUtils.damp(
      cam.position.z,
      desiredPosRef.current.z,
      lambda,
      delta
    );
    cam.position.set(nx, ny, nz);

    const tx = THREE.MathUtils.damp(
      controls.target.x,
      desiredTargetRef.current.x,
      lambda,
      delta
    );
    const ty = THREE.MathUtils.damp(
      controls.target.y,
      desiredTargetRef.current.y,
      lambda,
      delta
    );
    const tz = THREE.MathUtils.damp(
      controls.target.z,
      desiredTargetRef.current.z,
      lambda,
      delta
    );
    controls.target.set(tx, ty, tz);

    controls.update();

    const posDistSq = cam.position.distanceToSquared(desiredPosRef.current);
    const targetDistSq = controls.target.distanceToSquared(
      desiredTargetRef.current
    );
    if (posDistSq < 0.00004 && targetDistSq < 0.00004) {
      transitionActiveRef.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      enablePan={false}
      minDistance={1.15}
      maxDistance={4.8}
      maxPolarAngle={Math.PI * 0.485}
      target={[0, 0.78, 0.04]}
      onStart={handleControlsStart}
    />
  );
}

interface WebGLErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface WebGLErrorBoundaryState {
  hasError: boolean;
}

class WebGLErrorBoundary extends Component<
  WebGLErrorBoundaryProps,
  WebGLErrorBoundaryState
> {
  constructor(props: WebGLErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): WebGLErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    // Handled via Sanctuary fallback UI
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function SanctuaryFallbackNotice({
  title,
  description,
  onRetry,
}: {
  title: string;
  description: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-paper)] p-6 text-center">
      <div className="mb-2 inline-flex items-center rounded-full border border-[var(--border-ornament)] bg-[var(--bg-accent-soft)] px-3 py-1 text-xs font-medium text-[var(--accent-emerald)]">
        Mode Panduan Teks & Fiqih Tetap Aktif
      </div>
      <h3 className="text-base font-semibold text-[var(--text-primary)]">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-sm text-[var(--text-secondary)]">
        {description}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-xl border border-[var(--border-ornament)] bg-[var(--bg-card)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-muted)]"
        >
          Muat Ulang Tampilan 3D
        </button>
      )}
    </div>
  );
}

export function PrayerSceneCanvas({
  stage,
  gender,
  atmosphere,
  cameraPreset,
  resetSignal,
}: PrayerSceneCanvasProps) {
  const [contextLost, setContextLost] = useState(false);
  const [canvasKey, setCanvasKey] = useState(0);
  const domElementRef = useRef<HTMLCanvasElement | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      if (cleanupRef.current) {
        cleanupRef.current();
        cleanupRef.current = null;
      }
    };
  }, []);

  const handleCanvasCreated = useCallback(
    ({ gl }: { gl: THREE.WebGLRenderer }) => {
      if (cleanupRef.current) {
        cleanupRef.current();
        cleanupRef.current = null;
      }

      const canvas = gl.domElement;
      domElementRef.current = canvas;

      const onContextLost = (event: Event) => {
        event.preventDefault();
        setContextLost(true);
      };

      const onContextRestored = () => {
        setContextLost(false);
      };

      canvas.addEventListener("webglcontextlost", onContextLost, false);
      canvas.addEventListener("webglcontextrestored", onContextRestored, false);

      cleanupRef.current = () => {
        canvas.removeEventListener("webglcontextlost", onContextLost, false);
        canvas.removeEventListener(
          "webglcontextrestored",
          onContextRestored,
          false
        );
      };
    },
    []
  );

  const handleRetry = useCallback(() => {
    setContextLost(false);
    setCanvasKey((k) => k + 1);
  }, []);

  const fallbackUI = (
    <SanctuaryFallbackNotice
      title="Pratinjau 3D Memerlukan Dukungan WebGL"
      description="Perangkat atau peramban Anda belum mengaktifkan konteks WebGL secara penuh. Anda tetap dapat mempelajari bacaan Arab, transliterasi, dan catatan fiqih di panel sebelah."
      onRetry={handleRetry}
    />
  );

  if (contextLost) {
    return (
      <SanctuaryFallbackNotice
        title="Konteks Grafis 3D Terjeda"
        description="Memori grafis peramban sempat direset. Klik tombol di bawah untuk mengaktifkan kembali simulasi gerakan sholat 3D."
        onRetry={handleRetry}
      />
    );
  }

  return (
    <WebGLErrorBoundary fallback={fallbackUI}>
      <div className="relative h-full w-full overflow-hidden rounded-2xl">
        <Canvas
          key={canvasKey}
          shadows
          dpr={[1, 2]}
          camera={{
            position: [2.05, 1.52, 2.65],
            fov: 42,
            near: 0.1,
            far: 30,
          }}
          gl={{
            antialias: true,
            powerPreference: "high-performance",
          }}
          onCreated={handleCanvasCreated}
        >
          <SajadahEnvironment3D atmosphere={atmosphere} />
          <PrayerHumanoidRig3D stage={stage} gender={gender} />
          <CameraRigController
            cameraPreset={cameraPreset}
            resetSignal={resetSignal}
          />
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
}

export default PrayerSceneCanvas;
