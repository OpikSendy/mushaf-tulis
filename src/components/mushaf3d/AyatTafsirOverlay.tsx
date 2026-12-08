"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Loader2,
  Pause,
  PenTool,
  Play,
  RefreshCw,
  Volume2,
  X,
} from "lucide-react";
import { getQariById } from "@/data/qaris";
import {
  buildAyatAudioUrl,
  toArabicIndicDigits,
} from "@/lib/mushaf3dTextures";
import {
  fetchSurahTafsir,
  getAyatTafsir,
  isAbortError,
} from "@/lib/tafsirApi";
import type {
  AyatTafsirOverlayProps,
  TafsirSurahData,
} from "@/types/mushaf3d";

interface TafsirFetchState {
  surahNumber: number;
  retryNonce: number;
  data: TafsirSurahData | null;
  error: string | null;
}

export function AyatTafsirOverlay({
  selectedAyat,
  selectedQariId,
  activeAudioKey,
  onToggleAudio,
  onSendToWriting,
  onClose,
}: AyatTafsirOverlayProps) {
  const surahNumber = selectedAyat?.verse.surahNumber ?? 0;
  const [retryNonce, setRetryNonce] = useState<number>(0);
  const [tafsirState, setTafsirState] = useState<TafsirFetchState>({
    surahNumber: 0,
    retryNonce: -1,
    data: null,
    error: null,
  });

  useEffect(() => {
    if (!surahNumber) return;

    const controller = new AbortController();

    fetchSurahTafsir(surahNumber, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setTafsirState({
          surahNumber,
          retryNonce,
          data,
          error: null,
        });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setTafsirState({
          surahNumber,
          retryNonce,
          data: null,
          error:
            err instanceof Error && err.message
              ? err.message
              : `Gagal memuat tafsir surah ${surahNumber}.`,
        });
      });

    return () => {
      controller.abort();
    };
  }, [surahNumber, retryNonce]);

  if (!selectedAyat) {
    return null;
  }

  const { verse, surahNameSimple, surahNameArabic } = selectedAyat;
  const isSettled =
    tafsirState.surahNumber === surahNumber &&
    tafsirState.retryNonce === retryNonce;
  const isLoadingTafsir = !isSettled;
  const tafsirError = isSettled ? tafsirState.error : null;
  const tafsirData = isSettled ? tafsirState.data : null;
  const tafsirItem = tafsirData
    ? getAyatTafsir(tafsirData, verse.verseNumber)
    : null;

  const tafsirParagraphs = tafsirItem?.teks
    ? tafsirItem.teks
        .split(/\n+/)
        .map((paragraph) => paragraph.trim())
        .filter(Boolean)
    : [];

  const audioKey = `mushaf-ayah-${verse.id}-${selectedQariId}`;
  const isAudioPlaying = activeAudioKey === audioKey;
  const qariProfile = getQariById(selectedQariId);
  const audioUrl = buildAyatAudioUrl(
    verse.surahNumber,
    verse.verseNumber,
    selectedQariId,
  );

  const surahDisplayName =
    surahNameSimple ||
    tafsirData?.namaLatin ||
    `Surah ${verse.surahNumber}`;

  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-14 bottom-4 z-30 flex items-start justify-center px-3 sm:top-16 sm:px-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Detail dan Tafsir QS ${verse.verseKey}`}
    >
      <style>{`
        @keyframes ayatLiftReveal {
          from {
            opacity: 0;
            transform: translateY(18px) scale(0.985);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
      `}</style>

      <article
        key={verse.verseKey}
        style={{
          animation:
            "ayatLiftReveal 260ms cubic-bezier(0.22, 1, 0.36, 1) forwards",
        }}
        className="pointer-events-auto relative flex max-h-full w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-ornament)] bg-[var(--bg-paper)]/96 shadow-[0_24px_60px_-15px_rgba(20,18,14,0.42)] backdrop-blur-md transition-colors duration-300"
      >
        {/* Editorial Sanctuary Header */}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border-soft)] bg-[var(--bg-card)]/90 px-4 py-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-[var(--accent-emerald)] px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                QS {verse.verseKey}
              </span>
              <span className="rounded-md border border-[var(--border-soft)] bg-[var(--bg-paper)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--text-secondary)]">
                Hal {verse.pageNumber} · Juz {verse.juzNumber}
              </span>
            </div>
            <div className="mt-1.5 flex items-baseline gap-2.5">
              <h2 className="truncate text-sm font-bold text-[var(--text-primary)] sm:text-base">
                {surahDisplayName}
              </h2>
              {surahNameArabic && (
                <span
                  dir="rtl"
                  className="font-arabic text-lg font-bold leading-none text-[var(--accent-emerald)] sm:text-xl"
                >
                  {surahNameArabic}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            data-testid="ayat-overlay-close"
            onClick={onClose}
            aria-label="Tutup detail tafsir ayat"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border-soft)] bg-[var(--bg-paper)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {/* Arabic Ayat Frame */}
          <section
            aria-label="Teks Arab Ayat"
            className="rounded-xl border border-[var(--border-ornament)]/65 bg-[var(--bg-card)]/80 px-4 py-4 shadow-xs sm:px-5"
          >
            <p
              dir="rtl"
              className="font-arabic text-right text-2xl leading-[2.3] text-[var(--text-primary)] sm:text-3xl"
            >
              {verse.fullArabic}
              {"\u00A0"}
              <span className="whitespace-nowrap text-[0.78em] text-[var(--accent-gold)]">
                ﴿{toArabicIndicDigits(verse.verseNumber)}﴾
              </span>
            </p>
          </section>

          {/* Indonesian Translation */}
          <section
            aria-label="Terjemahan Ayat"
            className="border-l-2 border-[var(--accent-emerald)]/55 pl-3.5"
          >
            <p className="font-mono text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Terjemahan
            </p>
            <p className="mt-1 text-sm leading-relaxed text-[var(--text-primary)] sm:text-[15px]">
              {verse.translation || "Terjemahan ayat tidak tersedia."}
            </p>
          </section>

          {/* Action Bar: Audio Murottal & Latih Tulis */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              data-testid="ayat-overlay-audio"
              onClick={() =>
                onToggleAudio({
                  key: audioKey,
                  title: `QS ${surahDisplayName} : ${verse.verseNumber}`,
                  subtitle: `Hal ${verse.pageNumber} · ${qariProfile.name}`,
                  url: audioUrl,
                })
              }
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
                isAudioPlaying
                  ? "bg-[var(--accent-emerald)] text-white shadow-sm"
                  : "border border-[var(--border-ornament)] bg-[var(--bg-accent-soft)] text-[var(--accent-emerald)] hover:opacity-90"
              }`}
            >
              {isAudioPlaying ? (
                <Pause className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Play className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{isAudioPlaying ? "Jeda Audio" : "Putar Audio"}</span>
              <span className="hidden items-center gap-1 border-l border-current/25 pl-2 text-[11px] font-medium opacity-85 sm:inline-flex">
                <Volume2 className="h-3 w-3" />
                {qariProfile.name}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onSendToWriting({
                  label: `${surahDisplayName} : ${verse.verseNumber}`,
                  arabicText: verse.fullArabic,
                  translation: verse.translation,
                  sourceRef: `QS. ${surahDisplayName} : ${verse.verseNumber}`,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-gold)] px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
            >
              <PenTool className="h-3.5 w-3.5 shrink-0" />
              <span>Latih Tulis</span>
            </button>
          </div>

          {/* Complete Tafsir Section (equran.id) */}
          <section
            data-testid="ayat-overlay-tafsir"
            aria-label="Tafsir Lengkap"
            className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-muted)]/60 p-4"
          >
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-soft)] pb-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--accent-emerald)]">
                <BookOpen className="h-3.5 w-3.5" />
                <span>Tafsir Lengkap</span>
              </div>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                equran.id · Kemenag RI
                {tafsirData?.arti ? ` · ${tafsirData.arti}` : ""}
              </span>
            </div>

            {isLoadingTafsir ? (
              <div className="flex items-center gap-2.5 py-4 text-xs text-[var(--text-secondary)]">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-emerald)]" />
                <span>Memuat tafsir lengkap surah {surahDisplayName}...</span>
              </div>
            ) : tafsirError ? (
              <div className="flex flex-col items-start gap-2.5 rounded-lg border border-red-400/30 bg-red-500/10 p-3 text-xs text-[var(--text-primary)]">
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                  <span>{tafsirError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setRetryNonce((prev) => prev + 1)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-ornament)] bg-[var(--bg-paper)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-muted)]"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Coba Lagi</span>
                </button>
              </div>
            ) : tafsirParagraphs.length > 0 ? (
              <div className="space-y-3 text-sm leading-[1.75] text-[var(--text-secondary)]">
                {tafsirParagraphs.map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">
                Tafsir untuk ayat {verse.verseNumber} belum tersedia pada data surah ini.
              </p>
            )}
          </section>
        </div>
      </article>
    </div>
  );
}

export default AyatTafsirOverlay;
