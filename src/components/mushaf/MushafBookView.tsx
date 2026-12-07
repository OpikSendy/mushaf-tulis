"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { AudioTrack, MushafPageAyah, MushafPageData, WritingTarget } from "@/types/quran";

export interface MushafBookViewProps {
  onSendToWriting: (target: WritingTarget) => void;
  activeAudioKey: string | null;
  onToggleAudio: (track: AudioTrack) => void;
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

export function MushafBookView({
  onSendToWriting,
  activeAudioKey,
  onToggleAudio,
}: MushafBookViewProps) {
  const [pageNo, setPageNo] = useState<number>(1);
  const [ribbonPage, setRibbonPage] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>("1");

  const [pageData, setPageData] = useState<MushafPageData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [flipDirection, setFlipDirection] = useState<"next" | "prev" | null>(null);

  const [selectedAyah, setSelectedAyah] = useState<MushafPageAyah | null>(null);
  const cacheRef = useRef<Map<number, MushafPageData>>(new Map());

  // Load saved ribbon page on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(RIBBON_STORAGE_KEY);
      if (saved) {
        const parsed = Number(saved);
        if (parsed >= 1 && parsed <= 604) {
          setRibbonPage(parsed);
          setPageNo(parsed);
          setPageInput(String(parsed));
        }
      }
    } catch {
      // Ignore
    }
  }, []);

  // Load current page + prefetch adjacent pages
  useEffect(() => {
    let cancelled = false;
    async function loadPage() {
      const cached = cacheRef.current.get(pageNo);
      if (cached) {
        setPageData(cached);
        setLoading(false);
        setError(null);
      } else {
        setLoading(true);
        setError(null);
        try {
          const data = await fetchMushafPage(pageNo);
          if (!cancelled) {
            cacheRef.current.set(pageNo, data);
            setPageData(data);
          }
        } catch (err) {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : "Gagal memuat halaman mushaf");
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      }

      if (pageNo + 1 <= 604 && !cacheRef.current.has(pageNo + 1)) {
        fetchMushafPage(pageNo + 1)
          .then((d) => cacheRef.current.set(pageNo + 1, d))
          .catch(() => {});
      }
    }

    loadPage();
    return () => {
      cancelled = true;
    };
  }, [pageNo]);

  const goToPage = useCallback((target: number, dir?: "next" | "prev") => {
    const clamped = Math.max(1, Math.min(604, target));
    if (dir) {
      setFlipDirection(dir);
      setTimeout(() => setFlipDirection(null), 220);
    }
    setPageNo(clamped);
    setPageInput(String(clamped));
    setSelectedAyah(null);
  }, []);

  const goNextPage = useCallback(() => {
    if (pageNo < 604) goToPage(pageNo + 1, "next");
  }, [pageNo, goToPage]);

  const goPrevPage = useCallback(() => {
    if (pageNo > 1) goToPage(pageNo - 1, "prev");
  }, [pageNo, goToPage]);

  // Keyboard arrow navigation (Left arrow = next page in RTL Mushaf, Right arrow = prev page)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "SELECT"
      ) {
        return;
      }
      if (e.key === "ArrowLeft") goNextPage();
      if (e.key === "ArrowRight") goPrevPage();
      if (e.key === "Escape") setSelectedAyah(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goNextPage, goPrevPage]);

  const toggleRibbon = (targetPage: number) => {
    setRibbonPage(targetPage);
    try {
      localStorage.setItem(RIBBON_STORAGE_KEY, String(targetPage));
    } catch {
      // Ignore
    }
  };

  // Adaptive typography so every page fits cleanly in 1 viewport without vertical scrolling
  const textScale = useMemo(() => {
    if (!pageData) {
      return { textClass: "text-2xl leading-[2.15]", surahBanner: false };
    }
    const totalChars = pageData.ayahs.reduce((sum, a) => sum + a.text.length, 0);
    const hasSurahHeader = pageData.ayahs.some((a) => a.numberInSurah === 1);
    if (totalChars <= 420) {
      return { textClass: "text-[26px] sm:text-[30px] leading-[2.2]", surahBanner: hasSurahHeader };
    }
    if (totalChars <= 760) {
      return { textClass: "text-[21px] sm:text-[24px] leading-[1.95]", surahBanner: hasSurahHeader };
    }
    if (totalChars <= 1050) {
      return { textClass: "text-[18px] sm:text-[20px] leading-[1.78]", surahBanner: hasSurahHeader };
    }
    return { textClass: "text-[16px] sm:text-[18px] leading-[1.68]", surahBanner: hasSurahHeader };
  }, [pageData]);

  const hasRibbon = ribbonPage === pageNo;
  const selectedAudioKey = selectedAyah ? `mushaf-ayah-${selectedAyah.number}` : null;
  const isSelectedPlaying = Boolean(selectedAudioKey && activeAudioKey === selectedAudioKey);

  return (
    <div className="mx-auto flex w-full max-w-[1160px] flex-1 min-h-0 flex-col gap-2.5 overflow-hidden p-3 sm:px-5 sm:py-3">
      {/* Compact Book Navigation Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DDD5C7] bg-[#FCF9F2] px-3.5 py-2 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Pilih Juz"
            value={
              JUZ_START_PAGES.slice()
                .reverse()
                .find((j) => pageNo >= j.startPage)?.juz ?? 1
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
            <span>Pita (Hal {ribbonPage})</span>
          </button>
        </div>

        {/* Single-Page RTL Turn Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={goNextPage}
            disabled={pageNo >= 604}
            title="Halaman Berikutnya (←)"
            className="inline-flex items-center gap-1 rounded-xl bg-[#14532D] px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#166534] disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Berikutnya</span>
          </button>
          <button
            type="button"
            onClick={goPrevPage}
            disabled={pageNo <= 1}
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

      {/* Single-Page Leather-Bound Mushaf Frame (Fits 100% Without Scroll) */}
      <div
        className={`mx-auto flex w-full max-w-[820px] flex-1 min-h-0 flex-col rounded-[20px] border border-[#4A3728] bg-[#2D2118] p-2 shadow-xl transition-transform duration-200 sm:p-2.5 ${
          flipDirection === "next"
            ? "-translate-x-1 opacity-90"
            : flipDirection === "prev"
              ? "translate-x-1 opacity-90"
              : "translate-x-0 opacity-100"
        }`}
      >
        <div className="flex flex-1 min-h-0 flex-col rounded-2xl border border-[#B8935A]/45 p-1">
          <div className="relative flex flex-1 min-h-0 flex-col overflow-hidden rounded-xl bg-[#FBF6EA] p-3 sm:p-4">
            {/* Subtle Left Spine Shadow */}
            <div className="pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-[#2D2118]/10 to-transparent" />

            {/* Physical Emerald Ribbon Bookmark */}
            {hasRibbon && (
              <div
                title="Pita Pembatas Ngaji"
                className="absolute top-0 right-7 z-20 flex flex-col items-center"
              >
                <div className="h-8 w-4 border-x border-[#C5AA7A]/60 bg-[#14532D] shadow-md" />
                <div className="h-0 w-0 border-x-8 border-t-[6px] border-x-transparent border-t-[#14532D]" />
              </div>
            )}

            {/* Double Ornamental Mushaf Border */}
            <div className="relative z-10 flex flex-1 min-h-0 flex-col rounded-lg border-2 border-[#C5AA7A] p-1">
              <div className="flex flex-1 min-h-0 flex-col justify-between rounded-md border border-[#DFC99B] px-4 py-2.5 sm:px-6 sm:py-3">
                {/* Page Header */}
                <div className="flex shrink-0 items-center justify-between border-b border-[#E5D7B8] pb-1.5 text-xs text-[#6B5434]">
                  <span className="font-mono text-[11px] font-semibold">
                    Juz {pageData?.juz ?? "—"}
                  </span>
                  <span className="font-arabic text-base font-bold text-[#14532D]">
                    {pageData?.surahNames.join(" · ") ?? "..."}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleRibbon(pageNo)}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10px] transition-colors ${
                      hasRibbon
                        ? "bg-[#14532D] text-white"
                        : "text-[#8A714C] hover:bg-[#EFE6D2]"
                    }`}
                  >
                    <Bookmark className="h-3 w-3" />
                    <span>{hasRibbon ? "Pita Terpasang" : "Pasang Pita"}</span>
                  </button>
                </div>

                {/* Single-Page Arabic Mushaf Body (Zero Scroll) */}
                <div className="flex flex-1 min-h-0 items-center justify-center overflow-hidden py-2">
                  {loading && !pageData ? (
                    <Loader2 className="h-6 w-6 animate-spin text-[#14532D]" />
                  ) : (
                    <div dir="rtl" className={`w-full text-justify ${textScale.textClass}`}>
                      {pageData?.ayahs.map((ayah) => {
                        const isStartOfSurah = ayah.numberInSurah === 1;
                        const showBasmalah =
                          isStartOfSurah && ayah.surah.number !== 1 && ayah.surah.number !== 9;
                        const isSelected = selectedAyah?.number === ayah.number;
                        const displayText = stripLeadingBasmalah(ayah);

                        return (
                          <React.Fragment key={ayah.number}>
                            {isStartOfSurah && (
                              <div className="my-2 rounded-lg border border-[#C5AA7A] bg-[#F3E9D2]/85 px-3 py-1 text-center">
                                <p className="font-arabic text-lg font-bold text-[#14532D] sm:text-xl">
                                  {ayah.surah.name}
                                </p>
                              </div>
                            )}
                            {showBasmalah && (
                              <p className="font-arabic mb-1.5 text-center text-lg text-[#1C1917] sm:text-xl">
                                بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                              </p>
                            )}
                            <span
                              onClick={() => setSelectedAyah(ayah)}
                              className={`font-arabic cursor-pointer rounded px-0.5 transition-colors ${
                                isSelected
                                  ? "bg-[#E7D8B1] text-[#14532D]"
                                  : "text-[#1C1917] hover:bg-[#F1E8D3]"
                              }`}
                            >
                              {displayText}{" "}
                              <span className="mx-0.5 inline-block text-[0.8em] text-[#92400E]">
                                ﴿{toArabicIndic(ayah.numberInSurah)}﴾
                              </span>{" "}
                            </span>
                          </React.Fragment>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Page Footer */}
                <div className="flex shrink-0 items-center justify-center border-t border-[#E5D7B8] pt-1.5">
                  <span className="rounded-full border border-[#D4BC8E] bg-[#F4EAD2] px-3 py-0.5 font-arabic text-xs font-bold text-[#6B5434]">
                    {toArabicIndic(pageNo)} · Halaman {pageNo} dari 604
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Ayat Inspector Bar (or Quick Tip) */}
      {selectedAyah ? (
        <div className="mx-auto flex w-full max-w-[820px] shrink-0 flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#C5AA7A] bg-[#FCF9F2] px-4 py-2.5 shadow-sm">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-[#14532D] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                QS {selectedAyah.surah.number}:{selectedAyah.numberInSurah}
              </span>
              <span className="text-xs font-bold text-[#1C1917]">
                {selectedAyah.surah.englishName} · Hal {selectedAyah.page} · Juz {selectedAyah.juz}
              </span>
            </div>
            <p className="mt-0.5 line-clamp-2 text-xs text-[#44403C]">
              {selectedAyah.translation || "Terjemahan tidak tersedia."}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onToggleAudio({
                  key: `mushaf-ayah-${selectedAyah.number}`,
                  title: `QS ${selectedAyah.surah.englishName} : ${selectedAyah.numberInSurah}`,
                  subtitle: `Hal ${selectedAyah.page} · Misyari Rasyid Al-Afasy`,
                  url: `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${selectedAyah.number}.mp3`,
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
              className="rounded-lg p-1 text-[#78716C] hover:bg-[#EFECE3] hover:text-[#1C1917]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        <p className="shrink-0 text-center font-mono text-[11px] text-[#78716C]">
          1 Halaman Mushaf · Klik ayat untuk terjemahan, audio, atau latihan tulis · Panah ← / → untuk balik halaman
        </p>
      )}
    </div>
  );
}
