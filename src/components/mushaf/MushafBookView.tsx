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
import { MushafPageAyah, MushafPageData, WritingTarget } from "@/types/quran";

export interface MushafBookViewProps {
  onSendToWriting: (target: WritingTarget) => void;
}

const RIBBON_STORAGE_KEY = "mushaf-tulis-book-ribbon-v1";
const BASMALAH_PREFIX = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ";

function toArabicIndic(num: number): string {
  const digits = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
  return String(num)
    .split("")
    .map((d) => digits[Number(d)] ?? d)
    .join("");
}

function stripLeadingBasmalah(ayah: MushafPageAyah): string {
  if (ayah.surah.number !== 1 && ayah.surah.number !== 9 && ayah.numberInSurah === 1) {
    if (ayah.text.startsWith(BASMALAH_PREFIX)) {
      return ayah.text.slice(BASMALAH_PREFIX.length).trim();
    }
  }
  return ayah.text;
}

async function fetchMushafPage(pageNo: number): Promise<MushafPageData> {
  const [arRes, idRes] = await Promise.all([
    fetch(`https://api.alquran.cloud/v1/page/${pageNo}/quran-uthmani`),
    fetch(`https://api.alquran.cloud/v1/page/${pageNo}/id.indonesian`),
  ]);
  if (!arRes.ok) throw new Error(`Gagal memuat halaman ${pageNo}`);
  const arJson = await arRes.json();
  const idJson = idRes.ok ? await idRes.json() : null;

  const arAyahs = arJson?.data?.ayahs ?? [];
  const idAyahs = idJson?.data?.ayahs ?? [];

  const ayahs: MushafPageAyah[] = arAyahs.map((a: MushafPageAyah, idx: number) => ({
    number: a.number,
    text: a.text,
    translation: idAyahs[idx]?.text ?? "",
    numberInSurah: a.numberInSurah,
    juz: a.juz,
    page: a.page,
    sajda: a.sajda,
    surah: {
      number: a.surah.number,
      name: a.surah.name,
      englishName: a.surah.englishName,
    },
  }));

  const surahNames = Array.from(new Set(ayahs.map((a) => a.surah.name)));
  const juz = ayahs[0]?.juz ?? 1;

  return {
    pageNumber: pageNo,
    juz,
    surahNames,
    ayahs,
  };
}

export function MushafBookView({ onSendToWriting }: MushafBookViewProps) {
  // Always keep rightPageNo odd (1, 3, 5, ..., 603) so spread is [even left, odd right]
  const [rightPageNo, setRightPageNo] = useState<number>(1);
  const [ribbonPage, setRibbonPage] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>("1");

  const [rightData, setRightData] = useState<MushafPageData | null>(null);
  const [leftData, setLeftData] = useState<MushafPageData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [flipDirection, setFlipDirection] = useState<"next" | "prev" | null>(null);

  const [selectedAyah, setSelectedAyah] = useState<MushafPageAyah | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);

  const cacheRef = useRef<Map<number, MushafPageData>>(new Map());
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const leftPageNo = rightPageNo + 1;

  // Load saved ribbon page on mount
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
  }, []);

  // Load current 2-page spread + prefetch next spread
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
            cachedR ? Promise.resolve(cachedR) : fetchMushafPage(rightPageNo),
            cachedL ? Promise.resolve(cachedL) : fetchMushafPage(leftPageNo),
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

      // Silent background prefetch of next spread
      if (rightPageNo + 2 <= 603) {
        const nextR = rightPageNo + 2;
        const nextL = rightPageNo + 3;
        if (!cacheRef.current.has(nextR)) {
          fetchMushafPage(nextR)
            .then((d) => cacheRef.current.set(nextR, d))
            .catch(() => {});
        }
        if (!cacheRef.current.has(nextL)) {
          fetchMushafPage(nextL)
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

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const goToPage = useCallback((targetPage: number, dir?: "next" | "prev") => {
    const clamped = Math.max(1, Math.min(604, targetPage));
    const oddStart = clamped % 2 === 0 ? clamped - 1 : clamped;
    if (dir) {
      setFlipDirection(dir);
      setTimeout(() => setFlipDirection(null), 260);
    }
    setRightPageNo(oddStart);
    setPageInput(String(clamped));
    setSelectedAyah(null);
  }, []);

  const goNextSpread = useCallback(() => {
    if (rightPageNo < 603) {
      goToPage(rightPageNo + 2, "next");
    }
  }, [rightPageNo, goToPage]);

  const goPrevSpread = useCallback(() => {
    if (rightPageNo > 1) {
      goToPage(rightPageNo - 2, "prev");
    }
  }, [rightPageNo, goToPage]);

  // Keyboard arrow support (Left arrow = next page in RTL Mushaf, Right arrow = prev page)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === "INPUT" || document.activeElement?.tagName === "SELECT") {
        return;
      }
      if (e.key === "ArrowLeft") goNextSpread();
      if (e.key === "ArrowRight") goPrevSpread();
      if (e.key === "Escape") setSelectedAyah(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goNextSpread, goPrevSpread]);

  const toggleRibbon = (pageNo: number) => {
    setRibbonPage(pageNo);
    try {
      localStorage.setItem(RIBBON_STORAGE_KEY, String(pageNo));
    } catch {
      // Ignore
    }
  };

  const toggleSelectedAudio = () => {
    if (!selectedAyah) return;
    if (isPlayingAudio && audioRef.current) {
      audioRef.current.pause();
      setIsPlayingAudio(false);
      return;
    }
    if (audioRef.current) audioRef.current.pause();
    const audio = new Audio(
      `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${selectedAyah.number}.mp3`,
    );
    audioRef.current = audio;
    setIsPlayingAudio(true);
    audio.onended = () => setIsPlayingAudio(false);
    audio.onerror = () => setIsPlayingAudio(false);
    audio.play().catch(() => setIsPlayingAudio(false));
  };

  const renderMushafPage = (data: MushafPageData | null, side: "left" | "right") => {
    const pageNo = side === "right" ? rightPageNo : leftPageNo;
    const hasRibbon = ribbonPage === pageNo;

    return (
      <div
        className={`relative flex min-h-[540px] flex-col justify-between bg-[#FBF6EA] p-4 sm:p-6 ${
          side === "right"
            ? "lg:rounded-r-xl lg:border-l lg:border-[#DFD4BC]"
            : "lg:rounded-l-xl"
        }`}
      >
        {/* Spine Gutter Shadow */}
        <div
          className={`pointer-events-none absolute inset-y-0 w-8 ${
            side === "right"
              ? "left-0 bg-gradient-to-r from-[#2D2118]/12 to-transparent"
              : "right-0 bg-gradient-to-l from-[#2D2118]/12 to-transparent"
          }`}
        />

        {/* Physical Emerald Ribbon Bookmark */}
        {hasRibbon && (
          <div
            title="Pita Pembatas Ngaji"
            className={`absolute top-0 z-20 flex flex-col items-center ${
              side === "right" ? "right-8" : "left-8"
            }`}
          >
            <div className="h-10 w-4 bg-[#14532D] shadow-md border-x border-[#C5AA7A]/60" />
            <div className="h-0 w-0 border-x-8 border-t-[7px] border-x-transparent border-t-[#14532D]" />
          </div>
        )}

        {/* Double Ornamental Mushaf Frame */}
        <div className="relative z-10 flex flex-1 flex-col rounded-lg border-2 border-[#C5AA7A] p-1">
          <div className="flex flex-1 flex-col justify-between rounded-md border border-[#DFC99B] px-3.5 py-3 sm:px-5 sm:py-4">
            {/* Page Header: Surah Name & Juz */}
            <div className="flex items-center justify-between border-b border-[#E5D7B8] pb-2 text-xs text-[#6B5434]">
              <span className="font-mono text-[11px] font-semibold">
                Juz {data?.juz ?? "—"}
              </span>
              <span className="font-arabic text-base font-bold text-[#14532D]">
                {data?.surahNames.join(" · ") ?? "..."}
              </span>
              <button
                type="button"
                onClick={() => toggleRibbon(pageNo)}
                title={hasRibbon ? "Pita terpasang di halaman ini" : "Pasang pita pembatas di halaman ini"}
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

            {/* Justified Arabic Mushaf Flow */}
            <div className="my-auto py-3">
              {loading && !data ? (
                <div className="flex h-72 items-center justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-[#14532D]" />
                </div>
              ) : (
                <div dir="rtl" className="text-justify leading-[2.35]">
                  {data?.ayahs.map((ayah) => {
                    const isStartOfSurah = ayah.numberInSurah === 1;
                    const showBasmalah = isStartOfSurah && ayah.surah.number !== 1 && ayah.surah.number !== 9;
                    const isSelected = selectedAyah?.number === ayah.number;
                    const displayText = stripLeadingBasmalah(ayah);

                    return (
                      <React.Fragment key={ayah.number}>
                        {isStartOfSurah && (
                          <div className="my-3 rounded-lg border border-[#C5AA7A] bg-[#F3E9D2]/80 px-3 py-1.5 text-center">
                            <p className="font-arabic text-xl font-bold text-[#14532D]">
                              {ayah.surah.name}
                            </p>
                          </div>
                        )}
                        {showBasmalah && (
                          <p className="font-arabic mb-2 text-center text-xl text-[#1C1917]">
                            بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                          </p>
                        )}
                        <span
                          onClick={() => {
                            setSelectedAyah(ayah);
                            setIsPlayingAudio(false);
                            if (audioRef.current) audioRef.current.pause();
                          }}
                          className={`font-arabic cursor-pointer rounded px-0.5 text-[22px] sm:text-[24px] transition-colors ${
                            isSelected
                              ? "bg-[#E7D8B1] text-[#14532D]"
                              : "text-[#1C1917] hover:bg-[#F1E8D3]"
                          }`}
                        >
                          {displayText}{" "}
                          <span className="mx-0.5 inline-block text-[18px] text-[#92400E]">
                            ﴿{toArabicIndic(ayah.numberInSurah)}﴾
                          </span>{" "}
                        </span>
                      </React.Fragment>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Bottom Page Number */}
            <div className="flex items-center justify-center border-t border-[#E5D7B8] pt-2">
              <span className="rounded-full border border-[#D4BC8E] bg-[#F4EAD2] px-3 py-0.5 font-arabic text-sm font-bold text-[#6B5434]">
                {toArabicIndic(pageNo)} · Hal {pageNo}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-1 min-h-0 flex-col gap-3 overflow-y-auto p-3 sm:p-5">
      {/* Compact Book Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#DDD5C7] bg-[#FCF9F2] px-4 py-2.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          {/* Juz Jump */}
          <select
            aria-label="Pilih Juz"
            value={
              JUZ_START_PAGES.slice()
                .reverse()
                .find((j) => rightPageNo >= j.startPage)?.juz ?? 1
            }
            onChange={(e) => {
              const juzNo = Number(e.target.value);
              const found = JUZ_START_PAGES.find((j) => j.juz === juzNo);
              if (found) goToPage(found.startPage);
            }}
            className="rounded-xl border border-[#DDD5C7] bg-[#F7F3EA] px-2.5 py-1.5 text-xs font-semibold text-[#1C1917] focus:border-[#14532D] focus:outline-none"
          >
            {JUZ_START_PAGES.map((j) => (
              <option key={j.juz} value={j.juz}>
                {j.label} (Hal {j.startPage})
              </option>
            ))}
          </select>

          {/* Direct Page Jump */}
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
              className="w-16 rounded-lg border border-[#DDD5C7] bg-[#F7F3EA] px-2 py-1 font-mono text-xs text-[#1C1917] focus:border-[#14532D] focus:outline-none"
            />
            <span className="font-mono text-[11px] text-[#78716C]">/ 604</span>
            <button
              type="submit"
              className="rounded-lg bg-[#EFECE3] px-2 py-1 text-xs font-semibold text-[#1C1917] hover:bg-[#E4DFD3]"
            >
              Buka
            </button>
          </form>

          {/* Jump to Ribbon */}
          <button
            type="button"
            onClick={() => goToPage(ribbonPage)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#14532D]/30 bg-[#E8F0EA] px-2.5 py-1.5 text-xs font-semibold text-[#14532D] hover:bg-[#DCE8DF]"
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>Pita Ngaji (Hal {ribbonPage})</span>
          </button>
        </div>

        {/* RTL Book Page Turn Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={goNextSpread}
            disabled={rightPageNo >= 603}
            title="Halaman Berikutnya (Panah Kiri ←)"
            className="inline-flex items-center gap-1 rounded-xl bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#166534] disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Berikutnya</span>
          </button>
          <button
            type="button"
            onClick={goPrevSpread}
            disabled={rightPageNo <= 1}
            title="Halaman Sebelumnya (Panah Kanan →)"
            className="inline-flex items-center gap-1 rounded-xl border border-[#DDD5C7] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#EFECE3] disabled:opacity-40"
          >
            <span>Sebelumnya</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-center text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Physical Leather-Bound Open Book Spread */}
      <div
        className={`rounded-[22px] border border-[#4A3728] bg-[#2D2118] p-2 shadow-xl transition-transform duration-200 sm:p-3 ${
          flipDirection === "next"
            ? "-translate-x-1 opacity-90"
            : flipDirection === "prev"
              ? "translate-x-1 opacity-90"
              : "translate-x-0 opacity-100"
        }`}
      >
        <div className="rounded-2xl border border-[#B8935A]/40 p-1">
          {/* Desktop: Left = Even Page, Right = Odd Page (Authentic RTL Mushaf) */}
          <div className="grid grid-cols-1 overflow-hidden rounded-xl lg:grid-cols-2">
            {renderMushafPage(leftData, "left")}
            {renderMushafPage(rightData, "right")}
          </div>
        </div>
      </div>

      {/* Click-Any-Ayat Inspector Bar */}
      {selectedAyah ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C5AA7A] bg-[#FCF9F2] px-4 py-3 shadow-md">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-[#14532D] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                QS {selectedAyah.surah.number}:{selectedAyah.numberInSurah}
              </span>
              <span className="text-xs font-bold text-[#1C1917]">
                {selectedAyah.surah.englishName} · Hal {selectedAyah.page} · Juz {selectedAyah.juz}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#44403C]">
              {selectedAyah.translation || "Terjemahan tidak tersedia."}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleSelectedAudio}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD5C7] bg-[#F7F3EA] px-3 py-1.5 text-xs font-semibold text-[#1C1917] hover:bg-[#EFECE3]"
            >
              {isPlayingAudio ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlayingAudio ? "Jeda" : "Audio"}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onSendToWriting({
                  label: `${selectedAyah.surah.englishName} : ${selectedAyah.numberInSurah}`,
                  arabicText: stripLeadingBasmalah(selectedAyah),
                  translation: selectedAyah.translation,
                  sourceRef: `QS. ${selectedAyah.surah.englishName} : ${selectedAyah.numberInSurah}`,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1C1917] px-3 py-1.5 text-xs font-semibold text-[#FCF9F2] hover:bg-[#292524]"
            >
              <PenTool className="h-3.5 w-3.5" />
              <span>Latih Tulis</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedAyah(null)}
              aria-label="Tutup detail ayat"
              className="rounded-lg p-1.5 text-[#78716C] hover:bg-[#EFECE3] hover:text-[#1C1917]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        <p className="text-center font-mono text-[11px] text-[#78716C]">
          Tips: Klik ayat di dalam Mushaf untuk melihat terjemahan, putar audio, atau latihan menulis · Gunakan tombol ← / → untuk membalik halaman.
        </p>
      )}
    </div>
  );
}
