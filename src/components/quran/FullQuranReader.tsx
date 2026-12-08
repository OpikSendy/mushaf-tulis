"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  BookOpen,
  Eye,
  EyeOff,
  Loader2,
  Pause,
  PenTool,
  Play,
  Repeat,
  Search,
  Volume2,
} from "lucide-react";
import type { RepeatMode } from "@/app/page";
import { getQariById, type QariId } from "@/data/qaris";
import { AudioTrack, AyatItem, SurahDetail, SurahSummary, WritingTarget } from "@/types/quran";

export interface FullQuranReaderProps {
  onSendToWriting: (target: WritingTarget) => void;
  activeAudioKey: string | null;
  activeQueueSurahNo: number | null;
  isAudioPlaying: boolean;
  repeatMode: RepeatMode;
  onCycleRepeatMode: () => void;
  onStartSurahQueue: (
    surahNo: number,
    surahName: string,
    ayahs: AyatItem[],
    startIndex?: number,
  ) => void;
  onToggleAudio: (track: AudioTrack) => void;
  selectedQariId?: QariId;
  initialSurahNo?: number;
  zenMode?: boolean;
}

const BOOKMARK_STORAGE_KEY = "mushaf-tulis-bookmarks-v1";

function toArabicIndic(num: number): string {
  const digits = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
  return String(num)
    .split("")
    .map((d) => digits[Number(d)] ?? d)
    .join("");
}

export function FullQuranReader({
  onSendToWriting,
  activeAudioKey,
  activeQueueSurahNo,
  isAudioPlaying,
  repeatMode,
  onCycleRepeatMode,
  onStartSurahQueue,
  onToggleAudio,
  selectedQariId = "05",
  initialSurahNo = 1,
  zenMode = false,
}: FullQuranReaderProps) {
  const [surahList, setSurahList] = useState<SurahSummary[]>([]);
  const [listLoading, setListLoading] = useState<boolean>(true);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedSurahNo, setSelectedSurahNo] = useState<number>(initialSurahNo);
  const [activeSurah, setActiveSurah] = useState<SurahDetail | null>(null);
  const [surahLoading, setSurahLoading] = useState<boolean>(true);
  const [surahError, setSurahError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>("");
  const [revelationFilter, setRevelationFilter] = useState<"ALL" | "Mekah" | "Madinah">("ALL");

  const [showTranslit, setShowTranslit] = useState<boolean>(true);
  const [showTranslation, setShowTranslation] = useState<boolean>(true);
  const [hafalanMode, setHafalanMode] = useState<boolean>(false);
  const [revealedAyat, setRevealedAyat] = useState<Record<number, boolean>>({});
  const [arabicSize, setArabicSize] = useState<"md" | "lg" | "xl">("lg");

  const [bookmarks, setBookmarks] = useState<string[]>([]);

  const surahCacheRef = useRef<Map<number, SurahDetail>>(new Map());
  const ayatRefs = useRef<Record<string, HTMLElement | null>>({});

  // Smooth auto-scroll to active recited ayah
  useEffect(() => {
    if (!activeAudioKey || !activeSurah) return;
    if (!activeAudioKey.startsWith(`${activeSurah.nomor}:`)) return;
    const el = ayatRefs.current[activeAudioKey];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeAudioKey, activeSurah]);

  // Load saved bookmarks
  useEffect(() => {
    try {
      const raw = localStorage.getItem(BOOKMARK_STORAGE_KEY);
      if (raw) {
        setBookmarks(JSON.parse(raw));
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Fetch 114 Surah index
  useEffect(() => {
    let cancelled = false;
    async function loadList() {
      setListLoading(true);
      setListError(null);
      try {
        const res = await fetch("https://equran.id/api/v2/surat");
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!cancelled && Array.isArray(json?.data)) {
          setSurahList(json.data);
        }
      } catch (err) {
        if (!cancelled) {
          setListError(err instanceof Error ? err.message : "Gagal memuat daftar surah");
        }
      } finally {
        if (!cancelled) setListLoading(false);
      }
    }
    loadList();
    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch selected Surah detail
  useEffect(() => {
    let cancelled = false;
    async function loadSurah() {
      const cached = surahCacheRef.current.get(selectedSurahNo);
      if (cached) {
        setActiveSurah(cached);
        setSurahLoading(false);
        setSurahError(null);
        setRevealedAyat({});
        return;
      }

      setSurahLoading(true);
      setSurahError(null);
      try {
        const res = await fetch(`https://equran.id/api/v2/surat/${selectedSurahNo}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!cancelled && json?.data) {
          surahCacheRef.current.set(selectedSurahNo, json.data);
          setActiveSurah(json.data);
          setRevealedAyat({});
        }
      } catch (err) {
        if (!cancelled) {
          setSurahError(err instanceof Error ? err.message : "Gagal memuat isi surah");
        }
      } finally {
        if (!cancelled) setSurahLoading(false);
      }
    }
    loadSurah();
    return () => {
      cancelled = true;
    };
  }, [selectedSurahNo]);

  const filteredSurahs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return surahList.filter((s) => {
      if (revelationFilter !== "ALL" && s.tempatTurun !== revelationFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.namaLatin.toLowerCase().includes(q) ||
        s.arti.toLowerCase().includes(q) ||
        String(s.nomor) === q ||
        s.nama.includes(q)
      );
    });
  }, [surahList, searchQuery, revelationFilter]);

  const toggleBookmark = (surahNo: number, ayatNo: number) => {
    const key = `${surahNo}:${ayatNo}`;
    setBookmarks((prev) => {
      const next = prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key];
      try {
        localStorage.setItem(BOOKMARK_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const arabicTextSizeClass =
    arabicSize === "xl"
      ? "text-3xl sm:text-4xl leading-[2.5]"
      : arabicSize === "lg"
        ? "text-2xl sm:text-3xl leading-[2.4]"
        : "text-xl sm:text-2xl leading-[2.25]";

  return (
    <div className="mx-auto flex w-full max-w-[1520px] flex-1 min-h-0 flex-col gap-4 p-3 sm:p-5 lg:flex-row">
      {/* Left Sidebar: 114 Surah Navigator (Hidden in Mode Tenang) */}
      {!zenMode && (
        <aside className="flex w-full shrink-0 flex-col overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-paper)] shadow-[0_6px_24px_-10px_rgba(28,25,23,0.06)] transition-colors duration-500 lg:w-[320px] xl:w-[340px]">
        <div className="border-b border-[var(--border-soft)] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[var(--accent-emerald)]" />
              <h2 className="text-xs font-bold tracking-wider text-[var(--text-primary)] uppercase">
                Daftar 114 Surah
              </h2>
            </div>
            <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
              {bookmarks.length} Ditandai
            </span>
          </div>

          <div className="relative mt-2.5">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari surah (mis. Al-Kahfi, 36)..."
              className="w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-canvas)] py-1.5 pr-3 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-emerald)] focus:outline-none"
            />
          </div>

          <div className="mt-2 flex items-center gap-1">
            {(["ALL", "Mekah", "Madinah"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setRevelationFilter(tab)}
                className={`flex-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                  revelationFilter === tab
                    ? "bg-[var(--accent-emerald)] text-white"
                    : "bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:opacity-85"
                }`}
              >
                {tab === "ALL" ? "Semua" : tab}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-[260px] flex-1 divide-y divide-[var(--border-soft)]/60 overflow-y-auto lg:max-h-none">
          {listLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--text-muted)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-emerald)]" />
              <span>Memuat 114 surah...</span>
            </div>
          ) : listError ? (
            <div className="p-4 text-center text-xs text-red-500">{listError}</div>
          ) : (
            filteredSurahs.map((surah) => {
              const active = surah.nomor === selectedSurahNo;
              return (
                <button
                  key={surah.nomor}
                  type="button"
                  onClick={() => setSelectedSurahNo(surah.nomor)}
                  className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors ${
                    active ? "bg-[var(--bg-accent-soft)]" : "hover:bg-[var(--bg-muted)]/60"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-[11px] font-bold ${
                        active
                          ? "bg-[var(--accent-emerald)] text-white"
                          : "border border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {surah.nomor}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                        {surah.namaLatin}
                      </p>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">
                        {surah.arti} · {surah.jumlahAyat} ayat
                      </p>
                    </div>
                  </div>
                  <span className="font-arabic shrink-0 text-lg text-[var(--accent-emerald)]">
                    {surah.nama}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </aside>
      )}

      {/* Main Mushaf Reading Area */}
      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-paper)] shadow-[0_6px_24px_-10px_rgba(28,25,23,0.06)] transition-colors duration-500">
        {/* Learning Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-soft)] bg-[var(--bg-card)]/70 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowTranslit((v) => !v)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                showTranslit
                  ? "bg-[var(--accent-emerald)] text-white"
                  : "border border-[var(--border-soft)] bg-[var(--bg-paper)] text-[var(--text-secondary)]"
              }`}
            >
              Latin
            </button>
            <button
              type="button"
              onClick={() => setShowTranslation((v) => !v)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                showTranslation
                  ? "bg-[var(--accent-emerald)] text-white"
                  : "border border-[var(--border-soft)] bg-[var(--bg-paper)] text-[var(--text-secondary)]"
              }`}
            >
              Terjemah ID
            </button>
            <button
              type="button"
              onClick={() => {
                setHafalanMode((v) => !v);
                setRevealedAyat({});
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                hafalanMode
                  ? "bg-[var(--accent-gold)] text-white"
                  : "border border-[var(--border-soft)] bg-[var(--bg-paper)] text-[var(--text-secondary)]"
              }`}
            >
              {hafalanMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>Mode Hafalan</span>
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-[var(--border-soft)] bg-[var(--bg-paper)] p-0.5">
            {(["md", "lg", "xl"] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setArabicSize(sz)}
                className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold uppercase ${
                  arabicSize === sz
                    ? "bg-[var(--accent-emerald)] text-white"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>

        {/* Surah Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {surahLoading ? (
            <div className="flex h-64 flex-col items-center justify-center gap-2 text-sm text-[var(--text-muted)]">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-emerald)]" />
              <span>Memuat mushaf & audio...</span>
            </div>
          ) : surahError || !activeSurah ? (
            <div className="rounded-xl border border-red-300/40 bg-red-950/10 p-6 text-center text-sm text-red-500">
              {surahError ?? "Surah tidak ditemukan"}
            </div>
          ) : (
            <div className="mx-auto max-w-4xl space-y-5">
              {/* Surah Banner */}
              <header className="rounded-2xl border border-[var(--border-ornament)]/60 bg-[var(--bg-card)] p-5 text-center transition-colors duration-500">
                <span className="font-mono text-[11px] font-semibold tracking-wider text-[var(--accent-gold)] uppercase">
                  Surah Ke-{activeSurah.nomor} · {activeSurah.tempatTurun} · {activeSurah.jumlahAyat} Ayat
                </span>
                <div className="mt-2 flex flex-col items-center justify-center gap-1">
                  <h2 className="font-arabic text-4xl font-bold text-[var(--accent-emerald)]">
                    {activeSurah.nama}
                  </h2>
                  <p className="text-lg font-bold text-[var(--text-primary)]">
                    {activeSurah.namaLatin} —{" "}
                    <span className="font-normal text-[var(--text-secondary)]">{activeSurah.arti}</span>
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        activeQueueSurahNo === activeSurah.nomor &&
                        activeAudioKey &&
                        isAudioPlaying
                      ) {
                        const activeNo = Number(activeAudioKey.split(":")[1] || 1);
                        const activeAyat =
                          activeSurah.ayat.find((a) => a.nomorAyat === activeNo) ??
                          activeSurah.ayat[0];
                        const qariUrl = activeAyat?.audio?.[selectedQariId] ?? activeAyat?.audio?.["05"];
                        if (qariUrl) {
                          const qariProfile = getQariById(selectedQariId);
                          onToggleAudio({
                            key: `${activeSurah.nomor}:${activeAyat.nomorAyat}`,
                            title: `QS ${activeSurah.namaLatin} : ${activeAyat.nomorAyat}`,
                            subtitle: qariProfile.name,
                            url: qariUrl,
                          });
                        }
                      } else {
                        onStartSurahQueue(
                          activeSurah.nomor,
                          activeSurah.namaLatin,
                          activeSurah.ayat,
                          0,
                        );
                      }
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-emerald)] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                  >
                    {activeQueueSurahNo === activeSurah.nomor && isAudioPlaying ? (
                      <Pause className="h-3.5 w-3.5" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {activeQueueSurahNo === activeSurah.nomor && isAudioPlaying
                        ? "Jeda Murottal Surah"
                        : "Putar Murottal Surah (Sync per Ayat)"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onCycleRepeatMode}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-paper)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-muted)]"
                  >
                    <Repeat className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                    <span>
                      Ulangi Ayat: {repeatMode === "loop" ? "Loop ∞" : `${repeatMode}×`}
                    </span>
                  </button>
                </div>
              </header>

              {/* Ayat List */}
              <div className="space-y-3.5">
                {activeSurah.ayat.map((ayat: AyatItem, idx: number) => {
                  const audioKey = `${activeSurah.nomor}:${ayat.nomorAyat}`;
                  const isPlaying = activeAudioKey === audioKey;
                  const isBookmarked = bookmarks.includes(audioKey);
                  const isRevealed = !hafalanMode || Boolean(revealedAyat[ayat.nomorAyat]);

                  return (
                    <article
                      key={ayat.nomorAyat}
                      ref={(el) => {
                        ayatRefs.current[audioKey] = el;
                      }}
                      className={`rounded-2xl border p-4 sm:p-5 transition-all duration-500 ease-out ${
                        isPlaying
                          ? "border-[var(--accent-emerald)] bg-[var(--bg-accent-soft)] shadow-md ring-2 ring-[var(--accent-emerald)]/15"
                          : "border-[var(--border-soft)] bg-[var(--bg-card)] hover:border-[var(--border-ornament)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-soft)] pb-2.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-lg px-2.5 py-0.5 font-mono text-xs font-bold transition-colors ${
                              isPlaying
                                ? "bg-[var(--accent-emerald)] text-white"
                                : "border border-[var(--border-soft)] bg-[var(--bg-muted)] text-[var(--accent-emerald)]"
                            }`}
                          >
                            QS {activeSurah.nomor}:{ayat.nomorAyat}
                          </span>

                          {isPlaying && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-emerald)]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-emerald)]">
                              <span className="flex items-end gap-0.5 h-3" aria-hidden="true">
                                <span className="w-0.5 h-2 bg-[var(--accent-emerald)] rounded-full animate-bounce" />
                                <span className="w-0.5 h-3 bg-[var(--accent-gold)] rounded-full animate-pulse" />
                                <span className="w-0.5 h-1.5 bg-[var(--accent-emerald)] rounded-full animate-bounce" />
                              </span>
                              <span>Sedang Dibaca</span>
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onStartSurahQueue(
                                activeSurah.nomor,
                                activeSurah.namaLatin,
                                activeSurah.ayat,
                                idx,
                              )
                            }
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                              isPlaying
                                ? "bg-[var(--accent-emerald)] text-white"
                                : "border border-[var(--border-soft)] bg-[var(--bg-paper)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                            }`}
                          >
                            {isPlaying ? (
                              <Pause className="h-3 w-3" />
                            ) : (
                              <Play className="h-3 w-3" />
                            )}
                            <span>Audio</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleBookmark(activeSurah.nomor, ayat.nomorAyat)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                              isBookmarked
                                ? "bg-[var(--accent-gold)] text-white"
                                : "border border-[var(--border-soft)] bg-[var(--bg-paper)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                            }`}
                          >
                            <Bookmark className="h-3 w-3" />
                            <span>{isBookmarked ? "Tersimpan" : "Tandai"}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onSendToWriting({
                                label: `${activeSurah.namaLatin} : ${ayat.nomorAyat}`,
                                arabicText: ayat.teksArab,
                                translation: ayat.teksIndonesia,
                                sourceRef: `QS. ${activeSurah.namaLatin} : ${ayat.nomorAyat}`,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-gold)] px-2.5 py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-90"
                          >
                            <PenTool className="h-3 w-3" />
                            <span>Latih Tulis</span>
                          </button>
                        </div>
                      </div>

                      {/* Arabic Text */}
                      <div
                        onClick={() => {
                          if (hafalanMode) {
                            setRevealedAyat((prev) => ({
                              ...prev,
                              [ayat.nomorAyat]: !prev[ayat.nomorAyat],
                            }));
                          }
                        }}
                        className={`mt-4 text-right ${hafalanMode ? "cursor-pointer" : ""}`}
                        title={hafalanMode ? "Klik untuk buka/tutup hafalan" : undefined}
                      >
                        <p
                          dir="rtl"
                          className={`font-arabic text-[var(--text-primary)] transition-all duration-300 ${arabicTextSizeClass} ${
                            isRevealed ? "blur-none select-text" : "blur-md select-none opacity-45"
                          }`}
                        >
                          {ayat.teksArab}{" "}
                          <span className="mx-1 inline-block text-xl text-[var(--accent-gold)]">
                            ﴿{toArabicIndic(ayat.nomorAyat)}﴾
                          </span>
                        </p>
                        {hafalanMode && !isRevealed && (
                          <p className="mt-1 text-right font-mono text-[10px] text-[var(--accent-gold)]">
                            Mode Hafalan aktif — klik ayat untuk mengintip teks Arab
                          </p>
                        )}
                      </div>

                      {/* Transliteration & Indonesian Translation */}
                      {(showTranslit || showTranslation) && (
                        <div className="mt-3 space-y-1.5 border-t border-[var(--border-soft)] pt-3">
                          {showTranslit && (
                            <p className="text-xs italic leading-relaxed text-[var(--accent-gold)]">
                              {ayat.teksLatin}
                            </p>
                          )}
                          {showTranslation && (
                            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                              {ayat.teksIndonesia}
                            </p>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
