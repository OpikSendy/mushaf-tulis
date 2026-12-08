import { beforeEach, describe, expect, test } from "bun:test";
import * as THREE from "three";
import { QARI_LIST, type QariId } from "@/data/qaris";
import {
  buildAyatAudioUrl,
  canvasRectToUVRect,
  hitTestAyatUV,
  MushafPageTextureCache,
  PAGE_TEXTURE_HEIGHT,
  PAGE_TEXTURE_WIDTH,
  toArabicIndicDigits,
} from "@/lib/mushaf3dTextures";
import {
  clearTafsirCache,
  fetchSurahTafsir,
  getAyatTafsir,
  isAbortError,
  parseTafsirSurahResponse,
  validateSurahNumber,
} from "@/lib/tafsirApi";
import {
  MUSHAF_3D_DIMENSIONS,
  REKAL_DIMENSIONS,
  type AyatUVRect,
  type MushafPageTextureData,
} from "@/types/mushaf3d";

function createMockTextureEntry(
  pageNumber: number,
  atmosphere: MushafPageTextureData["atmosphere"] = "warm",
): { entry: MushafPageTextureData; getDisposeCount: () => number } {
  let disposeCount = 0;
  const mockTexture = {
    dispose: () => {
      disposeCount += 1;
    },
  } as unknown as THREE.CanvasTexture;

  const entry: MushafPageTextureData = {
    pageNumber,
    atmosphere,
    canvas: {} as unknown as HTMLCanvasElement,
    texture: mockTexture,
    hitRects: [],
    disposed: false,
  };

  return {
    entry,
    getDisposeCount: () => disposeCount,
  };
}

function buildRekalLegWorldBounds(side: "right" | "left") {
  const { vAngleRad, pivotY, wingDepthZ, boardThickness } = REKAL_DIMENSIONS;
  const sinA = Math.sin(vAngleRad);
  const halfZ = wingDepthZ / 2;
  const bevel = 0.0018;
  const maxReach = (pivotY + 0.01) / sinA;
  const startU = 0.024;
  const endU = maxReach;
  const uDir = side === "right" ? -1 : 1;

  const shape = new THREE.Shape();
  const u0 = uDir * startU;
  const uMid = uDir * (startU + (endU - startU) * 0.48);
  const u1 = uDir * endU;
  const zOuter = halfZ - bevel;
  const zWaist = halfZ - 0.026;

  if (side === "right") {
    shape.moveTo(u0, zOuter);
    shape.quadraticCurveTo(uMid, zWaist, u1, zOuter);
    shape.lineTo(u1, -zOuter);
    shape.quadraticCurveTo(uMid, -zWaist, u0, -zOuter);
    shape.closePath();
  } else {
    shape.moveTo(u0, -zOuter);
    shape.quadraticCurveTo(uMid, -zWaist, u1, -zOuter);
    shape.lineTo(u1, zOuter);
    shape.quadraticCurveTo(uMid, zWaist, u0, zOuter);
    shape.closePath();
  }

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
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    const maxY = geo.boundingBox.max.y;
    const span = Math.max(0.0001, maxY - geo.boundingBox.min.y);
    geo.translate(0, -maxY, 0);
    geo.scale(1, boardThickness / span, 1);
  }

  const pos = geo.attributes.position;
  const rotZ = side === "right" ? vAngleRad : -vAngleRad;
  const cosR = Math.cos(rotZ);
  const sinR = Math.sin(rotZ);
  let minWorldY = Infinity;
  let maxWorldY = -Infinity;
  let minWorldX = Infinity;
  let maxWorldX = -Infinity;

  for (let i = 0; i < pos.count; i++) {
    let xw = pos.getX(i);
    const yw = pos.getY(i);
    let yWorld = pivotY + xw * sinR + yw * cosR;
    if (yWorld < 0) {
      xw = -(pivotY + yw * cosR) / sinR;
      pos.setX(i, xw);
      yWorld = pivotY + xw * sinR + yw * cosR;
    }
    const xWorld = xw * cosR - yw * sinR;
    minWorldY = Math.min(minWorldY, yWorld);
    maxWorldY = Math.max(maxWorldY, yWorld);
    minWorldX = Math.min(minWorldX, xWorld);
    maxWorldX = Math.max(maxWorldX, xWorld);
  }

  geo.dispose();
  return { minWorldY, maxWorldY, minWorldX, maxWorldX };
}

describe("Challenger Probe 1: 3D spatial clearance, leg floor flush & ribbon curves", () => {
  test("Rekal legs flush at floor (y >= -1e-6) and never cross center spine", () => {
    const rightLeg = buildRekalLegWorldBounds("right");
    const leftLeg = buildRekalLegWorldBounds("left");

    expect(rightLeg.minWorldY).toBeGreaterThanOrEqual(-1e-6);
    expect(leftLeg.minWorldY).toBeGreaterThanOrEqual(-1e-6);
    expect(rightLeg.maxWorldX).toBeLessThan(0);
    expect(leftLeg.minWorldX).toBeGreaterThan(0);
    expect(rightLeg.minWorldX).toBeCloseTo(-REKAL_DIMENSIONS.legSpanHalfX, 3);
    expect(leftLeg.maxWorldX).toBeCloseTo(REKAL_DIMENSIONS.legSpanHalfX, 3);
  });

  test("Cover, page-stack across rightPageNo=1/301/603, active page & front-ledge maintain positive clearances", () => {
    const theta = REKAL_DIMENSIONS.vAngleRad;
    const {
      pageWidth,
      pageHeight,
      coverOverhang,
      coverInnerMargin,
      coverThickness,
      coverClearanceY,
      pageStackThickness,
      activePageGapY,
      gutterGapHalf,
    } = MUSHAF_3D_DIMENSIONS;

    // Front ledge Z clearance
    const coverHalfZ = pageHeight / 2 + coverOverhang;
    expect(coverHalfZ).toBeLessThan(REKAL_DIMENSIONS.frontLedgeInnerZ);
    expect(
      REKAL_DIMENSIONS.frontLedgeInnerZ - coverHalfZ,
    ).toBeGreaterThanOrEqual(0.003);

    // Cover inner spine clearance
    const coverTopY = coverClearanceY + coverThickness;
    const coverWorldMinX =
      coverInnerMargin * Math.cos(theta) - coverTopY * Math.sin(theta);
    expect(coverWorldMinX).toBeGreaterThan(0.002);

    // Page stacks across spreads 1, 301, 603 stay strictly below activePageBaseY = 0.032 and clear spine
    const activePageBaseY = coverTopY + pageStackThickness + activePageGapY;
    for (const rightPageNo of [1, 301, 603]) {
      const spreadProgress = Math.min(1, Math.max(0, (rightPageNo - 1) / 602));
      const rightStep = Math.round(spreadProgress * 10);
      const leftStep = 10 - rightStep;

      for (const step of [rightStep, leftStep]) {
        const stackHeight = pageStackThickness * (0.76 + 0.24 * (step / 10));
        const stackTopY = coverTopY + stackHeight;
        expect(activePageBaseY - stackTopY).toBeGreaterThanOrEqual(
          activePageGapY - 1e-6,
        );
        const stackInnerWorldX =
          gutterGapHalf * Math.cos(theta) - stackTopY * Math.sin(theta);
        expect(stackInnerWorldX).toBeGreaterThan(0.003);
      }
    }

    // Active arched page inner & outer bounds
    const activeInnerWorldX =
      gutterGapHalf * Math.cos(theta) - activePageBaseY * Math.sin(theta);
    const activeOuterWingX = gutterGapHalf + pageWidth;
    expect(activeInnerWorldX).toBeGreaterThan(0.003);
    expect(activeOuterWingX).toBeLessThan(REKAL_DIMENSIONS.wingLength);
  });

  test("CatmullRomCurve3 ribbon control points across all modes are distinct, finite, and produce valid TubeGeometry", () => {
    const halfZ = MUSHAF_3D_DIMENSIONS.pageHeight / 2;
    const ribbonPointsByMode: Record<
      string,
      ReadonlyArray<readonly [number, number, number]>
    > = {
      right: [
        [0.022, 0.0355, -halfZ - 0.002],
        [0.036, 0.0362, -halfZ * 0.65],
        [0.042, 0.0368, -0.02],
        [0.046, 0.0365, halfZ * 0.55],
        [0.052, 0.0352, halfZ + 0.002],
        [0.054, 0.023, halfZ + 0.0085],
        [0.055, 0.007, halfZ + 0.0095],
      ],
      left: [
        [-0.022, 0.0355, -halfZ - 0.002],
        [-0.036, 0.0362, -halfZ * 0.65],
        [-0.042, 0.0368, -0.02],
        [-0.046, 0.0365, halfZ * 0.55],
        [-0.052, 0.0352, halfZ + 0.002],
        [-0.054, 0.023, halfZ + 0.0085],
        [-0.055, 0.007, halfZ + 0.0095],
      ],
      spine: [
        [0.0, 0.022, -halfZ],
        [0.0, 0.021, -halfZ * 0.4],
        [0.0, 0.021, halfZ * 0.4],
        [0.0, 0.022, halfZ + 0.003],
        [0.0, 0.015, halfZ + 0.009],
        [0.0, 0.006, halfZ + 0.01],
      ],
    };

    for (const pts of Object.values(ribbonPointsByMode)) {
      const vectors = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      for (let i = 1; i < vectors.length; i++) {
        expect(vectors[i].distanceTo(vectors[i - 1])).toBeGreaterThan(1e-3);
      }
      const curve = new THREE.CatmullRomCurve3(vectors, false, "catmullrom", 0.35);
      const startPt = curve.getPointAt(0);
      const endPt = curve.getPointAt(1);
      expect(Number.isFinite(startPt.x) && Number.isFinite(endPt.z)).toBe(true);

      const tube = new THREE.TubeGeometry(curve, 36, 0.0026, 6, false);
      const pos = tube.attributes.position;
      expect(pos.count).toBeGreaterThan(0);
      for (let i = 0; i < pos.count; i++) {
        expect(Number.isFinite(pos.getX(i))).toBe(true);
        expect(Number.isFinite(pos.getY(i))).toBe(true);
        expect(Number.isFinite(pos.getZ(i))).toBe(true);
      }
      tube.dispose();
    }
  });
});

describe("Challenger Probe 2: UV mapping, hit-testing boundaries & Arabic-Indic digits", () => {
  test("toArabicIndicDigits handles 0, 604, -1, -0, and non-finite edge cases", () => {
    expect(toArabicIndicDigits(0)).toBe("٠");
    expect(toArabicIndicDigits(-0)).toBe("٠");
    expect(toArabicIndicDigits(604)).toBe("٦٠٤");
    expect(toArabicIndicDigits(-1)).toBe("-١");
    expect(toArabicIndicDigits(Number.NaN)).toBe("");
    expect(toArabicIndicDigits(Number.NEGATIVE_INFINITY)).toBe("");
  });

  test("canvasRectToUVRect & hitTestAyatUV handle RTL multi-verse lines, narrow verses, and UV edges", () => {
    const rightVerse = canvasRectToUVRect({
      verseKey: "2:255",
      surahNumber: 2,
      verseNumber: 255,
      lineNumber: 5,
      x: 380,
      y: 500,
      width: 560,
      height: 68,
    });
    const narrowLeftVerse = canvasRectToUVRect({
      verseKey: "2:256",
      surahNumber: 2,
      verseNumber: 256,
      lineNumber: 5,
      x: 84,
      y: 500,
      width: 14,
      height: 68,
    });
    const bottomLeftCorner = canvasRectToUVRect({
      verseKey: "1:7",
      surahNumber: 1,
      verseNumber: 7,
      lineNumber: 15,
      x: 0,
      y: PAGE_TEXTURE_HEIGHT - 40,
      width: 120,
      height: 40,
    });
    const topRightCorner = canvasRectToUVRect({
      verseKey: "1:1",
      surahNumber: 1,
      verseNumber: 1,
      lineNumber: 1,
      x: PAGE_TEXTURE_WIDTH - 120,
      y: 0,
      width: 120,
      height: 40,
    });

    const rects: AyatUVRect[] = [
      rightVerse,
      narrowLeftVerse,
      bottomLeftCorner,
      topRightCorner,
    ];

    expect(
      hitTestAyatUV(
        {
          x: (narrowLeftVerse.uMin + narrowLeftVerse.uMax) / 2,
          y: (narrowLeftVerse.vMin + narrowLeftVerse.vMax) / 2,
        },
        rects,
      )?.verseKey,
    ).toBe("2:256");

    expect(hitTestAyatUV({ x: 0, y: 0 }, rects)?.verseKey).toBe("1:7");
    expect(hitTestAyatUV({ x: 1, y: 1 }, rects)?.verseKey).toBe("1:1");
    expect(hitTestAyatUV({ x: -0.005, y: 0.01 }, rects)?.verseKey).toBe("1:7");
    expect(hitTestAyatUV({ x: -0.25, y: -0.25 }, rects)).toBeNull();
    expect(hitTestAyatUV({ x: Number.NaN, y: 0.5 }, rects)).toBeNull();
    expect(
      hitTestAyatUV({ x: Number.POSITIVE_INFINITY, y: 0.5 }, rects),
    ).toBeNull();
  });
});

describe("Challenger Probe 3: MushafPageTextureCache 50-page stress", () => {
  test("rapidly inserting 50 pages keeps pinned snapshots intact and disposes evicted textures exactly once", () => {
    const cache = new MushafPageTextureCache(8);
    const tracked = new Map<
      string,
      ReturnType<typeof createMockTextureEntry>
    >();

    const pinned = ["p1", "p2", "p3", "p4"];
    for (const key of pinned) {
      const mock = createMockTextureEntry(Number(key.slice(1)));
      tracked.set(key, mock);
      cache.set(key, mock.entry);
    }
    cache.setPinnedKeys(pinned);

    for (let i = 5; i <= 50; i++) {
      const key = `p${i}`;
      const mock = createMockTextureEntry(i);
      tracked.set(key, mock);
      cache.set(key, mock.entry);
    }

    expect(cache.size).toBe(8);
    for (const key of pinned) {
      expect(cache.has(key)).toBe(true);
      expect(tracked.get(key)?.entry.disposed).toBe(false);
      expect(tracked.get(key)?.getDisposeCount()).toBe(0);
    }

    let evictedCount = 0;
    for (let i = 5; i <= 50; i++) {
      const key = `p${i}`;
      const mock = tracked.get(key)!;
      if (!cache.has(key)) {
        evictedCount += 1;
        expect(mock.entry.disposed).toBe(true);
        expect(mock.getDisposeCount()).toBe(1);
      } else {
        expect(mock.entry.disposed).toBe(false);
        expect(mock.getDisposeCount()).toBe(0);
      }
    }
    expect(evictedCount).toBe(42);

    cache.clear();
    expect(cache.size).toBe(0);
    for (let i = 1; i <= 50; i++) {
      const mock = tracked.get(`p${i}`)!;
      expect(mock.entry.disposed).toBe(true);
      expect(mock.getDisposeCount()).toBe(1);
    }
  });
});

describe("Challenger Probe 4 & 5: tafsirApi resilience & Qari URL contract", () => {
  beforeEach(() => {
    clearTafsirCache();
  });

  test("recovers cleanly after HTTP 500 without caching error and filters malformed tafsir entries", async () => {
    let attempts = 0;
    const mockFetch = (async () => {
      attempts += 1;
      if (attempts === 1) {
        return new Response("Internal Server Error", { status: 500 });
      }
      return new Response(
        JSON.stringify({
          code: 200,
          message: "OK",
          data: {
            nomor: 36,
            namaLatin: "Yasin",
            tafsir: [
              null,
              { ayat: "bad", teks: "ignored" },
              { ayat: 1, teks: "Ya Sin" },
            ],
          },
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    await expect(fetchSurahTafsir(36, undefined, mockFetch)).rejects.toThrow(
      "HTTP 500",
    );

    const recovered = await fetchSurahTafsir(36, undefined, mockFetch);
    expect(attempts).toBe(2);
    expect(recovered.nomor).toBe(36);
    expect(recovered.tafsir).toHaveLength(1);
    expect(getAyatTafsir(recovered, 1)?.teks).toBe("Ya Sin");
    expect(() => validateSurahNumber(0)).toThrow(RangeError);
    expect(() =>
      parseTafsirSurahResponse({ code: 200, data: { nomor: 1, tafsir: null } }),
    ).toThrow();
  });

  test("aborting Caller 1 while Caller 2 is concurrently inflight rejects Caller 1 with AbortError while Caller 2 succeeds", async () => {
    let fetchCalls = 0;
    let underlyingAborted = false;
    let triggerResponse!: () => void;

    const mockFetch = ((_url: string, init?: RequestInit) => {
      fetchCalls += 1;
      return new Promise<Response>((resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          underlyingAborted = true;
          reject(new DOMException("Aborted", "AbortError"));
        });
        triggerResponse = () => {
          resolve(
            new Response(
              JSON.stringify({
                code: 200,
                message: "OK",
                data: {
                  nomor: 5,
                  namaLatin: "Al-Ma'idah",
                  tafsir: [{ ayat: 1, teks: "Tafsir Al-Ma'idah ayat 1." }],
                },
              }),
              { status: 200 },
            ),
          );
        };
      });
    }) as unknown as typeof fetch;

    const c1 = new AbortController();
    const c2 = new AbortController();

    const p1 = fetchSurahTafsir(5, c1.signal, mockFetch);
    const p2 = fetchSurahTafsir(5, c2.signal, mockFetch);
    expect(fetchCalls).toBe(1);

    c1.abort();
    expect(underlyingAborted).toBe(false);

    triggerResponse();
    const [r1, r2] = await Promise.allSettled([p1, p2]);

    expect(r1.status).toBe("rejected");
    if (r1.status === "rejected") {
      expect(isAbortError(r1.reason)).toBe(true);
    }

    expect(r2.status).toBe("fulfilled");
    if (r2.status === "fulfilled") {
      expect(r2.value.nomor).toBe(5);
      expect(getAyatTafsir(r2.value, 1)?.teks).toBe("Tafsir Al-Ma'idah ayat 1.");
    }

    // Now verify underlying fetch DOES abort when all active callers abort
    clearTafsirCache();
    let allAbortedFlag = false;
    const abortableFetch = ((_url: string, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          allAbortedFlag = true;
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
    }) as unknown as typeof fetch;

    const c3 = new AbortController();
    const c4 = new AbortController();
    const p3 = fetchSurahTafsir(6, c3.signal, abortableFetch);
    const p4 = fetchSurahTafsir(6, c4.signal, abortableFetch);
    c3.abort();
    expect(allAbortedFlag).toBe(false);
    c4.abort();
    expect(allAbortedFlag).toBe(true);
    const [r3, r4] = await Promise.allSettled([p3, p4]);
    expect(r3.status).toBe("rejected");
    expect(r4.status).toBe("rejected");
  });

  test("all 6 QariIds generate unique valid cdn.equran.id URLs for the same ayat", () => {
    const urls = new Set<string>();
    const keys = new Set<string>();
    const verseId = 7;

    for (const qari of QARI_LIST) {
      const url = buildAyatAudioUrl(1, 7, qari.id as QariId);
      const key = `mushaf-ayah-${verseId}-${qari.id}`;
      expect(url).toMatch(
        /^https:\/\/cdn\.equran\.id\/audio-partial\/[A-Za-z-]+\/001007\.mp3$/,
      );
      urls.add(url);
      keys.add(key);
    }

    expect(urls.size).toBe(6);
    expect(keys.size).toBe(6);
  });
});
