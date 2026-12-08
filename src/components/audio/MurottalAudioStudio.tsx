"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  Loader2,
  Pause,
  Play,
  Repeat,
  Search,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { QARI_LIST, getQariById, type QariId } from "@/data/qaris";
import { SanctuarySelect } from "@/components/ui/SanctuarySelect";
import type { SurahSummary } from "@/types/quran";

export interface MurottalAudioStudioProps {
  surahList: SurahSummary[];
  listLoading: boolean;
  listError: string | null;
  activeSurahNo: number | null;
  isAudioPlaying: boolean;
  currentTimeSec: number;
  durationSec: number;
  playbackRate: number;
  isMuted: boolean;
  repeatSurah: boolean;
  selectedQariId: QariId;
  onSelectQari: (qariId: QariId) => void;
  onPlaySurah: (surah: SurahSummary) => void;
  onTogglePlayPause: () => void;
  onNextSurah: () => void;
  onPrevSurah: () => void;
  onSeekTo: (seconds: number) => void;
  onChangePlaybackRate: (rate: number) => void;
  onToggleMute: () => void;
  onToggleRepeatSurah: () => void;
  onReadSurah: (surahNo: number) => void;
  zenMode?: boolean;
}

const SPEED_OPTIONS = [
  { value: "0.75", label: "0.75×" },
  { value: "1", label: "1×" },
  { value: "1.25", label: "1.25×" },
  { value: "1.5", label: "1.5×" },
];

const WAVEFORM_BAR_COUNT = 52;

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const total = Math.floor(sec);
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function buildWaveformHeights(surahNo: number): number[] {
  return Array.from({ length: WAVEFORM_BAR_COUNT }, (_, idx) => {
    const seed = Math.sin((idx + 1) * 0.72 + surahNo * 1.37) * 0.5 + 0.5;
    const harmonic = Math.cos((idx + 3) * 1.15 - surahNo * 0.43) * 0.5 + 0.5;
    const norm = 0.22 + 0.78 * (seed * 0.6 + harmonic * 0.4);
    return Math.round(norm * 100);
  });
}

interface FlowingWaveformProps {
  baseHeights: number[];
  progressRatio: number;
  isPlaying: boolean;
  currentTimeSec: number;
  durationSec: number;
  onSeekRatio: (ratio: number) => void;
}

function FlowingWaveform({
  baseHeights,
  progressRatio,
  isPlaying,
  currentTimeSec,
  durationSec,
  onSeekRatio,
}: FlowingWaveformProps) {
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);

  useEffect(() => {
    if (!isPlaying) {
      baseHeights.forEach((h, idx) => {
        const el = barRefs.current[idx];
        if (el) el.style.height = `${h}%`;
      });
      return;
    }

    let rafId = 0;
    const startMs = performance.now();

    const animate = (nowMs: number) => {
      const elapsed = (nowMs - startMs) / 1000;
      const phase = elapsed * 3.4;

      for (let i = 0; i < baseHeights.length; i++) {
        const el = barRefs.current[i];
        if (!el) continue;

        const base = baseHeights[i];
        // Traveling wave flowing from left to right + gentle secondary harmonic
        const primaryWave = Math.sin(i * 0.36 - phase) * 24;
        const secondaryWave = Math.cos(i * 0.21 - phase * 0.65) * 14;
        const breathing = Math.sin(elapsed * 2.1 + i * 0.12) * 8;
        const dynamicHeight = Math.max(
          16,
          Math.min(100, base * 0.68 + 20 + primaryWave + secondaryWave + breathing),
        );
        el.style.height = `${dynamicHeight.toFixed(1)}%`;
      }

      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, baseHeights]);

  return (
    <div
      role="slider"
      aria-label="Posisi audio murottal"
      aria-valuemin={0}
      aria-valuemax={Math.round(durationSec || 100)}
      aria-valuenow={Math.round(currentTimeSec)}
      tabIndex={0}
      onClick={(e) => {
        if (!durationSec || durationSec <= 0) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        onSeekRatio(ratio);
      }}
      className="flex h-12 cursor-pointer items-center gap-[3px]"
    >
      {baseHeights.map((heightPct, idx) => {
        const barRatio = idx / (baseHeights.length - 1);
        const isPlayed = barRatio <= progressRatio;
        return (
          <span
            key={idx}
            ref={(el) => {
              barRefs.current[idx] = el;
            }}
            style={{ height: `${heightPct}%` }}
            className={`flex-1 rounded-full ${
              isPlaying ? "" : "transition-[height] duration-300 ease-out"
            } transition-colors duration-150 ${
              isPlayed
                ? "bg-[#E6B86A]"
                : "bg-[#497B6C]/55 hover:bg-[#5E9C89]/75"
            }`}
          />
        );
      })}
    </div>
  );
}

export function MurottalAudioStudio({
  surahList,
  listLoading,
  listError,
  activeSurahNo,
  isAudioPlaying,
  currentTimeSec,
  durationSec,
  playbackRate,
  isMuted,
  repeatSurah,
  selectedQariId,
  onSelectQari,
  onPlaySurah,
  onTogglePlayPause,
  onNextSurah,
  onPrevSurah,
  onSeekTo,
  onChangePlaybackRate,
  onToggleMute,
  onToggleRepeatSurah,
  onReadSurah,
  zenMode = false,
}: MurottalAudioStudioProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const currentSurah = useMemo(() => {
    if (surahList.length === 0) return null;
    if (activeSurahNo !== null) {
      return surahList.find((s) => s.nomor === activeSurahNo) ?? surahList[0];
    }
    return surahList[0];
  }, [surahList, activeSurahNo]);

  const currentQari = useMemo(() => getQariById(selectedQariId), [selectedQariId]);

  const filteredSurahs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return surahList;
    return surahList.filter(
      (s) =>
        s.namaLatin.toLowerCase().includes(q) ||
        s.arti.toLowerCase().includes(q) ||
        String(s.nomor).includes(q) ||
        s.nama.includes(searchQuery.trim()),
    );
  }, [surahList, searchQuery]);

  const waveformHeights = useMemo(
    () => buildWaveformHeights(currentSurah?.nomor ?? 1),
    [currentSurah?.nomor],
  );

  const progressRatio = useMemo(() => {
    if (!durationSec || durationSec <= 0 || activeSurahNo === null) return 0;
    return Math.max(0, Math.min(1, currentTimeSec / durationSec));
  }, [currentTimeSec, durationSec, activeSurahNo]);

  const isCurrentSurahActive =
    currentSurah !== null && activeSurahNo === currentSurah.nomor;

  const handlePrimaryPlay = () => {
    if (!currentSurah) return;
    if (isCurrentSurahActive) {
      onTogglePlayPause();
    } else {
      onPlaySurah(currentSurah);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
      <div
        className={`mx-auto grid w-full max-w-[1380px] grid-cols-1 gap-5 ${
          zenMode ? "lg:grid-cols-1 max-w-4xl" : "lg:grid-cols-[1fr_360px]"
        }`}
      >
        {/* Left Column: Deep Sanctuary Player + Pilih Qari */}
        <div className="flex flex-col gap-5">
          {/* Dark Sanctuary Audio Player Card */}
          <section
            aria-label="Pemutar Murottal"
            data-testid="murottal-player-card"
            className="relative rounded-3xl border border-[#243B32] bg-gradient-to-br from-[#162922] via-[#101F1A] to-[#0B1512] p-5 text-[#F4EFE4] shadow-md sm:p-7"
          >
            {/* Top Status & Baca Surat Button */}
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.16em] text-[#A8C1B6] uppercase">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isAudioPlaying && isCurrentSurahActive
                      ? "animate-pulse bg-[#4ECDC4]"
                      : "bg-[#6E8B7E]"
                  }`}
                />
                <span>
                  {isAudioPlaying && isCurrentSurahActive
                    ? "Sedang Diputar"
                    : "Siap Diputar"}
                </span>
              </div>

              {currentSurah && (
                <button
                  type="button"
                  data-testid="murottal-read-surah"
                  onClick={() => onReadSurah(currentSurah.nomor)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-[#EAE3D5] transition-colors hover:bg-white/10"
                >
                  <BookOpen className="h-3.5 w-3.5 text-[#7FD1B9]" />
                  <span>Baca surat</span>
                </button>
              )}
            </div>

            {/* Cover + Surah Metadata + Qari Selector */}
            <div className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7">
              {/* Geometric Arabic Surah Cover */}
              <div className="relative flex h-36 w-36 shrink-0 items-center justify-center rounded-2xl border border-[#C9A66B]/25 bg-gradient-to-br from-[#29352E] via-[#1C2A24] to-[#131E19] shadow-inner sm:h-44 sm:w-44">
                <div className="pointer-events-none absolute inset-3 rounded-xl border border-[#C9A66B]/15" />
                <div className="pointer-events-none absolute inset-5 rotate-45 rounded-lg border border-[#C9A66B]/12" />
                <span
                  dir="rtl"
                  className="font-arabic relative z-10 px-3 text-center text-3xl leading-relaxed text-[#F5ECD9] sm:text-4xl"
                >
                  {currentSurah?.nama ?? "الفاتحة"}
                </span>
              </div>

              {/* Surah Info + Qari Picker */}
              <div className="min-w-0 flex-1 space-y-3">
                <div>
                  <p className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[#9BB4A8] uppercase">
                    {currentSurah
                      ? `Surat ${String(currentSurah.nomor).padStart(3, "0")} · ${currentSurah.jumlahAyat} Ayat`
                      : "Memuat surat..."}
                  </p>
                  <h2 className="mt-1 truncate text-2xl font-bold tracking-tight text-white sm:text-4xl">
                    {currentSurah?.namaLatin ?? "Al-Fatihah"}
                  </h2>
                  <p className="mt-0.5 text-sm text-[#A8C1B6]">
                    {currentSurah?.arti ?? "Pembukaan"}
                  </p>
                </div>

                {/* Active Qari Badge (selection handled cleanly in Pilih Qari below) */}
                <div
                  data-testid="murottal-active-qari-badge"
                  className="inline-flex flex-wrap items-center gap-2.5 rounded-2xl border border-white/10 bg-white/5 px-3 py-1.5"
                >
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#C9A66B]/40 bg-[#253B32] text-[10px] font-bold text-[#F0D5A0]">
                    {currentQari.initials}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#F4EFE4]">
                      {currentQari.name}
                    </p>
                    <p className="text-[10px] text-[#9BB4A8]">
                      {currentQari.styleNote}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Flowing 60 FPS Waveform Visualizer + Scrubber */}
            <div className="mt-7 space-y-2.5">
              <FlowingWaveform
                baseHeights={waveformHeights}
                progressRatio={progressRatio}
                isPlaying={isAudioPlaying && isCurrentSurahActive}
                currentTimeSec={isCurrentSurahActive ? currentTimeSec : 0}
                durationSec={durationSec}
                onSeekRatio={(ratio) => {
                  if (durationSec > 0) onSeekTo(ratio * durationSec);
                }}
              />

              {/* Smooth Range Scrubber */}
              <input
                type="range"
                aria-label="Geser waktu audio"
                min={0}
                max={durationSec > 0 ? durationSec : 100}
                step={0.5}
                value={isCurrentSurahActive ? currentTimeSec : 0}
                disabled={!isCurrentSurahActive || durationSec <= 0}
                onChange={(e) => onSeekTo(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-[#5BB99E] disabled:cursor-not-allowed disabled:opacity-50"
              />

              <div className="flex items-center justify-between font-mono text-[11px] text-[#9BB4A8] tabular-nums">
                <span>{isCurrentSurahActive ? formatDuration(currentTimeSec) : "0:00"}</span>
                <span>{isCurrentSurahActive && durationSec > 0 ? formatDuration(durationSec) : "--:--"}</span>
              </div>
            </div>

            {/* Playback Controls */}
            <div className="mt-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onToggleRepeatSurah}
                  title={repeatSurah ? "Ulangi Surat Aktif" : "Putar Berurutan"}
                  aria-label="Mode Ulangi Surat"
                  className={`rounded-xl p-2 transition-colors ${
                    repeatSurah
                      ? "bg-[#5BB99E]/20 text-[#7FD1B9]"
                      : "text-[#9BB4A8] hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Repeat className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onToggleMute}
                  title={isMuted ? "Bunyikan Audio" : "Bisukan Audio"}
                  aria-label={isMuted ? "Bunyikan Audio" : "Bisukan Audio"}
                  className="rounded-xl p-2 text-[#9BB4A8] transition-colors hover:bg-white/10 hover:text-white"
                >
                  {isMuted ? (
                    <VolumeX className="h-4 w-4 text-[#E6B86A]" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </button>
              </div>

              <div className="flex items-center gap-4">
                <button
                  type="button"
                  data-testid="murottal-prev-surah"
                  onClick={onPrevSurah}
                  aria-label="Surat Sebelumnya"
                  className="rounded-full p-2 text-[#C8DBD3] transition-colors hover:bg-white/10 hover:text-white"
                >
                  <SkipBack className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  data-testid="murottal-play-pause"
                  onClick={handlePrimaryPlay}
                  disabled={!currentSurah}
                  aria-label={
                    isAudioPlaying && isCurrentSurahActive ? "Jeda Murottal" : "Putar Murottal"
                  }
                  className="flex h-13 w-13 items-center justify-center rounded-full bg-[#F4EFE4] text-[#11221C] shadow-md transition-transform hover:scale-105 active:scale-95 disabled:opacity-50"
                >
                  {isAudioPlaying && isCurrentSurahActive ? (
                    <Pause className="h-5 w-5 fill-current" />
                  ) : (
                    <Play className="ml-0.5 h-5 w-5 fill-current" />
                  )}
                </button>

                <button
                  type="button"
                  data-testid="murottal-next-surah"
                  onClick={onNextSurah}
                  aria-label="Surat Berikutnya"
                  className="rounded-full p-2 text-[#C8DBD3] transition-colors hover:bg-white/10 hover:text-white"
                >
                  <SkipForward className="h-5 w-5" />
                </button>
              </div>

              <div className="flex items-center justify-end">
                <SanctuarySelect
                  ariaLabel="Kecepatan Putar"
                  dataTestId="murottal-speed-select"
                  value={String(playbackRate)}
                  onChange={(val) => onChangePlaybackRate(Number(val))}
                  options={SPEED_OPTIONS}
                  variant="field"
                  align="right"
                  placement="top"
                  triggerClassName="!border-white/15 !bg-[#1A2E27] !px-2.5 !py-1 !text-[#F4EFE4]"
                  menuClassName="w-28"
                />
              </div>
            </div>
          </section>

          {/* Pilih Qari Section */}
          {!zenMode && (
            <section aria-label="Pilih Qari" className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Pilih qari
                </h3>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Berlaku juga untuk murottal per ayat
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {QARI_LIST.map((qari) => {
                  const isActive = qari.id === selectedQariId;
                  return (
                    <button
                      key={qari.id}
                      type="button"
                      data-testid={`qari-card-${qari.id}`}
                      onClick={() => onSelectQari(qari.id)}
                      className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all duration-200 ${
                        isActive
                          ? "border-[var(--accent-gold)] bg-[var(--bg-paper)] ring-1 ring-[var(--accent-gold)]/30 shadow-xs"
                          : "border-[var(--border-soft)] bg-[var(--bg-paper)] hover:border-[var(--border-ornament)]"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                            isActive
                              ? "bg-[var(--bg-muted)] text-[var(--accent-gold)]"
                              : "bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                          }`}
                        >
                          {qari.initials}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                            {qari.name}
                          </p>
                          <p className="truncate text-[11px] text-[var(--text-muted)]">
                            {qari.country}
                          </p>
                        </div>
                      </div>

                      {isActive && (
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-gold)] text-white">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Daftar Putar 114 Surah */}
        {!zenMode && (
          <aside
            aria-label="Daftar Putar 114 Surah"
            className="flex max-h-[680px] flex-col overflow-hidden rounded-3xl border border-[var(--border-soft)] bg-[var(--bg-paper)] shadow-xs"
          >
            <div className="border-b border-[var(--border-soft)] p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Daftar putar
                </h3>
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  114 Surah
                </span>
              </div>

              <div className="mt-3 flex items-center gap-2 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-canvas)] px-3 py-2 focus-within:border-[var(--accent-emerald)]">
                <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama, nomor, atau arti..."
                  className="w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2">
              {listLoading ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--text-muted)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-emerald)]" />
                  <span>Memuat 114 surah...</span>
                </div>
              ) : listError ? (
                <div className="px-4 py-10 text-center text-xs text-[var(--text-muted)]">
                  {listError}
                </div>
              ) : filteredSurahs.length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-[var(--text-muted)]">
                  Surah tidak ditemukan
                </div>
              ) : (
                <ul className="space-y-1">
                  {filteredSurahs.map((surah) => {
                    const isSelected = currentSurah?.nomor === surah.nomor;
                    const isPlayingThis =
                      activeSurahNo === surah.nomor && isAudioPlaying;
                    return (
                      <li key={surah.nomor}>
                        <button
                          type="button"
                          data-testid={`playlist-surah-${surah.nomor}`}
                          onClick={() => onPlaySurah(surah)}
                          className={`flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors ${
                            isSelected
                              ? "bg-[var(--bg-accent-soft)] text-[var(--accent-emerald)]"
                              : "hover:bg-[var(--bg-muted)]/60"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="w-7 shrink-0 text-center font-mono text-[11px] font-semibold text-[var(--text-muted)]">
                              {isPlayingThis ? (
                                <span className="inline-flex items-end gap-0.5 text-[var(--accent-emerald)]">
                                  <span className="h-2.5 w-0.5 animate-pulse bg-current" />
                                  <span className="h-3.5 w-0.5 animate-pulse bg-current" />
                                  <span className="h-2 w-0.5 animate-pulse bg-current" />
                                </span>
                              ) : (
                                String(surah.nomor).padStart(3, "0")
                              )}
                            </span>
                            <div className="min-w-0">
                              <p
                                className={`truncate text-xs font-semibold ${
                                  isSelected
                                    ? "text-[var(--accent-emerald)]"
                                    : "text-[var(--text-primary)]"
                                }`}
                              >
                                {surah.namaLatin}
                              </p>
                              <p className="truncate text-[11px] text-[var(--text-muted)]">
                                {surah.arti}
                              </p>
                            </div>
                          </div>

                          <span
                            dir="rtl"
                            className={`font-arabic shrink-0 text-base ${
                              isSelected
                                ? "text-[var(--accent-emerald)]"
                                : "text-[var(--text-secondary)]"
                            }`}
                          >
                            {surah.nama}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
