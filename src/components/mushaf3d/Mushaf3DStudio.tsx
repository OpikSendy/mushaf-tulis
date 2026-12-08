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
import {
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCcw,
  VolumeX,
  Waves,
} from "lucide-react";
import {
  setSanctuaryAmbientDucked,
  startSanctuaryAmbient,
  stopSanctuaryAmbient,
} from "@/lib/sanctuaryAmbientAudio";
import {
  MUSHAF_3D_DIMENSIONS,
  type Mushaf3DStudioProps,
  type SelectedAyatDetail,
} from "@/types/mushaf3d";
import { RekalStand3D } from "./RekalStand3D";
import { NatureSanctuaryEnv3D } from "./NatureSanctuaryEnv3D";
import { MushafBook3D } from "./MushafBook3D";
import { AyatTafsirOverlay } from "./AyatTafsirOverlay";

export interface Mushaf3DStudioExtendedProps extends Mushaf3DStudioProps {
  flipDirection?: "next" | "prev" | null;
  flipVersion?: number;
  onFlipComplete?: () => void;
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

function Sanctuary3DFallbackNotice({
  title,
  description,
  onRetry,
  onSwitchTo2D,
}: {
  title: string;
  description: string;
  onRetry?: () => void;
  onSwitchTo2D: () => void;
}) {
  return (
    <div className="flex h-full min-h-[420px] w-full flex-col items-center justify-center rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-paper)] p-6 text-center shadow-sm">
      <div className="mb-2 inline-flex items-center rounded-full border border-[var(--border-ornament)] bg-[var(--bg-accent-soft)] px-3 py-1 text-xs font-medium text-[var(--accent-emerald)]">
        Mushaf 2D Standar Madinah Tetap Siap Digunakan
      </div>
      <h3 className="text-base font-semibold text-[var(--text-primary)]">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-sm text-[var(--text-secondary)]">
        {description}
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-ornament)] bg-[var(--bg-card)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-muted)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Muat Ulang Tampilan 3D</span>
          </button>
        )}
        <button
          type="button"
          onClick={onSwitchTo2D}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-emerald)] px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90"
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span>Kembali ke Mode 2D</span>
        </button>
      </div>
    </div>
  );
}

interface CameraRigControllerProps {
  resetSignal: number;
}

function CameraRigController({ resetSignal }: CameraRigControllerProps) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const desiredPosRef = useRef<THREE.Vector3>(
    new THREE.Vector3(...MUSHAF_3D_DIMENSIONS.cameraPos),
  );
  const desiredTargetRef = useRef<THREE.Vector3>(
    new THREE.Vector3(...MUSHAF_3D_DIMENSIONS.cameraTarget),
  );
  const transitionActiveRef = useRef<boolean>(false);
  const hasMountedRef = useRef<boolean>(false);

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    desiredPosRef.current.set(
      MUSHAF_3D_DIMENSIONS.cameraPos[0],
      MUSHAF_3D_DIMENSIONS.cameraPos[1],
      MUSHAF_3D_DIMENSIONS.cameraPos[2],
    );
    desiredTargetRef.current.set(
      MUSHAF_3D_DIMENSIONS.cameraTarget[0],
      MUSHAF_3D_DIMENSIONS.cameraTarget[1],
      MUSHAF_3D_DIMENSIONS.cameraTarget[2],
    );
    transitionActiveRef.current = true;
  }, [resetSignal]);

  const handleControlsStart = useCallback(() => {
    transitionActiveRef.current = false;
  }, []);

  useFrame((state, rawDelta) => {
    if (!transitionActiveRef.current) return;
    const controls = controlsRef.current;
    if (!controls) return;

    const delta = Math.min(rawDelta, 0.05);
    const lambda = 7.0;
    const cam = state.camera;

    const nx = THREE.MathUtils.damp(
      cam.position.x,
      desiredPosRef.current.x,
      lambda,
      delta,
    );
    const ny = THREE.MathUtils.damp(
      cam.position.y,
      desiredPosRef.current.y,
      lambda,
      delta,
    );
    const nz = THREE.MathUtils.damp(
      cam.position.z,
      desiredPosRef.current.z,
      lambda,
      delta,
    );
    cam.position.set(nx, ny, nz);

    const tx = THREE.MathUtils.damp(
      controls.target.x,
      desiredTargetRef.current.x,
      lambda,
      delta,
    );
    const ty = THREE.MathUtils.damp(
      controls.target.y,
      desiredTargetRef.current.y,
      lambda,
      delta,
    );
    const tz = THREE.MathUtils.damp(
      controls.target.z,
      desiredTargetRef.current.z,
      lambda,
      delta,
    );
    controls.target.set(tx, ty, tz);

    controls.update();

    const posDistSq = cam.position.distanceToSquared(desiredPosRef.current);
    const targetDistSq = controls.target.distanceToSquared(
      desiredTargetRef.current,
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
      minDistance={0.48}
      maxDistance={2.1}
      maxPolarAngle={Math.PI * 0.47}
      target={[
        MUSHAF_3D_DIMENSIONS.cameraTarget[0],
        MUSHAF_3D_DIMENSIONS.cameraTarget[1],
        MUSHAF_3D_DIMENSIONS.cameraTarget[2],
      ]}
      onStart={handleControlsStart}
    />
  );
}

interface AssemblyRigProps {
  dimmed: boolean;
  children: ReactNode;
}

function AssemblyRig({ dimmed, children }: AssemblyRigProps) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((_, rawDelta) => {
    const group = groupRef.current;
    if (!group) return;
    const delta = Math.min(rawDelta, 0.05);
    const targetY = dimmed ? MUSHAF_3D_DIMENSIONS.dimDropY : 0;
    group.position.y = THREE.MathUtils.damp(
      group.position.y,
      targetY,
      8.5,
      delta,
    );
  });

  return <group ref={groupRef}>{children}</group>;
}

export function Mushaf3DStudio({
  rightPageNo,
  leftPageNo,
  rightData,
  leftData,
  chapters,
  loading,
  error,
  ribbonPage,
  atmosphere,
  selectedQariId,
  activeAudioKey,
  zenMode = false,
  onNextSpread,
  onPrevSpread,
  onToggleRibbon,
  onSwitchTo2D,
  onToggleAudio,
  onSendToWriting,
  flipDirection: propFlipDirection,
  flipVersion: propFlipVersion,
  onFlipComplete: propOnFlipComplete,
}: Mushaf3DStudioExtendedProps) {
  const [selectedAyat, setSelectedAyat] = useState<SelectedAyatDetail | null>(
    null,
  );
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [canvasKey, setCanvasKey] = useState<number>(0);
  const [resetCameraSignal, setResetCameraSignal] = useState<number>(0);

  // Local flip tracking when caller does not drive flipDirection/flipVersion externally
  const [prevRightPage, setPrevRightPage] = useState<number>(rightPageNo);
  const [localFlip, setLocalFlip] = useState<{
    direction: "next" | "prev" | null;
    version: number;
  }>({ direction: null, version: 0 });

  if (propFlipVersion === undefined && prevRightPage !== rightPageNo) {
    const inferredDir: "next" | "prev" =
      rightPageNo > prevRightPage ? "next" : "prev";
    setPrevRightPage(rightPageNo);
    setLocalFlip((prev) => ({
      direction: inferredDir,
      version: prev.version + 1,
    }));
  }

  const effectiveFlipDirection =
    propFlipVersion !== undefined
      ? (propFlipDirection ?? null)
      : localFlip.direction;
  const effectiveFlipVersion =
    propFlipVersion !== undefined ? propFlipVersion : localFlip.version;

  const handleFlipComplete = useCallback(() => {
    if (propFlipVersion !== undefined) {
      propOnFlipComplete?.();
    } else {
      setLocalFlip((prev) => ({ ...prev, direction: null }));
    }
  }, [propFlipVersion, propOnFlipComplete]);

  // Derive active overlay validity so external page turns dismiss stale overlays cleanly
  const activeSelectedAyat =
    selectedAyat &&
    (selectedAyat.verse.pageNumber === rightPageNo ||
      selectedAyat.verse.pageNumber === leftPageNo)
      ? selectedAyat
      : null;

  const isDimmed = Boolean(activeSelectedAyat);
  const hasRibbonOnSpread =
    ribbonPage === rightPageNo || ribbonPage === leftPageNo;

  const cleanupRef = useRef<(() => void) | null>(null);
  const [ambientEnabled, setAmbientEnabled] = useState<boolean>(true);

  // Auto-activate nature ambient audio (gentle breeze + calm lake trickle) after browser unlock
  useEffect(() => {
    if (!ambientEnabled) {
      stopSanctuaryAmbient();
      return;
    }

    let cancelled = false;
    const tryStart = async () => {
      if (cancelled) return;
      await startSanctuaryAmbient();
    };

    void tryStart();

    const onUnlock = () => {
      void tryStart();
    };

    window.addEventListener("pointerdown", onUnlock, { once: true });
    window.addEventListener("keydown", onUnlock, { once: true });

    return () => {
      cancelled = true;
      window.removeEventListener("pointerdown", onUnlock);
      window.removeEventListener("keydown", onUnlock);
    };
  }, [ambientEnabled]);

  // Duck nature sound gently while Murottal ayah audio is playing
  useEffect(() => {
    setSanctuaryAmbientDucked(Boolean(activeAudioKey));
  }, [activeAudioKey]);

  // Stop ambient sound cleanly when leaving Mushaf 3D mode
  useEffect(() => {
    return () => {
      stopSanctuaryAmbient();
    };
  }, []);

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
          false,
        );
      };
    },
    [],
  );

  const handleRetryWebGL = useCallback(() => {
    setContextLost(false);
    setCanvasKey((prev) => prev + 1);
  }, []);

  const handleCloseOverlay = useCallback(() => {
    setSelectedAyat(null);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        return;
      }
      if (e.key === "ArrowLeft") {
        onNextSpread();
      } else if (e.key === "ArrowRight") {
        onPrevSpread();
      } else if (e.key === "Escape" && activeSelectedAyat) {
        setSelectedAyat(null);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onNextSpread, onPrevSpread, activeSelectedAyat]);

  const fallbackUI = (
    <Sanctuary3DFallbackNotice
      title="Pratinjau Mushaf 3D Memerlukan Dukungan WebGL"
      description="Perangkat atau peramban Anda belum mengaktifkan akselerasi WebGL secara penuh. Anda tetap dapat membaca Mushaf 15 baris melalui Mode 2D."
      onRetry={handleRetryWebGL}
      onSwitchTo2D={onSwitchTo2D}
    />
  );

  if (contextLost) {
    return (
      <Sanctuary3DFallbackNotice
        title="Konteks Grafis 3D Terjeda"
        description="Memori grafis peramban sempat direset. Klik muat ulang untuk melanjutkan tampilan Mushaf 3D di atas rekal kayu."
        onRetry={handleRetryWebGL}
        onSwitchTo2D={onSwitchTo2D}
      />
    );
  }

  return (
    <WebGLErrorBoundary fallback={fallbackUI}>
      <div className="relative flex flex-1 min-h-[460px] w-full overflow-hidden rounded-[22px] border border-[var(--book-cover-border)] bg-[var(--bg-canvas)] shadow-[0_14px_40px_-14px_rgba(28,25,23,0.22)]">
        {/* Full-bleed R3F 3D Canvas */}
        <Canvas
          key={canvasKey}
          shadows
          dpr={[1, 2]}
          camera={{
            position: [...MUSHAF_3D_DIMENSIONS.cameraPos],
            fov: MUSHAF_3D_DIMENSIONS.cameraFov,
            near: 0.05,
            far: 40,
          }}
          gl={{
            antialias: true,
            powerPreference: "high-performance",
          }}
          onCreated={handleCanvasCreated}
          onPointerMissed={() => {
            if (activeSelectedAyat) {
              setSelectedAyat(null);
            }
          }}
        >
          <NatureSanctuaryEnv3D atmosphere={atmosphere} dimmed={isDimmed} />

          <AssemblyRig dimmed={isDimmed}>
            <RekalStand3D atmosphere={atmosphere} dimmed={isDimmed} />
            <MushafBook3D
              rightPageNo={rightPageNo}
              leftPageNo={leftPageNo}
              rightData={rightData}
              leftData={leftData}
              chapters={chapters}
              atmosphere={atmosphere}
              ribbonPage={ribbonPage}
              selectedVerseKey={activeSelectedAyat?.verse.verseKey ?? null}
              flipDirection={effectiveFlipDirection}
              flipVersion={effectiveFlipVersion}
              dimmed={isDimmed}
              onSelectAyat={setSelectedAyat}
              onFlipComplete={handleFlipComplete}
            />
          </AssemblyRig>

          <CameraRigController resetSignal={resetCameraSignal} />
        </Canvas>

        {/* Subtle dim veil when Ayat overlay is lifted */}
        {activeSelectedAyat && (
          <div
            aria-hidden="true"
            onClick={handleCloseOverlay}
            className="absolute inset-0 z-20 bg-black/25 backdrop-blur-[1.5px] transition-opacity duration-300"
          />
        )}

        {/* Top-Left Floating HUD (Explicitly keeps top-right clear for Zen Mode Exit pill) */}
        <div
          className={`pointer-events-none absolute top-3 left-3 z-20 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-1.5 ${
            zenMode ? "pr-44 sm:pr-56" : ""
          }`}
        >
          <button
            type="button"
            data-testid="studio-switch-2d"
            onClick={onSwitchTo2D}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-ornament)]/80 bg-[var(--bg-paper)]/90 px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] shadow-sm backdrop-blur-md transition hover:bg-[var(--bg-card)]"
          >
            <BookOpen className="h-3.5 w-3.5 text-[var(--accent-emerald)]" />
            <span>Mode 2D</span>
          </button>

          <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-paper)]/88 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)] shadow-sm backdrop-blur-md">
            {loading && (
              <Loader2 className="h-3 w-3 animate-spin text-[var(--accent-emerald)]" />
            )}
            <span>
              Hal {rightPageNo}–{leftPageNo}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onToggleRibbon(rightPageNo)}
            title={
              hasRibbonOnSpread
                ? `Pita Ngaji aktif di Hal ${ribbonPage}`
                : `Tandai Hal ${rightPageNo} dengan Pita Ngaji`
            }
            className={`pointer-events-auto inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold shadow-sm backdrop-blur-md transition ${
              hasRibbonOnSpread
                ? "border-[var(--accent-emerald)] bg-[var(--accent-emerald)] text-white"
                : "border-[var(--border-soft)] bg-[var(--bg-paper)]/88 text-[var(--text-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>{hasRibbonOnSpread ? "Pita" : "Tandai"}</span>
          </button>
        </div>

        {/* Non-blocking fetch error banner */}
        {error && (
          <div className="pointer-events-auto absolute top-14 left-3 z-20 max-w-sm rounded-xl border border-red-400/40 bg-[var(--bg-paper)]/95 px-3 py-1.5 text-xs text-red-600 shadow-sm backdrop-blur-md">
            {error}
          </div>
        )}

        {/* Bottom-Center Floating Navigation & Camera Reset */}
        <div
          className={`pointer-events-auto absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-2xl border border-[var(--border-ornament)]/75 bg-[var(--bg-paper)]/90 px-2 py-1.5 shadow-lg backdrop-blur-md transition-all duration-300 ${
            activeSelectedAyat
              ? "pointer-events-none translate-y-2 opacity-0"
              : "translate-y-0 opacity-100"
          }`}
        >
          <button
            type="button"
            data-testid="studio-next-spread"
            onClick={onNextSpread}
            disabled={rightPageNo >= 603}
            title="Halaman Berikutnya (←)"
            className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent-emerald)] px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-35"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Lanjut</span>
          </button>

          <button
            type="button"
            data-testid="studio-reset-camera"
            onClick={() => setResetCameraSignal((prev) => prev + 1)}
            title="Kembalikan posisi kamera ke tengah"
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Reset Kamera</span>
          </button>

          <button
            type="button"
            data-testid="studio-toggle-ambient"
            onClick={() => setAmbientEnabled((prev) => !prev)}
            title={
              ambientEnabled
                ? "Matikan suara gemericik air & angin sepoi-sepoi"
                : "Nyalakan suara gemericik air & angin sepoi-sepoi"
            }
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
              ambientEnabled
                ? "border-[var(--accent-emerald)]/45 bg-[var(--accent-emerald)]/12 text-[var(--accent-emerald)] hover:bg-[var(--accent-emerald)]/20"
                : "border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            {ambientEnabled ? (
              <Waves className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
            <span className="hidden md:inline">
              {ambientEnabled ? "Suara Alam" : "Senyap"}
            </span>
          </button>

          <button
            type="button"
            data-testid="studio-prev-spread"
            onClick={onPrevSpread}
            disabled={rightPageNo <= 1}
            title="Halaman Sebelumnya (→)"
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-muted)] disabled:opacity-35"
          >
            <span>Kembali</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Ayat-Lift Focus & Tafsir Overlay */}
        <AyatTafsirOverlay
          selectedAyat={activeSelectedAyat}
          selectedQariId={selectedQariId}
          activeAudioKey={activeAudioKey}
          onToggleAudio={onToggleAudio}
          onSendToWriting={onSendToWriting}
          onClose={handleCloseOverlay}
        />
      </div>
    </WebGLErrorBoundary>
  );
}

export default Mushaf3DStudio;
