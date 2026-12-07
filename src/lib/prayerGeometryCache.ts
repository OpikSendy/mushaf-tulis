import * as THREE from "three";
import type { PrayerGender } from "@/types/prayer";

export type PrayerAtmosphere = "warm" | "sepia" | "night";

// Session-level caches. Do NOT dispose these on component unmount:
// React 19 StrictMode double-mounts and SHOLAT <-> MUSHAF tab switches
// reuse the same geometries and CanvasTextures across mounts.
const geometryCache = new Map<string, THREE.BufferGeometry>();
const sajadahTextureCache = new Map<
  PrayerAtmosphere,
  { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture }
>();
const floorTextureCache = new Map<PrayerAtmosphere, THREE.CanvasTexture>();

function getOrCreateGeometry(
  key: string,
  factory: () => THREE.BufferGeometry
): THREE.BufferGeometry {
  const existing = geometryCache.get(key);
  if (existing) {
    return existing;
  }
  const created = factory();
  geometryCache.set(key, created);
  return created;
}

function drawEightPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  strokeColor: string,
  fillColor?: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  for (let pass = 0; pass < 2; pass++) {
    ctx.save();
    ctx.rotate((pass * Math.PI) / 4);
    const half = radius * 0.72;
    ctx.beginPath();
    ctx.rect(-half, -half, half * 2, half * 2);
    if (fillColor) {
      ctx.fillStyle = fillColor;
      ctx.fill();
    }
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.24, 0, Math.PI * 2);
  ctx.fillStyle = strokeColor;
  ctx.fill();
  ctx.restore();
}

export function getSajadahTextures(atmosphere: PrayerAtmosphere = "warm"): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const cached = sajadahTextureCache.get(atmosphere);
  if (cached) {
    return cached;
  }

  const width = 512;
  const height = 768;

  const isNight = atmosphere === "night";
  const isSepia = atmosphere === "sepia";

  const baseEmerald = isNight ? "#163B27" : isSepia ? "#1C4931" : "#1D4E34";
  const innerEmerald = isNight ? "#123020" : isSepia ? "#173D29" : "#18412B";
  const goldPrimary = isNight ? "#C9A66B" : "#D1AE6E";
  const goldSoft = isNight ? "#9F814D" : "#B28E52";
  const creamTrim = isNight ? "#D7CEBA" : "#EFE6D2";

  // Color Canvas
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext("2d");

  if (ctx) {
    // Base velvet wool gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, baseEmerald);
    bgGrad.addColorStop(0.5, innerEmerald);
    bgGrad.addColorStop(1, baseEmerald);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle woven wool warp & weft texture
    ctx.strokeStyle = "rgba(255, 250, 238, 0.03)";
    ctx.lineWidth = 1;
    for (let y = 0; y < height; y += 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(10, 24, 16, 0.08)";
    for (let x = 0; x < width; x += 6) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }

    // Outer Sanctuary woven border
    ctx.strokeStyle = goldSoft;
    ctx.lineWidth = 5;
    ctx.strokeRect(22, 22, width - 44, height - 44);

    ctx.strokeStyle = creamTrim;
    ctx.lineWidth = 2;
    ctx.strokeRect(34, 34, width - 68, height - 68);

    ctx.strokeStyle = goldPrimary;
    ctx.lineWidth = 3;
    ctx.strokeRect(48, 48, width - 96, height - 96);

    // Geometric border ticks
    ctx.fillStyle = goldSoft;
    for (let x = 64; x <= width - 64; x += 24) {
      ctx.fillRect(x - 2, 38, 4, 5);
      ctx.fillRect(x - 2, height - 43, 4, 5);
    }
    for (let y = 64; y <= height - 64; y += 24) {
      ctx.fillRect(38, y - 2, 5, 4);
      ctx.fillRect(width - 43, y - 2, 5, 4);
    }

    // Corner medallions (Rub el Hizb)
    const corners: [number, number][] = [
      [58, 58],
      [width - 58, 58],
      [58, height - 58],
      [width - 58, height - 58],
    ];
    for (const [cx, cy] of corners) {
      drawEightPointStar(ctx, cx, cy, 18, goldPrimary, baseEmerald);
    }

    // Pointed Islamic Mihrab Arch pointing toward +Z (top of canvas, y = 0)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(86, height - 90);
    ctx.lineTo(86, 250);
    ctx.quadraticCurveTo(92, 140, width / 2, 76);
    ctx.quadraticCurveTo(width - 92, 140, width - 86, 250);
    ctx.lineTo(width - 86, height - 90);
    ctx.closePath();

    ctx.fillStyle = "rgba(12, 32, 21, 0.34)";
    ctx.fill();
    ctx.strokeStyle = goldPrimary;
    ctx.lineWidth = 4;
    ctx.stroke();

    // Inner double mihrab arch
    ctx.beginPath();
    ctx.moveTo(104, height - 108);
    ctx.lineTo(104, 256);
    ctx.quadraticCurveTo(110, 158, width / 2, 98);
    ctx.quadraticCurveTo(width - 110, 158, width - 104, 256);
    ctx.lineTo(width - 104, height - 108);
    ctx.closePath();
    ctx.strokeStyle = creamTrim;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Subtle hanging lantern & forehead sujud medallion inside upper mihrab
    ctx.beginPath();
    ctx.moveTo(width / 2, 98);
    ctx.lineTo(width / 2, 150);
    ctx.strokeStyle = goldSoft;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    drawEightPointStar(ctx, width / 2, 174, 26, goldPrimary, innerEmerald);

    // Subtle center chest/standing alignment emblem
    drawEightPointStar(ctx, width / 2, 435, 34, goldSoft);

    // Small Qibla directional chevron inside apex of mihrab
    ctx.beginPath();
    ctx.moveTo(width / 2 - 14, 72);
    ctx.lineTo(width / 2, 56);
    ctx.lineTo(width / 2 + 14, 72);
    ctx.strokeStyle = creamTrim;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.restore();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.needsUpdate = true;

  // Bump Canvas
  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext("2d");

  if (bCtx) {
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, width, height);

    bCtx.fillStyle = "#949494";
    for (let y = 0; y < height; y += 3) {
      bCtx.fillRect(0, y, width, 1);
    }
    bCtx.fillStyle = "#707070";
    for (let x = 0; x < width; x += 4) {
      bCtx.fillRect(x, 0, 1, height);
    }

    // Raised embroidery relief along border & mihrab
    bCtx.strokeStyle = "#C8C8C8";
    bCtx.lineWidth = 5;
    bCtx.strokeRect(22, 22, width - 44, height - 44);
    bCtx.lineWidth = 3;
    bCtx.strokeRect(48, 48, width - 96, height - 96);

    bCtx.beginPath();
    bCtx.moveTo(86, height - 90);
    bCtx.lineTo(86, 250);
    bCtx.quadraticCurveTo(92, 140, width / 2, 76);
    bCtx.quadraticCurveTo(width - 92, 140, width - 86, 250);
    bCtx.lineTo(width - 86, height - 90);
    bCtx.closePath();
    bCtx.strokeStyle = "#D0D0D0";
    bCtx.lineWidth = 4;
    bCtx.stroke();
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.needsUpdate = true;

  const pair = { map, bumpMap };
  sajadahTextureCache.set(atmosphere, pair);
  return pair;
}

export function getSanctuaryFloorTexture(
  atmosphere: PrayerAtmosphere = "warm"
): THREE.CanvasTexture {
  const cached = floorTextureCache.get(atmosphere);
  if (cached) {
    return cached;
  }

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  const baseColor =
    atmosphere === "night"
      ? "#19211C"
      : atmosphere === "sepia"
        ? "#DFD3BC"
        : "#EAE1D0";
  const tileBorder =
    atmosphere === "night"
      ? "rgba(255, 255, 255, 0.045)"
      : "rgba(92, 76, 56, 0.08)";
  const speckleDark =
    atmosphere === "night"
      ? "rgba(0, 0, 0, 0.14)"
      : "rgba(110, 92, 68, 0.045)";
  const speckleLight =
    atmosphere === "night"
      ? "rgba(255, 245, 224, 0.025)"
      : "rgba(255, 252, 245, 0.22)";

  if (ctx) {
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, size, size);

    // Travertine subtle deterministic grain
    for (let i = 0; i < 420; i++) {
      const x = (i * 73) % size;
      const y = (i * 137) % size;
      const w = 3 + (i % 7);
      ctx.fillStyle = i % 2 === 0 ? speckleDark : speckleLight;
      ctx.fillRect(x, y, w, 1.5);
    }

    // Subtle 2x2 architectural tile joints
    ctx.strokeStyle = tileBorder;
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, size / 2, size / 2);
    ctx.strokeRect(size / 2, 0, size / 2, size / 2);
    ctx.strokeRect(0, size / 2, size / 2, size / 2);
    ctx.strokeRect(size / 2, size / 2, size / 2, size / 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.anisotropy = 4;
  tex.needsUpdate = true;

  floorTextureCache.set(atmosphere, tex);
  return tex;
}

export function getBeveledSajadahGeometry(
  width = 0.76,
  depth = 1.24,
  thickness = 0.014,
  cornerRadius = 0.028
): THREE.BufferGeometry {
  const key = `sajadah_${width}_${depth}_${thickness}_${cornerRadius}`;
  return getOrCreateGeometry(key, () => {
    const hw = width / 2;
    const hd = depth / 2;
    const r = Math.min(cornerRadius, hw * 0.4, hd * 0.4);

    const shape = new THREE.Shape();
    shape.moveTo(-hw + r, -hd);
    shape.lineTo(hw - r, -hd);
    shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
    shape.lineTo(hw, hd - r);
    shape.quadraticCurveTo(hw, hd, hw - r, hd);
    shape.lineTo(-hw + r, hd);
    shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
    shape.lineTo(-hw, -hd + r);
    shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

    const bevelThickness = 0.0025;
    const bevelSize = 0.004;
    const extrudeDepth = Math.max(0.004, thickness - bevelThickness * 2);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: extrudeDepth,
      bevelEnabled: true,
      bevelThickness,
      bevelSize,
      bevelSegments: 3,
      curveSegments: 8,
    });

    // Lay flat on XZ plane: shape Y -> world +Z
    geo.rotateX(-Math.PI / 2);
    geo.computeBoundingBox();

    if (geo.boundingBox) {
      const minY = geo.boundingBox.min.y;
      const heightSpan = Math.max(0.0001, geo.boundingBox.max.y - minY);
      geo.translate(0, -minY, 0);
      geo.scale(1, thickness / heightSpan, 1);
    }

    // Recompute normalized UVs so v=1 aligns with +Z (Qibla end of sajadah)
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    if (pos && uv) {
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const u = THREE.MathUtils.clamp((x + hw) / width, 0, 1);
        const v = THREE.MathUtils.clamp((z + hd) / depth, 0, 1);
        uv.setXY(i, u, v);
      }
      uv.needsUpdate = true;
    }

    geo.computeVertexNormals();
    return geo;
  });
}

export function getSajadahTasselGeometry(): THREE.BufferGeometry {
  return getOrCreateGeometry("sajadah_tassel", () => {
    const pts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.0032, 0.006),
      new THREE.Vector2(0.0024, 0.032),
      new THREE.Vector2(0.0012, 0.045),
      new THREE.Vector2(0.0001, 0.048),
    ];
    const geo = new THREE.LatheGeometry(pts, 8);
    geo.rotateX(Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  });
}

export function getJointSphereGeometry(radius: number): THREE.BufferGeometry {
  const key = `joint_sphere_${radius.toFixed(4)}`;
  return getOrCreateGeometry(key, () => {
    return new THREE.SphereGeometry(radius, 18, 14);
  });
}

/**
 * Sculpted limb capsule/tapered lathe extending from y = 0 (proximal pivot) down to y = -length (distal pivot).
 */
export function getSculptedLimbGeometry(
  topRadius: number,
  bottomRadius: number,
  length: number,
  scaleX = 1,
  scaleZ = 1
): THREE.BufferGeometry {
  const key = `limb_${topRadius.toFixed(4)}_${bottomRadius.toFixed(4)}_${length.toFixed(4)}_${scaleX.toFixed(2)}_${scaleZ.toFixed(2)}`;
  return getOrCreateGeometry(key, () => {
    const pts: THREE.Vector2[] = [];
    const capSteps = 5;
    // Top hemisphere cap around y = 0
    for (let i = 0; i <= capSteps; i++) {
      const theta = (i / capSteps) * (Math.PI / 2);
      pts.push(
        new THREE.Vector2(
          Math.max(0.0002, Math.sin(theta) * topRadius),
          Math.cos(theta) * topRadius
        )
      );
    }
    // Mid-limb anatomical swell (muscle contour)
    const midRadius = THREE.MathUtils.lerp(topRadius, bottomRadius, 0.45) * 1.05;
    pts.push(new THREE.Vector2(midRadius, -length * 0.42));
    pts.push(
      new THREE.Vector2(
        THREE.MathUtils.lerp(topRadius, bottomRadius, 0.78),
        -length * 0.78
      )
    );
    // Bottom hemisphere cap around y = -length
    for (let i = 0; i <= capSteps; i++) {
      const theta = (i / capSteps) * (Math.PI / 2);
      pts.push(
        new THREE.Vector2(
          Math.max(0.0002, Math.cos(theta) * bottomRadius),
          -length - Math.sin(theta) * bottomRadius
        )
      );
    }

    const geo = new THREE.LatheGeometry(pts, 20);
    if (scaleX !== 1 || scaleZ !== 1) {
      geo.scale(scaleX, 1, scaleZ);
    }
    geo.computeVertexNormals();
    return geo;
  });
}

export function getSculptedTorsoGeometry(
  gender: PrayerGender,
  height: number
): THREE.BufferGeometry {
  const key = `torso_${gender}_${height.toFixed(3)}`;
  return getOrCreateGeometry(key, () => {
    const pts =
      gender === "male"
        ? [
            new THREE.Vector2(0.001, -0.02),
            new THREE.Vector2(0.118, 0.0),
            new THREE.Vector2(0.122, height * 0.25),
            new THREE.Vector2(0.132, height * 0.56),
            new THREE.Vector2(0.148, height * 0.84),
            new THREE.Vector2(0.118, height * 0.96),
            new THREE.Vector2(0.058, height),
            new THREE.Vector2(0.001, height + 0.01),
          ]
        : [
            new THREE.Vector2(0.001, -0.02),
            new THREE.Vector2(0.134, 0.0),
            new THREE.Vector2(0.126, height * 0.28),
            new THREE.Vector2(0.124, height * 0.58),
            new THREE.Vector2(0.132, height * 0.85),
            new THREE.Vector2(0.106, height * 0.96),
            new THREE.Vector2(0.056, height),
            new THREE.Vector2(0.001, height + 0.01),
          ];

    const geo = new THREE.LatheGeometry(pts, 24);
    if (gender === "male") {
      geo.scale(1.16, 1, 0.78);
    } else {
      geo.scale(1.08, 1, 0.82);
    }
    geo.computeVertexNormals();
    return geo;
  });
}

export function getSculptedPelvisGeometry(
  gender: PrayerGender
): THREE.BufferGeometry {
  const key = `pelvis_${gender}`;
  return getOrCreateGeometry(key, () => {
    const pts = [
      new THREE.Vector2(0.001, -0.055),
      new THREE.Vector2(gender === "male" ? 0.118 : 0.126, -0.045),
      new THREE.Vector2(gender === "male" ? 0.124 : 0.132, 0.02),
      new THREE.Vector2(gender === "male" ? 0.116 : 0.122, 0.085),
      new THREE.Vector2(0.001, 0.095),
    ];
    const geo = new THREE.LatheGeometry(pts, 22);
    geo.scale(1.14, 1, 0.82);
    geo.computeVertexNormals();
    return geo;
  });
}

export function getSculptedHeadGeometry(radius: number): THREE.BufferGeometry {
  const key = `head_${radius.toFixed(4)}`;
  return getOrCreateGeometry(key, () => {
    const geo = new THREE.SphereGeometry(radius, 24, 20);
    geo.scale(0.88, 1.07, 0.97);
    geo.computeVertexNormals();
    return geo;
  });
}

export function getPeciGeometry(headRadius: number): THREE.BufferGeometry {
  const key = `peci_${headRadius.toFixed(4)}`;
  return getOrCreateGeometry(key, () => {
    const r = headRadius * 0.96;
    const pts = [
      new THREE.Vector2(r * 0.94, 0.0),
      new THREE.Vector2(r * 0.99, 0.012),
      new THREE.Vector2(r * 0.98, 0.068),
      new THREE.Vector2(r * 0.9, 0.088),
      new THREE.Vector2(r * 0.52, 0.094),
      new THREE.Vector2(0.001, 0.095),
    ];
    const geo = new THREE.LatheGeometry(pts, 28);
    geo.scale(0.89, 1, 1.02);
    geo.computeVertexNormals();
    return geo;
  });
}

export function getMukenahHoodGeometry(headRadius: number): THREE.BufferGeometry {
  const key = `mukenah_hood_${headRadius.toFixed(4)}`;
  return getOrCreateGeometry(key, () => {
    // Draped telekung hood covering back/sides/crown while keeping front face (+Z) clear
    const pts = [
      new THREE.Vector2(headRadius * 1.48, -0.145),
      new THREE.Vector2(headRadius * 1.32, -0.1),
      new THREE.Vector2(headRadius * 1.15, -0.055),
      new THREE.Vector2(headRadius * 1.07, 0.015),
      new THREE.Vector2(headRadius * 1.05, 0.075),
      new THREE.Vector2(headRadius * 0.84, 0.118),
      new THREE.Vector2(headRadius * 0.42, 0.132),
      new THREE.Vector2(0.001, 0.135),
    ];
    // Open front facial window (-0.42..+0.42 rad around +Z, where Lathe theta=0 is +X/+Z depending on start)
    // In Three.js LatheGeometry, angle=0 is +X (or +Z: x = r*sin(phi), z = r*cos(phi)).
    // When phi = 0 -> (0, y, +r) = +Z (front face)!
    // So starting at phiStart = 0.56 rad and phiLength = 2*PI - 1.12 leaves the front face cleanly open!
    const geo = new THREE.LatheGeometry(pts, 26, 0.56, Math.PI * 2 - 1.12);
    geo.scale(0.95, 1.02, 1.02);
    geo.computeVertexNormals();
    return geo;
  });
}

export function getMukenahChinWrapGeometry(
  headRadius: number
): THREE.BufferGeometry {
  const key = `mukenah_chin_${headRadius.toFixed(4)}`;
  return getOrCreateGeometry(key, () => {
    // Chin & neck seal at bottom of mukenah face opening
    const pts = [
      new THREE.Vector2(headRadius * 1.35, -0.14),
      new THREE.Vector2(headRadius * 1.1, -0.095),
      new THREE.Vector2(headRadius * 0.96, -0.055),
    ];
    const geo = new THREE.LatheGeometry(pts, 14, -0.64, 1.28);
    geo.scale(0.95, 1.0, 1.0);
    geo.computeVertexNormals();
    return geo;
  });
}

export function getMukenahCapeGeometry(height: number): THREE.BufferGeometry {
  const key = `mukenah_cape_${height.toFixed(3)}`;
  return getOrCreateGeometry(key, () => {
    const pts = [
      new THREE.Vector2(0.245, -0.13),
      new THREE.Vector2(0.228, -0.04),
      new THREE.Vector2(0.205, height * 0.18),
      new THREE.Vector2(0.182, height * 0.46),
      new THREE.Vector2(0.165, height * 0.76),
      new THREE.Vector2(0.132, height * 0.94),
      new THREE.Vector2(0.072, height + 0.015),
    ];
    const geo = new THREE.LatheGeometry(pts, 28);
    // Gentle vertical fabric pleats along circumference
    const pos = geo.attributes.position;
    if (pos) {
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const angle = Math.atan2(z, x);
        const hemWeight = THREE.MathUtils.clamp(1 - y / height, 0, 1);
        const wave = 1 + Math.sin(angle * 10) * 0.025 * hemWeight;
        pos.setX(i, x * wave * 1.14);
        pos.setZ(i, z * wave * 0.9);
      }
      pos.needsUpdate = true;
    }
    geo.computeVertexNormals();
    return geo;
  });
}

export function getSarungUpperWrapGeometry(
  length: number
): THREE.BufferGeometry {
  const key = `sarung_wrap_${length.toFixed(3)}`;
  return getOrCreateGeometry(key, () => {
    const pts = [
      new THREE.Vector2(0.076, 0.02),
      new THREE.Vector2(0.088, -length * 0.35),
      new THREE.Vector2(0.084, -length * 0.85),
      new THREE.Vector2(0.078, -length * 0.98),
    ];
    const geo = new THREE.LatheGeometry(pts, 18);
    geo.scale(1.06, 1, 1.08);
    geo.computeVertexNormals();
    return geo;
  });
}

export function getMukenahSkirtSegmentGeometry(
  topRadius: number,
  bottomRadius: number,
  length: number
): THREE.BufferGeometry {
  const key = `mukenah_skirt_${topRadius.toFixed(3)}_${bottomRadius.toFixed(3)}_${length.toFixed(3)}`;
  return getOrCreateGeometry(key, () => {
    const pts = [
      new THREE.Vector2(topRadius, 0.025),
      new THREE.Vector2(
        THREE.MathUtils.lerp(topRadius, bottomRadius, 0.45),
        -length * 0.45
      ),
      new THREE.Vector2(bottomRadius, -length * 0.96),
      new THREE.Vector2(bottomRadius * 0.96, -length),
    ];
    const geo = new THREE.LatheGeometry(pts, 20);
    geo.scale(1.06, 1, 1.06);
    geo.computeVertexNormals();
    return geo;
  });
}

export function getSculptedFootGeometry(
  soleHeight: number
): THREE.BufferGeometry {
  const key = `foot_${soleHeight.toFixed(4)}`;
  return getOrCreateGeometry(key, () => {
    // Side silhouette profile (X = forward +Z after rotation, Y = vertical)
    const shape = new THREE.Shape();
    shape.moveTo(-0.042, -soleHeight);
    shape.lineTo(0.145, -soleHeight);
    shape.quadraticCurveTo(0.172, -soleHeight, 0.17, -soleHeight + 0.018);
    shape.quadraticCurveTo(0.13, -0.008, 0.042, 0.018);
    shape.quadraticCurveTo(0.0, 0.032, -0.036, 0.015);
    shape.quadraticCurveTo(-0.048, -0.018, -0.042, -soleHeight);

    const width = 0.072;
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: width,
      bevelEnabled: true,
      bevelThickness: 0.009,
      bevelSize: 0.008,
      bevelSegments: 3,
      curveSegments: 8,
    });

    // Center along depth before rotating
    geo.translate(0, 0, -width / 2);
    // Rotate so shape X -> +Z (forward toes), extruded Z -> X (foot width)
    geo.rotateY(-Math.PI / 2);

    // Clamp bottom sole strictly to y = -soleHeight
    geo.computeBoundingBox();
    if (geo.boundingBox) {
      const shiftY = -soleHeight - geo.boundingBox.min.y;
      geo.translate(0, shiftY, 0);
    }

    geo.computeVertexNormals();
    return geo;
  });
}

export function getHandPalmGeometry(
  handLength: number,
  includeFingers: boolean
): THREE.BufferGeometry {
  const key = `hand_${handLength.toFixed(3)}_${includeFingers ? "full" : "palm"}`;
  return getOrCreateGeometry(key, () => {
    const palmLen = includeFingers ? handLength : handLength * 0.56;
    const pts = [
      new THREE.Vector2(0.001, 0.005),
      new THREE.Vector2(0.028, -0.01),
      new THREE.Vector2(0.032, -palmLen * 0.45),
      new THREE.Vector2(
        includeFingers ? 0.025 : 0.029,
        -palmLen * 0.85
      ),
      new THREE.Vector2(0.001, -palmLen),
    ];
    const geo = new THREE.LatheGeometry(pts, 14);
    geo.scale(1.18, 1, 0.48);
    geo.computeVertexNormals();
    return geo;
  });
}

export function getFingerGeometry(
  length: number,
  radius: number
): THREE.BufferGeometry {
  const key = `finger_${length.toFixed(4)}_${radius.toFixed(4)}`;
  return getOrCreateGeometry(key, () => {
    const pts = [
      new THREE.Vector2(0.001, 0.003),
      new THREE.Vector2(radius, -0.002),
      new THREE.Vector2(radius * 0.9, -length * 0.65),
      new THREE.Vector2(radius * 0.68, -length * 0.95),
      new THREE.Vector2(0.001, -length),
    ];
    const geo = new THREE.LatheGeometry(pts, 10);
    geo.computeVertexNormals();
    return geo;
  });
}
