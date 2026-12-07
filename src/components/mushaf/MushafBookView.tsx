"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pause,
  PenTool,
  Play,
  X,
} from "lucide-react";
import { JUZ_START_PAGES } from "@/data/juzPages";
import {
  AudioTrack,
  MushafPageData,
  MushafVerseMeta,
  MushafWord,
  WritingTarget,
} from "@/types/quran";

export interface MushafBookViewProps {
  onSendToWriting: (target: WritingTarget) => void;
  activeAudioKey: string | null;
  onToggleAudio: (track: AudioTrack) => void;
}

interface ChapterInfo {
  id: number;
  nameArabic: string;
  nameSimple: string;
}

const RIBBON_STORAGE_KEY = "mushaf-tulis-book-ribbon-v1";

function toArabicIndic(num: number): string {
  const digits = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
  return String(num)
    .split("")
    .map((d) => digits[Number(d)] ?? d)
    .join("");
}

function cleanTranslationHtml(raw: string): string {
  return raw.replace(/<sup[^>]*>.*?<\/sup>/gi, "").replace(/<[^>]+>/g, "").trim();
}

interface RawQuranComWord {
  id: number;
  position: number;
  text_uthmani?: string;
  char_type_name: string;
  line_number: number;
}

interface RawQuranComVerse {
  id: number;
  verse_key: string;
  verse_number: number;
  juz_number: number;
  page_number: number;
  words: RawQuranComWord[];
  translations?: Array<{ text: string }>;
}

async function fetchMushaf15LinePage(pageNo: number): Promise<MushafPageData> {
  const res = await fetch(
    `https://api.quran.com/api/v4/verses/by_page/${pageNo}?words=true&word_fields=text_uthmani,line_number&translations=33&per_page=50`,
  );
  if (!res.ok) throw new Error(`Gagal memuat halaman ${pageNo} (HTTP ${res.status})`);
  const json = await res.json();
  const verses: RawQuranComVerse[] = json?.verses ?? [];

  const wordsByLine: Record<number, MushafWord[]> = {};
  const surahBannersByLine: Record<number, number> = {};
  const basmalahLines: number[] = [];
  const versesByKey: Record<string, MushafVerseMeta> = {};
  const surahSet = new Set<number>();

  for (const v of verses) {
    const [surahStr] = v.verse_key.split(":");
    const surahNumber = Number(surahStr);
    surahSet.add(surahNumber);

    const wordTexts: string[] = [];
    for (const w of v.words) {
      const lineNo = w.line_number || 1;
      if (!wordsByLine[lineNo]) wordsByLine[lineNo] = [];
      const text = w.text_uthmani ?? "";
      wordsByLine[lineNo].push({
        id: w.id,
        position: w.position,
        textUthmani: text,
        charType: w.char_type_name,
        lineNumber: lineNo,
        verseKey: v.verse_key,
      });
      if (w.char_type_name === "word") {
        wordTexts.push(text);
      }
    }

    // Place Surah Header & Basmalah on their authentic Madinah lines before verse 1
    if (v.verse_number === 1 && v.words.length > 0) {
      const firstLine = v.words[0].line_number;
      if (surahNumber === 1 || surahNumber === 9) {
        if (firstLine > 1) surahBannersByLine[firstLine - 1] = surahNumber;
      } else {
        if (firstLine > 1) basmalahLines.push(firstLine - 1);
        if (firstLine > 2) surahBannersByLine[firstLine - 2] = surahNumber;
      }
    }

    versesByKey[v.verse_key] = {
      id: v.id,
      verseKey: v.verse_key,
      surahNumber,
      verseNumber: v.verse_number,
      juzNumber: v.juz_number,
      pageNumber: v.page_number,
      fullArabic: wordTexts.join(" "),
      translation: cleanTranslationHtml(v.translations?.[0]?.text ?? ""),
    };
  }

  return {
    pageNumber: pageNo,
    juz: verses[0]?.juz_number ?? 1,
    surahNumbers: Array.from(surahSet),
    wordsByLine,
    surahBannersByLine,
    basmalahLines,
    versesByKey,
  };
}

export function MushafBookView({
  onSendToWriting,
  activeAudioKey,
  onToggleAudio,
}: MushafBookViewProps) {
  const [rightPageNo, setRightPageNo] = useState<number>(1);
  const [ribbonPage, setRibbonPage] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>("1");

  const [rightData, setRightData] = useState<MushafPageData | null>(null);
  const [leftData, setLeftData] = useState<MushafPageData | null>(null);
  const [chapters, setChapters] = useState<Record<number, ChapterInfo>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [flipDirection, setFlipDirection] = useState<"next" | "prev" | null>(null);

  const [selectedVerse, setSelectedVerse] = useState<MushafVerseMeta | null>(null);
  const cacheRef = useRef<Map<number, MushafPageData>>(new Map());

  const leftPageNo = rightPageNo + 1;

  // Load saved ribbon page & chapter metadata
  useEffect(() => {
    try {
      const saved = localStorage.getItem(RIBBON_STORAGE_KEY);
      if (saved) {
        const parsed = Number(saved);
        if (parsed >= 1 && parsed <= 604) {
          const oddStart = parsed % 2 === 0 ? parsed - 1 : parsed;
          setRibbonPage(parsed);
          setRightPageNo(oddStart);
          setPageInput(String(oddStart));
        }
      }
    } catch {
      // Ignore
    }

    fetch("https://api.quran.com/api/v4/chapters?language=id")
      .then((r) => r.json())
      .then((json) => {
        if (Array.isArray(json?.chapters)) {
          const map: Record<number, ChapterInfo> = {};
          for (const ch of json.chapters) {
            map[ch.id] = {
              id: ch.id,
              nameArabic: ch.name_arabic,
              nameSimple: ch.name_simple,
            };
          }
          setChapters(map);
        }
      })
      .catch(() => {});
  }, []);

  // Load 2-page spread + prefetch next spread
  useEffect(() => {
    let cancelled = false;
    async function loadSpread() {
      const cachedR = cacheRef.current.get(rightPageNo);
      const cachedL = cacheRef.current.get(leftPageNo);
      if (cachedR && cachedL) {
        setRightData(cachedR);
        setLeftData(cachedL);
        setLoading(false);
        setError(null);
      } else {
        setLoading(true);
        setError(null);
        try {
          const [r, l] = await Promise.all([
            cachedR ? Promise.resolve(cachedR) : fetchMushaf15LinePage(rightPageNo),
            cachedL ? Promise.resolve(cachedL) : fetchMushaf15LinePage(leftPageNo),
          ]);
          if (!cancelled) {
            cacheRef.current.set(rightPageNo, r);
            cacheRef.current.set(leftPageNo, l);
            setRightData(r);
            setLeftData(l);
          }
        } catch (err) {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : "Gagal memuat halaman mushaf");
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      }

      if (rightPageNo + 2 <= 603) {
        const nextR = rightPageNo + 2;
        const nextL = rightPageNo + 3;
        if (!cacheRef.current.has(nextR)) {
          fetchMushaf15LinePage(nextR)
            .then((d) => cacheRef.current.set(nextR, d))
            .catch(() => {});
        }
        if (!cacheRef.current.has(nextL)) {
          fetchMushaf15LinePage(nextL)
            .then((d) => cacheRef.current.set(nextL, d))
            .catch(() => {});
        }
      }
    }

    loadSpread();
    return () => {
      cancelled = true;
    };
  }, [rightPageNo, leftPageNo]);

  const goToPage = useCallback((targetPage: number, dir?: "next" | "prev") => {
    const clamped = Math.max(1, Math.min(604, targetPage));
    const oddStart = clamped % 2 === 0 ? clamped - 1 : clamped;
    if (dir) {
      setFlipDirection(dir);
      setTimeout(() => setFlipDirection(null), 200);
    }
    setRightPageNo(oddStart);
    setPageInput(String(clamped));
    setSelectedVerse(null);
  }, []);

  const goNextSpread = useCallback(() => {
    if (rightPageNo < 603) goToPage(rightPageNo + 2, "next");
  }, [rightPageNo, goToPage]);

  const goPrevSpread = useCallback(() => {
    if (rightPageNo > 1) goToPage(rightPageNo - 2, "prev");
  }, [rightPageNo, goToPage]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "SELECT"
      ) {
        return;
      }
      if (e.key === "ArrowLeft") goNextSpread();
      if (e.key === "ArrowRight") goPrevSpread();
      if (e.key === "Escape") setSelectedVerse(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goNextSpread, goPrevSpread]);

  const toggleRibbon = (targetPage: number) => {
    setRibbonPage(targetPage);
    try {
      localStorage.setItem(RIBBON_STORAGE_KEY, String(targetPage));
    } catch {
      // Ignore
    }
  };

  const selectedAudioKey = selectedVerse ? `mushaf-ayah-${selectedVerse.id}` : null;
  const isSelectedPlaying = Boolean(selectedAudioKey && activeAudioKey === selectedAudioKey);

  const render15LinePage = (data: MushafPageData | null, side: "left" | "right") => {
    const pageNo = side === "right" ? rightPageNo : leftPageNo;
    const hasRibbon = ribbonPage === pageNo;
    const isOpeningSpread = pageNo === 1 || pageNo === 2;
    const surahHeaderLabel = data?.surahNumbers
      .map((num) => chapters[num]?.nameArabic ?? `سورة ${toArabicIndic(num)}`)
      .join(" · ");

    return (
      <div
        className={`relative flex min-h-0 flex-1 flex-col justify-between overflow-hidden bg-[#FBF6EA] p-1.5 sm:p-2.5 ${
          side === "right"
            ? "lg:rounded-r-xl lg:border-l lg:border-[#DFD4BC]"
            : "lg:rounded-l-xl"
        }`}
      >
        {/* Spine Gutter Shadow */}
        <div
          className={`pointer-events-none absolute inset-y-0 w-6 ${
            side === "right"
              ? "left-0 bg-gradient-to-r from-[#2D2118]/12 to-transparent"
              : "right-0 bg-gradient-to-l from-[#2D2118]/12 to-transparent"
          }`}
        />

        {/* Emerald Ribbon Bookmark */}
        {hasRibbon && (
          <div
            title="Pita Pembatas Ngaji"
            className={`absolute top-0 z-20 flex flex-col items-center ${
              side === "right" ? "right-6" : "left-6"
            }`}
          >
            <div className="h-7 w-3.5 border-x border-[#C5AA7A]/60 bg-[#14532D] shadow-md" />
            <div className="h-0 w-0 border-x-[7px] border-t-[5px] border-x-transparent border-t-[#14532D]" />
          </div>
        )}

        {/* Double Ornamental Mushaf Border */}
        <div className="relative z-10 flex flex-1 min-h-0 flex-col rounded-lg border-2 border-[#C5AA7A] p-0.5">
          <div className="flex flex-1 min-h-0 flex-col justify-between rounded-md border border-[#DFC99B] px-3 py-1.5 sm:px-4 sm:py-2">
            {/* Compact Top Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-[#E5D7B8] pb-1 text-xs text-[#6B5434]">
              <span className="font-mono text-[11px] font-semibold">
                Juz {data?.juz ?? "—"}
              </span>
              <span className="font-arabic text-base font-bold text-[#14532D]">
                {surahHeaderLabel || "..."}
              </span>
              <button
                type="button"
                onClick={() => toggleRibbon(pageNo)}
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                  hasRibbon
                    ? "bg-[#14532D] text-white"
                    : "text-[#8A714C] hover:bg-[#EFE6D2]"
                }`}
              >
                <Bookmark className="h-3 w-3" />
                <span className="hidden sm:inline">{hasRibbon ? "Pita" : "Tandai"}</span>
              </button>
            </div>

            {/* 15-Line Authentic Madinah Grid (Top-Right to Bottom-Left) */}
            <div className="flex flex-1 min-h-0 flex-col justify-between overflow-hidden py-1">
              {loading && !data ? (
                <div className="flex flex-1 items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-[#14532D]" />
                </div>
              ) : (
                <div className="grid flex-1 min-h-0 grid-rows-[repeat(15,minmax(0,1fr))]">
                  {Array.from({ length: 15 }, (_, idx) => {
                    const lineNo = idx + 1;
                    const bannerSurah = data?.surahBannersByLine[lineNo];
                    const isBasmalah = data?.basmalahLines.includes(lineNo);
                    const words = data?.wordsByLine[lineNo] ?? [];

                    if (bannerSurah) {
                      const chName =
                        chapters[bannerSurah]?.nameArabic ?? `سورة ${toArabicIndic(bannerSurah)}`;
                      return (
                        <div
                          key={`line-${lineNo}`}
                          className="flex items-center justify-center rounded-md border border-[#C5AA7A] bg-[#F3E9D2]/90 px-3"
                        >
                          <span className="font-arabic text-lg font-bold leading-none text-[#14532D] sm:text-xl">
                            سُورَةُ {chName}
                          </span>
                        </div>
                      );
                    }

                    if (isBasmalah) {
                      return (
                        <div
                          key={`line-${lineNo}`}
                          dir="rtl"
                          className="flex items-center justify-center"
                        >
                          <span className="font-arabic text-[19px] leading-none text-[#1C1917] sm:text-[22px]">
                            بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                          </span>
                        </div>
                      );
                    }

                    const shouldJustify = !isOpeningSpread && words.length >= 6;

                    return (
                      <div
                        key={`line-${lineNo}`}
                        dir="rtl"
                        className={`flex items-center ${
                          shouldJustify ? "justify-between" : "justify-center gap-2"
                        }`}
                      >
                        {words.map((w) => {
                          const isSelected = selectedVerse?.verseKey === w.verseKey;
                          const isEnd = w.charType === "end";
                          return (
                            <span
                              key={w.id}
                              onClick={() => {
                                const meta = data?.versesByKey[w.verseKey];
                                if (meta) setSelectedVerse(meta);
                              }}
                              className={`font-arabic cursor-pointer rounded px-[1px] leading-none transition-colors ${
                                isEnd
                                  ? "text-[16px] text-[#92400E] sm:text-[18px]"
                                  : isOpeningSpread
                                    ? "text-[23px] sm:text-[26px] xl:text-[28px]"
                                    : "text-[20px] sm:text-[23px] xl:text-[25px]"
                              } ${
                                isSelected
                                  ? "bg-[#E7D8B1] text-[#14532D]"
                                  : isEnd
                                    ? "hover:bg-[#F1E8D3]"
                                    : "text-[#1C1917] hover:bg-[#F1E8D3]"
                              }`}
                            >
                              {isEnd ? `﴿${w.textUthmani}﴾` : w.textUthmani}
                            </span>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Bottom Page Number */}
            <div className="flex shrink-0 items-center justify-center border-t border-[#E5D7B8] pt-1">
              <span className="rounded-full border border-[#D4BC8E] bg-[#F4EAD2] px-3 py-0.5 font-arabic text-xs font-bold leading-none text-[#6B5434]">
                {toArabicIndic(pageNo)} · Hal {pageNo}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const activeChapter = selectedVerse ? chapters[selectedVerse.surahNumber] : null;

  return (
    <div className="mx-auto flex w-full max-w-[1680px] flex-1 min-h-0 flex-col gap-2 overflow-hidden px-2 py-2 sm:px-4 sm:py-2.5">
      {/* Compact Book Navigation Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DDD5C7] bg-[#FCF9F2] px-3.5 py-1.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Pilih Juz"
            value={
              JUZ_START_PAGES.slice()
                .reverse()
                .find((j) => rightPageNo >= j.startPage)?.juz ?? 1
            }
            onChange={(e) => {
              const found = JUZ_START_PAGES.find((j) => j.juz === Number(e.target.value));
              if (found) goToPage(found.startPage);
            }}
            className="rounded-xl border border-[#DDD5C7] bg-[#F7F3EA] px-2.5 py-1 text-xs font-semibold text-[#1C1917] focus:border-[#14532D] focus:outline-none"
          >
            {JUZ_START_PAGES.map((j) => (
              <option key={j.juz} value={j.juz}>
                {j.label} (Hal {j.startPage})
              </option>
            ))}
          </select>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const p = Number(pageInput);
              if (!Number.isNaN(p)) goToPage(p);
            }}
            className="flex items-center gap-1"
          >
            <span className="font-mono text-[11px] text-[#78716C]">Hal</span>
            <input
              type="number"
              min={1}
              max={604}
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              className="w-14 rounded-lg border border-[#DDD5C7] bg-[#F7F3EA] px-2 py-1 font-mono text-xs text-[#1C1917] focus:border-[#14532D] focus:outline-none"
            />
            <span className="font-mono text-[11px] text-[#78716C]">/ 604</span>
            <button
              type="submit"
              className="rounded-lg bg-[#EFECE3] px-2 py-1 text-xs font-semibold text-[#1C1917] hover:bg-[#E4DFD3]"
            >
              Buka
            </button>
          </form>

          <button
            type="button"
            onClick={() => goToPage(ribbonPage)}
            className="inline-flex items-center gap-1 rounded-xl border border-[#14532D]/30 bg-[#E8F0EA] px-2.5 py-1 text-xs font-semibold text-[#14532D] hover:bg-[#DCE8DF]"
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>Pita Ngaji (Hal {ribbonPage})</span>
          </button>
        </div>

        {/* RTL 2-Page Book Turn Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={goNextSpread}
            disabled={rightPageNo >= 603}
            title="Halaman Berikutnya (←)"
            className="inline-flex items-center gap-1 rounded-xl bg-[#14532D] px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#166534] disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Berikutnya</span>
          </button>
          <button
            type="button"
            onClick={goPrevSpread}
            disabled={rightPageNo <= 1}
            title="Halaman Sebelumnya (→)"
            className="inline-flex items-center gap-1 rounded-xl border border-[#DDD5C7] bg-white px-3 py-1 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#EFECE3] disabled:opacity-40"
          >
            <span>Sebelumnya</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="shrink-0 rounded-xl border border-red-200 bg-red-50 p-2 text-center text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Full-Screen 2-Page 15-Line Madinah Mushaf Spread (Zero Scroll) */}
      <div
        className={`flex flex-1 min-h-0 flex-col rounded-[20px] border border-[#4A3728] bg-[#2D2118] p-1.5 shadow-xl transition-transform duration-200 sm:p-2 ${
          flipDirection === "next"
            ? "-translate-x-1 opacity-90"
            : flipDirection === "prev"
              ? "translate-x-1 opacity-90"
              : "translate-x-0 opacity-100"
        }`}
      >
        <div className="flex flex-1 min-h-0 flex-col rounded-2xl border border-[#B8935A]/45 p-0.5">
          <div className="grid flex-1 min-h-0 grid-cols-1 overflow-hidden rounded-xl lg:grid-cols-2">
            {render15LinePage(leftData, "left")}
            {render15LinePage(rightData, "right")}
          </div>
        </div>
      </div>

      {/* Bottom Ayat Inspector Bar (or Quick Tip) */}
      {selectedVerse ? (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#C5AA7A] bg-[#FCF9F2] px-4 py-2 shadow-sm">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-[#14532D] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                QS {selectedVerse.verseKey}
              </span>
              <span className="text-xs font-bold text-[#1C1917]">
                {activeChapter?.nameSimple ?? `Surah ${selectedVerse.surahNumber}`} · Hal{" "}
                {selectedVerse.pageNumber} · Juz {selectedVerse.juzNumber}
              </span>
            </div>
            <p className="mt-0.5 line-clamp-1 text-xs text-[#44403C]">
              {selectedVerse.translation || "Terjemahan tidak tersedia."}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onToggleAudio({
                  key: `mushaf-ayah-${selectedVerse.id}`,
                  title: `QS ${activeChapter?.nameSimple ?? selectedVerse.surahNumber} : ${selectedVerse.verseNumber}`,
                  subtitle: `Hal ${selectedVerse.pageNumber} · Misyari Rasyid Al-Afasy`,
                  url: `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${selectedVerse.id}.mp3`,
                })
              }
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                isSelectedPlaying
                  ? "bg-[#14532D] text-white"
                  : "border border-[#DDD5C7] bg-[#F7F3EA] text-[#1C1917] hover:bg-[#EFECE3]"
              }`}
            >
              {isSelectedPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isSelectedPlaying ? "Jeda" : "Audio"}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onSendToWriting({
                  label: `${activeChapter?.nameSimple ?? `Surah ${selectedVerse.surahNumber}`} : ${selectedVerse.verseNumber}`,
                  arabicText: selectedVerse.fullArabic,
                  translation: selectedVerse.translation,
                  sourceRef: `QS. ${activeChapter?.nameSimple ?? selectedVerse.surahNumber} : ${selectedVerse.verseNumber}`,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1C1917] px-3 py-1.5 text-xs font-semibold text-[#FCF9F2] hover:bg-[#292524]"
            >
              <PenTool className="h-3.5 w-3.5" />
              <span>Latih Tulis</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedVerse(null)}
              aria-label="Tutup detail ayat"
              className="rounded-lg p-1 text-[#78716C] hover:bg-[#EFECE3] hover:text-[#1C1917]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        <p className="shrink-0 text-center font-mono text-[11px] text-[#78716C]">
          Mushaf 15 Baris Standar Madinah (2 Halaman · 1 Layar Tanpa Scroll) · Klik kata/ayat untuk terjemahan, audio, atau latihan tulis
        </p>
      )}
    </div>
  );
}
