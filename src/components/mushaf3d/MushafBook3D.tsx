"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import type { ReadingAtmosphere } from "@/app/page";
import {
  MushafPageTextureCache,
  hitTestAyatUV,
  renderMushafPageTexture,
  resolveArabicFontFamily,
} from "@/lib/mushaf3dTextures";
import {
  MUSHAF_3D_DIMENSIONS,
  REKAL_DIMENSIONS,
  type MushafBook3DProps,
  type MushafPageTextureData,
} from "@/types/mushaf3d";
import type { MushafPageData } from "@/types/quran";

const OPENING_DURATION_SEC = 0.45;
const FLIP_DURATION_SEC = 0.55;
const PAGE_SEGMENTS_X = 24;
const PAGE_SEGMENTS_Z = 4;

const SCRATCH_COLOR = new THREE.Color();

interface BookThemePalette {
  leatherPrimary: string;
  leatherSecondary: string;
  goldFoil: string;
  parchmentEdge: string;
  ribbonEmerald: string;
  pageTint: string;
  pageEmissive: number;
}

const BOOK_PALETTES: Record<ReadingAtmosphere, BookThemePalette> = {
  warm: {
    leatherPrimary: "#2B3E31",
    leatherSecondary: "#223227",
    goldFoil: "#C9A55E",
    parchmentEdge: "#EDE4D0",
    ribbonEmerald: "#1B6B46",
    pageTint: "#FFFFFF",
    pageEmissive: 0.14,
  },
  sepia: {
    leatherPrimary: "#3E3127",
    leatherSecondary: "#30251D",
    goldFoil: "#C29952",
    parchmentEdge: "#E5D8BF",
    ribbonEmerald: "#1F5D40",
    pageTint: "#FFFFFF",
    pageEmissive: 0.16,
  },
  night: {
    leatherPrimary: "#1D2A22",
    leatherSecondary: "#151F19",
    goldFoil: "#B8934E",
    parchmentEdge: "#B9B09C",
    ribbonEmerald: "#20724B",
    pageTint: "#FFFFFF",
    pageEmissive: 0.28,
  },
};

// Session-shared geometry & micro-texture caches (static shapes only)
const staticGeometryCache = new Map<string, THREE.BufferGeometry>();
let cachedLeatherBumpTexture: THREE.CanvasTexture | null = null;
let cachedPageEdgeTexture: THREE.CanvasTexture | null = null;

function getLeatherBumpTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  if (cachedLeatherBumpTexture) return cachedLeatherBumpTexture;

  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 1400; i++) {
      const px = (i * 73) % size;
      const py = (i * 137) % size;
      const shade = i % 3 === 0 ? "#666666" : i % 3 === 1 ? "#969696" : "#747474";
      ctx.fillStyle = shade;
      ctx.fillRect(px, py, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 4);
  tex.needsUpdate = true;
  cachedLeatherBumpTexture = tex;
  return tex;
}

function getPageEdgeTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  if (cachedPageEdgeTexture) return cachedPageEdgeTexture;

  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#EFE6D4";
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 3) {
      ctx.fillStyle =
        y % 6 === 0 ? "rgba(130, 108, 76, 0.28)" : "rgba(255, 252, 245, 0.35)";
      ctx.fillRect(0, y, size, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 3);
  tex.needsUpdate = true;
  cachedPageEdgeTexture = tex;
  return tex;
}

function createRoundedRectShape(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  radius: number,
): THREE.Shape {
  const shape = new THREE.Shape();
  const w = maxX - minX;
  const h = maxY - minY;
  const r = Math.min(radius, w * 0.45, h * 0.45);

  shape.moveTo(minX + r, minY);
  shape.lineTo(maxX - r, minY);
  shape.quadraticCurveTo(maxX, minY, maxX, minY + r);
  shape.lineTo(maxX, maxY - r);
  shape.quadraticCurveTo(maxX, maxY, maxX - r, maxY);
  shape.lineTo(minX + r, maxY);
  shape.quadraticCurveTo(minX, maxY, minX, maxY - r);
  shape.lineTo(minX, minY + r);
  shape.quadraticCurveTo(minX, minY, minX + r, minY);
  shape.closePath();
  return shape;
}

/**
 * Beveled hardcover board geometry in wing-local space:
 * - y_wing in [coverClearanceY, coverClearanceY + coverThickness] = [0.002, 0.010]
 * - x_wing in [0.008, 0.283] (right) or [-0.283, -0.008] (left)
 * - z in [-0.1905, +0.1905]
 */
function getCoverBoardGeometry(side: "right" | "left"): THREE.BufferGeometry {
  const key = `cover-board:${side}`;
  const cached = staticGeometryCache.get(key);
  if (cached) return cached;

  const {
    pageWidth,
    pageHeight,
    coverOverhang,
    coverInnerMargin,
    coverThickness,
    coverClearanceY,
    gutterGapHalf,
  } = MUSHAF_3D_DIMENSIONS;

  const bevelSize = 0.0014;
  const bevelThickness = 0.0012;
  const innerX = coverInnerMargin;
  const outerX = gutterGapHalf + pageWidth + coverOverhang;
  const halfZ = pageHeight / 2 + coverOverhang;

  // Under rotateX(-PI/2): shape (x, y) -> (x, +z_extrude, -y)
  const xMin = (side === "right" ? innerX : -outerX) + bevelSize;
  const xMax = (side === "right" ? outerX : -innerX) - bevelSize;
  const yMin = -halfZ + bevelSize;
  const yMax = halfZ - bevelSize;

  const shape = createRoundedRectShape(xMin, xMax, yMin, yMax, 0.005);
  const extrudeDepth = Math.max(0.001, coverThickness - bevelThickness * 2);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 3,
    curveSegments: 8,
  });

  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    const shiftY = coverClearanceY - geo.boundingBox.min.y;
    geo.translate(0, shiftY, 0);
  }
  geo.computeVertexNormals();

  staticGeometryCache.set(key, geo);
  return geo;
}

/**
 * Gold border trim frame sitting cleanly along the top perimeter of the hardcover.
 */
function getCoverGoldTrimGeometry(side: "right" | "left"): THREE.BufferGeometry {
  const key = `cover-gold-trim:${side}`;
  const cached = staticGeometryCache.get(key);
  if (cached) return cached;

  const {
    pageWidth,
    pageHeight,
    coverOverhang,
    coverInnerMargin,
    coverThickness,
    coverClearanceY,
    gutterGapHalf,
  } = MUSHAF_3D_DIMENSIONS;

  const innerX = coverInnerMargin + 0.003;
  const outerX = gutterGapHalf + pageWidth + coverOverhang - 0.003;
  const halfZ = pageHeight / 2 + coverOverhang - 0.003;
  const rimWidth = 0.0032;

  const oMinX = side === "right" ? innerX : -outerX;
  const oMaxX = side === "right" ? outerX : -innerX;
  const shape = createRoundedRectShape(oMinX, oMaxX, -halfZ, halfZ, 0.004);

  const hole = new THREE.Path();
  const hMinX = oMinX + rimWidth;
  const hMaxX = oMaxX - rimWidth;
  const hMinY = -halfZ + rimWidth;
  const hMaxY = halfZ - rimWidth;
  hole.moveTo(hMinX, hMinY);
  hole.lineTo(hMaxX, hMinY);
  hole.lineTo(hMaxX, hMaxY);
  hole.lineTo(hMinX, hMaxY);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.0008,
    bevelEnabled: false,
    curveSegments: 6,
  });

  geo.rotateX(-Math.PI / 2);
  geo.translate(0, coverClearanceY + coverThickness - 0.0002, 0);
  geo.computeVertexNormals();

  staticGeometryCache.set(key, geo);
  return geo;
}

/**
 * Curved leather spine arc centered in spine-local space (placed at [0, pivotY + 0.008, 0]).
 */
function getCurvedSpineGeometry(): THREE.BufferGeometry {
  const key = "spine-arc";
  const cached = staticGeometryCache.get(key);
  if (cached) return cached;

  const { pageHeight, coverOverhang } = MUSHAF_3D_DIMENSIONS;
  const halfZ = pageHeight / 2 + coverOverhang;
  const centerY = 0.008;
  const innerR = 0.0115;
  const outerR = 0.0162;
  const startAngle = -Math.PI * 0.78;
  const endAngle = -Math.PI * 0.22;

  const shape = new THREE.Shape();
  shape.absarc(0, centerY, outerR, startAngle, endAngle, false);
  shape.absarc(0, centerY, innerR, endAngle, startAngle, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: halfZ * 2,
    bevelEnabled: true,
    bevelThickness: 0.0008,
    bevelSize: 0.0005,
    bevelSegments: 2,
    curveSegments: 20,
  });

  geo.translate(0, 0, -halfZ);
  geo.computeVertexNormals();

  staticGeometryCache.set(key, geo);
  return geo;
}

/**
 * Thin curved gold foil accent rib along the outer spine curve.
 */
function getSpineGoldBandGeometry(): THREE.BufferGeometry {
  const key = "spine-gold-band";
  const cached = staticGeometryCache.get(key);
  if (cached) return cached;

  const centerY = 0.008;
  const innerR = 0.0158;
  const outerR = 0.0172;
  const startAngle = -Math.PI * 0.77;
  const endAngle = -Math.PI * 0.23;

  const shape = new THREE.Shape();
  shape.absarc(0, centerY, outerR, startAngle, endAngle, false);
  shape.absarc(0, centerY, innerR, endAngle, startAngle, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.0045,
    bevelEnabled: false,
    curveSegments: 20,
  });

  geo.translate(0, 0, -0.00225);
  geo.computeVertexNormals();

  staticGeometryCache.set(key, geo);
  return geo;
}

const STACK_STEPS = 24;

function getPageStackThickness(thicknessStep: number): number {
  const clampedStep = Math.max(0, Math.min(STACK_STEPS, Math.round(thicknessStep)));
  return (
    MUSHAF_3D_DIMENSIONS.pageStackThickness *
    (0.14 + 0.86 * (clampedStep / STACK_STEPS))
  );
}

/**
 * Realistic tiered beveled parchment page stack block:
 * - x_wing in [0.020, 0.275] (right) or [-0.275, -0.020] (left)
 * - y_wing starts at 0.010 with thickness scaling realistically from ~14% (thin) to 100% (thick)
 */
function getPageStackGeometry(
  side: "right" | "left",
  thicknessStep: number,
): THREE.BufferGeometry {
  const clampedStep = Math.max(0, Math.min(STACK_STEPS, Math.round(thicknessStep)));
  const key = `page-stack-v2:${side}:${clampedStep}`;
  const cached = staticGeometryCache.get(key);
  if (cached) return cached;

  const {
    pageWidth,
    pageHeight,
    coverClearanceY,
    coverThickness,
    gutterGapHalf,
  } = MUSHAF_3D_DIMENSIONS;

  const baseY = coverClearanceY + coverThickness; // 0.010
  const totalThickness = getPageStackThickness(clampedStep);
  const halfZ = pageHeight / 2;

  const tierCount = 3;
  const tierHeight = totalThickness / tierCount;
  const geometries: THREE.BufferGeometry[] = [];

  for (let tier = 0; tier < tierCount; tier++) {
    const outerInset = (tierCount - 1 - tier) * 0.0011;
    const innerEdge = gutterGapHalf + outerInset * 0.4;
    const outerEdge = gutterGapHalf + pageWidth - outerInset;
    const zExtent = halfZ - outerInset * 0.6;

    const xMin = side === "right" ? innerEdge : -outerEdge;
    const xMax = side === "right" ? outerEdge : -innerEdge;

    const shape = createRoundedRectShape(
      xMin,
      xMax,
      -zExtent,
      zExtent,
      0.0022,
    );
    const tierGeo = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.0005, tierHeight - 0.0002),
      bevelEnabled: true,
      bevelThickness: 0.00012,
      bevelSize: 0.00025,
      bevelSegments: 1,
      curveSegments: 4,
    });
    tierGeo.rotateX(-Math.PI / 2);
    tierGeo.computeBoundingBox();
    if (tierGeo.boundingBox) {
      const targetMinY = baseY + tier * tierHeight;
      tierGeo.translate(0, targetMinY - tierGeo.boundingBox.min.y, 0);
    }
    geometries.push(tierGeo);
  }

  // Merge the 3 tiered slabs manually into a single BufferGeometry
  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of geometries) {
    const nonIndexed = g.index ? g.toNonIndexed() : g;
    totalVerts += nonIndexed.attributes.position.count;
    totalIndices += nonIndexed.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let vOffset = 0;
  for (const g of geometries) {
    const nonIndexed = g.index ? g.toNonIndexed() : g;
    nonIndexed.computeVertexNormals();
    const pos = nonIndexed.attributes.position;
    const norm = nonIndexed.attributes.normal;
    const uv = nonIndexed.attributes.uv;

    positions.set(pos.array as Float32Array, vOffset * 3);
    normals.set(norm.array as Float32Array, vOffset * 3);
    if (uv) {
      uvs.set(uv.array as Float32Array, vOffset * 2);
    }
    vOffset += pos.count;
    if (nonIndexed !== g) nonIndexed.dispose();
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  merged.setDrawRange(0, totalIndices);

  staticGeometryCache.set(key, merged);
  return merged;
}

/**
 * Guarded CatmullRomCurve3 builder: filters non-finite points, deduplicates
 * adjacent points, requires >= 2 unique points, and validates getPointAt().
 */
function buildGuardedCatmullRomCurve(
  points: ReadonlyArray<readonly [number, number, number]>,
): THREE.CatmullRomCurve3 | null {
  const unique: THREE.Vector3[] = [];
  for (const p of points) {
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1]) || !Number.isFinite(p[2])) {
      continue;
    }
    const prev = unique[unique.length - 1];
    if (
      prev &&
      Math.hypot(p[0] - prev.x, p[1] - prev.y, p[2] - prev.z) < 1e-4
    ) {
      continue;
    }
    unique.push(new THREE.Vector3(p[0], p[1], p[2]));
  }

  if (unique.length < 2) return null;
  const curve = new THREE.CatmullRomCurve3(unique, false, "catmullrom", 0.35);
  const startSample = curve.getPointAt(0);
  const endSample = curve.getPointAt(1);
  if (!startSample || !endSample) return null;
  return curve;
}

function getRibbonGeometry(mode: "right" | "left" | "spine"): THREE.BufferGeometry {
  const key = `ribbon:${mode}`;
  const cached = staticGeometryCache.get(key);
  if (cached) return cached;

  const { pageHeight } = MUSHAF_3D_DIMENSIONS;
  const halfZ = pageHeight / 2;

  let rawPoints: ReadonlyArray<readonly [number, number, number]>;

  if (mode === "right") {
    rawPoints = [
      [0.022, 0.0355, -halfZ - 0.002],
      [0.036, 0.0362, -halfZ * 0.65],
      [0.042, 0.0368, -0.02],
      [0.046, 0.0365, halfZ * 0.55],
      [0.052, 0.0352, halfZ + 0.002],
      [0.054, 0.023, halfZ + 0.0085],
      [0.055, 0.007, halfZ + 0.0095],
    ];
  } else if (mode === "left") {
    rawPoints = [
      [-0.022, 0.0355, -halfZ - 0.002],
      [-0.036, 0.0362, -halfZ * 0.65],
      [-0.042, 0.0368, -0.02],
      [-0.046, 0.0365, halfZ * 0.55],
      [-0.052, 0.0352, halfZ + 0.002],
      [-0.054, 0.023, halfZ + 0.0085],
      [-0.055, 0.007, halfZ + 0.0095],
    ];
  } else {
    // Tucked subtly along the central spine trough
    rawPoints = [
      [0.0, 0.022, -halfZ],
      [0.0, 0.021, -halfZ * 0.4],
      [0.0, 0.021, halfZ * 0.4],
      [0.0, 0.022, halfZ + 0.003],
      [0.0, 0.015, halfZ + 0.009],
      [0.0, 0.006, halfZ + 0.010],
    ];
  }

  const curve = buildGuardedCatmullRomCurve(rawPoints);
  if (!curve) {
    const fallback = new THREE.CylinderGeometry(0.0024, 0.0024, 0.12, 8);
    staticGeometryCache.set(key, fallback);
    return fallback;
  }

  const geo = new THREE.TubeGeometry(curve, 36, 0.0026, 6, false);
  geo.computeVertexNormals();
  staticGeometryCache.set(key, geo);
  return geo;
}

/**
 * Static arched active-page geometry (mesh uses rotation={[-Math.PI / 2, 0, 0]}).
 * Adds +activePageArchHeight * sin(u * Math.PI) along local +Z (which becomes +Y_wing).
 */
function getArchedPageGeometry(): THREE.BufferGeometry {
  const key = "active-arched-page";
  const cached = staticGeometryCache.get(key);
  if (cached) return cached;

  const { pageWidth, pageHeight, activePageArchHeight } = MUSHAF_3D_DIMENSIONS;
  const geo = new THREE.PlaneGeometry(
    pageWidth,
    pageHeight,
    PAGE_SEGMENTS_X,
    PAGE_SEGMENTS_Z,
  );
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const u = Math.min(1, Math.max(0, (x + pageWidth / 2) / pageWidth));
    const arch = activePageArchHeight * Math.sin(u * Math.PI);
    pos.setZ(i, pos.getZ(i) + arch);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();

  staticGeometryCache.set(key, geo);
  return geo;
}

function createFlipSheetGeometry(shiftX: number): {
  geo: THREE.PlaneGeometry;
  basePos: Float32Array;
} {
  const { pageWidth, pageHeight } = MUSHAF_3D_DIMENSIONS;
  const geo = new THREE.PlaneGeometry(
    pageWidth,
    pageHeight,
    PAGE_SEGMENTS_X,
    PAGE_SEGMENTS_Z,
  );
  geo.translate(shiftX, 0, 0);
  geo.computeVertexNormals();
  const basePos = new Float32Array(
    geo.attributes.position.array as Float32Array,
  );
  return { geo, basePos };
}

function deformFlipSheetMesh(
  mesh: THREE.Mesh | null,
  basePos: Float32Array | null,
  curlAmp: number,
  archScale: number,
  archBlend: number,
  dirSign: number,
  isBackFace: boolean,
): void {
  if (!mesh || !basePos) return;
  const geo = mesh.geometry;
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!posAttr || basePos.length < posAttr.count * 3) return;

  const { pageWidth, pageHeight, gutterGapHalf, activePageArchHeight } =
    MUSHAF_3D_DIMENSIONS;

  for (let i = 0; i < posAttr.count; i++) {
    const i3 = i * 3;
    const bx = basePos[i3];
    const by = basePos[i3 + 1];
    const bz = basePos[i3 + 2];

    const u = isBackFace
      ? Math.min(1, Math.max(0, (-bx - gutterGapHalf) / pageWidth))
      : Math.min(1, Math.max(0, (bx - gutterGapHalf) / pageWidth));
    // Both front (Rx(-PI/2)) and back (Ry(PI) + Rx(+PI/2)) map local by to Z_leaf = -by
    const zNorm = by / (pageHeight * 0.5);

    const arch =
      activePageArchHeight * Math.sin(u * Math.PI) * archBlend * archScale;
    const curl =
      curlAmp * Math.sin(u * Math.PI) +
      curlAmp * 0.3 * dirSign * Math.sin(u * Math.PI * 1.5) * zNorm;
    const deltaYLeaf = arch + curl;

    // Front maps +z_geo -> +Y_leaf; Back maps -z_geo -> +Y_leaf
    posAttr.setZ(i, isBackFace ? bz - deltaYLeaf : bz + deltaYLeaf);
  }
  posAttr.needsUpdate = true;
  geo.computeVertexNormals();
}

function makeTextureCacheKey(params: {
  pageNumber: number;
  atmosphere: ReadingAtmosphere;
  fontRevision: number;
  hasData: boolean;
  chaptersCount: number;
  selectedVerseKey: string | null;
}): string {
  return `p${params.pageNumber}:${params.atmosphere}:f${params.fontRevision}:d${
    params.hasData ? 1 : 0
  }:c${params.chaptersCount}:s${params.selectedVerseKey ?? ""}`;
}

interface SpreadSnapshot {
  rightPageNo: number;
  leftPageNo: number;
  rightData: MushafPageData | null;
  leftData: MushafPageData | null;
}

export function MushafBook3D({
  rightPageNo,
  leftPageNo,
  rightData,
  leftData,
  chapters,
  atmosphere,
  ribbonPage,
  selectedVerseKey,
  flipDirection,
  flipVersion,
  dimmed = false,
  onSelectAyat,
  onFlipComplete,
}: MushafBook3DProps) {
  const palette = BOOK_PALETTES[atmosphere];
  const chaptersCount = useMemo(() => Object.keys(chapters).length, [chapters]);

  const [fontRevision, setFontRevision] = useState<number>(0);

  // Bounded LRU texture cache owned by this component (capacity >= 6)
  const [textureCache] = useState<MushafPageTextureCache>(
    () => new MushafPageTextureCache(8),
  );

  // Refs for wing opening & page-flip animation (zero allocation in useFrame)
  const rightWingRef = useRef<THREE.Group>(null);
  const leftWingRef = useRef<THREE.Group>(null);
  const flipGroupRef = useRef<THREE.Group>(null);
  const flipFrontMeshRef = useRef<THREE.Mesh>(null);
  const flipBackMeshRef = useRef<THREE.Mesh>(null);
  const flipFrontBasePosRef = useRef<Float32Array | null>(null);
  const flipBackBasePosRef = useRef<Float32Array | null>(null);

  // Material refs for imperative texture swap & dimming damping
  const rightPageMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const leftPageMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const flipFrontMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const flipBackMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const rightCoverMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const leftCoverMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const spineMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const rightGoldMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const leftGoldMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const spineGoldMatsRef = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const rightStackMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const leftStackMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const ribbonMatRef = useRef<THREE.MeshStandardMaterial>(null);

  // Animation state refs
  const openProgressRef = useRef<number>(0);
  const dimFactorRef = useRef<number>(1);
  const isFlippingRef = useRef<boolean>(false);
  const flipCompletedRef = useRef<boolean>(true);
  const flipProgressRef = useRef<number>(0);
  const activeFlipDirRef = useRef<"next" | "prev">("next");
  const prevFlipVersionRef = useRef<number>(flipVersion);

  // Active UV hit-test texture references + settled textures for post-flip swap
  const activeRightTexRef = useRef<MushafPageTextureData | null>(null);
  const activeLeftTexRef = useRef<MushafPageTextureData | null>(null);
  const settledRightTexRef = useRef<MushafPageTextureData | null>(null);
  const settledLeftTexRef = useRef<MushafPageTextureData | null>(null);
  const prevSpreadRef = useRef<SpreadSnapshot>({
    rightPageNo,
    leftPageNo,
    rightData,
    leftData,
  });

  const onFlipCompleteRef = useRef(onFlipComplete);
  useEffect(() => {
    onFlipCompleteRef.current = onFlipComplete;
  }, [onFlipComplete]);

  // Cached static geometries & shared micro-textures
  const rightCoverGeo = useMemo(() => getCoverBoardGeometry("right"), []);
  const leftCoverGeo = useMemo(() => getCoverBoardGeometry("left"), []);
  const rightGoldTrimGeo = useMemo(() => getCoverGoldTrimGeometry("right"), []);
  const leftGoldTrimGeo = useMemo(() => getCoverGoldTrimGeometry("left"), []);
  const spineGeo = useMemo(() => getCurvedSpineGeometry(), []);
  const spineGoldBandGeo = useMemo(() => getSpineGoldBandGeometry(), []);
  const archedPageGeo = useMemo(() => getArchedPageGeometry(), []);

  const leatherBumpMap = useMemo(() => getLeatherBumpTexture(), []);
  const pageEdgeMap = useMemo(() => getPageEdgeTexture(), []);

  // Realistic thickness progression across Hal 1 -> Hal 603
  // Hal 1-2: right is thin (~14%), left is thick (100%); Hal 603-604: right is thick, left is thin
  const spreadProgress = Math.min(1, Math.max(0, (rightPageNo - 1) / 602));
  const rightStackStep = Math.round(spreadProgress * STACK_STEPS);
  const leftStackStep = STACK_STEPS - rightStackStep;

  const rightStackGeo = useMemo(
    () => getPageStackGeometry("right", rightStackStep),
    [rightStackStep],
  );
  const leftStackGeo = useMemo(
    () => getPageStackGeometry("left", leftStackStep),
    [leftStackStep],
  );

  const stackBaseY =
    MUSHAF_3D_DIMENSIONS.coverClearanceY + MUSHAF_3D_DIMENSIONS.coverThickness;
  const rightPageY = stackBaseY + getPageStackThickness(rightStackStep) + 0.0005;
  const leftPageY = stackBaseY + getPageStackThickness(leftStackStep) + 0.0005;
  const flipPivotY = Math.max(rightPageY, leftPageY) + 0.004;

  // Bookmark ribbon mode & geometry
  const ribbonMode: "right" | "left" | "spine" =
    ribbonPage === rightPageNo
      ? "right"
      : ribbonPage === leftPageNo
        ? "left"
        : "spine";
  const ribbonGeo = useMemo(() => getRibbonGeometry(ribbonMode), [ribbonMode]);

  // Dynamic deforming flip-leaf geometries (created & disposed in effect for React 19 purity)
  useEffect(() => {
    const { pageWidth, gutterGapHalf } = MUSHAF_3D_DIMENSIONS;
    const centerShift = gutterGapHalf + pageWidth / 2;

    const front = createFlipSheetGeometry(centerShift);
    const back = createFlipSheetGeometry(-centerShift);

    flipFrontBasePosRef.current = front.basePos;
    flipBackBasePosRef.current = back.basePos;

    const frontMesh = flipFrontMeshRef.current;
    const backMesh = flipBackMeshRef.current;
    const prevFrontGeo = frontMesh?.geometry;
    const prevBackGeo = backMesh?.geometry;

    if (frontMesh) {
      frontMesh.geometry = front.geo;
    }
    if (backMesh) {
      backMesh.geometry = back.geo;
    }

    return () => {
      if (frontMesh && prevFrontGeo) {
        frontMesh.geometry = prevFrontGeo;
      }
      if (backMesh && prevBackGeo) {
        backMesh.geometry = prevBackGeo;
      }
      front.geo.dispose();
      back.geo.dispose();
    };
  }, []);

  useEffect(() => {
    return () => {
      textureCache.clear();
      if (typeof document !== "undefined") {
        document.body.style.cursor = "auto";
      }
    };
  }, [textureCache]);

  // Watch Arabic calligraphy font readiness so High-DPI textures re-render cleanly
  useEffect(() => {
    if (typeof document === "undefined" || !("fonts" in document)) return;
    let cancelled = false;
    const resolvedFont = resolveArabicFontFamily();

    Promise.allSettled([
      document.fonts.ready,
      document.fonts.load('400 42px "Scheherazade New"'),
      document.fonts.load(`400 42px ${resolvedFont}`),
    ]).then(() => {
      if (!cancelled) {
        setFontRevision((rev) => rev + 1);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Render, pin, and bind active + flip-snapshot textures cleanly in microtask
  useEffect(() => {
    let cancelled = false;

    const acquirePageTexture = (
      pageNumber: number,
      data: MushafPageData | null,
    ): { key: string; entry: MushafPageTextureData } => {
      const matchingData =
        data && data.pageNumber === pageNumber ? data : null;
      const key = makeTextureCacheKey({
        pageNumber,
        atmosphere,
        fontRevision,
        hasData: Boolean(matchingData),
        chaptersCount,
        selectedVerseKey,
      });
      let entry = textureCache.get(key);
      if (!entry) {
        entry = renderMushafPageTexture({
          pageNumber,
          data: matchingData,
          chapters,
          atmosphere,
          selectedVerseKey,
        });
        textureCache.set(key, entry);
      }
      return { key, entry };
    };

    const isNewFlip =
      flipVersion > 0 &&
      flipVersion !== prevFlipVersionRef.current &&
      flipDirection !== null;

    Promise.resolve().then(() => {
      if (cancelled) return;

      const nextRight = acquirePageTexture(rightPageNo, rightData);
      const nextLeft = acquirePageTexture(leftPageNo, leftData);

      settledRightTexRef.current = nextRight.entry;
      settledLeftTexRef.current = nextLeft.entry;

      const pinnedKeys = new Set<string>([nextRight.key, nextLeft.key]);

      if (isNewFlip && flipDirection) {
        prevFlipVersionRef.current = flipVersion;
        const outgoing = prevSpreadRef.current;
        const prevRight = acquirePageTexture(
          outgoing.rightPageNo,
          outgoing.rightData,
        );
        const prevLeft = acquirePageTexture(
          outgoing.leftPageNo,
          outgoing.leftData,
        );

        pinnedKeys.add(prevRight.key);
        pinnedKeys.add(prevLeft.key);
        textureCache.setPinnedKeys(pinnedKeys);

        activeFlipDirRef.current = flipDirection;
        flipProgressRef.current = 0;
        isFlippingRef.current = true;
        flipCompletedRef.current = false;

        if (flipDirection === "next") {
          // Arabic RTL Mushaf next spread: turn left leaf from LEFT to RIGHT (revealing nextLeft underneath)
          activeRightTexRef.current = prevRight.entry;
          activeLeftTexRef.current = nextLeft.entry;

          if (rightPageMatRef.current) {
            rightPageMatRef.current.map = prevRight.entry.texture;
            rightPageMatRef.current.emissiveMap = prevRight.entry.texture;
            rightPageMatRef.current.needsUpdate = true;
          }
          if (leftPageMatRef.current) {
            leftPageMatRef.current.map = nextLeft.entry.texture;
            leftPageMatRef.current.emissiveMap = nextLeft.entry.texture;
            leftPageMatRef.current.needsUpdate = true;
          }
          if (flipFrontMatRef.current) {
            flipFrontMatRef.current.map = nextRight.entry.texture;
            flipFrontMatRef.current.emissiveMap = nextRight.entry.texture;
            flipFrontMatRef.current.needsUpdate = true;
          }
          if (flipBackMatRef.current) {
            flipBackMatRef.current.map = prevLeft.entry.texture;
            flipBackMatRef.current.emissiveMap = prevLeft.entry.texture;
            flipBackMatRef.current.needsUpdate = true;
          }
        } else {
          // Arabic RTL Mushaf prev spread: turn right leaf from RIGHT to LEFT (revealing nextRight underneath)
          activeRightTexRef.current = nextRight.entry;
          activeLeftTexRef.current = prevLeft.entry;

          if (rightPageMatRef.current) {
            rightPageMatRef.current.map = nextRight.entry.texture;
            rightPageMatRef.current.emissiveMap = nextRight.entry.texture;
            rightPageMatRef.current.needsUpdate = true;
          }
          if (leftPageMatRef.current) {
            leftPageMatRef.current.map = prevLeft.entry.texture;
            leftPageMatRef.current.emissiveMap = prevLeft.entry.texture;
            leftPageMatRef.current.needsUpdate = true;
          }
          if (flipFrontMatRef.current) {
            flipFrontMatRef.current.map = prevRight.entry.texture;
            flipFrontMatRef.current.emissiveMap = prevRight.entry.texture;
            flipFrontMatRef.current.needsUpdate = true;
          }
          if (flipBackMatRef.current) {
            flipBackMatRef.current.map = nextLeft.entry.texture;
            flipBackMatRef.current.emissiveMap = nextLeft.entry.texture;
            flipBackMatRef.current.needsUpdate = true;
          }
        }

        if (flipGroupRef.current) {
          flipGroupRef.current.visible = true;
        }
      } else if (isFlippingRef.current) {
        // Data/font/selection arrived mid-flip: keep outgoing snapshot pinned and update incoming targets
        const outgoing = prevSpreadRef.current;
        const prevRight = acquirePageTexture(
          outgoing.rightPageNo,
          outgoing.rightData,
        );
        const prevLeft = acquirePageTexture(
          outgoing.leftPageNo,
          outgoing.leftData,
        );
        pinnedKeys.add(prevRight.key);
        pinnedKeys.add(prevLeft.key);
        textureCache.setPinnedKeys(pinnedKeys);

        if (activeFlipDirRef.current === "next") {
          activeLeftTexRef.current = nextLeft.entry;
          if (leftPageMatRef.current) {
            leftPageMatRef.current.map = nextLeft.entry.texture;
            leftPageMatRef.current.emissiveMap = nextLeft.entry.texture;
            leftPageMatRef.current.needsUpdate = true;
          }
          if (flipFrontMatRef.current) {
            flipFrontMatRef.current.map = nextRight.entry.texture;
            flipFrontMatRef.current.emissiveMap = nextRight.entry.texture;
            flipFrontMatRef.current.needsUpdate = true;
          }
        } else {
          activeRightTexRef.current = nextRight.entry;
          if (rightPageMatRef.current) {
            rightPageMatRef.current.map = nextRight.entry.texture;
            rightPageMatRef.current.emissiveMap = nextRight.entry.texture;
            rightPageMatRef.current.needsUpdate = true;
          }
          if (flipBackMatRef.current) {
            flipBackMatRef.current.map = nextLeft.entry.texture;
            flipBackMatRef.current.emissiveMap = nextLeft.entry.texture;
            flipBackMatRef.current.needsUpdate = true;
          }
        }
      } else {
        // Resting spread update (data load, selection highlight, atmosphere, or font load)
        textureCache.setPinnedKeys(pinnedKeys);
        activeRightTexRef.current = nextRight.entry;
        activeLeftTexRef.current = nextLeft.entry;

        if (rightPageMatRef.current) {
          rightPageMatRef.current.map = nextRight.entry.texture;
          rightPageMatRef.current.emissiveMap = nextRight.entry.texture;
          rightPageMatRef.current.needsUpdate = true;
        }
        if (leftPageMatRef.current) {
          leftPageMatRef.current.map = nextLeft.entry.texture;
          leftPageMatRef.current.emissiveMap = nextLeft.entry.texture;
          leftPageMatRef.current.needsUpdate = true;
        }
        if (flipGroupRef.current) {
          flipGroupRef.current.visible = false;
        }
      }

      if (!isFlippingRef.current) {
        prevSpreadRef.current = {
          rightPageNo,
          leftPageNo,
          rightData:
            rightData && rightData.pageNumber === rightPageNo
              ? rightData
              : null,
          leftData:
            leftData && leftData.pageNumber === leftPageNo ? leftData : null,
        };
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    atmosphere,
    chapters,
    chaptersCount,
    flipDirection,
    flipVersion,
    fontRevision,
    leftData,
    leftPageNo,
    rightData,
    rightPageNo,
    selectedVerseKey,
    textureCache,
  ]);

  // Zero-allocation 60 FPS animation loop (opening fold, page-flip curl, dimming)
  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);

    // 1. Opening fold animation (0 -> 1 over ~0.45s)
    if (openProgressRef.current < 1) {
      openProgressRef.current = Math.min(
        1,
        openProgressRef.current + delta / OPENING_DURATION_SEC,
      );
    }
    const openT = openProgressRef.current;
    const openEase = 1 - Math.pow(1 - openT, 3);
    const wingAngle =
      REKAL_DIMENSIONS.vAngleRad + (1 - openEase) * 0.42;

    if (rightWingRef.current) {
      rightWingRef.current.rotation.z = wingAngle;
    }
    if (leftWingRef.current) {
      leftWingRef.current.rotation.z = -wingAngle;
    }

    // 2. Smooth dimming factor for Ayat-Lift focus
    const targetDim = dimmed ? 0.44 : 1.0;
    dimFactorRef.current = THREE.MathUtils.damp(
      dimFactorRef.current,
      targetDim,
      8.0,
      delta,
    );
    const dim = dimFactorRef.current;

    const updateTint = (
      mat: THREE.MeshStandardMaterial | null,
      hex: string,
      emissiveBase?: number,
    ) => {
      if (!mat) return;
      SCRATCH_COLOR.set(hex).multiplyScalar(dim);
      mat.color.copy(SCRATCH_COLOR);
      if (emissiveBase !== undefined) {
        mat.emissiveIntensity = mat.emissiveMap ? emissiveBase * dim : 0;
      }
    };

    updateTint(rightPageMatRef.current, palette.pageTint, palette.pageEmissive);
    updateTint(leftPageMatRef.current, palette.pageTint, palette.pageEmissive);
    updateTint(flipFrontMatRef.current, palette.pageTint, palette.pageEmissive);
    updateTint(flipBackMatRef.current, palette.pageTint, palette.pageEmissive);
    updateTint(rightCoverMatRef.current, palette.leatherPrimary);
    updateTint(leftCoverMatRef.current, palette.leatherPrimary);
    updateTint(spineMatRef.current, palette.leatherSecondary);
    updateTint(rightGoldMatRef.current, palette.goldFoil);
    updateTint(leftGoldMatRef.current, palette.goldFoil);
    for (const bandMat of spineGoldMatsRef.current) {
      updateTint(bandMat, palette.goldFoil);
    }
    updateTint(rightStackMatRef.current, palette.parchmentEdge);
    updateTint(leftStackMatRef.current, palette.parchmentEdge);
    updateTint(ribbonMatRef.current, palette.ribbonEmerald);

    // 3. Zero-allocation two-sided page-flip sweep & paper curl
    if (isFlippingRef.current && flipGroupRef.current) {
      flipProgressRef.current = Math.min(
        1,
        flipProgressRef.current + delta / FLIP_DURATION_SEC,
      );
      const rawT = flipProgressRef.current;
      // Smooth sine-in-out easing
      const eased = 0.5 - 0.5 * Math.cos(rawT * Math.PI);

      const startAngle = REKAL_DIMENSIONS.vAngleRad;
      const endAngle = Math.PI - REKAL_DIMENSIONS.vAngleRad;
      const angle =
        activeFlipDirRef.current === "next"
          ? THREE.MathUtils.lerp(endAngle, startAngle, eased)
          : THREE.MathUtils.lerp(startAngle, endAngle, eased);

      flipGroupRef.current.rotation.z = angle;

      // Deform front & back leaf vertices smoothly along a sine paper-curl wave
      const midWave = Math.sin(rawT * Math.PI);
      const curlAmp = midWave * 0.024;
      const archScale =
        Math.cos(angle) / Math.cos(REKAL_DIMENSIONS.vAngleRad);
      const archBlend = 1 - midWave * 0.65;
      const dirSign = activeFlipDirRef.current === "next" ? -1 : 1;

      deformFlipSheetMesh(
        flipFrontMeshRef.current,
        flipFrontBasePosRef.current,
        curlAmp,
        archScale,
        archBlend,
        dirSign,
        false,
      );
      deformFlipSheetMesh(
        flipBackMeshRef.current,
        flipBackBasePosRef.current,
        curlAmp,
        archScale,
        archBlend,
        dirSign,
        true,
      );

      if (rawT >= 1) {
        isFlippingRef.current = false;
        flipGroupRef.current.visible = false;

        const settledR = settledRightTexRef.current;
        const settledL = settledLeftTexRef.current;
        if (settledR) {
          activeRightTexRef.current = settledR;
          if (rightPageMatRef.current) {
            rightPageMatRef.current.map = settledR.texture;
            rightPageMatRef.current.emissiveMap = settledR.texture;
            rightPageMatRef.current.needsUpdate = true;
          }
        }
        if (settledL) {
          activeLeftTexRef.current = settledL;
          if (leftPageMatRef.current) {
            leftPageMatRef.current.map = settledL.texture;
            leftPageMatRef.current.emissiveMap = settledL.texture;
            leftPageMatRef.current.needsUpdate = true;
          }
        }

        prevSpreadRef.current = {
          rightPageNo,
          leftPageNo,
          rightData:
            rightData && rightData.pageNumber === rightPageNo
              ? rightData
              : null,
          leftData:
            leftData && leftData.pageNumber === leftPageNo ? leftData : null,
        };

        if (!flipCompletedRef.current) {
          flipCompletedRef.current = true;
          onFlipCompleteRef.current?.();
        }
      }
    }
  });

  // UV Raycaster click & hover handlers
  const handlePageClick = useCallback(
    (side: "right" | "left", e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (isFlippingRef.current || !e.uv) return;

      const data = side === "right" ? rightData : leftData;
      const texData =
        side === "right"
          ? activeRightTexRef.current
          : activeLeftTexRef.current;
      if (!data || !texData || data.pageNumber !== texData.pageNumber) return;

      const hit = hitTestAyatUV(e.uv, texData.hitRects);
      if (!hit) return;

      const verse = data.versesByKey[hit.verseKey];
      if (!verse) return;

      const chapter = chapters[verse.surahNumber];
      onSelectAyat({
        verse,
        surahNameSimple: chapter?.nameSimple ?? `Surah ${verse.surahNumber}`,
        surahNameArabic: chapter?.nameArabic ?? "",
        side,
      });
    },
    [chapters, leftData, onSelectAyat, rightData],
  );

  const handlePagePointerMove = useCallback(
    (side: "right" | "left", e: ThreeEvent<PointerEvent>) => {
      if (typeof document === "undefined") return;
      if (isFlippingRef.current || !e.uv) {
        document.body.style.cursor = "auto";
        return;
      }

      const texData =
        side === "right"
          ? activeRightTexRef.current
          : activeLeftTexRef.current;
      const hit = texData ? hitTestAyatUV(e.uv, texData.hitRects) : null;
      document.body.style.cursor = hit ? "pointer" : "auto";
    },
    [],
  );

  const handlePagePointerOut = useCallback(() => {
    if (typeof document !== "undefined") {
      document.body.style.cursor = "auto";
    }
  }, []);

  const { pageWidth, gutterGapHalf } = MUSHAF_3D_DIMENSIONS;
  const pageCenterX = gutterGapHalf + pageWidth / 2;
  const spineBandZPositions = [-0.165, -0.09, 0, 0.09, 0.165];

  return (
    <group position={[0, REKAL_DIMENSIONS.pivotY, 0]}>
      {/* Central Curved Leather Spine + Gold Foil Accent Bands */}
      <group position={[0, 0.008, 0]}>
        <mesh geometry={spineGeo} castShadow receiveShadow>
          <meshStandardMaterial
            ref={spineMatRef}
            color={palette.leatherSecondary}
            bumpMap={leatherBumpMap ?? undefined}
            bumpScale={0.0025}
            roughness={0.58}
            metalness={0.06}
          />
        </mesh>
        {spineBandZPositions.map((zPos, idx) => (
          <mesh
            key={zPos}
            geometry={spineGoldBandGeo}
            position={[0, 0, zPos]}
            castShadow
          >
            <meshStandardMaterial
              ref={(el) => {
                spineGoldMatsRef.current[idx] = el;
              }}
              color={palette.goldFoil}
              roughness={0.32}
              metalness={0.74}
            />
          </mesh>
        ))}
      </group>

      {/* Tucked Spine Bookmark Ribbon when neither spread page is bookmarked */}
      {ribbonMode === "spine" && (
        <mesh geometry={ribbonGeo} castShadow>
          <meshStandardMaterial
            ref={ribbonMatRef}
            color={palette.ribbonEmerald}
            roughness={0.36}
            metalness={0.12}
          />
        </mesh>
      )}

      {/* Right Wing (+X, Odd Page: rightPageNo) */}
      <group ref={rightWingRef} rotation={[0, 0, REKAL_DIMENSIONS.vAngleRad]}>
        <mesh geometry={rightCoverGeo} castShadow receiveShadow>
          <meshStandardMaterial
            ref={rightCoverMatRef}
            color={palette.leatherPrimary}
            bumpMap={leatherBumpMap ?? undefined}
            bumpScale={0.0025}
            roughness={0.55}
            metalness={0.06}
          />
        </mesh>

        <mesh geometry={rightGoldTrimGeo}>
          <meshStandardMaterial
            ref={rightGoldMatRef}
            color={palette.goldFoil}
            roughness={0.32}
            metalness={0.74}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>

        <mesh geometry={rightStackGeo} castShadow receiveShadow>
          <meshStandardMaterial
            ref={rightStackMatRef}
            color={palette.parchmentEdge}
            map={pageEdgeMap ?? undefined}
            roughness={0.86}
            metalness={0.02}
          />
        </mesh>

        <mesh
          geometry={archedPageGeo}
          position={[pageCenterX, rightPageY, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
          onClick={(e) => handlePageClick("right", e)}
          onPointerMove={(e) => handlePagePointerMove("right", e)}
          onPointerOut={handlePagePointerOut}
        >
          <meshStandardMaterial
            ref={rightPageMatRef}
            color={palette.pageTint}
            emissive="#ffffff"
            emissiveIntensity={palette.pageEmissive}
            roughness={0.82}
            metalness={0.02}
          />
        </mesh>

        {ribbonMode === "right" && (
          <mesh geometry={ribbonGeo} castShadow>
            <meshStandardMaterial
              ref={ribbonMatRef}
              color={palette.ribbonEmerald}
              roughness={0.36}
              metalness={0.12}
            />
          </mesh>
        )}
      </group>

      {/* Left Wing (-X, Even Page: leftPageNo) */}
      <group ref={leftWingRef} rotation={[0, 0, -REKAL_DIMENSIONS.vAngleRad]}>
        <mesh geometry={leftCoverGeo} castShadow receiveShadow>
          <meshStandardMaterial
            ref={leftCoverMatRef}
            color={palette.leatherPrimary}
            bumpMap={leatherBumpMap ?? undefined}
            bumpScale={0.0025}
            roughness={0.55}
            metalness={0.06}
          />
        </mesh>

        <mesh geometry={leftGoldTrimGeo}>
          <meshStandardMaterial
            ref={leftGoldMatRef}
            color={palette.goldFoil}
            roughness={0.32}
            metalness={0.74}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>

        <mesh geometry={leftStackGeo} castShadow receiveShadow>
          <meshStandardMaterial
            ref={leftStackMatRef}
            color={palette.parchmentEdge}
            map={pageEdgeMap ?? undefined}
            roughness={0.86}
            metalness={0.02}
          />
        </mesh>

        <mesh
          geometry={archedPageGeo}
          position={[-pageCenterX, leftPageY, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
          onClick={(e) => handlePageClick("left", e)}
          onPointerMove={(e) => handlePagePointerMove("left", e)}
          onPointerOut={handlePagePointerOut}
        >
          <meshStandardMaterial
            ref={leftPageMatRef}
            color={palette.pageTint}
            emissive="#ffffff"
            emissiveIntensity={palette.pageEmissive}
            roughness={0.82}
            metalness={0.02}
          />
        </mesh>

        {ribbonMode === "left" && (
          <mesh geometry={ribbonGeo} castShadow>
            <meshStandardMaterial
              ref={ribbonMatRef}
              color={palette.ribbonEmerald}
              roughness={0.36}
              metalness={0.12}
            />
          </mesh>
        )}
      </group>

      {/* Dedicated Zero-Mirrored Two-Sided Page-Flip Leaf pivoted at spine hinge */}
      <group
        ref={flipGroupRef}
        position={[0, flipPivotY, 0]}
        rotation={[0, 0, REKAL_DIMENSIONS.vAngleRad]}
        visible={false}
      >
        {/* Front Face (visible for angle <= Math.PI / 2) */}
        <mesh
          ref={flipFrontMeshRef}
          position={[0, 0.0002, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            ref={flipFrontMatRef}
            color={palette.pageTint}
            emissive="#ffffff"
            emissiveIntensity={palette.pageEmissive}
            roughness={0.82}
            metalness={0.02}
            side={THREE.FrontSide}
            polygonOffset
            polygonOffsetFactor={-2}
            polygonOffsetUnits={-2}
          />
        </mesh>

        {/* Back Face (upright & un-mirrored, visible for angle > Math.PI / 2) */}
        <group position={[0, -0.0002, 0]} rotation={[0, Math.PI, 0]}>
          <mesh
            ref={flipBackMeshRef}
            rotation={[Math.PI / 2, 0, 0]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial
              ref={flipBackMatRef}
              color={palette.pageTint}
              emissive="#ffffff"
              emissiveIntensity={palette.pageEmissive}
              roughness={0.82}
              metalness={0.02}
              side={THREE.FrontSide}
              polygonOffset
              polygonOffsetFactor={-2}
              polygonOffsetUnits={-2}
            />
          </mesh>
        </group>
      </group>
    </group>
  );
}
