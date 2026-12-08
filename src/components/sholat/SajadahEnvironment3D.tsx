"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RIG_DIMENSIONS } from "@/types/prayer";
import {
  getBeveledSajadahGeometry,
  getSajadahTasselGeometry,
  getSajadahTextures,
  getSanctuaryFloorTexture,
  type PrayerAtmosphere,
} from "@/lib/prayerGeometryCache";
import { SanctuaryFireflies3D } from "@/components/shared/SanctuaryFireflies3D";

interface SajadahEnvironment3DProps {
  atmosphere: PrayerAtmosphere;
}

const SAJADAH_WIDTH = 0.76;
const SAJADAH_DEPTH = 1.24;
const TASSELS_PER_END = 26;
const TOTAL_TASSELS = TASSELS_PER_END * 2;

const scratchDummy = new THREE.Object3D();

const ATMOSPHERE_PALETTES: Record<
  PrayerAtmosphere,
  {
    bg: string;
    hemiSky: string;
    hemiGround: string;
    keyLight: string;
    fillLight: string;
    ringAccent: string;
    brass: string;
    tassel: string;
  }
> = {
  warm: {
    bg: "#F3EDE0",
    hemiSky: "#FFFDF7",
    hemiGround: "#D6CBB8",
    keyLight: "#FFF3DC",
    fillLight: "#DCE7DF",
    ringAccent: "#CBB793",
    brass: "#B88C4A",
    tassel: "#EAE0C9",
  },
  sepia: {
    bg: "#E8DEC8",
    hemiSky: "#FAF1DC",
    hemiGround: "#CBB99B",
    keyLight: "#FFEDD0",
    fillLight: "#D7CFC1",
    ringAccent: "#BC9F71",
    brass: "#A67B3C",
    tassel: "#E4D7BC",
  },
  night: {
    bg: "#121814",
    hemiSky: "#394D40",
    hemiGround: "#101612",
    keyLight: "#F5E2BF",
    fillLight: "#2D4738",
    ringAccent: "#5D523C",
    brass: "#C9A66B",
    tassel: "#C9BFA9",
  },
};

export function SajadahEnvironment3D({
  atmosphere,
}: SajadahEnvironment3DProps) {
  const palette = ATMOSPHERE_PALETTES[atmosphere];
  const tasselsRef = useRef<THREE.InstancedMesh>(null);

  const sajadahGeo = useMemo(
    () =>
      getBeveledSajadahGeometry(
        SAJADAH_WIDTH,
        SAJADAH_DEPTH,
        RIG_DIMENSIONS.sajadahTopY,
        0.028
      ),
    []
  );
  const tasselGeo = useMemo(() => getSajadahTasselGeometry(), []);
  const sajadahTextures = useMemo(
    () => getSajadahTextures(atmosphere),
    [atmosphere]
  );
  const floorTexture = useMemo(
    () => getSanctuaryFloorTexture(atmosphere),
    [atmosphere]
  );

  // Populate instanced woven fringe tassels on -Z and +Z ends of the sajadah
  useEffect(() => {
    const mesh = tasselsRef.current;
    if (!mesh) return;

    const span = SAJADAH_WIDTH - 0.08;
    let index = 0;

    for (let end = 0; end < 2; end++) {
      const isNorthEnd = end === 0; // +Z Qibla end
      const baseZ = isNorthEnd ? SAJADAH_DEPTH / 2 : -SAJADAH_DEPTH / 2;
      const rotY = isNorthEnd ? 0 : Math.PI;

      for (let i = 0; i < TASSELS_PER_END; i++) {
        const t = i / (TASSELS_PER_END - 1);
        const x = -span / 2 + t * span;
        const slightFan = (t - 0.5) * 0.08;

        scratchDummy.position.set(x, 0.004, baseZ);
        scratchDummy.rotation.set(0, rotY + slightFan, 0);
        scratchDummy.scale.set(1, 1, 1);
        scratchDummy.updateMatrix();
        mesh.setMatrixAt(index++, scratchDummy.matrix);
      }
    }

    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <group>
      <color attach="background" args={[palette.bg]} />
      <fog attach="fog" args={[palette.bg, 6.5, 16]} />

      {/* Calm Sanctuary Architectural Lighting */}
      <hemisphereLight
        args={[
          palette.hemiSky,
          palette.hemiGround,
          atmosphere === "night" ? 0.68 : 0.85,
        ]}
      />
      <ambientLight intensity={atmosphere === "night" ? 0.34 : 0.24} />

      <directionalLight
        position={[2.4, 3.9, 2.3]}
        intensity={atmosphere === "night" ? 1.38 : 1.52}
        color={palette.keyLight}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.014}
        shadow-camera-near={0.5}
        shadow-camera-far={10}
        shadow-camera-left={-1.6}
        shadow-camera-right={1.6}
        shadow-camera-top={1.6}
        shadow-camera-bottom={-1.6}
      />

      <directionalLight
        position={[-2.1, 2.1, -1.9]}
        intensity={atmosphere === "night" ? 0.56 : 0.42}
        color={palette.fillLight}
      />

      {/* Sanctuary Travertine Architectural Floor Disc (y = 0.0) */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, 0]}
        receiveShadow
      >
        <circleGeometry args={[4.5, 64]} />
        <meshStandardMaterial
          map={floorTexture}
          roughness={0.86}
          metalness={0.04}
        />
      </mesh>

      {/* Subtle Architectural Floor Sanctuary Ring Inlay (y = 0.009, >= 8mm clearance) */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.009, 0]}
        receiveShadow
      >
        <ringGeometry args={[1.08, 1.115, 64]} />
        <meshStandardMaterial
          color={palette.ringAccent}
          roughness={0.58}
          metalness={0.18}
        />
      </mesh>

      {/* Beveled Woven Sajadah (y = 0.0 to y = 0.014 = RIG_DIMENSIONS.sajadahTopY) */}
      <mesh geometry={sajadahGeo} castShadow receiveShadow>
        <meshStandardMaterial
          map={sajadahTextures.map}
          bumpMap={sajadahTextures.bumpMap}
          bumpScale={0.003}
          roughness={0.84}
          metalness={0.02}
        />
      </mesh>

      {/* Instanced Woven Fringe Tassels on -Z and +Z Ends */}
      <instancedMesh
        ref={tasselsRef}
        args={[tasselGeo, undefined, TOTAL_TASSELS]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color={palette.tassel} roughness={0.9} />
      </instancedMesh>

      {/* Centered Raised Brushed-Brass Qibla Direction Cue at x = 0, z = 0.68 */}
      <group position={[0, 0.009, 0.68]}>
        <mesh
          position={[-0.024, 0, 0.004]}
          rotation={[0, -Math.PI / 4, 0]}
          castShadow
        >
          <boxGeometry args={[0.072, 0.006, 0.012]} />
          <meshStandardMaterial
            color={palette.brass}
            roughness={0.35}
            metalness={0.72}
          />
        </mesh>
        <mesh
          position={[0.024, 0, 0.004]}
          rotation={[0, Math.PI / 4, 0]}
          castShadow
        >
          <boxGeometry args={[0.072, 0.006, 0.012]} />
          <meshStandardMaterial
            color={palette.brass}
            roughness={0.35}
            metalness={0.72}
          />
        </mesh>
        <mesh position={[0, 0, 0.052]} castShadow>
          <cylinderGeometry args={[0.008, 0.008, 0.006, 12]} />
          <meshStandardMaterial
            color={palette.brass}
            roughness={0.35}
            metalness={0.72}
          />
        </mesh>
      </group>

      {/* Atmospheric Fireflies around the Sajadah (Sepia + Night Emerald & Gold) */}
      <SanctuaryFireflies3D
        atmosphere={atmosphere}
        count={44}
        radiusMin={1.15}
        radiusMax={2.55}
        heightMin={0.22}
        heightMax={1.85}
        centerZ={0}
      />
    </group>
  );
}
