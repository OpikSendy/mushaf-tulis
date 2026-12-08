"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { ReadingAtmosphere } from "@/app/page";
import type { NatureSanctuaryEnv3DProps } from "@/types/mushaf3d";
import { SanctuaryFireflies3D } from "@/components/shared/SanctuaryFireflies3D";

// Session-level caches (never disposed on component unmount for React 19 StrictMode & tab switches)
const envGeometryCache = new Map<string, THREE.BufferGeometry>();
const terraceTextureCache = new Map<ReadingAtmosphere, THREE.CanvasTexture>();
const matTextureCache = new Map<
  ReadingAtmosphere,
  { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture }
>();

function getOrCreateEnvGeometry(
  key: string,
  factory: () => THREE.BufferGeometry,
): THREE.BufferGeometry {
  const existing = envGeometryCache.get(key);
  if (existing) {
    return existing;
  }
  const created = factory();
  envGeometryCache.set(key, created);
  return created;
}


interface EnvAtmospherePalette {
  skyBg: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  ambientIntensity: number;
  keyColor: string;
  keyIntensity: number;
  keyPos: [number, number, number];
  fillColor: string;
  fillIntensity: number;
  fillPos: [number, number, number];
  meadowColor: string;
  terraceRimColor: string;
  ringInlayColor: string;
  hillNearColor: string;
  hillFarColor: string;
  treeTrunkColor: string;
  canopyLightColor: string;
  canopyDeepColor: string;
  stoneColor: string;
  brassColor: string;
  waterColor: string;
  shoreColor: string;
}

const ENV_PALETTES: Record<ReadingAtmosphere, EnvAtmospherePalette> = {
  warm: {
    skyBg: "#EAE6DA",
    fogColor: "#E4E6DC",
    fogNear: 7.5,
    fogFar: 22,
    hemiSky: "#FFFDF6",
    hemiGround: "#C8BDA7",
    hemiIntensity: 0.9,
    ambientIntensity: 0.24,
    keyColor: "#FFF5DF",
    keyIntensity: 1.55,
    keyPos: [2.6, 4.1, 2.4],
    fillColor: "#DCE9DF",
    fillIntensity: 0.45,
    fillPos: [-2.2, 2.1, -1.8],
    meadowColor: "#BCC9B5",
    terraceRimColor: "#D6CBB7",
    ringInlayColor: "#C5B08B",
    hillNearColor: "#93A990",
    hillFarColor: "#AABAA6",
    treeTrunkColor: "#634C38",
    canopyLightColor: "#6B8A67",
    canopyDeepColor: "#537251",
    stoneColor: "#A8A399",
    brassColor: "#B88E4D",
    waterColor: "#3A6E74",
    shoreColor: "#C5B99F",
  },
  sepia: {
    skyBg: "#DFC39B",
    fogColor: "#D6B589",
    fogNear: 6.5,
    fogFar: 21,
    hemiSky: "#FFE5BA",
    hemiGround: "#9C7E5A",
    hemiIntensity: 0.78,
    ambientIntensity: 0.24,
    keyColor: "#FFCF87",
    keyIntensity: 1.68,
    keyPos: [2.7, 3.1, 1.9],
    fillColor: "#F5B86D",
    fillIntensity: 0.62,
    fillPos: [-2.8, 1.85, -2.5],
    meadowColor: "#B3966F",
    terraceRimColor: "#CBB492",
    ringInlayColor: "#B48E57",
    hillNearColor: "#8A6D4C",
    hillFarColor: "#A6865E",
    treeTrunkColor: "#513B2A",
    canopyLightColor: "#6E5E3E",
    canopyDeepColor: "#534832",
    stoneColor: "#9E8B74",
    brassColor: "#B38443",
    waterColor: "#47655A",
    shoreColor: "#AC8E69",
  },
  night: {
    skyBg: "#0F1714",
    fogColor: "#0F1714",
    fogNear: 7.0,
    fogFar: 24,
    hemiSky: "#3B4F47",
    hemiGround: "#0E1411",
    hemiIntensity: 0.58,
    ambientIntensity: 0.22,
    keyColor: "#CEDDF0",
    keyIntensity: 0.76,
    keyPos: [-2.2, 3.8, 1.9],
    fillColor: "#2C4538",
    fillIntensity: 0.36,
    fillPos: [2.4, 2.0, -2.0],
    meadowColor: "#141F1A",
    terraceRimColor: "#242D28",
    ringInlayColor: "#6B5A3E",
    hillNearColor: "#192620",
    hillFarColor: "#131D19",
    treeTrunkColor: "#241D17",
    canopyLightColor: "#1F3028",
    canopyDeepColor: "#16231D",
    stoneColor: "#303834",
    brassColor: "#C9A66B",
    waterColor: "#112B35",
    shoreColor: "#243028",
  },
};

let cachedWaterNormalMap: THREE.CanvasTexture | null = null;
function getWaterNormalTexture(): THREE.CanvasTexture {
  if (cachedWaterNormalMap) return cachedWaterNormalMap;

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const tau = Math.PI * 2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (x / size) * tau;
        const v = (y / size) * tau;
        const dx =
          Math.cos(u * 3 + v * 2) * 0.45 +
          Math.cos(u * 5 - v * 3) * 0.32 +
          Math.sin(u * 2 + v * 6) * 0.23;
        const dy =
          Math.sin(u * 2 + v * 4) * 0.45 +
          Math.sin(-u * 4 + v * 3) * 0.32 +
          Math.cos(u * 5 + v * 2) * 0.23;

        const idx = (y * size + x) * 4;
        data[idx + 0] = Math.round((dx * 0.28 + 0.5) * 255);
        data[idx + 1] = Math.round((dy * 0.28 + 0.5) * 255);
        data[idx + 2] = 246;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedWaterNormalMap = tex;
  return tex;
}

function getLakeWaterGeometry(): THREE.BufferGeometry {
  return getOrCreateEnvGeometry("env_lake_water_ring_360", () => {
    const geo = new THREE.RingGeometry(1.78, 8.6, 72);
    geo.rotateX(-Math.PI / 2);
    return geo;
  });
}

function getLakeShoreGeometry(): THREE.BufferGeometry {
  return getOrCreateEnvGeometry("env_lake_shore_ring_360", () => {
    const geo = new THREE.RingGeometry(1.68, 2.08, 64);
    geo.rotateX(-Math.PI / 2);
    return geo;
  });
}

function getTerraceStoneTexture(atmosphere: ReadingAtmosphere): THREE.CanvasTexture {
  const cached = terraceTextureCache.get(atmosphere);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  const base =
    atmosphere === "night"
      ? "#1D2621"
      : atmosphere === "sepia"
        ? "#DDD0B8"
        : "#E8DFCE";
  const joint =
    atmosphere === "night"
      ? "rgba(255, 255, 255, 0.045)"
      : "rgba(96, 78, 56, 0.085)";
  const fleckDark =
    atmosphere === "night" ? "rgba(0, 0, 0, 0.16)" : "rgba(110, 92, 68, 0.05)";
  const fleckLight =
    atmosphere === "night"
      ? "rgba(255, 244, 222, 0.03)"
      : "rgba(255, 253, 246, 0.24)";

  if (ctx) {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 480; i++) {
      const px = (i * 79) % size;
      const py = (i * 149) % size;
      ctx.fillStyle = i % 2 === 0 ? fleckDark : fleckLight;
      ctx.fillRect(px, py, 2 + (i % 6), 1.5);
    }

    ctx.strokeStyle = joint;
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
  tex.repeat.set(8, 8);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  terraceTextureCache.set(atmosphere, tex);
  return tex;
}

function getSanctuaryMatTextures(atmosphere: ReadingAtmosphere): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const cached = matTextureCache.get(atmosphere);
  if (cached) return cached;

  const w = 256;
  const h = 256;
  const isNight = atmosphere === "night";
  const isSepia = atmosphere === "sepia";

  const baseBg = isNight ? "#1A3828" : isSepia ? "#254C36" : "#24543A";
  const weaveLight = isNight
    ? "rgba(210, 195, 160, 0.08)"
    : "rgba(244, 236, 214, 0.12)";
  const borderGold = isNight ? "#A88A56" : "#C9A86A";
  const borderCream = isNight ? "#BEB5A2" : "#EDE4D0";

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = baseBg;
    ctx.fillRect(0, 0, w, h);

    for (let y = 0; y < h; y += 4) {
      ctx.fillStyle = weaveLight;
      ctx.fillRect(0, y, w, 1.5);
    }
    for (let x = 0; x < w; x += 6) {
      ctx.fillStyle = "rgba(8, 22, 14, 0.1)";
      ctx.fillRect(x, 0, 2, h);
    }

    ctx.strokeStyle = borderGold;
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.strokeStyle = borderCream;
    ctx.lineWidth = 2;
    ctx.strokeRect(22, 22, w - 44, h - 44);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext("2d");
  if (bCtx) {
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, w, h);
    bCtx.fillStyle = "#9C9C9C";
    for (let y = 0; y < h; y += 4) {
      bCtx.fillRect(0, y, w, 1.5);
    }
    bCtx.strokeStyle = "#C8C8C8";
    bCtx.lineWidth = 6;
    bCtx.strokeRect(12, 12, w - 24, h - 24);
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;
  bumpMap.needsUpdate = true;

  const pair = { map, bumpMap };
  matTextureCache.set(atmosphere, pair);
  return pair;
}

/**
 * Beveled woven Sanctuary mat with top surface strictly at y = 0.008 (>= 8mm anti-Z-fighting clearance).
 */
function getWovenMatGeometry(): THREE.BufferGeometry {
  return getOrCreateEnvGeometry("env_woven_mat_094_064_008", () => {
    const width = 0.94;
    const depth = 0.64;
    const thickness = 0.008;
    const hw = width / 2;
    const hd = depth / 2;
    const r = 0.036;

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

    const bevel = 0.0018;
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.002, thickness - bevel * 2),
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 8,
    });

    geo.rotateX(-Math.PI / 2);
    geo.computeBoundingBox();
    if (geo.boundingBox) {
      const minY = geo.boundingBox.min.y;
      const span = Math.max(0.0001, geo.boundingBox.max.y - minY);
      geo.translate(0, -minY, 0);
      geo.scale(1, thickness / span, 1);
    }

    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    if (pos && uv) {
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(
          i,
          THREE.MathUtils.clamp((pos.getX(i) + hw) / width, 0, 1),
          THREE.MathUtils.clamp((pos.getZ(i) + hd) / depth, 0, 1),
        );
      }
      uv.needsUpdate = true;
    }

    geo.computeVertexNormals();
    return geo;
  });
}

function getPavilionCurvedWallGeometry(): THREE.BufferGeometry {
  return getOrCreateEnvGeometry("env_pavilion_curved_wall", () => {
    const innerR = 2.58;
    const outerR = 2.74;
    const startA = Math.PI * 1.15;
    const endA = Math.PI * 1.85;

    const shape = new THREE.Shape();
    shape.absarc(0, 0, outerR, startA, endA, false);
    shape.absarc(0, 0, innerR, endA, startA, true);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.13,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 2,
      curveSegments: 24,
    });
    geo.rotateX(Math.PI / 2);
    geo.computeBoundingBox();
    if (geo.boundingBox) {
      geo.translate(0, -geo.boundingBox.min.y, 0);
    }
    geo.computeVertexNormals();
    return geo;
  });
}

function getHillSilhouetteGeometry(
  width: number,
  peakHeight: number,
  seedOffset: number,
): THREE.BufferGeometry {
  const key = `env_hill_${width.toFixed(1)}_${peakHeight.toFixed(2)}_${seedOffset.toFixed(2)}`;
  return getOrCreateEnvGeometry(key, () => {
    const hw = width / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, -0.2);
    shape.lineTo(-hw, 0.15);
    shape.bezierCurveTo(
      -hw * 0.55,
      peakHeight * (0.85 + seedOffset * 0.1),
      -hw * 0.18,
      peakHeight * 1.12,
      0,
      peakHeight * 0.88,
    );
    shape.bezierCurveTo(
      hw * 0.28,
      peakHeight * 0.62,
      hw * 0.65,
      peakHeight * (0.98 - seedOffset * 0.08),
      hw,
      0.12,
    );
    shape.lineTo(hw, -0.2);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.7,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.08,
      bevelSegments: 2,
      curveSegments: 16,
    });
    geo.translate(0, 0, -0.35);
    geo.computeVertexNormals();
    return geo;
  });
}

function getTreeTrunkGeometry(height: number): THREE.BufferGeometry {
  const key = `env_trunk_${height.toFixed(2)}`;
  return getOrCreateEnvGeometry(key, () => {
    const pts = [
      new THREE.Vector2(0.095, 0),
      new THREE.Vector2(0.068, height * 0.28),
      new THREE.Vector2(0.052, height * 0.68),
      new THREE.Vector2(0.036, height),
    ];
    const geo = new THREE.LatheGeometry(pts, 10);
    geo.computeVertexNormals();
    return geo;
  });
}

function getCypressCanopyGeometry(
  height: number,
  maxRadius: number,
): THREE.BufferGeometry {
  const key = `env_cypress_${height.toFixed(2)}_${maxRadius.toFixed(2)}`;
  return getOrCreateEnvGeometry(key, () => {
    const pts = [
      new THREE.Vector2(0.002, 0),
      new THREE.Vector2(maxRadius * 0.65, height * 0.08),
      new THREE.Vector2(maxRadius, height * 0.28),
      new THREE.Vector2(maxRadius * 0.86, height * 0.54),
      new THREE.Vector2(maxRadius * 0.55, height * 0.78),
      new THREE.Vector2(maxRadius * 0.22, height * 0.94),
      new THREE.Vector2(0.001, height),
    ];
    const geo = new THREE.LatheGeometry(pts, 14);
    geo.computeVertexNormals();
    return geo;
  });
}

function getDeciduousCanopyClusterGeometry(radius: number): THREE.BufferGeometry {
  const key = `env_canopy_cluster_${radius.toFixed(2)}`;
  return getOrCreateEnvGeometry(key, () => {
    const geo = new THREE.IcosahedronGeometry(radius, 2);
    const pos = geo.attributes.position;
    if (pos) {
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const ripple =
          1 +
          0.09 * Math.sin(vx * 6.2 + vz * 4.8) +
          0.06 * Math.cos(vy * 5.4);
        pos.setXYZ(i, vx * ripple, vy * ripple * 0.84, vz * ripple);
      }
      pos.needsUpdate = true;
    }
    geo.computeVertexNormals();
    return geo;
  });
}

function getGardenBoulderGeometry(radius: number): THREE.BufferGeometry {
  const key = `env_boulder_${radius.toFixed(2)}`;
  return getOrCreateEnvGeometry(key, () => {
    const geo = new THREE.IcosahedronGeometry(radius, 2);
    geo.scale(1.25, 0.62, 0.95);
    const pos = geo.attributes.position;
    if (pos) {
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const jitter = 1 + 0.08 * Math.sin(vx * 9 + vy * 7);
        pos.setXYZ(i, vx * jitter, Math.max(-radius * 0.45, vy * jitter), vz * jitter);
      }
      pos.needsUpdate = true;
    }
    geo.computeVertexNormals();
    return geo;
  });
}

function getCrescentMoonGeometry(): THREE.BufferGeometry {
  return getOrCreateEnvGeometry("env_crescent_moon", () => {
    const shape = new THREE.Shape();
    const R = 0.44;
    const r = 0.36;
    const offset = 0.19;

    // Outer arc from top cusp to bottom cusp going counter-clockwise on the left side
    const dx = (R * R - r * r + offset * offset) / (2 * offset);
    const yInt = Math.sqrt(Math.max(0.01, R * R - dx * dx));
    const outerStart = Math.atan2(yInt, dx);
    const outerEnd = Math.atan2(-yInt, dx);
    const innerStart = Math.atan2(-yInt, dx - offset);
    const innerEnd = Math.atan2(yInt, dx - offset);

    shape.absarc(0, 0, R, outerStart, outerEnd, false);
    shape.absarc(offset, 0, r, innerStart, innerEnd, true);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.04,
      bevelEnabled: false,
      curveSegments: 24,
    });
    geo.computeVertexNormals();
    return geo;
  });
}

function getStarfieldGeometry(): THREE.BufferGeometry {
  return getOrCreateEnvGeometry("env_night_starfield", () => {
    const starCount = 240;
    const positions = new Float32Array(starCount * 3);

    for (let i = 0; i < starCount; i++) {
      // Deterministic golden-spiral dome behind/above the sanctuary
      const t = (i + 0.5) / starCount;
      const theta = i * 2.3999632;
      const phi = 0.18 + t * 0.92;
      const r = 13.5 + (i % 5) * 0.85;

      const x = Math.cos(theta) * Math.cos(phi) * r;
      const y = 1.6 + Math.sin(phi) * r * 0.72;
      const z = -Math.abs(Math.sin(theta) * Math.cos(phi) * r) - 2.0;

      positions[i * 3 + 0] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geo;
  });
}

function getLanternPlinthGeometry(): THREE.BufferGeometry {
  return getOrCreateEnvGeometry("env_lantern_plinth", () => {
    const pts = [
      new THREE.Vector2(0.072, 0),
      new THREE.Vector2(0.072, 0.016),
      new THREE.Vector2(0.06, 0.024),
      new THREE.Vector2(0.056, 0.048),
      new THREE.Vector2(0.064, 0.056),
      new THREE.Vector2(0.001, 0.058),
    ];
    const geo = new THREE.LatheGeometry(pts, 12);
    geo.computeVertexNormals();
    return geo;
  });
}

function getLanternBrassBaseGeometry(): THREE.BufferGeometry {
  return getOrCreateEnvGeometry("env_lantern_brass_base", () => {
    const pts = [
      new THREE.Vector2(0.048, 0),
      new THREE.Vector2(0.05, 0.008),
      new THREE.Vector2(0.036, 0.022),
      new THREE.Vector2(0.044, 0.032),
      new THREE.Vector2(0.001, 0.034),
    ];
    const geo = new THREE.LatheGeometry(pts, 16);
    geo.computeVertexNormals();
    return geo;
  });
}

function getLanternGlassCoreGeometry(): THREE.BufferGeometry {
  return getOrCreateEnvGeometry("env_lantern_glass_core", () => {
    const pts = [
      new THREE.Vector2(0.001, 0.03),
      new THREE.Vector2(0.034, 0.034),
      new THREE.Vector2(0.044, 0.068),
      new THREE.Vector2(0.042, 0.112),
      new THREE.Vector2(0.032, 0.142),
      new THREE.Vector2(0.001, 0.146),
    ];
    const geo = new THREE.LatheGeometry(pts, 16);
    geo.computeVertexNormals();
    return geo;
  });
}

function getLanternBrassDomeGeometry(): THREE.BufferGeometry {
  return getOrCreateEnvGeometry("env_lantern_brass_dome", () => {
    const pts = [
      new THREE.Vector2(0.046, 0.14),
      new THREE.Vector2(0.05, 0.148),
      new THREE.Vector2(0.038, 0.168),
      new THREE.Vector2(0.024, 0.194),
      new THREE.Vector2(0.008, 0.214),
      new THREE.Vector2(0.012, 0.224),
      new THREE.Vector2(0.001, 0.242),
    ];
    const geo = new THREE.LatheGeometry(pts, 16);
    geo.computeVertexNormals();
    return geo;
  });
}

function getLanternStrutGeometry(): THREE.BufferGeometry {
  return getOrCreateEnvGeometry("env_lantern_strut", () => {
    return new THREE.CylinderGeometry(0.0026, 0.0026, 0.118, 6);
  });
}


function getCourtyardParapetGeometry(): THREE.BufferGeometry {
  return getOrCreateEnvGeometry("env_courtyard_parapet_124_136", () => {
    const innerR = 1.24;
    const outerR = 1.36;
    const startA = Math.PI * 1.18;
    const endA = Math.PI * 1.82;

    const shape = new THREE.Shape();
    shape.absarc(0, 0, outerR, startA, endA, false);
    shape.absarc(0, 0, innerR, endA, startA, true);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.088,
      bevelEnabled: true,
      bevelThickness: 0.009,
      bevelSize: 0.008,
      bevelSegments: 2,
      curveSegments: 28,
    });
    geo.rotateX(Math.PI / 2);
    geo.computeBoundingBox();
    if (geo.boundingBox) {
      geo.translate(0, -geo.boundingBox.min.y, 0);
    }
    geo.computeVertexNormals();
    return geo;
  });
}

function getCourtyardPlanterBowlGeometry(): THREE.BufferGeometry {
  return getOrCreateEnvGeometry("env_courtyard_planter_bowl", () => {
    const pts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.092, 0),
      new THREE.Vector2(0.096, 0.022),
      new THREE.Vector2(0.082, 0.042),
      new THREE.Vector2(0.118, 0.095),
      new THREE.Vector2(0.142, 0.145),
      new THREE.Vector2(0.15, 0.165),
      new THREE.Vector2(0.132, 0.172),
      new THREE.Vector2(0.122, 0.15),
      new THREE.Vector2(0.001, 0.142),
    ];
    const geo = new THREE.LatheGeometry(pts, 20);
    geo.computeVertexNormals();
    return geo;
  });
}

function getDwarfCypressGeometry(
  height: number,
  maxRadius: number,
): THREE.BufferGeometry {
  const key = `env_dwarf_cypress_${height.toFixed(2)}_${maxRadius.toFixed(2)}`;
  return getOrCreateEnvGeometry(key, () => {
    const pts = [
      new THREE.Vector2(0.002, 0),
      new THREE.Vector2(maxRadius * 0.72, height * 0.12),
      new THREE.Vector2(maxRadius, height * 0.34),
      new THREE.Vector2(maxRadius * 0.84, height * 0.6),
      new THREE.Vector2(maxRadius * 0.52, height * 0.82),
      new THREE.Vector2(maxRadius * 0.2, height * 0.95),
      new THREE.Vector2(0.001, height),
    ];
    const geo = new THREE.LatheGeometry(pts, 14);
    const pos = geo.attributes.position;
    if (pos) {
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const ang = Math.atan2(vz, vx);
        const flute = 1 + 0.075 * Math.sin(ang * 7 + vy * 14);
        pos.setXYZ(i, vx * flute, vy, vz * flute);
      }
      pos.needsUpdate = true;
    }
    geo.computeVertexNormals();
    return geo;
  });
}

function getOliveTuftGeometry(radius: number): THREE.BufferGeometry {
  const key = `env_olive_tuft_${radius.toFixed(2)}`;
  return getOrCreateEnvGeometry(key, () => {
    const geo = new THREE.IcosahedronGeometry(radius, 2);
    const pos = geo.attributes.position;
    if (pos) {
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const ripple =
          1 +
          0.11 * Math.sin(vx * 18 + vz * 14) +
          0.08 * Math.cos(vy * 16);
        pos.setXYZ(i, vx * ripple, vy * ripple * 0.88, vz * ripple);
      }
      pos.needsUpdate = true;
    }
    geo.computeVertexNormals();
    return geo;
  });
}

function SanctuaryCourtyardPlanter({
  position,
  stoneColor,
  rimColor,
  canopyLightColor,
  canopyDeepColor,
  planterGeo,
  tuftLargeGeo,
  tuftSmallGeo,
  cypressGeo,
  pebbleGeo,
}: {
  position: [number, number, number];
  stoneColor: string;
  rimColor: string;
  canopyLightColor: string;
  canopyDeepColor: string;
  planterGeo: THREE.BufferGeometry;
  tuftLargeGeo: THREE.BufferGeometry;
  tuftSmallGeo: THREE.BufferGeometry;
  cypressGeo: THREE.BufferGeometry;
  pebbleGeo: THREE.BufferGeometry;
}) {
  return (
    <group position={position} name="sanctuary-courtyard-planter">
      <mesh geometry={planterGeo} castShadow receiveShadow>
        <meshStandardMaterial color={rimColor} roughness={0.86} metalness={0.04} />
      </mesh>
      {/* Olive & dwarf cypress foliage tufts seated inside planter soil (y = 0.14m .. 0.48m) */}
      <mesh position={[0, 0.145, 0]} geometry={cypressGeo} castShadow receiveShadow>
        <meshStandardMaterial color={canopyDeepColor} roughness={0.88} />
      </mesh>
      <mesh position={[-0.065, 0.19, 0.045]} geometry={tuftLargeGeo} castShadow receiveShadow>
        <meshStandardMaterial color={canopyLightColor} roughness={0.9} />
      </mesh>
      <mesh position={[0.068, 0.185, 0.035]} geometry={tuftSmallGeo} castShadow receiveShadow>
        <meshStandardMaterial color={canopyDeepColor} roughness={0.9} />
      </mesh>
      <mesh position={[0.015, 0.21, -0.055]} geometry={tuftSmallGeo} castShadow receiveShadow>
        <meshStandardMaterial color={canopyLightColor} roughness={0.9} />
      </mesh>
      {/* Decorative river pebble accent beside planter foot */}
      <mesh
        position={[0.145, 0.022, 0.085]}
        scale={[0.28, 0.28, 0.28]}
        rotation={[0, 0.5, 0]}
        geometry={pebbleGeo}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color={stoneColor} roughness={0.92} />
      </mesh>
    </group>
  );
}

function SanctuaryLantern({
  position,
  stoneColor,
  brassColor,
  lightRef,
  coreMatRef,
}: {
  position: [number, number, number];
  stoneColor: string;
  brassColor: string;
  lightRef: React.RefObject<THREE.PointLight | null>;
  coreMatRef: React.RefObject<THREE.MeshStandardMaterial | null>;
}) {
  const plinthGeo = useMemo(() => getLanternPlinthGeometry(), []);
  const baseGeo = useMemo(() => getLanternBrassBaseGeometry(), []);
  const coreGeo = useMemo(() => getLanternGlassCoreGeometry(), []);
  const domeGeo = useMemo(() => getLanternBrassDomeGeometry(), []);
  const strutGeo = useMemo(() => getLanternStrutGeometry(), []);

  return (
    <group position={position} name="sanctuary-brass-lantern">
      {/* Carved stone pedestal base resting at y = 0.0 */}
      <mesh geometry={plinthGeo} castShadow receiveShadow>
        <meshStandardMaterial color={stoneColor} roughness={0.82} metalness={0.05} />
      </mesh>

      {/* Lantern assembly seated on pedestal top y = 0.056 */}
      <group position={[0, 0.056, 0]}>
        <mesh geometry={baseGeo} castShadow receiveShadow>
          <meshStandardMaterial color={brassColor} roughness={0.34} metalness={0.78} />
        </mesh>

        {/* Warm 3000K Amber Glow Core */}
        <mesh geometry={coreGeo}>
          <meshStandardMaterial
            ref={coreMatRef}
            color="#FFE0A3"
            emissive="#F4B259"
            emissiveIntensity={1.65}
            roughness={0.22}
          />
        </mesh>

        {/* 4 slender vertical brass ribs */}
        {[0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].map((ang) => (
          <mesh
            key={ang}
            position={[Math.cos(ang) * 0.044, 0.088, Math.sin(ang) * 0.044]}
            geometry={strutGeo}
            castShadow
          >
            <meshStandardMaterial color={brassColor} roughness={0.34} metalness={0.78} />
          </mesh>
        ))}

        <mesh geometry={domeGeo} castShadow>
          <meshStandardMaterial color={brassColor} roughness={0.32} metalness={0.8} />
        </mesh>

        <pointLight
          ref={lightRef}
          position={[0, 0.095, 0]}
          color="#FFD188"
          intensity={0.62}
          distance={2.6}
          decay={2}
        />
      </group>
    </group>
  );
}

export function NatureSanctuaryEnv3D({
  atmosphere,
  dimmed = false,
}: NatureSanctuaryEnv3DProps) {
  const palette = ENV_PALETTES[atmosphere];

  const terraceTex = useMemo(
    () => getTerraceStoneTexture(atmosphere),
    [atmosphere],
  );
  const matTextures = useMemo(
    () => getSanctuaryMatTextures(atmosphere),
    [atmosphere],
  );

  const wovenMatGeo = useMemo(() => getWovenMatGeometry(), []);
  const curvedWallGeo = useMemo(() => getPavilionCurvedWallGeometry(), []);
  const hillNearGeo = useMemo(() => getHillSilhouetteGeometry(16, 1.85, 0.4), []);
  const hillFarGeo = useMemo(() => getHillSilhouetteGeometry(22, 2.75, 0.8), []);
  const trunkTallGeo = useMemo(() => getTreeTrunkGeometry(1.15), []);
  const trunkMedGeo = useMemo(() => getTreeTrunkGeometry(0.85), []);
  const cypressTallGeo = useMemo(() => getCypressCanopyGeometry(2.15, 0.42), []);
  const cypressShortGeo = useMemo(() => getCypressCanopyGeometry(1.65, 0.34), []);
  const canopyLargeGeo = useMemo(() => getDeciduousCanopyClusterGeometry(0.66), []);
  const canopyMedGeo = useMemo(() => getDeciduousCanopyClusterGeometry(0.48), []);
  const boulderLargeGeo = useMemo(() => getGardenBoulderGeometry(0.24), []);
  const boulderSmallGeo = useMemo(() => getGardenBoulderGeometry(0.15), []);
  const courtyardParapetGeo = useMemo(() => getCourtyardParapetGeometry(), []);
  const planterBowlGeo = useMemo(() => getCourtyardPlanterBowlGeometry(), []);
  const dwarfCypressGeo = useMemo(() => getDwarfCypressGeometry(0.36, 0.095), []);
  const dwarfCypressTallGeo = useMemo(() => getDwarfCypressGeometry(0.58, 0.145), []);
  const oliveTuftLargeGeo = useMemo(() => getOliveTuftGeometry(0.088), []);
  const oliveTuftSmallGeo = useMemo(() => getOliveTuftGeometry(0.066), []);
  const crescentMoonGeo = useMemo(() => getCrescentMoonGeometry(), []);
  const starfieldGeo = useMemo(() => getStarfieldGeometry(), []);
  const lakeWaterGeo = useMemo(() => getLakeWaterGeometry(), []);
  const lakeShoreGeo = useMemo(() => getLakeShoreGeometry(), []);
  const waterNormalMap = useMemo(() => getWaterNormalTexture(), []);

  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const ambientLightRef = useRef<THREE.AmbientLight>(null);
  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const fillLightRef = useRef<THREE.DirectionalLight>(null);
  const lanternLight1Ref = useRef<THREE.PointLight>(null);
  const lanternLight2Ref = useRef<THREE.PointLight>(null);
  const lanternCore1Ref = useRef<THREE.MeshStandardMaterial>(null);
  const lanternCore2Ref = useRef<THREE.MeshStandardMaterial>(null);

  const dimMixRef = useRef<number>(dimmed ? 1 : 0);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const targetDim = dimmed ? 1 : 0;
    const dimMix = THREE.MathUtils.damp(dimMixRef.current, targetDim, 6.5, delta);
    dimMixRef.current = dimMix;

    // ~42% light intensity reduction when dimmed so lifted ayat overlay stands out
    const lightScale = 1 - 0.42 * dimMix;

    if (hemiLightRef.current) {
      hemiLightRef.current.intensity = palette.hemiIntensity * lightScale;
    }
    if (ambientLightRef.current) {
      ambientLightRef.current.intensity = palette.ambientIntensity * lightScale;
    }
    if (keyLightRef.current) {
      keyLightRef.current.intensity = palette.keyIntensity * lightScale;
    }
    if (fillLightRef.current) {
      fillLightRef.current.intensity = palette.fillIntensity * lightScale;
    }

    const elapsed = state.clock.elapsedTime;

    // Gentle breeze ripple drift across the lake surface (zero allocation)
    waterNormalMap.offset.set(
      (elapsed * 0.016) % 1,
      (Math.sin(elapsed * 0.22) * 0.025 + elapsed * 0.008) % 1,
    );

    if (atmosphere === "night") {
      const flicker = 1 + Math.sin(elapsed * 2.4) * 0.045;
      const lanternScale = lightScale * flicker;
      if (lanternLight1Ref.current) {
        lanternLight1Ref.current.intensity = 0.62 * lanternScale;
      }
      if (lanternLight2Ref.current) {
        lanternLight2Ref.current.intensity = 0.62 * lanternScale;
      }
      const coreGlow = 1.65 * (1 - 0.35 * dimMix) * flicker;
      if (lanternCore1Ref.current) {
        lanternCore1Ref.current.emissiveIntensity = coreGlow;
      }
      if (lanternCore2Ref.current) {
        lanternCore2Ref.current.emissiveIntensity = coreGlow;
      }
    }
  });

  return (
    <group name="nature-sanctuary-env-3d">
      <color attach="background" args={[palette.skyBg]} />
      <fog attach="fog" args={[palette.fogColor, palette.fogNear, palette.fogFar]} />

      {/* Sanctuary Architectural & Nature Lighting */}
      <hemisphereLight
        ref={hemiLightRef}
        args={[palette.hemiSky, palette.hemiGround, palette.hemiIntensity]}
      />
      <ambientLight ref={ambientLightRef} intensity={palette.ambientIntensity} />

      <directionalLight
        ref={keyLightRef}
        position={palette.keyPos}
        intensity={palette.keyIntensity}
        color={palette.keyColor}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.012}
        shadow-camera-near={0.5}
        shadow-camera-far={12}
        shadow-camera-left={-1.6}
        shadow-camera-right={1.6}
        shadow-camera-top={1.6}
        shadow-camera-bottom={-1.6}
      />

      <directionalLight
        ref={fillLightRef}
        position={palette.fillPos}
        intensity={palette.fillIntensity}
        color={palette.fillColor}
      />

      {/* Central Island Stone Pavilion Terrace — top surface strictly at y = 0.0 */}
      <mesh position={[0, -0.025, 0]} receiveShadow>
        <cylinderGeometry args={[1.65, 1.76, 0.05, 64]} />
        <meshStandardMaterial
          map={terraceTex}
          roughness={0.86}
          metalness={0.04}
        />
      </mesh>

      {/* Outer Island Step & Surrounding Nature Meadow / Lakebed */}
      <mesh position={[0, -0.042, 0]} receiveShadow>
        <cylinderGeometry args={[1.82, 1.94, 0.035, 64]} />
        <meshStandardMaterial
          color={palette.terraceRimColor}
          roughness={0.9}
          metalness={0.03}
        />
      </mesh>

      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.078, 0]}
        receiveShadow
      >
        <circleGeometry args={[24, 48]} />
        <meshStandardMaterial
          color={palette.meadowColor}
          roughness={0.95}
          metalness={0.01}
        />
      </mesh>

      {/* Subtle Perimeter Brass/Travertine Terrace Inlay Ring (y = 0.009) */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.009, 0]}
        receiveShadow
      >
        <ringGeometry args={[0.92, 0.955, 64]} />
        <meshStandardMaterial
          color={palette.ringInlayColor}
          roughness={0.55}
          metalness={0.18}
        />
      </mesh>

      {/* Beveled Woven Sanctuary Mat under the Rekal (top surface strictly at y = 0.008) */}
      <mesh geometry={wovenMatGeo} position={[0, 0, 0.02]} receiveShadow>
        <meshStandardMaterial
          map={matTextures.map}
          bumpMap={matTextures.bumpMap}
          bumpScale={0.0025}
          roughness={0.88}
          metalness={0.02}
        />
      </mesh>

      {/* Low Carved Stone Courtyard Parapet framing the upper Sanctuary arc (r = 1.24..1.36m) */}
      <mesh geometry={courtyardParapetGeo} position={[0, 0, 0]} castShadow receiveShadow>
        <meshStandardMaterial
          color={palette.terraceRimColor}
          roughness={0.88}
          metalness={0.03}
        />
      </mesh>

      {/* Sculpted Courtyard Planters, Olive-Cypress Foliage & Stones in Warm & Sepia */}
      {atmosphere !== "night" && (
        <group name="day-courtyard-garden-framing">
          <SanctuaryCourtyardPlanter
            position={[-0.82, 0, -0.88]}
            stoneColor={palette.stoneColor}
            rimColor={palette.terraceRimColor}
            canopyLightColor={palette.canopyLightColor}
            canopyDeepColor={palette.canopyDeepColor}
            planterGeo={planterBowlGeo}
            tuftLargeGeo={oliveTuftLargeGeo}
            tuftSmallGeo={oliveTuftSmallGeo}
            cypressGeo={dwarfCypressGeo}
            pebbleGeo={boulderSmallGeo}
          />
          <SanctuaryCourtyardPlanter
            position={[0.82, 0, -0.88]}
            stoneColor={palette.stoneColor}
            rimColor={palette.terraceRimColor}
            canopyLightColor={palette.canopyLightColor}
            canopyDeepColor={palette.canopyDeepColor}
            planterGeo={planterBowlGeo}
            tuftLargeGeo={oliveTuftLargeGeo}
            tuftSmallGeo={oliveTuftSmallGeo}
            cypressGeo={dwarfCypressGeo}
            pebbleGeo={boulderSmallGeo}
          />

          {/* Outer Courtyard Dwarf Cypress & Olive Shrubs framing upper-left / upper-right */}
          <group position={[-1.12, 0, -1.04]} name="courtyard-cypress-left">
            <mesh position={[0, 0.03, 0]} geometry={dwarfCypressTallGeo} castShadow receiveShadow>
              <meshStandardMaterial color={palette.canopyDeepColor} roughness={0.88} />
            </mesh>
            <mesh position={[0.11, 0.08, 0.06]} geometry={oliveTuftLargeGeo} castShadow receiveShadow>
              <meshStandardMaterial color={palette.canopyLightColor} roughness={0.9} />
            </mesh>
            <mesh
              position={[0.18, 0.025, 0.14]}
              scale={[0.42, 0.42, 0.42]}
              rotation={[0, 0.6, 0]}
              geometry={boulderSmallGeo}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial color={palette.stoneColor} roughness={0.92} />
            </mesh>
          </group>

          <group position={[1.12, 0, -1.04]} name="courtyard-cypress-right">
            <mesh position={[0, 0.03, 0]} geometry={dwarfCypressTallGeo} castShadow receiveShadow>
              <meshStandardMaterial color={palette.canopyDeepColor} roughness={0.88} />
            </mesh>
            <mesh position={[-0.11, 0.08, 0.06]} geometry={oliveTuftLargeGeo} castShadow receiveShadow>
              <meshStandardMaterial color={palette.canopyLightColor} roughness={0.9} />
            </mesh>
            <mesh
              position={[-0.18, 0.025, 0.14]}
              scale={[0.42, 0.42, 0.42]}
              rotation={[0, -0.4, 0]}
              geometry={boulderSmallGeo}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial color={palette.stoneColor} roughness={0.92} />
            </mesh>
          </group>

          {/* Subtle Olive Tufts & River Stones nestled behind the curved parapet */}
          <group position={[-0.56, 0, -1.26]}>
            <mesh position={[0, 0.08, 0]} geometry={oliveTuftLargeGeo} castShadow receiveShadow>
              <meshStandardMaterial color={palette.canopyLightColor} roughness={0.9} />
            </mesh>
            <mesh position={[0.1, 0.06, 0.03]} geometry={oliveTuftSmallGeo} castShadow receiveShadow>
              <meshStandardMaterial color={palette.canopyDeepColor} roughness={0.9} />
            </mesh>
            <mesh
              position={[-0.11, 0.024, 0.11]}
              scale={[0.36, 0.36, 0.36]}
              geometry={boulderSmallGeo}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial color={palette.stoneColor} roughness={0.92} />
            </mesh>
          </group>

          <group position={[0.56, 0, -1.26]}>
            <mesh position={[0, 0.08, 0]} geometry={oliveTuftLargeGeo} castShadow receiveShadow>
              <meshStandardMaterial color={palette.canopyLightColor} roughness={0.9} />
            </mesh>
            <mesh position={[-0.1, 0.06, 0.03]} geometry={oliveTuftSmallGeo} castShadow receiveShadow>
              <meshStandardMaterial color={palette.canopyDeepColor} roughness={0.9} />
            </mesh>
            <mesh
              position={[0.11, 0.024, 0.11]}
              scale={[0.36, 0.36, 0.36]}
              geometry={boulderSmallGeo}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial color={palette.stoneColor} roughness={0.92} />
            </mesh>
          </group>
        </group>
      )}

      {/* Garden Boulders nestled along central island shoreline */}
      <mesh
        geometry={boulderLargeGeo}
        position={[-1.58, -0.02, -0.92]}
        rotation={[0, 0.4, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color={palette.stoneColor} roughness={0.92} />
      </mesh>
      <mesh
        geometry={boulderSmallGeo}
        position={[-1.42, -0.03, -1.14]}
        rotation={[0, -0.5, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color={palette.stoneColor} roughness={0.92} />
      </mesh>
      <mesh
        geometry={boulderLargeGeo}
        position={[1.6, -0.02, -0.9]}
        rotation={[0, -0.7, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color={palette.stoneColor} roughness={0.92} />
      </mesh>

      {/* Sculpted Sanctuary Cypress & Layered Canopy Trees on the Far Lakeshore */}
      <group position={[-4.8, -0.07, -7.8]} name="sanctuary-tree-left-1">
        <mesh position={[0, 0, 0]} geometry={trunkMedGeo} castShadow>
          <meshStandardMaterial color={palette.treeTrunkColor} roughness={0.92} />
        </mesh>
        <mesh position={[0, 0.45, 0]} geometry={cypressTallGeo} castShadow>
          <meshStandardMaterial color={palette.canopyDeepColor} roughness={0.86} />
        </mesh>
      </group>

      <group position={[4.9, -0.07, -7.9]} name="sanctuary-tree-right-1">
        <mesh position={[0, 0, 0]} geometry={trunkMedGeo} castShadow>
          <meshStandardMaterial color={palette.treeTrunkColor} roughness={0.92} />
        </mesh>
        <mesh position={[0, 0.42, 0]} geometry={cypressTallGeo} castShadow>
          <meshStandardMaterial color={palette.canopyDeepColor} roughness={0.86} />
        </mesh>
      </group>

      <group position={[-6.4, -0.07, -6.4]} name="sanctuary-tree-left-2">
        <mesh geometry={trunkTallGeo} castShadow>
          <meshStandardMaterial color={palette.treeTrunkColor} roughness={0.92} />
        </mesh>
        <mesh position={[0, 1.32, 0]} geometry={canopyLargeGeo} castShadow>
          <meshStandardMaterial color={palette.canopyLightColor} roughness={0.88} />
        </mesh>
        <mesh position={[-0.36, 1.1, 0.14]} geometry={canopyMedGeo} castShadow>
          <meshStandardMaterial color={palette.canopyDeepColor} roughness={0.88} />
        </mesh>
        <mesh position={[0.32, 1.15, -0.12]} geometry={canopyMedGeo} castShadow>
          <meshStandardMaterial color={palette.canopyLightColor} roughness={0.88} />
        </mesh>
      </group>

      <group position={[6.5, -0.07, -6.6]} name="sanctuary-tree-right-2">
        <mesh geometry={trunkTallGeo} castShadow>
          <meshStandardMaterial color={palette.treeTrunkColor} roughness={0.92} />
        </mesh>
        <mesh position={[0, 1.28, 0]} geometry={canopyLargeGeo} castShadow>
          <meshStandardMaterial color={palette.canopyLightColor} roughness={0.88} />
        </mesh>
        <mesh position={[0.35, 1.08, 0.1]} geometry={canopyMedGeo} castShadow>
          <meshStandardMaterial color={palette.canopyDeepColor} roughness={0.88} />
        </mesh>
      </group>

      <group position={[-2.1, -0.07, -8.8]} name="sanctuary-cypress-mid-left">
        <mesh position={[0, 0.2, 0]} geometry={cypressShortGeo}>
          <meshStandardMaterial color={palette.canopyLightColor} roughness={0.88} />
        </mesh>
      </group>

      <group position={[2.3, -0.07, -8.9]} name="sanctuary-cypress-mid-right">
        <mesh position={[0, 0.2, 0]} geometry={cypressShortGeo}>
          <meshStandardMaterial color={palette.canopyDeepColor} roughness={0.88} />
        </mesh>
      </group>

      {/* 360-Degree Calm Lake Surrounding the Central Island Terrace */}
      <group position={[0, 0, 0]} name="sanctuary-calm-lake">
        {/* Shallow Submerged Stone Ring Around Central Island */}
        <mesh position={[0, -0.056, 0]} geometry={lakeShoreGeo} receiveShadow>
          <meshStandardMaterial color={palette.shoreColor} roughness={0.94} />
        </mesh>

        {/* Animated Water Surface Surrounding the Central Circle */}
        <mesh position={[0, -0.036, 0]} geometry={lakeWaterGeo} receiveShadow>
          <meshPhysicalMaterial
            color={palette.waterColor}
            normalMap={waterNormalMap}
            normalScale={[0.28, 0.28]}
            roughness={0.08}
            metalness={0.14}
            clearcoat={0.96}
            clearcoatRoughness={0.07}
            reflectivity={0.94}
            transparent
            opacity={0.92}
          />
        </mesh>
      </group>

      {/* Distant Layered Rolling Hills */}
      <mesh position={[-1.4, -0.15, -8.4]} geometry={hillNearGeo}>
        <meshStandardMaterial color={palette.hillNearColor} roughness={0.94} />
      </mesh>
      <mesh position={[2.2, -0.2, -11.8]} geometry={hillFarGeo}>
        <meshStandardMaterial color={palette.hillFarColor} roughness={0.96} />
      </mesh>

      {/* Theme-specific Atmospheric Fireflies (Sepia + Night Emerald & Gold) */}
      <SanctuaryFireflies3D
        atmosphere={atmosphere}
        count={48}
        radiusMin={0.44}
        radiusMax={1.85}
        heightMin={0.16}
        heightMax={1.05}
        centerZ={-0.18}
        dimmed={dimmed}
      />

      {atmosphere === "night" && (
        <group name="night-sky-and-lanterns">
          {/* Subtle Starfield */}
          <points geometry={starfieldGeo} frustumCulled={false}>
            <pointsMaterial
              color="#F2E9D2"
              size={0.075}
              sizeAttenuation
              transparent
              opacity={0.78}
              fog={false}
              depthWrite={false}
            />
          </points>

          {/* Sculpted Crescent Moon in Upper-Back Sky */}
          <mesh
            position={[-2.6, 4.1, -11.2]}
            rotation={[0, 0.12, -0.25]}
            geometry={crescentMoonGeo}
          >
            <meshBasicMaterial color="#F7ECD1" fog={false} />
          </mesh>

          {/* Two Non-Boxy Carved Sanctuary Brass Lanterns Flanking the Terrace */}
          <SanctuaryLantern
            position={[-0.58, 0, -0.48]}
            stoneColor={palette.stoneColor}
            brassColor={palette.brassColor}
            lightRef={lanternLight1Ref}
            coreMatRef={lanternCore1Ref}
          />
          <SanctuaryLantern
            position={[0.58, 0, -0.48]}
            stoneColor={palette.stoneColor}
            brassColor={palette.brassColor}
            lightRef={lanternLight2Ref}
            coreMatRef={lanternCore2Ref}
          />
        </group>
      )}
    </group>
  );
}
