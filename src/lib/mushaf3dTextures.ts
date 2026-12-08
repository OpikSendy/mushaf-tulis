import * as THREE from "three";
import type { ReadingAtmosphere } from "@/app/page";
import type { QariId } from "@/data/qaris";
import type {
  AyatUVRect,
  MushafChapterInfo,
  MushafPageTextureData,
} from "@/types/mushaf3d";
import type { MushafPageData, MushafWord } from "@/types/quran";

export const PAGE_TEXTURE_WIDTH = 1024;
export const PAGE_TEXTURE_HEIGHT = 1448;

const FALLBACK_ARABIC_FONT = '"Scheherazade New", "Amiri", serif';
const ARABIC_INDIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];

const QARI_AUDIO_SLUGS: Record<QariId, string> = {
  "01": "Abdullah-Al-Juhany",
  "02": "Abdul-Muhsin-Al-Qasim",
  "03": "Abdurrahman-as-Sudais",
  "04": "Ibrahim-Al-Dossari",
  "05": "Misyari-Rasyid-Al-Afasi",
  "06": "Yasser-Al-Dosari",
};

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function toArabicIndicDigits(num: number): string {
  if (!Number.isFinite(num)) return "";
  return String(Math.trunc(num))
    .split("")
    .map((ch) => {
      const idx = ch.charCodeAt(0) - 48;
      return idx >= 0 && idx <= 9 ? ARABIC_INDIC_DIGITS[idx] : ch;
    })
    .join("");
}

export function canvasRectToUVRect(params: {
  verseKey: string;
  surahNumber: number;
  verseNumber: number;
  lineNumber: number;
  x: number;
  y: number;
  width: number;
  height: number;
  canvasWidth?: number;
  canvasHeight?: number;
}): AyatUVRect {
  const cw =
    params.canvasWidth && params.canvasWidth > 0
      ? params.canvasWidth
      : PAGE_TEXTURE_WIDTH;
  const ch =
    params.canvasHeight && params.canvasHeight > 0
      ? params.canvasHeight
      : PAGE_TEXTURE_HEIGHT;

  const x0 = Math.min(params.x, params.x + params.width);
  const x1 = Math.max(params.x, params.x + params.width);
  const y0 = Math.min(params.y, params.y + params.height);
  const y1 = Math.max(params.y, params.y + params.height);

  return {
    verseKey: params.verseKey,
    surahNumber: params.surahNumber,
    verseNumber: params.verseNumber,
    lineNumber: params.lineNumber,
    uMin: clamp01(x0 / cw),
    uMax: clamp01(x1 / cw),
    vMin: clamp01(1 - y1 / ch),
    vMax: clamp01(1 - y0 / ch),
  };
}

export function hitTestAyatUV(
  uv: { x: number; y: number },
  hitRects: ReadonlyArray<AyatUVRect>,
  tolerance = 0.012,
): AyatUVRect | null {
  if (
    !uv ||
    !Number.isFinite(uv.x) ||
    !Number.isFinite(uv.y) ||
    hitRects.length === 0
  ) {
    return null;
  }

  let bestExact: AyatUVRect | null = null;
  let bestExactArea = Infinity;

  let bestNear: AyatUVRect | null = null;
  let bestNearDist = Infinity;
  let bestNearArea = Infinity;

  const safeTolerance = Math.max(0, tolerance);

  for (const rect of hitRects) {
    const area =
      Math.max(0, rect.uMax - rect.uMin) * Math.max(0, rect.vMax - rect.vMin);

    if (
      uv.x >= rect.uMin &&
      uv.x <= rect.uMax &&
      uv.y >= rect.vMin &&
      uv.y <= rect.vMax
    ) {
      if (area < bestExactArea) {
        bestExact = rect;
        bestExactArea = area;
      }
      continue;
    }

    if (safeTolerance <= 0) continue;

    const dx =
      uv.x < rect.uMin
        ? rect.uMin - uv.x
        : uv.x > rect.uMax
          ? uv.x - rect.uMax
          : 0;
    const dy =
      uv.y < rect.vMin
        ? rect.vMin - uv.y
        : uv.y > rect.vMax
          ? uv.y - rect.vMax
          : 0;

    if (dx > safeTolerance || dy > safeTolerance) continue;

    const dist = Math.hypot(dx, dy);
    if (dist <= safeTolerance) {
      if (
        dist < bestNearDist - 1e-9 ||
        (Math.abs(dist - bestNearDist) <= 1e-9 && area < bestNearArea)
      ) {
        bestNear = rect;
        bestNearDist = dist;
        bestNearArea = area;
      }
    }
  }

  return bestExact ?? bestNear;
}

export function buildAyatAudioUrl(
  surahNumber: number,
  verseNumber: number,
  qariId: QariId,
): string {
  const slug = QARI_AUDIO_SLUGS[qariId] ?? QARI_AUDIO_SLUGS["05"];
  const sss = String(Math.max(1, Math.trunc(surahNumber))).padStart(3, "0");
  const aaa = String(Math.max(1, Math.trunc(verseNumber))).padStart(3, "0");
  return `https://cdn.equran.id/audio-partial/${slug}/${sss}${aaa}.mp3`;
}

export function resolveArabicFontFamily(): string {
  if (typeof document === "undefined" || typeof getComputedStyle !== "function") {
    return FALLBACK_ARABIC_FONT;
  }

  try {
    if (document.body) {
      const probe = document.createElement("span");
      probe.className = "font-arabic";
      probe.style.position = "absolute";
      probe.style.visibility = "hidden";
      probe.style.pointerEvents = "none";
      probe.textContent = "بِسْمِ اللَّهِ";
      document.body.appendChild(probe);
      try {
        const computed = getComputedStyle(probe).fontFamily.trim();
        if (computed && !computed.includes("var(")) {
          return computed;
        }
      } finally {
        probe.remove();
      }
    }

    const cssVar = getComputedStyle(document.documentElement)
      .getPropertyValue("--font-arabic")
      .trim();
    if (cssVar && !cssVar.includes("var(")) {
      return `${cssVar}, "Amiri", serif`;
    }
  } catch {
    // Fallback below
  }

  return FALLBACK_ARABIC_FONT;
}

// Session-level wood grain & relief texture cache (do NOT dispose on component unmount)
const woodTextureCache = new Map<
  ReadingAtmosphere,
  { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture }
>();

export function getWoodTextures(atmosphere: ReadingAtmosphere = "warm"): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const cached = woodTextureCache.get(atmosphere);
  if (cached) {
    return cached;
  }

  const size = 512;
  const isNight = atmosphere === "night";
  const isSepia = atmosphere === "sepia";

  const baseWood = isNight ? "#332419" : isSepia ? "#5E3F27" : "#6D492D";
  const midWood = isNight ? "#261A12" : isSepia ? "#4B311D" : "#563821";
  const darkGrain = isNight ? "rgba(14, 9, 6, 0.42)" : "rgba(44, 24, 12, 0.34)";
  const lightStreak = isNight
    ? "rgba(164, 122, 82, 0.12)"
    : "rgba(196, 146, 98, 0.16)";
  const goldInlay = isNight
    ? "rgba(196, 160, 102, 0.28)"
    : "rgba(182, 138, 76, 0.24)";

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext("2d");

  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0, baseWood);
    grad.addColorStop(0.5, midWood);
    grad.addColorStop(1, baseWood);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Organic teak/walnut Bezier wood grain fibers
    for (let i = 0; i < 68; i++) {
      const yBase = (i / 68) * size;
      const amp = 6 + (i % 5) * 3;
      ctx.beginPath();
      ctx.moveTo(0, yBase);
      ctx.bezierCurveTo(
        size * 0.3,
        yBase + Math.sin(i * 0.7) * amp,
        size * 0.7,
        yBase - Math.cos(i * 0.5) * amp,
        size,
        yBase,
      );
      ctx.strokeStyle = i % 3 === 0 ? lightStreak : darkGrain;
      ctx.lineWidth = i % 4 === 0 ? 2.4 : 1.1;
      ctx.stroke();
    }

    // Fine wood pores
    for (let i = 0; i < 420; i++) {
      const px = (i * 97) % size;
      const py = (i * 151) % size;
      const len = 10 + (i % 18);
      ctx.fillStyle = i % 2 === 0 ? darkGrain : lightStreak;
      ctx.fillRect(px, py, len, 1.2);
    }

    // Subtle carved geometric border & floral corner accents
    ctx.strokeStyle = goldInlay;
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, size - 36, size - 36);
    ctx.lineWidth = 1.4;
    ctx.strokeRect(28, 28, size - 56, size - 56);

    const drawFloralRosette = (cx: number, cy: number, radius: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = goldInlay;
      ctx.lineWidth = 1.6;
      for (let p = 0; p < 8; p++) {
        ctx.save();
        ctx.rotate((p * Math.PI) / 4);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(radius * 0.45, -radius * 0.35, radius, 0);
        ctx.quadraticCurveTo(radius * 0.45, radius * 0.35, 0, 0);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    };

    drawFloralRosette(56, 56, 20);
    drawFloralRosette(size - 56, 56, 20);
    drawFloralRosette(56, size - 56, 20);
    drawFloralRosette(size - 56, size - 56, 20);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.needsUpdate = true;

  // Bump canvas for wood grain + carved floral relief
  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d");

  if (bCtx) {
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 68; i++) {
      const yBase = (i / 68) * size;
      const amp = 6 + (i % 5) * 3;
      bCtx.beginPath();
      bCtx.moveTo(0, yBase);
      bCtx.bezierCurveTo(
        size * 0.3,
        yBase + Math.sin(i * 0.7) * amp,
        size * 0.7,
        yBase - Math.cos(i * 0.5) * amp,
        size,
        yBase,
      );
      bCtx.strokeStyle = i % 2 === 0 ? "#686868" : "#969696";
      bCtx.lineWidth = 1.6;
      bCtx.stroke();
    }

    // Carved border groove & raised floral relief
    bCtx.strokeStyle = "#4A4A4A";
    bCtx.lineWidth = 4;
    bCtx.strokeRect(18, 18, size - 36, size - 36);
    bCtx.strokeStyle = "#B8B8B8";
    bCtx.lineWidth = 2;
    bCtx.strokeRect(28, 28, size - 56, size - 56);

    const drawBumpRosette = (cx: number, cy: number, radius: number) => {
      bCtx.save();
      bCtx.translate(cx, cy);
      bCtx.strokeStyle = "#CFCFCF";
      bCtx.lineWidth = 2.2;
      for (let p = 0; p < 8; p++) {
        bCtx.save();
        bCtx.rotate((p * Math.PI) / 4);
        bCtx.beginPath();
        bCtx.moveTo(0, 0);
        bCtx.quadraticCurveTo(radius * 0.45, -radius * 0.35, radius, 0);
        bCtx.quadraticCurveTo(radius * 0.45, radius * 0.35, 0, 0);
        bCtx.stroke();
        bCtx.restore();
      }
      bCtx.restore();
    };

    drawBumpRosette(56, 56, 20);
    drawBumpRosette(size - 56, 56, 20);
    drawBumpRosette(56, size - 56, 20);
    drawBumpRosette(size - 56, size - 56, 20);
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;
  bumpMap.needsUpdate = true;

  const pair = { map, bumpMap };
  woodTextureCache.set(atmosphere, pair);
  return pair;
}

interface PageThemePalette {
  paperBg: string;
  paperInner: string;
  borderOrnament: string;
  borderSoft: string;
  textPrimary: string;
  textSecondary: string;
  accentEmerald: string;
  accentGold: string;
  bannerBg: string;
  highlightBg: string;
  highlightBorder: string;
  spineShadow: string;
}

function getPagePalette(atmosphere: ReadingAtmosphere): PageThemePalette {
  if (atmosphere === "night") {
    return {
      paperBg: "#1A221D",
      paperInner: "#1F2822",
      borderOrnament: "#8E7A55",
      borderSoft: "#2D3B32",
      textPrimary: "#EAE3D5",
      textSecondary: "#BFB7A6",
      accentEmerald: "#5EB380",
      accentGold: "#D4B172",
      bannerBg: "#242E27",
      highlightBg: "rgba(94, 179, 128, 0.22)",
      highlightBorder: "rgba(212, 177, 114, 0.65)",
      spineShadow: "rgba(0, 0, 0, 0.42)",
    };
  }
  if (atmosphere === "sepia") {
    return {
      paperBg: "#F4ECD8",
      paperInner: "#EFE5CE",
      borderOrnament: "#BC9F71",
      borderSoft: "#DDD0B8",
      textPrimary: "#312820",
      textSecondary: "#5E4F40",
      accentEmerald: "#265C3E",
      accentGold: "#8C4F19",
      bannerBg: "#E6DAC2",
      highlightBg: "rgba(38, 92, 62, 0.14)",
      highlightBorder: "rgba(140, 79, 25, 0.48)",
      spineShadow: "rgba(44, 30, 14, 0.18)",
    };
  }
  return {
    paperBg: "#FCF9F2",
    paperInner: "#FAF6EC",
    borderOrnament: "#CBB793",
    borderSoft: "#E5DEC9",
    textPrimary: "#292524",
    textSecondary: "#57534E",
    accentEmerald: "#215E3C",
    accentGold: "#9A5B1D",
    bannerBg: "#EFECE3",
    highlightBg: "rgba(33, 94, 60, 0.14)",
    highlightBorder: "rgba(33, 94, 60, 0.46)",
    spineShadow: "rgba(28, 25, 23, 0.14)",
  };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCornerMedallion(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  strokeColor: string,
  fillColor: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  for (let pass = 0; pass < 2; pass++) {
    ctx.save();
    ctx.rotate((pass * Math.PI) / 4);
    const half = radius * 0.72;
    ctx.fillStyle = fillColor;
    ctx.fillRect(-half, -half, half * 2, half * 2);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-half, -half, half * 2, half * 2);
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.25, 0, Math.PI * 2);
  ctx.fillStyle = strokeColor;
  ctx.fill();
  ctx.restore();
}

function drawMadinahPageFrame(
  ctx: CanvasRenderingContext2D,
  pageNumber: number,
  palette: PageThemePalette,
): void {
  const W = PAGE_TEXTURE_WIDTH;
  const H = PAGE_TEXTURE_HEIGHT;

  // Base parchment fill
  ctx.fillStyle = palette.paperBg;
  ctx.fillRect(0, 0, W, H);

  // Subtle deterministic paper grain
  for (let i = 0; i < 520; i++) {
    const px = (i * 113) % W;
    const py = (i * 197) % H;
    ctx.fillStyle =
      i % 2 === 0 ? "rgba(130, 110, 80, 0.03)" : "rgba(255, 255, 255, 0.03)";
    ctx.fillRect(px, py, 2 + (i % 4), 1.5);
  }

  // Spine crease shadow (odd = right page -> spine on left edge; even = left page -> spine on right edge)
  const isOddRightPage = pageNumber % 2 === 1;
  const spineGrad = isOddRightPage
    ? ctx.createLinearGradient(0, 0, 58, 0)
    : ctx.createLinearGradient(W, 0, W - 58, 0);
  spineGrad.addColorStop(0, palette.spineShadow);
  spineGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = spineGrad;
  ctx.fillRect(isOddRightPage ? 0 : W - 58, 0, 58, H);

  // Outer & inner Madinah ornamental borders
  drawRoundedRectPath(ctx, 34, 32, W - 68, H - 64, 14);
  ctx.strokeStyle = palette.borderOrnament;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  drawRoundedRectPath(ctx, 48, 46, W - 96, H - 92, 10);
  ctx.strokeStyle = palette.borderOrnament;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Corner medallions
  drawCornerMedallion(ctx, 48, 46, 11, palette.borderOrnament, palette.paperBg);
  drawCornerMedallion(ctx, W - 48, 46, 11, palette.borderOrnament, palette.paperBg);
  drawCornerMedallion(ctx, 48, H - 46, 11, palette.borderOrnament, palette.paperBg);
  drawCornerMedallion(
    ctx,
    W - 48,
    H - 46,
    11,
    palette.borderOrnament,
    palette.paperBg,
  );
}

interface LineToken {
  wordText: string;
  endText: string | null;
  verseKey: string;
  surahNumber: number;
  verseNumber: number;
}

function buildLineTokens(
  words: MushafWord[],
  data: MushafPageData,
): LineToken[] {
  const tokens: LineToken[] = [];

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const meta = data.versesByKey[w.verseKey];
    const [surahStr, verseStr] = w.verseKey.split(":");
    const surahNumber = meta?.surahNumber ?? (Number(surahStr) || 1);
    const verseNumber = meta?.verseNumber ?? (Number(verseStr) || 1);

    if (w.charType === "end") {
      // Edge case: line starts with an orphan end-of-ayah rosette
      if (i === 0) {
        const endNum = w.textUthmani.trim() || toArabicIndicDigits(verseNumber);
        tokens.push({
          wordText: "",
          endText: `﴿${endNum}﴾`,
          verseKey: w.verseKey,
          surahNumber,
          verseNumber,
        });
      }
      continue;
    }

    const next = words[i + 1];
    let endText: string | null = null;
    if (next && next.charType === "end") {
      const endNum =
        next.textUthmani.trim() || toArabicIndicDigits(verseNumber);
      endText = `﴿${endNum}﴾`;
      i++;
    }

    tokens.push({
      wordText: w.textUthmani,
      endText,
      verseKey: w.verseKey,
      surahNumber,
      verseNumber,
    });
  }

  return tokens;
}

function parseVerseIds(
  verseKey: string,
  data: MushafPageData,
): { surahNumber: number; verseNumber: number } {
  const meta = data.versesByKey[verseKey];
  if (meta) {
    return { surahNumber: meta.surahNumber, verseNumber: meta.verseNumber };
  }
  const [s, v] = verseKey.split(":");
  return {
    surahNumber: Number(s) || 1,
    verseNumber: Number(v) || 1,
  };
}

export function renderMushafPageTexture(options: {
  pageNumber: number;
  data: MushafPageData | null;
  chapters: Record<number, MushafChapterInfo>;
  atmosphere: ReadingAtmosphere;
  selectedVerseKey?: string | null;
  fontFamily?: string;
}): MushafPageTextureData {
  const {
    pageNumber,
    data,
    chapters,
    atmosphere,
    selectedVerseKey = null,
    fontFamily,
  } = options;

  const resolvedFont = fontFamily ?? resolveArabicFontFamily();
  const palette = getPagePalette(atmosphere);

  const canvas = document.createElement("canvas");
  canvas.width = PAGE_TEXTURE_WIDTH;
  canvas.height = PAGE_TEXTURE_HEIGHT;
  const ctx = canvas.getContext("2d");

  const hitRects: AyatUVRect[] = [];

  if (ctx) {
    const W = PAGE_TEXTURE_WIDTH;
    const H = PAGE_TEXTURE_HEIGHT;

    drawMadinahPageFrame(ctx, pageNumber, palette);

    // Header divider & Footer divider
    ctx.strokeStyle = palette.borderSoft;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(74, 122);
    ctx.lineTo(W - 74, 122);
    ctx.moveTo(74, H - 102);
    ctx.lineTo(W - 74, H - 102);
    ctx.stroke();

    // Footer pill badge
    const footerText = `${toArabicIndicDigits(pageNumber)} · Hal ${pageNumber}`;
    ctx.save();
    ctx.font = `600 20px ${resolvedFont}`;
    const footerW = Math.max(160, ctx.measureText(footerText).width + 44);
    drawRoundedRectPath(ctx, (W - footerW) / 2, H - 90, footerW, 34, 17);
    ctx.fillStyle = palette.bannerBg;
    ctx.fill();
    ctx.strokeStyle = palette.borderOrnament;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = palette.textSecondary;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.direction = "ltr";
    ctx.fillText(footerText, W / 2, H - 73);
    ctx.restore();

    if (!data) {
      // Ornamental loading frame placeholder when data is null
      ctx.save();
      ctx.fillStyle = palette.textSecondary;
      ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(`Hal ${pageNumber}`, 84, 92);

      drawRoundedRectPath(ctx, 180, H / 2 - 110, W - 360, 220, 20);
      ctx.fillStyle = palette.paperInner;
      ctx.fill();
      ctx.strokeStyle = palette.borderOrnament;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      drawCornerMedallion(
        ctx,
        W / 2,
        H / 2 - 44,
        24,
        palette.accentGold,
        palette.paperInner,
      );

      ctx.fillStyle = palette.accentEmerald;
      ctx.font = `700 32px ${resolvedFont}`;
      ctx.textAlign = "center";
      ctx.direction = "rtl";
      ctx.fillText(`الصفحة ${toArabicIndicDigits(pageNumber)}`, W / 2, H / 2 + 16);

      ctx.fillStyle = palette.textSecondary;
      ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.direction = "ltr";
      ctx.fillText("Memuat Mushaf Madinah...", W / 2, H / 2 + 64);
      ctx.restore();
    } else {
      // Top header: Juz + Surah Arabic Title + Arabic Juz label
      ctx.save();
      ctx.fillStyle = palette.textSecondary;
      ctx.font = '600 20px "JetBrains Mono", "Plus Jakarta Sans", monospace';
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.direction = "ltr";
      ctx.fillText(`Juz ${data.juz}`, 84, 92);

      const surahHeaderLabel =
        data.surahNumbers
          .map(
            (num) =>
              chapters[num]?.nameArabic ??
              `سورة ${toArabicIndicDigits(num)}`,
          )
          .join(" · ") || "...";

      ctx.fillStyle = palette.accentEmerald;
      ctx.font = `700 30px ${resolvedFont}`;
      ctx.textAlign = "center";
      ctx.direction = "rtl";
      ctx.fillText(surahHeaderLabel, W / 2, 90);

      ctx.fillStyle = palette.textSecondary;
      ctx.font = `600 22px ${resolvedFont}`;
      ctx.textAlign = "right";
      ctx.direction = "rtl";
      ctx.fillText(`الجزء ${toArabicIndicDigits(data.juz)}`, W - 84, 91);
      ctx.restore();

      const isOpeningSpread = pageNumber === 1 || pageNumber === 2;
      const textTop = isOpeningSpread ? 176 : 138;
      const textBottom = isOpeningSpread ? H - 154 : H - 116;
      const lineHeight = (textBottom - textTop) / 15;
      const leftMargin = isOpeningSpread ? 124 : 84;
      const rightMargin = isOpeningSpread ? W - 124 : W - 84;
      const availWidth = rightMargin - leftMargin;

      if (isOpeningSpread) {
        drawRoundedRectPath(
          ctx,
          leftMargin - 28,
          textTop - 22,
          availWidth + 56,
          textBottom - textTop + 44,
          18,
        );
        ctx.fillStyle = palette.paperInner;
        ctx.fill();
        ctx.strokeStyle = palette.borderOrnament;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      for (let lineNo = 1; lineNo <= 15; lineNo++) {
        const lineTop = textTop + (lineNo - 1) * lineHeight;
        const lineCenterY = lineTop + lineHeight / 2;

        const bannerSurah = data.surahBannersByLine[lineNo];
        if (bannerSurah) {
          const chName =
            chapters[bannerSurah]?.nameArabic ??
            `سورة ${toArabicIndicDigits(bannerSurah)}`;
          ctx.save();
          drawRoundedRectPath(
            ctx,
            leftMargin + 8,
            lineTop + 8,
            availWidth - 16,
            lineHeight - 16,
            10,
          );
          ctx.fillStyle = palette.bannerBg;
          ctx.fill();
          ctx.strokeStyle = palette.borderOrnament;
          ctx.lineWidth = 1.8;
          ctx.stroke();

          ctx.fillStyle = palette.accentEmerald;
          ctx.font = `700 34px ${resolvedFont}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.direction = "rtl";
          ctx.fillText(`سُورَةُ ${chName}`, W / 2, lineCenterY + 1);
          ctx.restore();
          continue;
        }

        if (data.basmalahLines.includes(lineNo)) {
          ctx.save();
          ctx.fillStyle = palette.textPrimary;
          ctx.font = `600 36px ${resolvedFont}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.direction = "rtl";
          ctx.fillText("بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ", W / 2, lineCenterY);
          ctx.restore();
          continue;
        }

        const words = data.wordsByLine[lineNo] ?? [];
        if (words.length === 0) continue;

        const tokens = buildLineTokens(words, data);
        if (tokens.length === 0) continue;

        let fontSize = isOpeningSpread ? 46 : 41;
        let endFontSize = Math.round(fontSize * 0.78);
        const endGap = 4;
        const minWordGap = 9;

        const measureTokens = (mainSize: number, rosetteSize: number) => {
          const measured: Array<{
            token: LineToken;
            wordW: number;
            endW: number;
            totalW: number;
          }> = [];
          let sumW = 0;

          for (const token of tokens) {
            ctx.font = `400 ${mainSize}px ${resolvedFont}`;
            const wordW = token.wordText ? ctx.measureText(token.wordText).width : 0;
            let endW = 0;
            if (token.endText) {
              ctx.font = `600 ${rosetteSize}px ${resolvedFont}`;
              endW = ctx.measureText(token.endText).width;
            }
            const totalW =
              wordW + (token.wordText && token.endText ? endGap : 0) + endW;
            sumW += totalW;
            measured.push({ token, wordW, endW, totalW });
          }

          return { measured, sumW };
        };

        let { measured, sumW } = measureTokens(fontSize, endFontSize);
        const minTotalWidth = sumW + Math.max(0, tokens.length - 1) * minWordGap;
        if (minTotalWidth > availWidth && minTotalWidth > 0) {
          const scale = (availWidth / minTotalWidth) * 0.985;
          fontSize = Math.max(22, Math.floor(fontSize * scale));
          endFontSize = Math.max(18, Math.round(fontSize * 0.78));
          const remeasured = measureTokens(fontSize, endFontSize);
          measured = remeasured.measured;
          sumW = remeasured.sumW;
        }

        const shouldJustify = !isOpeningSpread && measured.length >= 5;
        let wordGap = 13;
        let startRightX = rightMargin;

        if (shouldJustify) {
          const rawJustifyGap =
            (availWidth - sumW) / Math.max(1, measured.length - 1);
          wordGap = Math.max(minWordGap, Math.min(34, rawJustifyGap));
          const actualLineW = sumW + wordGap * (measured.length - 1);
          if (actualLineW < availWidth - 8) {
            // Center lines that hit the max justify cap (e.g. short surah ending lines)
            startRightX = rightMargin - (availWidth - actualLineW) / 2;
          }
        } else {
          const actualLineW = sumW + wordGap * Math.max(0, measured.length - 1);
          startRightX =
            rightMargin - Math.max(0, (availWidth - actualLineW) / 2);
        }

        const lineBoundsByVerse = new Map<
          string,
          {
            surahNumber: number;
            verseNumber: number;
            minX: number;
            maxX: number;
          }
        >();

        let xCursor = startRightX;

        for (let idx = 0; idx < measured.length; idx++) {
          const item = measured[idx];
          const tokenRightX = xCursor;
          const tokenLeftX = Math.max(leftMargin - 4, xCursor - item.totalW);
          const isSelected = selectedVerseKey === item.token.verseKey;

          // Subtle highlight pill behind selected ayat words
          if (isSelected) {
            ctx.save();
            drawRoundedRectPath(
              ctx,
              tokenLeftX - 4,
              lineTop + 5,
              tokenRightX - tokenLeftX + 8,
              lineHeight - 10,
              8,
            );
            ctx.fillStyle = palette.highlightBg;
            ctx.fill();
            ctx.strokeStyle = palette.highlightBorder;
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.restore();
          }

          // Render Arabic word right-aligned at xCursor
          if (item.token.wordText) {
            ctx.save();
            ctx.fillStyle = isSelected
              ? palette.accentEmerald
              : palette.textPrimary;
            ctx.font = `400 ${fontSize}px ${resolvedFont}`;
            ctx.textAlign = "right";
            ctx.textBaseline = "middle";
            ctx.direction = "rtl";
            ctx.fillText(item.token.wordText, tokenRightX, lineCenterY);
            ctx.restore();
          }

          // Render end-of-ayah rosette immediately to the left of the final word
          if (item.token.endText) {
            const rosetteRightX = item.token.wordText
              ? tokenRightX - item.wordW - endGap
              : tokenRightX;
            ctx.save();
            ctx.fillStyle = palette.accentGold;
            ctx.font = `600 ${endFontSize}px ${resolvedFont}`;
            ctx.textAlign = "right";
            ctx.textBaseline = "middle";
            ctx.direction = "rtl";
            ctx.fillText(item.token.endText, rosetteRightX, lineCenterY + 1);
            ctx.restore();
          }

          const existing = lineBoundsByVerse.get(item.token.verseKey);
          const ids = parseVerseIds(item.token.verseKey, data);
          if (existing) {
            existing.minX = Math.min(existing.minX, tokenLeftX);
            existing.maxX = Math.max(existing.maxX, tokenRightX);
          } else {
            lineBoundsByVerse.set(item.token.verseKey, {
              surahNumber: ids.surahNumber,
              verseNumber: ids.verseNumber,
              minX: tokenLeftX,
              maxX: tokenRightX,
            });
          }

          xCursor -= item.totalW + wordGap;
        }

        // Record one AyatUVRect per distinct verse segment on this line
        for (const [verseKey, bounds] of lineBoundsByVerse.entries()) {
          hitRects.push(
            canvasRectToUVRect({
              verseKey,
              surahNumber: bounds.surahNumber,
              verseNumber: bounds.verseNumber,
              lineNumber: lineNo,
              x: Math.max(0, bounds.minX - 4),
              y: lineTop + 3,
              width: Math.max(8, bounds.maxX - bounds.minX + 8),
              height: Math.max(12, lineHeight - 6),
              canvasWidth: W,
              canvasHeight: H,
            }),
          );
        }
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  return {
    pageNumber,
    atmosphere,
    canvas,
    texture,
    hitRects,
    disposed: false,
  };
}

export function disposePageTextureData(
  entry: MushafPageTextureData | null | undefined,
): void {
  if (!entry || entry.disposed) return;
  entry.texture.dispose();
  entry.disposed = true;
}

export class MushafPageTextureCache {
  private readonly maxEntries: number;
  private readonly entries = new Map<string, MushafPageTextureData>();
  private pinnedKeys = new Set<string>();

  constructor(maxEntries = 8) {
    this.maxEntries = Math.max(6, Math.trunc(maxEntries));
  }

  get size(): number {
    return this.entries.size;
  }

  keys(): string[] {
    return Array.from(this.entries.keys());
  }

  has(key: string): boolean {
    const entry = this.entries.get(key);
    return Boolean(entry && !entry.disposed);
  }

  get(key: string): MushafPageTextureData | undefined {
    const entry = this.entries.get(key);
    if (!entry || entry.disposed) {
      if (entry?.disposed) {
        this.entries.delete(key);
      }
      return undefined;
    }
    // Refresh LRU order
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry;
  }

  set(key: string, entry: MushafPageTextureData): void {
    const previous = this.entries.get(key);
    if (previous && previous !== entry) {
      disposePageTextureData(previous);
    }
    this.entries.delete(key);
    this.entries.set(key, entry);
    this.evictIfNeeded();
  }

  setPinnedKeys(keys: Iterable<string>): void {
    this.pinnedKeys = new Set(keys);
    this.evictIfNeeded();
  }

  pin(key: string): void {
    this.pinnedKeys.add(key);
  }

  unpin(key: string): void {
    this.pinnedKeys.delete(key);
    this.evictIfNeeded();
  }

  delete(key: string): boolean {
    this.pinnedKeys.delete(key);
    const entry = this.entries.get(key);
    if (!entry) return false;
    this.entries.delete(key);
    disposePageTextureData(entry);
    return true;
  }

  clear(): void {
    for (const entry of this.entries.values()) {
      disposePageTextureData(entry);
    }
    this.entries.clear();
    this.pinnedKeys.clear();
  }

  private evictIfNeeded(): void {
    if (this.entries.size <= this.maxEntries) return;
    for (const [key, entry] of this.entries) {
      if (this.entries.size <= this.maxEntries) break;
      if (this.pinnedKeys.has(key)) continue;
      this.entries.delete(key);
      disposePageTextureData(entry);
    }
  }
}
