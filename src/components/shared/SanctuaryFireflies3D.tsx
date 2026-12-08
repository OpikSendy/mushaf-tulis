"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { ReadingAtmosphere } from "@/app/page";

// Session-level shared geometry & scratch objects (zero per-frame allocation)
let sharedFireflyGeo: THREE.BufferGeometry | null = null;
function getFireflyGeometry(): THREE.BufferGeometry {
  if (!sharedFireflyGeo) {
    sharedFireflyGeo = new THREE.SphereGeometry(0.0115, 6, 6);
  }
  return sharedFireflyGeo;
}

const SCRATCH_DUMMY = new THREE.Object3D();
const SCRATCH_COLOR = new THREE.Color();

// Opsi 1: Sanctuary Emerald & Gold palette
const NIGHT_PALETTE = ["#FFD97D", "#FDBA74", "#6EE7B7", "#FDE68A", "#A7F3D0"] as const;
const SEPIA_PALETTE = ["#FFE6A8", "#FDE68A", "#FCD34D"] as const;

export interface SanctuaryFireflies3DProps {
  atmosphere: ReadingAtmosphere;
  count?: number;
  radiusMin?: number;
  radiusMax?: number;
  heightMin?: number;
  heightMax?: number;
  centerZ?: number;
  dimmed?: boolean;
}

export function SanctuaryFireflies3D({
  atmosphere,
  count = 46,
  radiusMin = 0.44,
  radiusMax = 1.85,
  heightMin = 0.16,
  heightMax = 1.05,
  centerZ = -0.18,
  dimmed = false,
}: SanctuaryFireflies3DProps) {
  const isActive = atmosphere === "sepia" || atmosphere === "night";
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dimMixRef = useRef<number>(dimmed ? 1 : 0);
  const geo = useMemo(() => getFireflyGeometry(), []);

  const seeds = useMemo(() => {
    const arr = new Float32Array(count * 4);
    const radiusSpan = Math.max(0.1, radiusMax - radiusMin);
    const heightSpan = Math.max(0.1, heightMax - heightMin);
    for (let i = 0; i < count; i++) {
      const angle = i * 2.3999632; // Golden-angle spiral distribution
      const radiusFrac = ((i * 37) % 100) / 100;
      const heightFrac = ((i * 53) % 100) / 100;
      const radius = radiusMin + radiusFrac * radiusSpan;
      arr[i * 4 + 0] = Math.cos(angle) * radius;
      arr[i * 4 + 1] = heightMin + heightFrac * heightSpan;
      arr[i * 4 + 2] = Math.sin(angle) * radius + centerZ;
      arr[i * 4 + 3] = (i * 0.71) % (Math.PI * 2);
    }
    return arr;
  }, [count, radiusMin, radiusMax, heightMin, heightMax, centerZ]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || !isActive) return;

    const palette = atmosphere === "night" ? NIGHT_PALETTE : SEPIA_PALETTE;
    for (let i = 0; i < count; i++) {
      SCRATCH_DUMMY.position.set(
        seeds[i * 4 + 0],
        seeds[i * 4 + 1],
        seeds[i * 4 + 2],
      );
      SCRATCH_DUMMY.scale.setScalar(1);
      SCRATCH_DUMMY.updateMatrix();
      mesh.setMatrixAt(i, SCRATCH_DUMMY.matrix);

      SCRATCH_COLOR.set(palette[i % palette.length]);
      mesh.setColorAt(i, SCRATCH_COLOR);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  }, [atmosphere, count, isActive, seeds]);

  useFrame((state, rawDelta) => {
    const mesh = meshRef.current;
    if (!mesh || !isActive) return;

    const delta = Math.min(rawDelta, 0.05);
    const dimMix = THREE.MathUtils.damp(
      dimMixRef.current,
      dimmed ? 1 : 0,
      6.5,
      delta,
    );
    dimMixRef.current = dimMix;

    const elapsed = state.clock.elapsedTime;
    const isNight = atmosphere === "night";

    for (let i = 0; i < count; i++) {
      const bx = seeds[i * 4 + 0];
      const by = seeds[i * 4 + 1];
      const bz = seeds[i * 4 + 2];
      const phase = seeds[i * 4 + 3];

      SCRATCH_DUMMY.position.set(
        bx + Math.sin(elapsed * 0.38 + phase) * 0.08,
        by + Math.sin(elapsed * 0.55 + phase * 1.3) * 0.06,
        bz + Math.cos(elapsed * 0.32 + phase) * 0.07,
      );

      // Organic firefly breathing glow in night mode vs gentle dust shimmer in sepia
      const rawPulse = isNight
        ? 0.42 + 0.88 * (0.5 + 0.5 * Math.sin(elapsed * 1.85 + phase * 1.7))
        : 0.72 + 0.35 * Math.sin(elapsed * 1.4 + phase);
      const scale = rawPulse * (1 - 0.3 * dimMix);

      SCRATCH_DUMMY.scale.setScalar(scale);
      SCRATCH_DUMMY.updateMatrix();
      mesh.setMatrixAt(i, SCRATCH_DUMMY.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  if (!isActive) return null;

  return (
    <instancedMesh
      key={atmosphere}
      ref={meshRef}
      args={[geo, undefined, count]}
      frustumCulled={false}
    >
      <meshBasicMaterial
        color="#FFFFFF"
        transparent
        opacity={atmosphere === "night" ? 0.88 : 0.62}
        toneMapped={false}
        fog={false}
        depthWrite={false}
      />
    </instancedMesh>
  );
}
