import { beforeEach, describe, expect, test } from "bun:test";
import type * as THREE from "three";
import { QARI_LIST, type QariId } from "@/data/qaris";
import {
  buildAyatAudioUrl,
  canvasRectToUVRect,
  disposePageTextureData,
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
  type TafsirSurahData,
} from "@/types/mushaf3d";

interface MockTextureEntryResult {
  entry: MushafPageTextureData;
  getDisposeCount: () => number;
}

function createMockTextureEntry(
  pageNumber: number,
  atmosphere: MushafPageTextureData["atmosphere"] = "warm",
): MockTextureEntryResult {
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

function createMockFetch(
  handler: () => Promise<Response>,
): typeof fetch {
  return handler as unknown as typeof fetch;
}

function createValidTafsirPayload(nomorSurah: number, ayatCount = 3) {
  return {
    code: 200,
    message: "Data retrieved successfully",
    data: {
      nomor: nomorSurah,
      nama: "الفاتحة",
      namaLatin: "Al-Fatihah",
      jumlahAyat: ayatCount,
      tempatTurun: "Mekah",
      arti: "Pembukaan",
      deskripsi: "Surah pembuka Al-Quran.",
      audioFull: {
        "05": "https://cdn.equran.id/audio-full/Misyari-Rasyid-Al-Afasi/001.mp3",
      },
      tafsir: Array.from({ length: ayatCount }, (_, idx) => ({
        ayat: idx + 1,
        teks: `Tafsir ayat ke-${idx + 1} untuk surah ${nomorSurah}.`,
      })),
      suratSelanjutnya: {
        nomor: nomorSurah < 114 ? nomorSurah + 1 : 1,
        nama: "البقرة",
        namaLatin: "Al-Baqarah",
        jumlahAyat: 286,
      },
      suratSebelumnya: false,
    },
  };
}

describe("REKAL_DIMENSIONS & MUSHAF_3D_DIMENSIONS spatial invariants", () => {
  test("vAngleDeg is within [25, 30] and vAngleRad matches radians conversion", () => {
    expect(REKAL_DIMENSIONS.vAngleDeg).toBeGreaterThanOrEqual(25);
    expect(REKAL_DIMENSIONS.vAngleDeg).toBeLessThanOrEqual(30);
    expect(REKAL_DIMENSIONS.vAngleRad).toBeCloseTo(
      (REKAL_DIMENSIONS.vAngleDeg * Math.PI) / 180,
      10,
    );
  });

  test("legSpanHalfX is positive and cuts flush at ground y = 0", () => {
    const expectedHalfSpan =
      REKAL_DIMENSIONS.pivotY / Math.tan(REKAL_DIMENSIONS.vAngleRad);
    expect(REKAL_DIMENSIONS.legSpanHalfX).toBeGreaterThan(0);
    expect(REKAL_DIMENSIONS.legSpanHalfX).toBeCloseTo(expectedHalfSpan, 10);

    const groundContactY =
      REKAL_DIMENSIONS.pivotY -
      REKAL_DIMENSIONS.legSpanHalfX * Math.tan(REKAL_DIMENSIONS.vAngleRad);
    expect(groundContactY).toBeCloseTo(0, 10);
  });

  test("anti-Z-fighting clearances and thicknesses are strictly positive", () => {
    expect(MUSHAF_3D_DIMENSIONS.coverClearanceY).toBeGreaterThan(0);
    expect(MUSHAF_3D_DIMENSIONS.activePageGapY).toBeGreaterThan(0);
    expect(MUSHAF_3D_DIMENSIONS.activePageArchHeight).toBeGreaterThan(0);
    expect(MUSHAF_3D_DIMENSIONS.coverThickness).toBeGreaterThan(0);
    expect(MUSHAF_3D_DIMENSIONS.pageStackThickness).toBeGreaterThan(0);
    expect(REKAL_DIMENSIONS.boardThickness).toBeGreaterThan(0);
  });

  test("center-spine world-X clearances are positive for both active page and cover", () => {
    const theta = REKAL_DIMENSIONS.vAngleRad;
    const activePageY =
      MUSHAF_3D_DIMENSIONS.coverClearanceY +
      MUSHAF_3D_DIMENSIONS.coverThickness +
      MUSHAF_3D_DIMENSIONS.pageStackThickness +
      MUSHAF_3D_DIMENSIONS.activePageGapY;

    const activePageWorldX =
      MUSHAF_3D_DIMENSIONS.gutterGapHalf * Math.cos(theta) -
      activePageY * Math.sin(theta);
    expect(activePageWorldX).toBeGreaterThan(0);

    const coverTopY =
      MUSHAF_3D_DIMENSIONS.coverClearanceY + MUSHAF_3D_DIMENSIONS.coverThickness;
    const coverWorldX =
      MUSHAF_3D_DIMENSIONS.coverInnerMargin * Math.cos(theta) -
      coverTopY * Math.sin(theta);
    expect(coverWorldX).toBeGreaterThan(0);
  });

  test("cover Z half-extent clears front book-stop ledge and stays within wing bounds", () => {
    const coverHalfZ =
      MUSHAF_3D_DIMENSIONS.pageHeight / 2 + MUSHAF_3D_DIMENSIONS.coverOverhang;
    expect(coverHalfZ).toBeLessThan(REKAL_DIMENSIONS.frontLedgeInnerZ);

    expect(
      REKAL_DIMENSIONS.frontLedgeInnerZ + REKAL_DIMENSIONS.frontLedgeThickness,
    ).toBeLessThanOrEqual(REKAL_DIMENSIONS.wingDepthZ / 2);

    const coverOuterX =
      MUSHAF_3D_DIMENSIONS.gutterGapHalf +
      MUSHAF_3D_DIMENSIONS.pageWidth +
      MUSHAF_3D_DIMENSIONS.coverOverhang;
    expect(coverOuterX).toBeLessThanOrEqual(REKAL_DIMENSIONS.wingLength);

    expect(MUSHAF_3D_DIMENSIONS.cameraFov).toBeGreaterThan(0);
    for (const coord of MUSHAF_3D_DIMENSIONS.cameraPos) {
      expect(Number.isFinite(coord)).toBe(true);
    }
    for (const coord of MUSHAF_3D_DIMENSIONS.cameraTarget) {
      expect(Number.isFinite(coord)).toBe(true);
    }
  });
});

describe("Arabic-Indic digits, UV mapping, hit testing & texture cache", () => {
  test("toArabicIndicDigits converts integers and handles non-finite values", () => {
    expect(toArabicIndicDigits(0)).toBe("٠");
    expect(toArabicIndicDigits(1)).toBe("١");
    expect(toArabicIndicDigits(255)).toBe("٢٥٥");
    expect(toArabicIndicDigits(604)).toBe("٦٠٤");
    expect(toArabicIndicDigits(12.9)).toBe("١٢");
    expect(toArabicIndicDigits(Number.NaN)).toBe("");
    expect(toArabicIndicDigits(Number.POSITIVE_INFINITY)).toBe("");
  });

  test("canvasRectToUVRect converts top-left canvas rects to clamped Three.js UV bounds", () => {
    const uvRect = canvasRectToUVRect({
      verseKey: "2:255",
      surahNumber: 2,
      verseNumber: 255,
      lineNumber: 3,
      x: 100,
      y: 200,
      width: 300,
      height: 100,
      canvasWidth: 1000,
      canvasHeight: 1000,
    });

    expect(uvRect.uMin).toBeCloseTo(0.1, 8);
    expect(uvRect.uMax).toBeCloseTo(0.4, 8);
    expect(uvRect.vMax).toBeCloseTo(0.8, 8);
    expect(uvRect.vMin).toBeCloseTo(0.7, 8);

    // Uses default PAGE_TEXTURE_WIDTH x PAGE_TEXTURE_HEIGHT and clamps overflow
    const clampedRect = canvasRectToUVRect({
      verseKey: "1:1",
      surahNumber: 1,
      verseNumber: 1,
      lineNumber: 1,
      x: -50,
      y: -20,
      width: PAGE_TEXTURE_WIDTH + 200,
      height: PAGE_TEXTURE_HEIGHT + 100,
    });
    expect(clampedRect.uMin).toBe(0);
    expect(clampedRect.uMax).toBe(1);
    expect(clampedRect.vMin).toBe(0);
    expect(clampedRect.vMax).toBe(1);
  });

  test("hitTestAyatUV handles exact hits, smallest-area overlap tie-break, tolerance, and misses", () => {
    const outerRect: AyatUVRect = {
      verseKey: "2:255",
      surahNumber: 2,
      verseNumber: 255,
      lineNumber: 4,
      uMin: 0.2,
      uMax: 0.8,
      vMin: 0.4,
      vMax: 0.6,
    };
    const innerSmallRect: AyatUVRect = {
      verseKey: "2:256",
      surahNumber: 2,
      verseNumber: 256,
      lineNumber: 4,
      uMin: 0.45,
      uMax: 0.55,
      vMin: 0.45,
      vMax: 0.55,
    };
    const headerGapRect: AyatUVRect = {
      verseKey: "2:257",
      surahNumber: 2,
      verseNumber: 257,
      lineNumber: 1,
      uMin: 0.2,
      uMax: 0.7,
      vMin: 0.8,
      vMax: 0.86,
    };

    // Exact hit in non-overlapping region
    expect(hitTestAyatUV({ x: 0.25, y: 0.5 }, [outerRect, innerSmallRect])?.verseKey).toBe(
      "2:255",
    );

    // Overlapping exact hit: smallest area wins regardless of order
    expect(hitTestAyatUV({ x: 0.5, y: 0.5 }, [outerRect, innerSmallRect])?.verseKey).toBe(
      "2:256",
    );
    expect(hitTestAyatUV({ x: 0.5, y: 0.5 }, [innerSmallRect, outerRect])?.verseKey).toBe(
      "2:256",
    );

    // Tolerance boundary hit just outside rect (within default 0.012)
    expect(
      hitTestAyatUV({ x: 0.192, y: 0.5 }, [outerRect, headerGapRect], 0.012)
        ?.verseKey,
    ).toBe("2:255");

    // Diagonal outside tolerance (> 0.012 Euclidean distance) misses
    expect(
      hitTestAyatUV({ x: 0.19, y: 0.39 }, [outerRect], 0.012),
    ).toBeNull();

    // Misses in header / footer / margins outside tolerance
    expect(hitTestAyatUV({ x: 0.5, y: 0.95 }, [outerRect, headerGapRect])).toBeNull();
    expect(hitTestAyatUV({ x: 0.5, y: 0.05 }, [outerRect, headerGapRect])).toBeNull();
    expect(hitTestAyatUV({ x: 0.05, y: 0.5 }, [outerRect, headerGapRect])).toBeNull();

    // Empty / invalid inputs
    expect(hitTestAyatUV({ x: 0.5, y: 0.5 }, [])).toBeNull();
    expect(hitTestAyatUV({ x: Number.NaN, y: 0.5 }, [outerRect])).toBeNull();
  });

  test("MushafPageTextureCache enforces LRU eviction, pinning protection, and disposal", () => {
    const cache = new MushafPageTextureCache(6);

    const mocks = new Map<string, MockTextureEntryResult>();
    for (let i = 1; i <= 6; i++) {
      const key = `p-${i}`;
      const mock = createMockTextureEntry(i);
      mocks.set(key, mock);
      cache.set(key, mock.entry);
    }

    expect(cache.size).toBe(6);

    // Pin p-1 and p-2 so they cannot be evicted even though p-1 is oldest
    cache.setPinnedKeys(["p-1", "p-2"]);

    // Touch p-3 to refresh its LRU order; p-4 becomes oldest unpinned entry
    expect(cache.get("p-3")?.pageNumber).toBe(3);

    // Inserting p-7 should evict p-4 (oldest unpinned) and dispose it once
    const mock7 = createMockTextureEntry(7);
    mocks.set("p-7", mock7);
    cache.set("p-7", mock7.entry);

    expect(cache.size).toBe(6);
    expect(cache.has("p-1")).toBe(true);
    expect(cache.has("p-2")).toBe(true);
    expect(cache.has("p-3")).toBe(true);
    expect(cache.has("p-4")).toBe(false);
    expect(mocks.get("p-4")?.entry.disposed).toBe(true);
    expect(mocks.get("p-4")?.getDisposeCount()).toBe(1);
    expect(mocks.get("p-1")?.entry.disposed).toBe(false);
    expect(mocks.get("p-1")?.getDisposeCount()).toBe(0);

    // Calling disposePageTextureData twice on same entry is idempotent
    disposePageTextureData(mocks.get("p-4")?.entry);
    expect(mocks.get("p-4")?.getDisposeCount()).toBe(1);

    // Unpinning p-1 while over capacity or inserting another entry allows p-1 eviction
    const mock8 = createMockTextureEntry(8);
    mocks.set("p-8", mock8);
    cache.set("p-8", mock8.entry); // evicts p-5
    expect(cache.has("p-5")).toBe(false);
    expect(mocks.get("p-5")?.entry.disposed).toBe(true);

    // Even when all remaining unpinned are fewer, pinned keys survive setPinnedKeys expansion
    const mock9 = createMockTextureEntry(9);
    mocks.set("p-9", mock9);
    cache.set("p-9", mock9.entry); // evicts p-6
    expect(cache.has("p-1")).toBe(true);
    expect(cache.has("p-2")).toBe(true);

    // Unpin p-1 and add p-10 -> p-3 or p-1 gets evicted; test explicit delete & clear
    cache.unpin("p-1");
    expect(cache.delete("p-1")).toBe(true);
    expect(mocks.get("p-1")?.entry.disposed).toBe(true);
    expect(mocks.get("p-1")?.getDisposeCount()).toBe(1);

    // clear() disposes all remaining entries including pinned p-2
    cache.clear();
    expect(cache.size).toBe(0);
    expect(mocks.get("p-2")?.entry.disposed).toBe(true);
    expect(mocks.get("p-2")?.getDisposeCount()).toBe(1);
    expect(mocks.get("p-7")?.entry.disposed).toBe(true);
    expect(mocks.get("p-9")?.entry.disposed).toBe(true);
  });
});

describe("buildAyatAudioUrl", () => {
  test("maps all 6 QariIds to padded SSSAAA.mp3 cdn.equran.id URLs", () => {
    const expectedSlugs: Record<QariId, string> = {
      "01": "Abdullah-Al-Juhany",
      "02": "Abdul-Muhsin-Al-Qasim",
      "03": "Abdurrahman-as-Sudais",
      "04": "Ibrahim-Al-Dossari",
      "05": "Misyari-Rasyid-Al-Afasi",
      "06": "Yasser-Al-Dosari",
    };

    expect(QARI_LIST).toHaveLength(6);

    for (const qari of QARI_LIST) {
      expect(buildAyatAudioUrl(2, 255, qari.id)).toBe(
        `https://cdn.equran.id/audio-partial/${expectedSlugs[qari.id]}/002255.mp3`,
      );
      expect(buildAyatAudioUrl(1, 1, qari.id)).toBe(
        `https://cdn.equran.id/audio-partial/${expectedSlugs[qari.id]}/001001.mp3`,
      );
      expect(buildAyatAudioUrl(114, 6, qari.id)).toBe(
        `https://cdn.equran.id/audio-partial/${expectedSlugs[qari.id]}/114006.mp3`,
      );
    }

    // Defensive fallback to Qari 05 when an unknown id is passed at runtime
    expect(buildAyatAudioUrl(36, 58, "99" as unknown as QariId)).toBe(
      "https://cdn.equran.id/audio-partial/Misyari-Rasyid-Al-Afasi/036058.mp3",
    );
  });
});

describe("tafsirApi", () => {
  beforeEach(() => {
    clearTafsirCache();
  });

  test("validateSurahNumber accepts 1..114 and rejects invalid numbers with RangeError", () => {
    expect(validateSurahNumber(1)).toBe(1);
    expect(validateSurahNumber(36)).toBe(36);
    expect(validateSurahNumber(114)).toBe(114);

    for (const invalid of [0, -1, 115, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => validateSurahNumber(invalid)).toThrow(RangeError);
    }
  });

  test("parseTafsirSurahResponse parses valid payload and rejects malformed payloads", () => {
    const valid = createValidTafsirPayload(1, 7);
    const parsed = parseTafsirSurahResponse(valid);

    expect(parsed.nomor).toBe(1);
    expect(parsed.namaLatin).toBe("Al-Fatihah");
    expect(parsed.tafsir).toHaveLength(7);
    expect(parsed.tafsir[0]).toEqual({
      ayat: 1,
      teks: "Tafsir ayat ke-1 untuk surah 1.",
    });

    expect(() => parseTafsirSurahResponse(null)).toThrow();
    expect(() => parseTafsirSurahResponse("bad")).toThrow();
    expect(() =>
      parseTafsirSurahResponse({ code: 500, message: "Server error", data: {} }),
    ).toThrow();
    expect(() =>
      parseTafsirSurahResponse({ code: 200, message: "OK", data: null }),
    ).toThrow();
    expect(() =>
      parseTafsirSurahResponse({
        code: 200,
        message: "OK",
        data: { nomor: 1, tafsir: "not-an-array" },
      }),
    ).toThrow();
    expect(() =>
      parseTafsirSurahResponse({
        code: 200,
        message: "OK",
        data: { nomor: 115, tafsir: [] },
      }),
    ).toThrow();
  });

  test("getAyatTafsir finds matching ayat or returns null", () => {
    const surahData: TafsirSurahData = parseTafsirSurahResponse(
      createValidTafsirPayload(2, 5),
    );

    expect(getAyatTafsir(surahData, 3)).toEqual({
      ayat: 3,
      teks: "Tafsir ayat ke-3 untuk surah 2.",
    });
    expect(getAyatTafsir(surahData, 99)).toBeNull();
    expect(getAyatTafsir(surahData, 0)).toBeNull();
    expect(getAyatTafsir(surahData, -2)).toBeNull();
    expect(getAyatTafsir(surahData, 1.5)).toBeNull();
    expect(getAyatTafsir(null, 1)).toBeNull();
    expect(getAyatTafsir(undefined, 1)).toBeNull();
  });

  test("fetchSurahTafsir caches successful responses and deduplicates inflight calls", async () => {
    let fetchCalls = 0;
    let resolveResponse!: (value: Response) => void;

    const mockFetch = createMockFetch(async () => {
      fetchCalls += 1;
      return new Promise<Response>((resolve) => {
        resolveResponse = resolve;
      });
    });

    const p1 = fetchSurahTafsir(2, undefined, mockFetch);
    const p2 = fetchSurahTafsir(2, undefined, mockFetch);
    const p3 = fetchSurahTafsir(2, undefined, mockFetch);

    // Concurrent calls share a single inflight fetch
    expect(fetchCalls).toBe(1);

    resolveResponse(
      new Response(JSON.stringify(createValidTafsirPayload(2, 4)), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
    expect(r1.nomor).toBe(2);
    expect(r1.tafsir).toHaveLength(4);
    expect(r2).toBe(r1);
    expect(r3).toBe(r1);

    // Subsequent call uses cache without calling fetch again
    const cachedResult = await fetchSurahTafsir(2, undefined, mockFetch);
    expect(fetchCalls).toBe(1);
    expect(cachedResult).toBe(r1);

    // clearTafsirCache resets cache so a new fetch occurs
    clearTafsirCache();
    const immediateFetch = createMockFetch(async () => {
      fetchCalls += 1;
      return new Response(JSON.stringify(createValidTafsirPayload(2, 2)), {
        status: 200,
      });
    });

    const refreshed = await fetchSurahTafsir(2, undefined, immediateFetch);
    expect(fetchCalls).toBe(2);
    expect(refreshed.tafsir).toHaveLength(2);
  });

  test("fetchSurahTafsir does not cache HTTP errors and propagates AbortError cleanly", async () => {
    let attempt = 0;
    const mockFetch = createMockFetch(async () => {
      attempt += 1;
      if (attempt === 1) {
        return new Response("Not Found", { status: 404 });
      }
      return new Response(JSON.stringify(createValidTafsirPayload(18, 3)), {
        status: 200,
      });
    });

    await expect(fetchSurahTafsir(18, undefined, mockFetch)).rejects.toThrow(
      "Gagal memuat tafsir surah 18 (HTTP 404).",
    );

    // Second attempt retries instead of returning cached error
    const recovered = await fetchSurahTafsir(18, undefined, mockFetch);
    expect(attempt).toBe(2);
    expect(recovered.nomor).toBe(18);

    // Pre-aborted signal rejects with AbortError without hitting fetch
    const controller = new AbortController();
    controller.abort();
    let abortedFetchCalled = false;
    const neverCalledFetch = createMockFetch(async () => {
      abortedFetchCalled = true;
      return new Response("", { status: 200 });
    });

    let caughtError: unknown = null;
    try {
      await fetchSurahTafsir(19, controller.signal, neverCalledFetch);
    } catch (error) {
      caughtError = error;
    }
    expect(isAbortError(caughtError)).toBe(true);
    expect(abortedFetchCalled).toBe(false);
  });
});
