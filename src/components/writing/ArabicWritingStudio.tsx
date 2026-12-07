"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  Eye,
  Grid,
  PenTool,
  Redo2,
  Save,
  ScanSearch,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { HIJAIYAH_LETTERS, STARTER_WRITING_VERSES } from "@/data/hijaiyah";
import {
  evaluateArabicWriting,
  splitArabicVerseIntoChunks,
  WritingEvaluationResult,
} from "@/lib/writingEvaluator";
import { SavedWritingNote, WritingTarget } from "@/types/quran";

export interface ArabicWritingStudioProps {
  externalTarget: WritingTarget | null;
}

type PenKind = "qalam" | "round" | "eraser";

const NOTES_STORAGE_KEY = "mushaf-tulis-saved-notes-v1";

export function ArabicWritingStudio({ externalTarget }: ArabicWritingStudioProps) {
  const [activeTarget, setActiveTarget] = useState<WritingTarget>(
    externalTarget ?? STARTER_WRITING_VERSES[0],
  );
  const [customArabic, setCustomArabic] = useState<string>("");

  const [penKind, setPenKind] = useState<PenKind>("qalam");
  const [penSize, setPenSize] = useState<number>(8);
  const [inkColor, setInkColor] = useState<string>("#1C1917");
  const [showGuideLines, setShowGuideLines] = useState<boolean>(true);
  const [guideOpacity, setGuideOpacity] = useState<number>(0.24);

  const [savedNotes, setSavedNotes] = useState<SavedWritingNote[]>([]);
  const [historyTick, setHistoryTick] = useState<number>(0);
  const [evaluation, setEvaluation] = useState<WritingEvaluationResult | null>(null);
  const [showOverlay, setShowOverlay] = useState<boolean>(true);
  const [chunkIndex, setChunkIndex] = useState<number>(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const guideTextRef = useRef<HTMLParagraphElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const undoStackRef = useRef<ImageData[]>([]);
  const redoStackRef = useRef<ImageData[]>([]);

  const chunks = splitArabicVerseIntoChunks(activeTarget.arabicText, 6);
  const safeChunkIndex = Math.min(chunkIndex, Math.max(0, chunks.length - 1));
  const currentArabicChunk = chunks[safeChunkIndex] ?? activeTarget.arabicText;

  // Sync external verse sent from Full Al-Qur'an / Mushaf reader
  useEffect(() => {
    if (externalTarget) {
      setActiveTarget(externalTarget);
      setChunkIndex(0);
      setEvaluation(null);
    }
  }, [externalTarget]);

  // Load saved writing notes
  useEffect(() => {
    try {
      const raw = localStorage.getItem(NOTES_STORAGE_KEY);
      if (raw) {
        setSavedNotes(JSON.parse(raw));
      }
    } catch {
      // Ignore
    }
  }, []);

  // Initialize / resize HiDPI canvas while preserving strokes
  const syncCanvasSize = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.floor(rect.width * dpr);
    const targetH = Math.floor(rect.height * dpr);
    if (canvas.width === targetW && canvas.height === targetH) return;

    const ctx = canvas.getContext("2d");
    let prevData: ImageData | null = null;
    if (ctx && canvas.width > 0 && canvas.height > 0) {
      prevData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    }

    canvas.width = targetW;
    canvas.height = targetH;
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (prevData) {
        ctx.putImageData(prevData, 0, 0);
      }
    }
  }, []);

  useEffect(() => {
    syncCanvasSize();
    let rafId = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => syncCanvasSize());
    });
    if (containerRef.current) observer.observe(containerRef.current);
    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [syncCanvasSize]);

  const pushUndoSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
    undoStackRef.current.push(snap);
    if (undoStackRef.current.length > 30) {
      undoStackRef.current.shift();
    }
    redoStackRef.current = [];
    setHistoryTick((t) => t + 1);
  }, []);

  const handleUndo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || undoStackRef.current.length === 0) return;
    const current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    redoStackRef.current.push(current);
    const prev = undoStackRef.current.pop();
    if (prev) ctx.putImageData(prev, 0, 0);
    setHistoryTick((t) => t + 1);
  };

  const handleRedo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || redoStackRef.current.length === 0) return;
    const current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    undoStackRef.current.push(current);
    const next = redoStackRef.current.pop();
    if (next) ctx.putImageData(next, 0, 0);
    setHistoryTick((t) => t + 1);
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    pushUndoSnapshot();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setEvaluation(null);
  };

  const handleEvaluate = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let guideFontPx = 64;
    let guideFontFamily = '"Scheherazade New", serif';
    if (guideTextRef.current) {
      const style = window.getComputedStyle(guideTextRef.current);
      const parsed = parseFloat(style.fontSize);
      if (!Number.isNaN(parsed) && parsed > 0) guideFontPx = parsed;
      if (style.fontFamily) guideFontFamily = style.fontFamily;
    }
    const result = evaluateArabicWriting(
      canvas,
      currentArabicChunk,
      guideFontPx,
      guideFontFamily,
    );
    setEvaluation(result);
    setShowOverlay(true);
  };

  const drawSegment = useCallback(
    (from: { x: number; y: number }, to: { x: number; y: number }) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;

      ctx.save();
      if (penKind === "eraser") {
        ctx.globalCompositeOperation = "destination-out";
        ctx.strokeStyle = "rgba(0,0,0,1)";
        ctx.lineWidth = penSize * 2.2;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
        ctx.restore();
        return;
      }

      if (penKind === "round") {
        ctx.strokeStyle = inkColor;
        ctx.lineWidth = penSize;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
        ctx.restore();
        return;
      }

      // Traditional 45-degree Qalam calligraphy nib simulation
      const dist = Math.hypot(to.x - from.x, to.y - from.y);
      const steps = Math.max(1, Math.ceil(dist / 1.5));
      const nibHalf = penSize * 0.72;
      const dxNib = nibHalf * Math.cos(-Math.PI / 4);
      const dyNib = nibHalf * Math.sin(-Math.PI / 4);

      ctx.strokeStyle = inkColor;
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = from.x + (to.x - from.x) * t;
        const py = from.y + (to.y - from.y) * t;
        ctx.beginPath();
        ctx.moveTo(px - dxNib, py - dyNib);
        ctx.lineTo(px + dxNib, py + dyNib);
        ctx.stroke();
      }
      ctx.restore();
    },
    [penKind, penSize, inkColor],
  );

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pushUndoSnapshot();
    isDrawingRef.current = true;
    const pos = getPointerPos(e);
    lastPointRef.current = pos;
    drawSegment(pos, pos);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPointRef.current) return;
    const pos = getPointerPos(e);
    drawSegment(lastPointRef.current, pos);
    lastPointRef.current = pos;
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    lastPointRef.current = null;
  };

  const exportCompositePng = (): string | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const out = document.createElement("canvas");
    out.width = canvas.width;
    out.height = canvas.height;
    const ctx = out.getContext("2d");
    if (!ctx) return null;

    ctx.fillStyle = "#FCF9F2";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(canvas, 0, 0);
    return out.toDataURL("image/png");
  };

  const handleDownloadPng = () => {
    const dataUrl = exportCompositePng();
    if (!dataUrl) return;
    const link = document.createElement("a");
    link.download = `mushaf-tulis-${Date.now()}.png`;
    link.href = dataUrl;
    link.click();
  };

  const handleSaveToGallery = () => {
    const dataUrl = exportCompositePng();
    if (!dataUrl) return;
    const note: SavedWritingNote = {
      id: String(Date.now()),
      label: activeTarget.label,
      dataUrl,
      createdAt: new Date().toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };
    setSavedNotes((prev) => {
      const next = [note, ...prev].slice(0, 8);
      try {
        localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-[1520px] flex-1 min-h-0 flex-col gap-4 p-3 sm:p-5 lg:flex-row">
      {/* Left Panel: Tracing Presets & 28 Huruf Hijaiyah */}
      <aside className="flex w-full shrink-0 flex-col overflow-hidden rounded-2xl border border-[#DDD5C7] bg-[#FCF9F2] shadow-xs lg:w-[320px] xl:w-[350px]">
        <div className="border-b border-[#EAE3D5] px-4 py-3">
          <p className="font-mono text-[10px] font-bold tracking-wider text-[#14532D] uppercase">
            Mode Tebalkan (Tracing) &amp; Evaluasi
          </p>
          <p className="mt-0.5 text-[11px] text-[#78716C]">
            Pilih ayat atau huruf Hijaiyah di bawah untuk dilatih di kanvas
          </p>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
          {/* Custom Arabic Input */}
          <div>
            <label className="block font-mono text-[10px] font-bold tracking-wider text-[#57534E] uppercase">
              Teks Arab Sendiri (Opsional)
            </label>
            <div className="mt-1.5 flex gap-1.5">
              <input
                type="text"
                dir="rtl"
                value={customArabic}
                onChange={(e) => setCustomArabic(e.target.value)}
                placeholder="Ketik / tempel huruf atau ayat..."
                className="font-arabic min-w-0 flex-1 rounded-xl border border-[#DDD5C7] bg-[#F7F3EA] px-3 py-1.5 text-base text-[#1C1917] focus:border-[#14532D] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (!customArabic.trim()) return;
                  setActiveTarget({
                    label: "Teks Kustom",
                    arabicText: customArabic.trim(),
                  });
                  setEvaluation(null);
                }}
                className="rounded-xl bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
              >
                Pakai
              </button>
            </div>
          </div>

          {/* Starter Verses */}
          <div>
            <p className="font-mono text-[10px] font-bold tracking-wider text-[#57534E] uppercase">
              Ayat Latihan Cepat
            </p>
            <div className="mt-1.5 space-y-1.5">
              {STARTER_WRITING_VERSES.map((v) => {
                const active = activeTarget.label === v.label;
                return (
                  <button
                    key={v.label}
                    type="button"
                    onClick={() => {
                      setActiveTarget(v);
                      setEvaluation(null);
                    }}
                    className={`w-full rounded-xl border px-3 py-2 text-left transition-colors ${
                      active
                        ? "border-[#14532D] bg-[#E8F0EA]"
                        : "border-[#E5DEC9] bg-[#FAF6EC] hover:bg-[#F3EDE0]"
                    }`}
                  >
                    <p className="text-xs font-bold text-[#1C1917]">{v.label}</p>
                    <p dir="rtl" className="font-arabic mt-1 truncate text-lg text-[#14532D]">
                      {v.arabicText}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 28 Huruf Hijaiyah Grid */}
          <div>
            <div className="flex items-center justify-between">
              <p className="font-mono text-[10px] font-bold tracking-wider text-[#57534E] uppercase">
                28 Huruf Hijaiyah
              </p>
              <span className="font-mono text-[10px] text-[#78716C]">Klik untuk latih</span>
            </div>
            <div className="mt-2 grid grid-cols-7 gap-1.5">
              {HIJAIYAH_LETTERS.map((item) => {
                const isSelected = activeTarget.arabicText === item.harakatSample;
                return (
                  <button
                    key={item.letter}
                    type="button"
                    title={`${item.name} (${item.translit}) — ${item.makhraj}`}
                    onClick={() => {
                      setActiveTarget({
                        label: `Huruf ${item.name} (${item.translit})`,
                        arabicText: item.harakatSample,
                        translation: `Makhraj: ${item.makhraj}`,
                      });
                      setEvaluation(null);
                    }}
                    className={`flex flex-col items-center justify-center rounded-xl border py-1.5 transition-colors ${
                      isSelected
                        ? "border-[#14532D] bg-[#14532D] text-white"
                        : "border-[#DDD5C7] bg-[#FAF6EC] text-[#1C1917] hover:bg-[#EFECE3]"
                    }`}
                  >
                    <span className="font-arabic text-xl leading-none">{item.letter}</span>
                    <span className="mt-1 text-[9px] opacity-75">{item.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </aside>

      {/* Right Main Writing Canvas */}
      <section className="flex min-h-0 flex-1 flex-col gap-3">
        <div className="flex flex-1 min-h-[460px] flex-col overflow-hidden rounded-2xl border border-[#DDD5C7] bg-[#FCF9F2] shadow-xs">
          {/* Calligraphy Tool Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE3D5] bg-[#F7F3EA]/80 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPenKind("qalam")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  penKind === "qalam"
                    ? "bg-[#14532D] text-white"
                    : "border border-[#DDD5C7] bg-white text-[#57534E]"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Qalam 45°</span>
              </button>
              <button
                type="button"
                onClick={() => setPenKind("round")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  penKind === "round"
                    ? "bg-[#1C1917] text-white"
                    : "border border-[#DDD5C7] bg-white text-[#57534E]"
                }`}
              >
                <PenTool className="h-3.5 w-3.5" />
                <span>Pena Halus</span>
              </button>
              <button
                type="button"
                onClick={() => setPenKind("eraser")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  penKind === "eraser"
                    ? "bg-[#92400E] text-white"
                    : "border border-[#DDD5C7] bg-white text-[#57534E]"
                }`}
              >
                <Eraser className="h-3.5 w-3.5" />
                <span>Hapus</span>
              </button>

              {/* Ink Swatches */}
              <div className="ml-1 flex items-center gap-1 rounded-lg border border-[#DDD5C7] bg-white px-2 py-1">
                {[
                  { color: "#1C1917", label: "Tinta Hitam" },
                  { color: "#14532D", label: "Zamrud" },
                  { color: "#78350F", label: "Sepia" },
                ].map((sw) => (
                  <button
                    key={sw.color}
                    type="button"
                    title={sw.label}
                    onClick={() => {
                      setInkColor(sw.color);
                      if (penKind === "eraser") setPenKind("qalam");
                    }}
                    className={`h-4 w-4 rounded-full border transition-transform ${
                      inkColor === sw.color ? "scale-115 ring-2 ring-[#14532D]/40" : "border-[#D6CFC2]"
                    }`}
                    style={{ backgroundColor: sw.color }}
                  />
                ))}
              </div>

              {/* Pen Size */}
              <div className="flex items-center gap-1.5 rounded-lg border border-[#DDD5C7] bg-white px-2.5 py-1">
                <span className="font-mono text-[10px] text-[#78716C]">{penSize}px</span>
                <input
                  type="range"
                  min={3}
                  max={18}
                  value={penSize}
                  onChange={(e) => setPenSize(Number(e.target.value))}
                  aria-label="Ukuran Pena"
                  className="h-1.5 w-16 accent-[#14532D]"
                />
              </div>
            </div>

            {/* Canvas Actions */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowGuideLines((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                  showGuideLines
                    ? "bg-[#EFECE3] text-[#1C1917]"
                    : "border border-[#DDD5C7] bg-white text-[#78716C]"
                }`}
              >
                <Grid className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Garis Bantu</span>
              </button>
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStackRef.current.length === 0 && historyTick >= 0}
                title="Undo"
                className="rounded-lg border border-[#DDD5C7] bg-white p-1.5 text-[#57534E] hover:bg-[#EFECE3] disabled:opacity-40"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStackRef.current.length === 0 && historyTick >= 0}
                title="Redo"
                className="rounded-lg border border-[#DDD5C7] bg-white p-1.5 text-[#57534E] hover:bg-[#EFECE3] disabled:opacity-40"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleClear}
                title="Bersihkan Kanvas"
                className="inline-flex items-center gap-1 rounded-lg border border-[#DDD5C7] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#57534E] hover:bg-red-50 hover:text-red-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Bersihkan</span>
              </button>
              <button
                type="button"
                onClick={handleEvaluate}
                className="inline-flex items-center gap-1 rounded-lg bg-[#92400E] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#78350F]"
              >
                <ScanSearch className="h-3.5 w-3.5" />
                <span>Evaluasi</span>
              </button>
              <button
                type="button"
                onClick={handleSaveToGallery}
                className="inline-flex items-center gap-1 rounded-lg bg-[#14532D] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Simpan</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadPng}
                title="Unduh PNG"
                className="inline-flex items-center gap-1 rounded-lg border border-[#DDD5C7] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#EFECE3]"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Target Context Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE8DA] bg-[#FAF6EC] px-4 py-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] font-bold tracking-wider text-[#14532D] uppercase">
                  Tracing · {activeTarget.label}
                </span>
                {chunks.length > 1 && (
                  <div className="inline-flex items-center gap-1 rounded-lg border border-[#DDD5C7] bg-white px-1.5 py-0.5">
                    <button
                      type="button"
                      disabled={safeChunkIndex <= 0}
                      onClick={() => {
                        setChunkIndex((i) => Math.max(0, i - 1));
                        handleClear();
                      }}
                      className="rounded p-0.5 text-[#57534E] hover:bg-[#EFECE3] disabled:opacity-35"
                      title="Penggalan Sebelumnya"
                    >
                      <ChevronRight className="h-3 w-3" />
                    </button>
                    <span className="font-mono text-[10px] font-semibold text-[#1C1917]">
                      Bagian {safeChunkIndex + 1}/{chunks.length}
                    </span>
                    <button
                      type="button"
                      disabled={safeChunkIndex >= chunks.length - 1}
                      onClick={() => {
                        setChunkIndex((i) => Math.min(chunks.length - 1, i + 1));
                        handleClear();
                      }}
                      className="rounded p-0.5 text-[#57534E] hover:bg-[#EFECE3] disabled:opacity-35"
                      title="Penggalan Berikutnya"
                    >
                      <ChevronLeft className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
              {activeTarget.translation && (
                <p className="mt-0.5 line-clamp-1 text-xs text-[#57534E]">{activeTarget.translation}</p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] text-[#78716C]">Opasitas Panduan</span>
              <input
                type="range"
                min={0.1}
                max={0.5}
                step={0.05}
                value={guideOpacity}
                onChange={(e) => setGuideOpacity(Number(e.target.value))}
                aria-label="Opasitas Panduan"
                className="h-1.5 w-20 accent-[#92400E]"
              />
            </div>
          </div>

          {/* Interactive Ruled Calligraphy Canvas */}
          <div
            ref={containerRef}
            className="relative flex-1 overflow-hidden bg-[#FCF9F2]"
          >
            {/* Optional Ruled Writing Guide Lines */}
            {showGuideLines && (
              <div className="pointer-events-none absolute inset-0 flex flex-col justify-center">
                <div className="h-24 border-y border-dashed border-[#D6CEBE]" />
                <div className="h-14 border-b border-[#C5B9A2]" />
                <div className="h-20 border-b border-dashed border-[#D6CEBE]" />
              </div>
            )}

            {/* Single-Line Tracing Arabic Guide Overlay */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6">
              <p
                ref={guideTextRef}
                dir="rtl"
                className="font-arabic whitespace-nowrap text-center text-4xl leading-normal text-[#1C1917] select-none sm:text-5xl md:text-6xl"
                style={{ opacity: guideOpacity }}
              >
                {currentArabicChunk}
              </p>
            </div>

            {/* Evaluation Visual Overlay (Green = accurate, Red = missed) */}
            {showOverlay && evaluation?.overlayDataUrl && (
              <img
                src={evaluation.overlayDataUrl}
                alt="Overlay Koreksi Tulisan"
                className="pointer-events-none absolute inset-0 z-10 h-full w-full object-fill"
              />
            )}

            {/* Freehand HTML5 Canvas */}
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className="relative z-20 h-full w-full cursor-crosshair touch-none"
            />

            {/* Floating Lapisan 1 Evaluation Card (Never resizes canvas!) */}
            {evaluation && (
              <div className="absolute right-3 bottom-3 left-3 z-30 rounded-2xl border border-[#C5AA7A] bg-[#FCF9F2]/95 p-3 shadow-lg backdrop-blur-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#215E3C] font-mono text-sm font-bold text-white">
                      {evaluation.isEmpty ? "—" : evaluation.overallScore}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#215E3C]" />
                        <span className="text-xs font-bold text-[#1C1917]">
                          {evaluation.gradeLabel}
                        </span>
                      </div>
                      <p className="font-mono text-[10px] text-[#78716C]">
                        Lapisan 1 Offline · Hijau = Tepat · Merah = Terlewat
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {evaluation.overlayDataUrl && (
                      <button
                        type="button"
                        onClick={() => setShowOverlay((v) => !v)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                          showOverlay
                            ? "bg-[#215E3C] text-white"
                            : "border border-[#DDD5C7] bg-white text-[#57534E]"
                        }`}
                      >
                        <Eye className="h-3 w-3" />
                        <span>{showOverlay ? "Sembunyikan Sorotan" : "Tampilkan Sorotan"}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEvaluation(null)}
                      aria-label="Tutup hasil evaluasi"
                      className="rounded-lg p-1 text-[#78716C] hover:bg-[#EFECE3]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {!evaluation.isEmpty && (
                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    {[
                      { label: "Ketepatan Jalur", val: evaluation.precisionScore },
                      { label: "Kelengkapan", val: evaluation.coverageScore },
                      { label: "Keseimbangan Zona", val: evaluation.zoneScore },
                    ].map((m) => (
                      <div key={m.label} className="rounded-xl border border-[#EAE3D5] bg-[#FAF6EC] px-2.5 py-1">
                        <div className="flex items-center justify-between text-[10px] font-semibold text-[#57534E]">
                          <span>{m.label}</span>
                          <span className="font-mono text-[#1C1917]">{m.val}%</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#E5DEC9]">
                          <div
                            className="h-full rounded-full bg-[#215E3C]"
                            style={{ width: `${m.val}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <ul className="mt-2 space-y-0.5 text-[11px] text-[#44403C]">
                  {evaluation.feedback.map((msg, i) => (
                    <li key={i}>• {msg}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* Saved Handwriting Notes Strip */}
        {savedNotes.length > 0 && (
          <div className="rounded-2xl border border-[#DDD5C7] bg-[#FCF9F2] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-mono text-[10px] font-bold tracking-wider text-[#57534E] uppercase">
                Catatan Latihan Tersimpan ({savedNotes.length})
              </span>
            </div>
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {savedNotes.map((note) => (
                <div
                  key={note.id}
                  className="w-40 shrink-0 overflow-hidden rounded-xl border border-[#E5DEC9] bg-[#FAF6EC]"
                >
                  <img
                    src={note.dataUrl}
                    alt={note.label}
                    className="h-20 w-full object-cover"
                  />
                  <div className="flex items-center justify-between px-2 py-1">
                    <span className="truncate text-[10px] font-semibold text-[#1C1917]">
                      {note.label}
                    </span>
                    <span className="font-mono text-[9px] text-[#78716C]">{note.createdAt}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
