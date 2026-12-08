"use client";

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import dynamic from "next/dynamic";
import {
  BookOpen,
  Bookmark,
  Box,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pause,
  PenTool,
  Play,
  X,
} from "lucide-react";
import type { ReadingAtmosphere } from "@/app/page";
import { SanctuarySelect } from "@/components/ui/SanctuarySelect";
import { JUZ_START_PAGES } from "@/data/juzPages";
import { DEFAULT_QARI_ID, getQariById, type QariId } from "@/data/qaris";
import { buildAyatAudioUrl } from "@/lib/mushaf3dTextures";
import type { Mushaf3DViewMode } from "@/types/mushaf3d";
import {
  AudioTrack,
  MushafPageData,
  MushafVerseMeta,
  MushafWord,
  WritingTarget,
} from "@/types/quran";

const Mushaf3DStudio = dynamic(
  () => import("@/components/mushaf3d/Mushaf3DStudio"),
  {
    ssr: false,
    loading: () => (
      <div className="flex flex-1 min-h-[460px] w-full flex-col items-center justify-center gap-3 rounded-[22px] border border-[var(--book-cover-border)] bg-[var(--bg-paper)] p-6 text-center shadow-[0_14px_40px_-14px_rgba(28,25,23,0.18)]">
        <Loader2 className="h-7 w-7 animate-spin text-[var(--accent-emerald)]" />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Menyiapkan Studio Mushaf 3D...
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Menata rekal kayu &amp; halaman Mushaf Madinah 15 baris
          </p>
        </div>
      </div>
    ),
  },
);

export interface MushafBookViewProps {
  onSendToWriting: (target: WritingTarget) => void;
  activeAudioKey: string | null;
  onToggleAudio: (track: AudioTrack) => void;
  atmosphere?: ReadingAtmosphere;
  selectedQariId?: QariId;
  zenMode?: boolean;
}

interface ChapterInfo {
  id: number;
  nameArabic: string;
  nameSimple: string;
}

const RIBBON_STORAGE_KEY = "mushaf-tulis-book-ribbon-v1";
const RIBBON_EVENT = "mushaf-tulis-book-ribbon-change";

function subscribeRibbon(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(RIBBON_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(RIBBON_EVENT, callback);
  };
}

function getRibbonSnapshot(): number {
  try {
    const saved = localStorage.getItem(RIBBON_STORAGE_KEY);
    if (saved) {
      const parsed = Number(saved);
      if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 604) {
        return parsed;
      }
    }
  } catch {
    // Ignore
  }
  return 1;
}

function getServerRibbonSnapshot(): number {
  return 1;
}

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

/**
 * Group consecutive words in a line so each verse's final word stays tightly
 * attached to its verse end rosette `﴿١﴾` (no awkward justify gap before marker).
 */
function renderLineInlineWords(
  words: MushafWord[],
  data: MushafPageData | null,
  selectedVerseKey: string | null,
  onSelectVerse: (meta: MushafVerseMeta) => void,
  isOpeningSpread: boolean,
) {
  const nodes: React.ReactNode[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const next = words[i + 1];
    const isEnd = w.charType === "end";
    const nextIsEnd = next?.charType === "end";
    const isSelected = selectedVerseKey === w.verseKey;

    if (isEnd) continue; // Rendered attached to previous word below

    const endMarker = nextIsEnd ? next : null;
    if (endMarker) i++; // Skip next since we attach it here

    nodes.push(
      <React.Fragment key={w.id}>
        <span
          onClick={() => {
            const meta = data?.versesByKey[w.verseKey];
            if (meta) onSelectVerse(meta);
          }}
          className={`font-arabic cursor-pointer rounded px-[1px] transition-colors duration-200 ${
            isOpeningSpread
              ? "text-[24px] sm:text-[27px] xl:text-[29px]"
              : "text-[21px] sm:text-[23px] xl:text-[25px]"
          } ${
            isSelected
              ? "bg-[var(--bg-accent-soft)] text-[var(--accent-emerald)]"
              : "text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
          }`}
        >
          {w.textUthmani}
          {endMarker && (
            <span className="whitespace-nowrap text-[0.78em] text-[var(--accent-gold)]">
              {"\u00A0"}﴿{endMarker.textUthmani}﴾
            </span>
          )}
        </span>{" "}
      </React.Fragment>,
    );
  }

  // Edge case: if a line starts directly with an `end` marker
  if (words.length > 0 && words[0].charType === "end") {
    const first = words[0];
    nodes.unshift(
      <span
        key={first.id}
        onClick={() => {
          const meta = data?.versesByKey[first.verseKey];
          if (meta) onSelectVerse(meta);
        }}
        className="font-arabic cursor-pointer text-[0.78em] text-[var(--accent-gold)]"
      >
        ﴿{first.textUthmani}﴾{" "}
      </span>,
    );
  }

  return nodes;
}

export function MushafBookView({
  onSendToWriting,
  activeAudioKey,
  onToggleAudio,
  atmosphere = "warm",
  selectedQariId = DEFAULT_QARI_ID,
  zenMode = false,
}: MushafBookViewProps) {
  const ribbonPage = useSyncExternalStore(
    subscribeRibbon,
    getRibbonSnapshot,
    getServerRibbonSnapshot,
  );

  // Desktop / 3D 2-page spread uses rightPageNo (odd) + leftPageNo (rightPageNo + 1)
  // Mobile 1-page comfort mode uses mobilePageNo (1..604)
  const [navPage, setNavPage] = useState<number | null>(null);
  const [pageInputDraft, setPageInputDraft] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<Mushaf3DViewMode>("2d");

  const mobilePageNo = navPage ?? ribbonPage;
  const rightPageNo = mobilePageNo % 2 === 0 ? mobilePageNo - 1 : mobilePageNo;
  const leftPageNo = rightPageNo + 1;
  const pageInput = pageInputDraft ?? String(mobilePageNo);

  const [rightData, setRightData] = useState<MushafPageData | null>(null);
  const [leftData, setLeftData] = useState<MushafPageData | null>(null);
  const [chapters, setChapters] = useState<Record<number, ChapterInfo>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [flipDirection, setFlipDirection] = useState<"next" | "prev" | null>(null);
  const [flipVersion, setFlipVersion] = useState<number>(0);

  const [selectedVerse, setSelectedVerse] = useState<MushafVerseMeta | null>(null);
  const cacheRef = useRef<Map<number, MushafPageData>>(new Map());
  const touchStartXRef = useRef<number | null>(null);
  const flipTimeoutRef = useRef<number | null>(null);

  // Load chapter metadata (ribbonPage is hydrated via useSyncExternalStore)
  useEffect(() => {
    let cancelled = false;
    fetch("https://api.quran.com/api/v4/chapters?language=id")
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled && Array.isArray(json?.chapters)) {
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
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (flipTimeoutRef.current !== null) {
        window.clearTimeout(flipTimeoutRef.current);
      }
    };
  }, []);

  // Load current 2-page spread + prefetch next spread
  useEffect(() => {
    let cancelled = false;
    async function loadSpread() {
      await Promise.resolve();
      if (cancelled) return;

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

  const goToPage = useCallback(
    (targetPage: number, dir?: "next" | "prev") => {
      const clamped = Math.max(1, Math.min(604, targetPage));
      const nextNav = viewMode === "3d" && clamped % 2 === 0 ? clamped - 1 : clamped;
      if (flipTimeoutRef.current !== null) {
        window.clearTimeout(flipTimeoutRef.current);
        flipTimeoutRef.current = null;
      }
      if (dir) {
        setFlipDirection(dir);
        if (viewMode === "2d") {
          flipTimeoutRef.current = window.setTimeout(() => {
            setFlipDirection(null);
            flipTimeoutRef.current = null;
          }, 220);
        } else {
          setFlipVersion((prev) => prev + 1);
        }
      } else {
        setFlipDirection(null);
      }
      setNavPage(nextNav);
      setPageInputDraft(null);
      setSelectedVerse(null);
      const nextRightPageNo = nextNav % 2 === 0 ? nextNav - 1 : nextNav;
      const nextLeftPageNo = nextRightPageNo + 1;
      setRightData(cacheRef.current.get(nextRightPageNo) ?? null);
      setLeftData(cacheRef.current.get(nextLeftPageNo) ?? null);
    },
    [viewMode],
  );

  const handleFlipComplete = useCallback(() => {
    setFlipDirection(null);
  }, []);

  const handleSwitchViewMode = useCallback(
    (nextMode: Mushaf3DViewMode) => {
      if (flipTimeoutRef.current !== null) {
        window.clearTimeout(flipTimeoutRef.current);
        flipTimeoutRef.current = null;
      }
      setFlipDirection(null);
      setSelectedVerse(null);
      if (nextMode === "3d") {
        // Align spread start (odd rightPageNo) & keep mobilePageNo synchronized
        setNavPage(rightPageNo);
        setPageInputDraft(null);
      } else {
        setNavPage((prev) => prev ?? rightPageNo);
      }
      setViewMode(nextMode);
    },
    [rightPageNo],
  );

  const goNextDesktop = useCallback(() => {
    if (rightPageNo < 603) goToPage(rightPageNo + 2, "next");
  }, [rightPageNo, goToPage]);

  const goPrevDesktop = useCallback(() => {
    if (rightPageNo > 1) goToPage(rightPageNo - 2, "prev");
  }, [rightPageNo, goToPage]);

  const goNextMobile = useCallback(() => {
    if (mobilePageNo < 604) goToPage(mobilePageNo + 1, "next");
  }, [mobilePageNo, goToPage]);

  const goPrevMobile = useCallback(() => {
    if (mobilePageNo > 1) goToPage(mobilePageNo - 1, "prev");
  }, [mobilePageNo, goToPage]);

  useEffect(() => {
    if (viewMode !== "2d") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "SELECT"
      ) {
        return;
      }
      if (e.key === "ArrowLeft") goNextDesktop();
      if (e.key === "ArrowRight") goPrevDesktop();
      if (e.key === "Escape") setSelectedVerse(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [viewMode, goNextDesktop, goPrevDesktop]);

  const toggleRibbon = useCallback(
    (targetPage: number) => {
      setNavPage((prev) => prev ?? mobilePageNo);
      try {
        localStorage.setItem(RIBBON_STORAGE_KEY, String(targetPage));
      } catch {
        // Ignore
      }
      window.dispatchEvent(new Event(RIBBON_EVENT));
    },
    [mobilePageNo],
  );

  const activeQari = getQariById(selectedQariId);
  const selectedAudioKey = selectedVerse
    ? `mushaf-ayah-${selectedVerse.id}-${selectedQariId}`
    : null;
  const isSelectedPlaying = Boolean(
    selectedAudioKey && activeAudioKey === selectedAudioKey,
  );
  const activeChapter = selectedVerse ? chapters[selectedVerse.surahNumber] : null;

  // Desktop 15-Line Madinah Page Renderer (natural inline text-justify + tight end markers)
  const renderDesktop15LinePage = (data: MushafPageData | null, side: "left" | "right") => {
    const pageNo = side === "right" ? rightPageNo : leftPageNo;
    const hasRibbon = ribbonPage === pageNo;
    const isOpeningSpread = pageNo === 1 || pageNo === 2;
    const surahHeaderLabel = data?.surahNumbers
      .map((num) => chapters[num]?.nameArabic ?? `سورة ${toArabicIndic(num)}`)
      .join(" · ");

    return (
      <div
        className={`relative flex min-h-0 flex-1 flex-col justify-between overflow-hidden bg-[var(--bg-paper)] p-1.5 transition-colors duration-500 sm:p-2.5 ${
          side === "right"
            ? "lg:rounded-r-xl lg:border-l lg:border-[var(--border-soft)]"
            : "lg:rounded-l-xl"
        }`}
      >
        <div
          className={`pointer-events-none absolute inset-y-0 w-6 ${
            side === "right"
              ? "left-0 bg-gradient-to-r from-black/10 to-transparent"
              : "right-0 bg-gradient-to-l from-black/10 to-transparent"
          }`}
        />

        {hasRibbon && (
          <div
            title="Pita Pembatas Ngaji"
            className={`absolute top-0 z-20 flex flex-col items-center ${
              side === "right" ? "right-6" : "left-6"
            }`}
          >
            <div className="h-7 w-3.5 border-x border-[var(--border-ornament)]/60 bg-[var(--accent-emerald)] shadow-sm" />
            <div className="h-0 w-0 border-x-[7px] border-t-[5px] border-x-transparent border-t-[var(--accent-emerald)]" />
          </div>
        )}

        <div className="relative z-10 flex flex-1 min-h-0 flex-col rounded-lg border-2 border-[var(--border-ornament)]/75 p-0.5">
          <div className="flex flex-1 min-h-0 flex-col justify-between rounded-md border border-[var(--border-ornament)]/40 px-4 py-1.5 sm:px-5 sm:py-2">
            {/* Page Top Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-soft)] pb-1 text-xs text-[var(--text-secondary)]">
              <span className="font-mono text-[11px] font-semibold">
                Juz {data?.juz ?? "—"}
              </span>
              <span className="font-arabic text-base font-bold text-[var(--accent-emerald)]">
                {surahHeaderLabel || "..."}
              </span>
              <button
                type="button"
                onClick={() => toggleRibbon(pageNo)}
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                  hasRibbon
                    ? "bg-[var(--accent-emerald)] text-white"
                    : "text-[var(--text-muted)] hover:bg-[var(--bg-muted)]"
                }`}
              >
                <Bookmark className="h-3 w-3" />
                <span>{hasRibbon ? "Pita" : "Tandai"}</span>
              </button>
            </div>

            {/* 15-Line Authentic Madinah Grid */}
            <div className="flex flex-1 min-h-0 flex-col justify-between overflow-hidden py-1">
              {loading && !data ? (
                <div className="flex flex-1 items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-emerald)]" />
                </div>
              ) : (
                <div
                  className={`grid flex-1 min-h-0 grid-rows-[repeat(15,minmax(0,1fr))] ${
                    isOpeningSpread
                      ? "mx-auto my-2 w-[90%] rounded-xl border border-[var(--border-ornament)]/45 bg-[var(--bg-card)]/40 px-4 py-2"
                      : ""
                  }`}
                >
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
                          className="flex items-center justify-center rounded-md border border-[var(--border-ornament)]/70 bg-[var(--bg-muted)]/80 px-3"
                        >
                          <span className="font-arabic text-lg font-bold leading-none text-[var(--accent-emerald)] sm:text-xl">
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
                          <span className="font-arabic text-[20px] leading-none text-[var(--text-primary)] sm:text-[23px]">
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
                          shouldJustify ? "text-justify [text-align-last:justify]" : "text-center justify-center"
                        }`}
                      >
                        <p className="w-full leading-none">
                          {renderLineInlineWords(
                            words,
                            data,
                            selectedVerse?.verseKey ?? null,
                            setSelectedVerse,
                            isOpeningSpread,
                          )}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Page Footer */}
            <div className="flex shrink-0 items-center justify-center border-t border-[var(--border-soft)] pt-1">
              <span className="rounded-full border border-[var(--border-ornament)]/60 bg-[var(--bg-muted)] px-3 py-0.5 font-arabic text-xs font-bold leading-none text-[var(--text-secondary)]">
                {toArabicIndic(pageNo)} · Hal {pageNo}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const syncedRightData =
    rightData && rightData.pageNumber === rightPageNo ? rightData : null;
  const syncedLeftData =
    leftData && leftData.pageNumber === leftPageNo ? leftData : null;

  // Mobile Pilihan A (Responsive Comfort): 1 Page at a time, large 22-24px readable Arabic flow
  const activeMobileData = mobilePageNo % 2 === 1 ? syncedRightData : syncedLeftData;
  const mobileSurahLabel = activeMobileData?.surahNumbers
    .map((num) => chapters[num]?.nameArabic ?? `سورة ${toArabicIndic(num)}`)
    .join(" · ");
  const mobileHasRibbon = ribbonPage === mobilePageNo;
  const mobileVerses = activeMobileData ? Object.values(activeMobileData.versesByKey) : [];

  return (
    <div className="mx-auto flex w-full max-w-[1680px] flex-1 min-h-0 flex-col gap-2 overflow-hidden px-2 py-2 sm:px-4 sm:py-2.5">
      {/* Compact Book Navigation Bar */}
      {!zenMode && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-paper)] px-3 py-1.5 shadow-[0_4px_20px_-8px_rgba(28,25,23,0.06)] transition-colors duration-500 sm:px-3.5">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <SanctuarySelect
              ariaLabel="Pilih Juz"
              dataTestId="mushaf-juz-select"
              value={String(
                JUZ_START_PAGES.slice()
                  .reverse()
                  .find((j) => mobilePageNo >= j.startPage)?.juz ?? 1,
              )}
              onChange={(nextVal) => {
                const found = JUZ_START_PAGES.find((j) => j.juz === Number(nextVal));
                if (found) goToPage(found.startPage);
              }}
              options={JUZ_START_PAGES.map((j) => ({
                value: String(j.juz),
                label: `${j.label} (Hal ${j.startPage})`,
              }))}
              searchable
              searchPlaceholder="Cari juz atau surah..."
              variant="field"
              triggerClassName="max-w-[190px] sm:max-w-[260px]"
              menuClassName="w-72"
            />

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const p = Number(pageInput);
                if (!Number.isNaN(p)) goToPage(p);
              }}
              className="flex items-center gap-1"
            >
              <span className="hidden font-mono text-[11px] text-[var(--text-muted)] sm:inline">
                Hal
              </span>
              <input
                type="number"
                min={1}
                max={604}
                value={pageInput}
                onChange={(e) => setPageInputDraft(e.target.value)}
                className="w-12 rounded-lg border border-[var(--border-soft)] bg-[var(--bg-canvas)] px-1.5 py-1 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-emerald)] focus:outline-none sm:w-14 sm:px-2"
              />
              <span className="font-mono text-[11px] text-[var(--text-muted)]">/604</span>
              <button
                type="submit"
                className="rounded-lg bg-[var(--bg-muted)] px-2 py-1 text-xs font-semibold text-[var(--text-primary)] hover:opacity-85"
              >
                Buka
              </button>
            </form>

            <button
              type="button"
              onClick={() => goToPage(ribbonPage)}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-accent-soft)] px-2 py-1 text-xs font-semibold text-[var(--accent-emerald)] hover:opacity-90 sm:px-2.5"
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Pita Ngaji (Hal {ribbonPage})</span>
              <span className="sm:hidden">{ribbonPage}</span>
            </button>
          </div>

          {/* View Mode Segmented Toggle (2D / 3D) + Spread Turn Controls */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <div
              role="group"
              aria-label="Mode Tampilan Mushaf"
              className="inline-flex items-center gap-0.5 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-muted)] p-0.5"
            >
              <button
                type="button"
                data-testid="mushaf-mode-2d"
                onClick={() => handleSwitchViewMode("2d")}
                aria-pressed={viewMode === "2d"}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all duration-200 ${
                  viewMode === "2d"
                    ? "bg-[var(--bg-paper)] text-[var(--accent-emerald)] shadow-xs ring-1 ring-[var(--border-ornament)]/50"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Mode 2D</span>
              </button>
              <button
                type="button"
                data-testid="mushaf-mode-3d"
                onClick={() => handleSwitchViewMode("3d")}
                aria-pressed={viewMode === "3d"}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all duration-200 ${
                  viewMode === "3d"
                    ? "bg-[var(--bg-paper)] text-[var(--accent-gold)] shadow-xs ring-1 ring-[var(--border-ornament)]/50"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Box className="h-3.5 w-3.5" />
                <span>Mode 3D</span>
              </button>
            </div>

            {/* 2-Page Spread Turn Controls (all breakpoints in 3D, lg+ in 2D) */}
            <div
              className={`items-center gap-1.5 ${
                viewMode === "3d" ? "flex" : "hidden lg:flex"
              }`}
            >
              <button
                type="button"
                onClick={goNextDesktop}
                disabled={rightPageNo >= 603}
                title="Halaman Berikutnya (←)"
                className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent-emerald)] px-3 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Berikutnya</span>
              </button>
              <button
                type="button"
                onClick={goPrevDesktop}
                disabled={rightPageNo <= 1}
                title="Halaman Sebelumnya (→)"
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-paper)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-muted)] disabled:opacity-35"
              >
                <span>Sebelumnya</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Mobile 1-Page Turn Controls (2D mode only on < lg) */}
            {viewMode === "2d" && (
              <div className="flex items-center gap-1.5 lg:hidden">
                <button
                  type="button"
                  onClick={goNextMobile}
                  disabled={mobilePageNo >= 604}
                  aria-label="Halaman Berikutnya"
                  className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent-emerald)] px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Lanjut</span>
                </button>
                <button
                  type="button"
                  onClick={goPrevMobile}
                  disabled={mobilePageNo <= 1}
                  aria-label="Halaman Sebelumnya"
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-paper)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-35"
                >
                  <span>Balik</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {viewMode === "3d" ? (
        <Mushaf3DStudio
          rightPageNo={rightPageNo}
          leftPageNo={leftPageNo}
          rightData={syncedRightData}
          leftData={syncedLeftData}
          chapters={chapters}
          loading={loading}
          error={error}
          ribbonPage={ribbonPage}
          atmosphere={atmosphere}
          selectedQariId={selectedQariId}
          activeAudioKey={activeAudioKey}
          zenMode={zenMode}
          onGoToPage={goToPage}
          onNextSpread={goNextDesktop}
          onPrevSpread={goPrevDesktop}
          onToggleRibbon={toggleRibbon}
          onSwitchTo2D={() => handleSwitchViewMode("2d")}
          onToggleAudio={onToggleAudio}
          onSendToWriting={onSendToWriting}
          flipDirection={flipDirection}
          flipVersion={flipVersion}
          onFlipComplete={handleFlipComplete}
        />
      ) : (
        <>
          {error && (
            <div className="shrink-0 rounded-xl border border-red-200 bg-red-50 p-2 text-center text-xs text-red-700">
              {error}
            </div>
          )}

      {/* DESKTOP (lg+): Full-Screen 2-Page 15-Line Madinah Mushaf Spread */}
      <div
        className={`hidden flex-1 min-h-0 flex-col rounded-[22px] border border-[var(--book-cover-border)] bg-[var(--book-cover)] p-1.5 shadow-[0_14px_40px_-14px_rgba(28,25,23,0.18)] transition-all duration-300 sm:p-2 lg:flex ${
          flipDirection === "next"
            ? "-translate-x-1 opacity-90"
            : flipDirection === "prev"
              ? "translate-x-1 opacity-90"
              : "translate-x-0 opacity-100"
        }`}
      >
        <div className="flex flex-1 min-h-0 flex-col rounded-2xl border border-[var(--border-ornament)]/35 p-0.5">
          <div className="grid flex-1 min-h-0 grid-cols-2 overflow-hidden rounded-xl">
            {renderDesktop15LinePage(syncedLeftData, "left")}
            {renderDesktop15LinePage(syncedRightData, "right")}
          </div>
        </div>
      </div>

      {/* MOBILE / TABLET (< lg): Pilihan A Responsive Comfort (1 Page, Big Clear 23px Flow + Swipe) */}
      <div
        onTouchStart={(e) => {
          touchStartXRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartXRef.current === null) return;
          const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartXRef.current;
          touchStartXRef.current = null;
          if (dx > 55) goNextMobile(); // RTL swipe right->left or drag right to turn forward
          if (dx < -55) goPrevMobile();
        }}
        className="flex flex-1 min-h-0 flex-col rounded-2xl border border-[var(--book-cover-border)] bg-[var(--book-cover)] p-1.5 shadow-lg lg:hidden"
      >
        <div className="relative flex flex-1 min-h-0 flex-col overflow-hidden rounded-xl bg-[var(--bg-paper)] p-2">
          {mobileHasRibbon && (
            <div className="absolute top-0 right-5 z-20 flex flex-col items-center">
              <div className="h-6 w-3 bg-[var(--accent-emerald)]" />
              <div className="h-0 w-0 border-x-[6px] border-t-[5px] border-x-transparent border-t-[var(--accent-emerald)]" />
            </div>
          )}

          <div className="flex flex-1 min-h-0 flex-col rounded-lg border-2 border-[var(--border-ornament)]/75 p-0.5">
            <div className="flex flex-1 min-h-0 flex-col rounded-md border border-[var(--border-ornament)]/40 px-3 py-2">
              <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-soft)] pb-1.5 text-xs text-[var(--text-secondary)]">
                <span className="font-mono text-[11px] font-semibold">
                  Juz {activeMobileData?.juz ?? "—"}
                </span>
                <span className="font-arabic text-base font-bold text-[var(--accent-emerald)]">
                  {mobileSurahLabel || "..."}
                </span>
                <button
                  type="button"
                  onClick={() => toggleRibbon(mobilePageNo)}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10px] ${
                    mobileHasRibbon
                      ? "bg-[var(--accent-emerald)] text-white"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  <Bookmark className="h-3 w-3" />
                  <span>{mobileHasRibbon ? "Pita" : "Tandai"}</span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto py-3">
                {loading && !activeMobileData ? (
                  <div className="flex h-48 items-center justify-center">
                    <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-emerald)]" />
                  </div>
                ) : (
                  <div dir="rtl" className="text-justify text-[23px] leading-[2.25] sm:text-[26px]">
                    {mobileVerses.map((v) => {
                      const isStart = v.verseNumber === 1;
                      const showBasmalah = isStart && v.surahNumber !== 1 && v.surahNumber !== 9;
                      const isSelected = selectedVerse?.verseKey === v.verseKey;
                      const chName =
                        chapters[v.surahNumber]?.nameArabic ?? `سورة ${toArabicIndic(v.surahNumber)}`;
                      return (
                        <React.Fragment key={v.verseKey}>
                          {isStart && (
                            <div className="my-2 rounded-lg border border-[var(--border-ornament)]/70 bg-[var(--bg-muted)] px-3 py-1.5 text-center">
                              <p className="font-arabic text-xl font-bold text-[var(--accent-emerald)]">
                                سُورَةُ {chName}
                              </p>
                            </div>
                          )}
                          {showBasmalah && (
                            <p className="font-arabic mb-2 text-center text-[22px] text-[var(--text-primary)]">
                              بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                            </p>
                          )}
                          <span
                            onClick={() => setSelectedVerse(v)}
                            className={`font-arabic cursor-pointer rounded px-0.5 transition-colors ${
                              isSelected
                                ? "bg-[var(--bg-accent-soft)] text-[var(--accent-emerald)]"
                                : "text-[var(--text-primary)]"
                            }`}
                          >
                            {v.fullArabic}
                            <span className="whitespace-nowrap text-[0.8em] text-[var(--accent-gold)]">
                              {"\u00A0"}﴿{toArabicIndic(v.verseNumber)}﴾
                            </span>{" "}
                          </span>
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex shrink-0 items-center justify-between border-t border-[var(--border-soft)] pt-1.5">
                <button
                  type="button"
                  onClick={goNextMobile}
                  disabled={mobilePageNo >= 604}
                  className="rounded-lg px-2 py-1 text-[11px] font-semibold text-[var(--accent-emerald)] disabled:opacity-30"
                >
                  ‹ Berikutnya
                </button>
                <span className="rounded-full border border-[var(--border-ornament)]/60 bg-[var(--bg-muted)] px-3 py-0.5 font-arabic text-xs font-bold text-[var(--text-secondary)]">
                  {toArabicIndic(mobilePageNo)} · Hal {mobilePageNo}
                </span>
                <button
                  type="button"
                  onClick={goPrevMobile}
                  disabled={mobilePageNo <= 1}
                  className="rounded-lg px-2 py-1 text-[11px] font-semibold text-[var(--text-secondary)] disabled:opacity-30"
                >
                  Sebelumnya ›
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Ayat Inspector (Floating Bottom Sheet on Mobile, Inline Bar on Desktop) */}
      {selectedVerse ? (
        <div className="fixed inset-x-3 bottom-3 z-40 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[var(--border-ornament)] bg-[var(--bg-paper)]/95 px-4 py-2.5 shadow-xl backdrop-blur-md transition-colors duration-300 lg:static lg:inset-auto lg:shrink-0 lg:shadow-sm">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-[var(--accent-emerald)] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                QS {selectedVerse.verseKey}
              </span>
              <span className="text-xs font-bold text-[var(--text-primary)]">
                {activeChapter?.nameSimple ?? `Surah ${selectedVerse.surahNumber}`} · Hal{" "}
                {selectedVerse.pageNumber} · Juz {selectedVerse.juzNumber}
              </span>
            </div>
            <p className="mt-0.5 line-clamp-2 text-xs text-[var(--text-secondary)] lg:line-clamp-1">
              {selectedVerse.translation || "Terjemahan tidak tersedia."}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onToggleAudio({
                  key: `mushaf-ayah-${selectedVerse.id}-${selectedQariId}`,
                  title: `QS ${activeChapter?.nameSimple ?? selectedVerse.surahNumber} : ${selectedVerse.verseNumber}`,
                  subtitle: `Hal ${selectedVerse.pageNumber} · ${activeQari.name}`,
                  url: buildAyatAudioUrl(
                    selectedVerse.surahNumber,
                    selectedVerse.verseNumber,
                    selectedQariId,
                  ),
                })
              }
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                isSelectedPlaying
                  ? "bg-[var(--accent-emerald)] text-white"
                  : "border border-[var(--border-soft)] bg-[var(--bg-muted)] text-[var(--text-primary)] hover:opacity-85"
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-gold)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
            >
              <PenTool className="h-3.5 w-3.5" />
              <span>Latih Tulis</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedVerse(null)}
              aria-label="Tutup detail ayat"
              className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        <p className="hidden shrink-0 text-center font-mono text-[11px] text-[var(--text-muted)] lg:block">
          Mushaf 15 Baris Standar Madinah · Klik kata/ayat untuk terjemahan, audio, atau latihan tulis
        </p>
      )}
        </>
      )}
    </div>
  );
}
