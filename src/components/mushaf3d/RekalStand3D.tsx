"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { REKAL_DIMENSIONS, type RekalStand3DProps } from "@/types/mushaf3d";
import { getWoodTextures } from "@/lib/mushaf3dTextures";

// Module-level geometry cache (never disposed on unmount for React 19 StrictMode & tab switches)
const rekalGeometryCache = new Map<string, THREE.BufferGeometry>();

function getOrCreateRekalGeometry(
  key: string,
  factory: () => THREE.BufferGeometry,
): THREE.BufferGeometry {
  const existing = rekalGeometryCache.get(key);
  if (existing) {
    return existing;
  }
  const created = factory();
  rekalGeometryCache.set(key, created);
  return created;
}

// Pre-allocated scratch colors for zero-allocation dimming in useFrame
const WOOD_FULL_TINT = new THREE.Color("#FFFFFF");
const WOOD_DIM_TINT = new THREE.Color("#736B63");
const BRASS_FULL_TINT = new THREE.Color("#C9A66B");
const BRASS_DIM_TINT = new THREE.Color("#5E4E34");
const SCRATCH_COLOR = new THREE.Color();

/**
 * Carved upper wing plank extending from the X-hinge out to wingLength.
 * Top surface sits strictly at local y_wing = 0.0; boardThickness extends downward [-0.018, 0].
 */
function getWingPlankGeometry(side: "right" | "left"): THREE.BufferGeometry {
  const { wingLength, wingDepthZ, boardThickness } = REKAL_DIMENSIONS;
  const key = `rekal_wing_${side}_${wingLength}_${wingDepthZ}_${boardThickness}`;

  return getOrCreateRekalGeometry(key, () => {
    const startX = 0.024;
    const endX = wingLength;
    const halfZ = wingDepthZ / 2;
    const bevel = 0.0018;
    const xDir = side === "right" ? 1 : -1;

    // Shape in (x_wing, z) plan plane (later rotated so extrusion runs along -Y_wing)
    const shape = new THREE.Shape();
    const x0 = xDir * startX;
    const x1 = xDir * (endX - bevel);
    const xCorner = xDir * (endX - 0.036);
    const xCrest = xDir * (endX - 0.01);
    const zOuter = halfZ - bevel;
    const zNotch = halfZ - 0.022;

    if (side === "right") {
      shape.moveTo(x0, -zOuter);
      shape.lineTo(xCorner, -zOuter);
      shape.quadraticCurveTo(xCrest, -zOuter + 0.004, x1, -zNotch);
      // Carved ogee crown along outer wing crest
      shape.quadraticCurveTo(x1 + 0.004, -zNotch * 0.45, x1 - 0.006, 0);
      shape.quadraticCurveTo(x1 + 0.004, zNotch * 0.45, x1, zNotch);
      shape.quadraticCurveTo(xCrest, zOuter - 0.004, xCorner, zOuter);
      shape.lineTo(x0, zOuter);
      shape.closePath();
    } else {
      shape.moveTo(x0, zOuter);
      shape.lineTo(xCorner, zOuter);
      shape.quadraticCurveTo(xCrest, zOuter - 0.004, x1, zNotch);
      shape.quadraticCurveTo(x1 - 0.004, zNotch * 0.45, x1 + 0.006, 0);
      shape.quadraticCurveTo(x1 - 0.004, -zNotch * 0.45, x1, -zNotch);
      shape.quadraticCurveTo(xCrest, -zOuter + 0.004, xCorner, -zOuter);
      shape.lineTo(x0, -zOuter);
      shape.closePath();
    }

    const extrudeDepth = Math.max(0.004, boardThickness - bevel * 2);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: extrudeDepth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 12,
    });

    // ExtrudeGeometry extrudes along +Z; rotate +PI/2 around X so shape Y -> +Z and extrusion +Z -> -Y_wing
    geo.rotateX(Math.PI / 2);

    // Clamp top surface strictly at y_wing = 0.0 and bottom at -boardThickness
    geo.computeBoundingBox();
    if (geo.boundingBox) {
      const maxY = geo.boundingBox.max.y;
      const minY = geo.boundingBox.min.y;
      const span = Math.max(0.0001, maxY - minY);
      geo.translate(0, -maxY, 0);
      geo.scale(1, boardThickness / span, 1);
    }

    // Normalize UVs across plank surface for continuous wood grain
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    if (pos && uv) {
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i);
        const pz = pos.getZ(i);
        uv.setXY(
          i,
          THREE.MathUtils.clamp(Math.abs(px) / wingLength, 0, 1),
          THREE.MathUtils.clamp((pz + halfZ) / wingDepthZ, 0, 1),
        );
      }
      uv.needsUpdate = true;
    }

    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Carved lower leg with pointed Islamic arch cutout and horizontally flush foot cut at y_world = 0.0.
 */
function getCarvedLegGeometry(side: "right" | "left"): THREE.BufferGeometry {
  const { vAngleRad, pivotY, wingDepthZ, boardThickness } = REKAL_DIMENSIONS;
  const key = `rekal_leg_${side}_${vAngleRad.toFixed(4)}_${pivotY}_${wingDepthZ}_${boardThickness}`;

  return getOrCreateRekalGeometry(key, () => {
    const sinA = Math.sin(vAngleRad);
    const halfZ = wingDepthZ / 2;
    const bevel = 0.0018;

    // Max extension along leg before horizontal floor slice
    const maxReach = (pivotY + 0.01) / sinA;
    const startU = 0.024;
    const endU = maxReach;
    const uDir = side === "right" ? -1 : 1;

    // Shape in (x_wing, z) plan plane
    const shape = new THREE.Shape();
    const u0 = uDir * startU;
    const uMid = uDir * (startU + (endU - startU) * 0.48);
    const u1 = uDir * endU;
    const zOuter = halfZ - bevel;
    const zWaist = halfZ - 0.026;

    if (side === "right") {
      // Right board leg extends toward -X_wing
      shape.moveTo(u0, zOuter);
      shape.quadraticCurveTo(uMid, zWaist, u1, zOuter);
      shape.lineTo(u1, -zOuter);
      shape.quadraticCurveTo(uMid, -zWaist, u0, -zOuter);
      shape.closePath();
    } else {
      // Left board leg extends toward +X_wing
      shape.moveTo(u0, -zOuter);
      shape.quadraticCurveTo(uMid, -zWaist, u1, -zOuter);
      shape.lineTo(u1, zOuter);
      shape.quadraticCurveTo(uMid, zWaist, u0, zOuter);
      shape.closePath();
    }

    // Carved pointed mihrab arch cutout through the broad leg face
    const archHole = new THREE.Path();
    const archTopU = uDir * 0.088; // apex pointing toward hinge
    const archShoulderU = uDir * 0.165;
    const archBaseU = uDir * 0.305;
    const archHalfZ = 0.108;

    if (side === "right") {
      archHole.moveTo(archBaseU, -archHalfZ);
      archHole.lineTo(archShoulderU, -archHalfZ);
      archHole.quadraticCurveTo(uDir * 0.112, -archHalfZ * 0.55, archTopU, 0);
      archHole.quadraticCurveTo(uDir * 0.112, archHalfZ * 0.55, archShoulderU, archHalfZ);
      archHole.lineTo(archBaseU, archHalfZ);
      archHole.quadraticCurveTo(uDir * 0.318, 0, archBaseU, -archHalfZ);
    } else {
      archHole.moveTo(archBaseU, archHalfZ);
      archHole.lineTo(archShoulderU, archHalfZ);
      archHole.quadraticCurveTo(uDir * 0.112, archHalfZ * 0.55, archTopU, 0);
      archHole.quadraticCurveTo(uDir * 0.112, -archHalfZ * 0.55, archShoulderU, -archHalfZ);
      archHole.lineTo(archBaseU, -archHalfZ);
      archHole.quadraticCurveTo(uDir * 0.318, 0, archBaseU, archHalfZ);
    }
    shape.holes.push(archHole);

    const extrudeDepth = Math.max(0.004, boardThickness - bevel * 2);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: extrudeDepth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 14,
    });

    geo.rotateX(Math.PI / 2);

    // Align top plane strictly at y_wing = 0.0 and bottom at -boardThickness
    geo.computeBoundingBox();
    if (geo.boundingBox) {
      const maxY = geo.boundingBox.max.y;
      const minY = geo.boundingBox.min.y;
      const span = Math.max(0.0001, maxY - minY);
      geo.translate(0, -maxY, 0);
      geo.scale(1, boardThickness / span, 1);
    }

    // Slice/project the bottom foot edge horizontally flush at y_world = 0.0
    // so NO corner or bevel ever dips below y = 0.0!
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    if (pos) {
      const rotZ = side === "right" ? vAngleRad : -vAngleRad;
      const cosR = Math.cos(rotZ);
      const sinR = Math.sin(rotZ);

      for (let i = 0; i < pos.count; i++) {
        let xw = pos.getX(i);
        const yw = pos.getY(i);
        const pz = pos.getZ(i);

        // World Y = pivotY + xw * sin(rotZ) + yw * cos(rotZ)
        const yWorld = pivotY + xw * sinR + yw * cosR;
        if (yWorld < 0) {
          // Solve for exact xw where yWorld === 0 without collapsing boardThickness yw
          xw = -(pivotY + yw * cosR) / sinR;
          pos.setX(i, xw);
        }

        if (uv) {
          uv.setXY(
            i,
            THREE.MathUtils.clamp(Math.abs(xw) / maxReach, 0, 1),
            THREE.MathUtils.clamp((pz + halfZ) / wingDepthZ, 0, 1),
          );
        }
      }
      pos.needsUpdate = true;
      if (uv) uv.needsUpdate = true;
    }

    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Interlocking comb-finger geometry across the center X-hinge (x_wing in [-0.025, +0.025]).
 * Right board uses 3 fingers; Left board uses 2 complementary fingers for zero interpenetration.
 */
function getHingeCombFingerGeometry(depthZ: number): THREE.BufferGeometry {
  const { boardThickness } = REKAL_DIMENSIONS;
  const key = `rekal_hinge_finger_${depthZ.toFixed(4)}_${boardThickness}`;

  return getOrCreateRekalGeometry(key, () => {
    const halfX = 0.026;
    const bevel = 0.0012;
    const shape = new THREE.Shape();
    shape.moveTo(-halfX, -boardThickness + bevel);
    shape.lineTo(halfX, -boardThickness + bevel);
    shape.lineTo(halfX, -bevel);
    shape.lineTo(-halfX, -bevel);
    shape.closePath();

    const extrudeDepth = Math.max(0.004, depthZ - bevel * 2);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: extrudeDepth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
    });
    geo.translate(0, 0, -extrudeDepth / 2);

    // Ensure top surface sits at y_wing = 0.0
    geo.computeBoundingBox();
    if (geo.boundingBox) {
      const maxY = geo.boundingBox.max.y;
      const minY = geo.boundingBox.min.y;
      const span = Math.max(0.0001, maxY - minY);
      geo.translate(0, -maxY, 0);
      geo.scale(1, boardThickness / span, 1);
    }

    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * Sculpted front book-stop ledge with ogee outer profile and chamfered endcaps.
 * Inner contact face sits at z = REKAL_DIMENSIONS.frontLedgeInnerZ (0.194m).
 */
function getFrontBookStopLedgeGeometry(): THREE.BufferGeometry {
  const { frontLedgeThickness, frontLedgeHeight } = REKAL_DIMENSIONS;
  const length = 0.305;
  const key = `rekal_front_ledge_${length}_${frontLedgeThickness}_${frontLedgeHeight}`;

  return getOrCreateRekalGeometry(key, () => {
    const halfLen = length / 2;
    const bevel = 0.0014;

    // Cross-section in (z_local, y_wing): z_local = 0 at inner contact face, +thickness at outer face
    const shape = new THREE.Shape();
    shape.moveTo(bevel, 0);
    shape.lineTo(frontLedgeThickness - bevel, 0);
    shape.quadraticCurveTo(
      frontLedgeThickness,
      frontLedgeHeight * 0.45,
      frontLedgeThickness - 0.0025,
      frontLedgeHeight - bevel,
    );
    shape.quadraticCurveTo(
      frontLedgeThickness * 0.48,
      frontLedgeHeight + 0.0015,
      bevel,
      frontLedgeHeight - 0.001,
    );
    shape.closePath();

    const extrudeLen = length - bevel * 2;
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: extrudeLen,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 8,
    });

    // Extrusion runs along +Z; rotate +PI/2 around Y so extrusion -> +X_wing, shape X -> -Z_world
    // Better: rotate -PI/2 around Y so shape X (+z_local) -> +Z_world, extrusion (+Z) -> -X_wing
    geo.translate(0, 0, -extrudeLen / 2);
    geo.rotateY(Math.PI / 2);
    // Under rotateY(+PI/2): local (sx, sy, sz) -> (sz, sy, -sx). Flip Z so inner face starts at z = 0..+thickness:
    geo.rotateY(Math.PI);
    // Now local (sx, sy, sz) -> (-sz, sy, +sx): X spans [-halfLen, +halfLen], Z spans [0, frontLedgeThickness], Y spans [0, frontLedgeHeight]

    geo.computeBoundingBox();
    if (geo.boundingBox) {
      const minY = geo.boundingBox.min.y;
      const minZ = geo.boundingBox.min.z;
      geo.translate(0, -minY, -minZ);
    }

    // Normalize UVs
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    if (pos && uv) {
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(
          i,
          THREE.MathUtils.clamp((pos.getX(i) + halfLen) / length, 0, 1),
          THREE.MathUtils.clamp(pos.getY(i) / frontLedgeHeight, 0, 1),
        );
      }
      uv.needsUpdate = true;
    }

    geo.computeVertexNormals();
    return geo;
  });
}

function getHingeDowelPinGeometry(): THREE.BufferGeometry {
  const { wingDepthZ } = REKAL_DIMENSIONS;
  const totalLen = wingDepthZ + 0.016;
  const key = `rekal_hinge_dowel_${totalLen.toFixed(4)}`;

  return getOrCreateRekalGeometry(key, () => {
    // Turned brass/wood hinge dowel with decorative finial endcaps along Y, rotated to Z
    const half = totalLen / 2;
    const pts = [
      new THREE.Vector2(0.0005, -half - 0.004),
      new THREE.Vector2(0.0068, -half),
      new THREE.Vector2(0.0052, -half + 0.008),
      new THREE.Vector2(0.0042, -half + 0.012),
      new THREE.Vector2(0.0042, half - 0.012),
      new THREE.Vector2(0.0052, half - 0.008),
      new THREE.Vector2(0.0068, half),
      new THREE.Vector2(0.0005, half + 0.004),
    ];
    const geo = new THREE.LatheGeometry(pts, 16);
    geo.rotateX(Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  });
}

export function RekalStand3D({
  atmosphere,
  dimmed = false,
}: RekalStand3DProps) {
  const woodTextures = useMemo(() => getWoodTextures(atmosphere), [atmosphere]);

  const rightWingGeo = useMemo(() => getWingPlankGeometry("right"), []);
  const leftWingGeo = useMemo(() => getWingPlankGeometry("left"), []);
  const rightLegGeo = useMemo(() => getCarvedLegGeometry("right"), []);
  const leftLegGeo = useMemo(() => getCarvedLegGeometry("left"), []);
  const frontLedgeGeo = useMemo(() => getFrontBookStopLedgeGeometry(), []);
  const dowelPinGeo = useMemo(() => getHingeDowelPinGeometry(), []);

  // 3 fingers for right board, 2 complementary fingers for left board (total span = 0.42m with 1mm clearance)
  const outerFingerGeo = useMemo(() => getHingeCombFingerGeometry(0.084), []);
  const centerFingerGeo = useMemo(() => getHingeCombFingerGeometry(0.084), []);
  const innerSlotFingerGeo = useMemo(() => getHingeCombFingerGeometry(0.081), []);

  const woodMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: woodTextures.map,
        bumpMap: woodTextures.bumpMap,
        bumpScale: 0.004,
        roughness: 0.52,
        metalness: 0.05,
      }),
    [woodTextures],
  );

  const brassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#C9A66B",
        roughness: 0.32,
        metalness: 0.78,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      woodMat.dispose();
    };
  }, [woodMat]);

  useEffect(() => {
    return () => {
      brassMat.dispose();
    };
  }, [brassMat]);

  const dimFactorRef = useRef<number>(dimmed ? 1 : 0);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const target = dimmed ? 1 : 0;
    const nextDim = THREE.MathUtils.damp(dimFactorRef.current, target, 6.5, delta);
    dimFactorRef.current = nextDim;

    SCRATCH_COLOR.copy(WOOD_FULL_TINT).lerp(WOOD_DIM_TINT, nextDim);
    woodMat.color.copy(SCRATCH_COLOR);

    SCRATCH_COLOR.copy(BRASS_FULL_TINT).lerp(BRASS_DIM_TINT, nextDim);
    brassMat.color.copy(SCRATCH_COLOR);
  });

  const { pivotY, pivotZ, vAngleRad, frontLedgeInnerZ, boardThickness } =
    REKAL_DIMENSIONS;

  // Exact world-space intersection of both boards' mid-thickness planes (y_w = -boardThickness / 2)
  const hingeDowelY = pivotY - (boardThickness * 0.5) / Math.cos(vAngleRad);

  return (
    <group name="rekal-stand-3d">
      {/* Right-sloping Board (+27°): Upper Wing (+X) + Lower Carved Leg (-X) */}
      <group
        position={[0, pivotY, pivotZ]}
        rotation={[0, 0, vAngleRad]}
        name="rekal-right-board"
      >
        <mesh geometry={rightWingGeo} material={woodMat} castShadow receiveShadow />
        <mesh geometry={rightLegGeo} material={woodMat} castShadow receiveShadow />

        {/* Interlocking Hinge Fingers (3 fingers at Z = -0.168, 0, +0.168) */}
        <mesh
          position={[0, 0, -0.168]}
          geometry={outerFingerGeo}
          material={woodMat}
          castShadow
          receiveShadow
        />
        <mesh
          position={[0, 0, 0]}
          geometry={centerFingerGeo}
          material={woodMat}
          castShadow
          receiveShadow
        />
        <mesh
          position={[0, 0, 0.168]}
          geometry={outerFingerGeo}
          material={woodMat}
          castShadow
          receiveShadow
        />

        {/* Carved Front Book-Stop Ledge on Right Wing */}
        <mesh
          position={[0.184, 0, frontLedgeInnerZ]}
          geometry={frontLedgeGeo}
          material={woodMat}
          castShadow
          receiveShadow
        />
      </group>

      {/* Left-sloping Board (-27°): Upper Wing (-X) + Lower Carved Leg (+X) */}
      <group
        position={[0, pivotY, pivotZ]}
        rotation={[0, 0, -vAngleRad]}
        name="rekal-left-board"
      >
        <mesh geometry={leftWingGeo} material={woodMat} castShadow receiveShadow />
        <mesh geometry={leftLegGeo} material={woodMat} castShadow receiveShadow />

        {/* Complementary Interlocking Hinge Fingers (2 fingers at Z = -0.084, +0.084) */}
        <mesh
          position={[0, 0, -0.084]}
          geometry={innerSlotFingerGeo}
          material={woodMat}
          castShadow
          receiveShadow
        />
        <mesh
          position={[0, 0, 0.084]}
          geometry={innerSlotFingerGeo}
          material={woodMat}
          castShadow
          receiveShadow
        />

        {/* Carved Front Book-Stop Ledge on Left Wing */}
        <mesh
          position={[-0.184, 0, frontLedgeInnerZ]}
          geometry={frontLedgeGeo}
          material={woodMat}
          castShadow
          receiveShadow
        />
      </group>

      {/* Turned Brass Hinge Dowel Pin along the center X-hinge */}
      <mesh
        position={[0, hingeDowelY, pivotZ]}
        geometry={dowelPinGeo}
        material={brassMat}
        castShadow
        receiveShadow
      />
    </group>
  );
}
