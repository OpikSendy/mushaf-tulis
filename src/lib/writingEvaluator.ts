export interface WritingEvaluationResult {
  isEmpty: boolean;
  overallScore: number;
  precisionScore: number;
  coverageScore: number;
  zoneScore: number;
  gradeLabel: string;
  feedback: string[];
  overlayDataUrl: string | null;
}

/**
 * Splits long Qur'anic verses into balanced 5-6 word chunks so each tracing
 * session fits cleanly on a single large line without clipping or crowding.
 */
export function splitArabicVerseIntoChunks(text: string, maxWords = 6): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords + 1) {
    return [words.join(" ")];
  }
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += maxWords) {
    chunks.push(words.slice(i, i + maxWords).join(" "));
  }
  return chunks;
}

function dilateMask(src: Uint8Array, w: number, h: number, radius: number): Uint8Array {
  const out = new Uint8Array(w * h);
  const r2 = radius * radius;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (src[y * w + x] === 0) continue;
      const y0 = Math.max(0, y - radius);
      const y1 = Math.min(h - 1, y + radius);
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(w - 1, x + radius);
      for (let ny = y0; ny <= y1; ny++) {
        const dy = ny - y;
        for (let nx = x0; nx <= x1; nx++) {
          const dx = nx - x;
          if (dx * dx + dy * dy <= r2) {
            out[ny * w + nx] = 1;
          }
        }
      }
    }
  }
  return out;
}

function getBoundingBox(mask: Uint8Array, w: number, h: number) {
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  let count = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x]) {
        count++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return { minX, minY, maxX, maxY, count };
}

export function evaluateArabicWriting(
  sourceCanvas: HTMLCanvasElement,
  targetArabicText: string,
  guideFontPx = 64,
  guideFontFamily = '"Scheherazade New", serif',
): WritingEvaluationResult {
  const w = 360;
  const clientW = sourceCanvas.clientWidth || sourceCanvas.width || 900;
  const clientH = sourceCanvas.clientHeight || sourceCanvas.height || 460;
  const h = Math.max(150, Math.round((clientH / clientW) * w));

  // 1. Downsample user strokes into binary mask
  const userCanvas = document.createElement("canvas");
  userCanvas.width = w;
  userCanvas.height = h;
  const uCtx = userCanvas.getContext("2d");
  if (!uCtx) {
    return {
      isEmpty: true,
      overallScore: 0,
      precisionScore: 0,
      coverageScore: 0,
      zoneScore: 0,
      gradeLabel: "Belum Dinilai",
      feedback: ["Kanvas tidak siap."],
      overlayDataUrl: null,
    };
  }
  uCtx.drawImage(sourceCanvas, 0, 0, w, h);
  const uPixels = uCtx.getImageData(0, 0, w, h).data;
  const userMask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (uPixels[i * 4 + 3] > 20) userMask[i] = 1;
  }

  const uBox = getBoundingBox(userMask, w, h);
  if (uBox.count < 25) {
    return {
      isEmpty: true,
      overallScore: 0,
      precisionScore: 0,
      coverageScore: 0,
      zoneScore: 0,
      gradeLabel: "Kanvas Kosong",
      feedback: ["Tulis huruf atau ayat di atas kanvas terlebih dahulu sebelum evaluasi."],
      overlayDataUrl: null,
    };
  }

  // 2. Render 1:1 scaled reference Arabic mask matching DOM guide font & size
  const refCanvas = document.createElement("canvas");
  refCanvas.width = w;
  refCanvas.height = h;
  const rCtx = refCanvas.getContext("2d");
  if (!rCtx) {
    return {
      isEmpty: true,
      overallScore: 0,
      precisionScore: 0,
      coverageScore: 0,
      zoneScore: 0,
      gradeLabel: "Error",
      feedback: ["Gagal membuat mask rujukan."],
      overlayDataUrl: null,
    };
  }

  const scaledFontPx = Math.max(18, guideFontPx * (w / clientW));
  rCtx.font = `${scaledFontPx}px ${guideFontFamily}`;
  rCtx.fillStyle = "#000000";
  rCtx.textAlign = "center";
  rCtx.textBaseline = "middle";
  rCtx.direction = "rtl";
  rCtx.fillText(targetArabicText, w / 2, h / 2, w - 24);

  const rPixels = rCtx.getImageData(0, 0, w, h).data;
  const refMask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (rPixels[i * 4 + 3] > 25) refMask[i] = 1;
  }
  const rBox = getBoundingBox(refMask, w, h);

  if (rBox.count === 0) {
    return {
      isEmpty: false,
      overallScore: 70,
      precisionScore: 70,
      coverageScore: 70,
      zoneScore: 70,
      gradeLabel: "Tersimpan",
      feedback: ["Tulisan tercatat."],
      overlayDataUrl: null,
    };
  }

  // 3. Corridor tolerance dilation
  const tolRadius = 7;
  const refCorridor = dilateMask(refMask, w, h, tolRadius);
  const userReach = dilateMask(userMask, w, h, tolRadius);

  let userInCorridor = 0;
  for (let i = 0; i < w * h; i++) {
    if (userMask[i] && refCorridor[i]) userInCorridor++;
  }
  let refCovered = 0;
  for (let i = 0; i < w * h; i++) {
    if (refMask[i] && userReach[i]) refCovered++;
  }

  const precisionScore = Math.round((userInCorridor / Math.max(1, uBox.count)) * 100);
  const coverageScore = Math.round((refCovered / Math.max(1, rBox.count)) * 100);

  // 4. 3-Zone Band Analysis
  const boxH = Math.max(1, rBox.maxY - rBox.minY);
  const upperEnd = rBox.minY + boxH * 0.3;
  const lowerStart = rBox.minY + boxH * 0.72;

  const zoneRef = [0, 0, 0];
  const zoneHit = [0, 0, 0];
  for (let y = rBox.minY; y <= rBox.maxY; y++) {
    const zi = y < upperEnd ? 0 : y > lowerStart ? 2 : 1;
    for (let x = rBox.minX; x <= rBox.maxX; x++) {
      const idx = y * w + x;
      if (refMask[idx]) {
        zoneRef[zi]++;
        if (userReach[idx]) zoneHit[zi]++;
      }
    }
  }

  const upperCov = zoneRef[0] > 8 ? zoneHit[0] / zoneRef[0] : 1;
  const bodyCov = zoneRef[1] > 8 ? zoneHit[1] / zoneRef[1] : 1;
  const lowerCov = zoneRef[2] > 8 ? zoneHit[2] / zoneRef[2] : 1;
  const zoneScore = Math.round(((upperCov + bodyCov + lowerCov) / 3) * 100);

  const overallScore = Math.min(
    100,
    Math.round(precisionScore * 0.42 + coverageScore * 0.4 + zoneScore * 0.18),
  );

  // 5. Generate 1:1 Visual Feedback Overlay
  const ovCanvas = document.createElement("canvas");
  ovCanvas.width = w;
  ovCanvas.height = h;
  const ovCtx = ovCanvas.getContext("2d");
  let overlayDataUrl: string | null = null;
  if (ovCtx) {
    const img = ovCtx.createImageData(w, h);
    const out = img.data;
    for (let i = 0; i < w * h; i++) {
      const p = i * 4;
      if (userMask[i] && refCorridor[i]) {
        out[p] = 20;
        out[p + 1] = 83;
        out[p + 2] = 45;
        out[p + 3] = 85;
      } else if (refMask[i] && !userReach[i]) {
        out[p] = 185;
        out[p + 1] = 28;
        out[p + 2] = 28;
        out[p + 3] = 120;
      } else if (userMask[i] && !refCorridor[i]) {
        out[p] = 217;
        out[p + 1] = 119;
        out[p + 2] = 6;
        out[p + 3] = 115;
      }
    }
    ovCtx.putImageData(img, 0, 0);
    overlayDataUrl = ovCanvas.toDataURL("image/png");
  }

  const feedback: string[] = [];
  if (upperCov < 0.6 && zoneRef[0] > 12) {
    feedback.push("Zona atas (titik atas / fathah / dhammah) masih ada yang terlewat — perhatikan sorotan merah.");
  }
  if (lowerCov < 0.6 && zoneRef[2] > 12) {
    feedback.push("Zona bawah (titik bawah / kasrah / ekor huruf) belum terisi penuh.");
  }
  if (bodyCov < 0.65) {
    feedback.push("Rangka utama huruf di garis tengah belum lengkap ditebalkan.");
  }
  if (precisionScore < 58) {
    feedback.push("Beberapa tarikan Qalam keluar dari koridor huruf — coba perlambat goresan.");
  }
  if (feedback.length === 0) {
    feedback.push("Proporsi huruf, titik, dan harakat sudah selaras dengan baik. Pertahankan konsistensi Qalam!");
  }

  const gradeLabel =
    overallScore >= 85
      ? "Mumtaz (Sangat Baik)"
      : overallScore >= 70
        ? "Jayyid Jiddan (Baik)"
        : overallScore >= 52
          ? "Jayyid (Cukup)"
          : "Perlu Latihan Lagi";

  return {
    isEmpty: false,
    overallScore,
    precisionScore,
    coverageScore,
    zoneScore,
    gradeLabel,
    feedback,
    overlayDataUrl,
  };
}
