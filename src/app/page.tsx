"use client";

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  BookMarked,
  BookOpen,
  Clock,
  Compass,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  PenTool,
  Play,
  Repeat,
  Sun,
  Sunset,
  Volume2,
  X,
} from "lucide-react";
import { FullQuranReader } from "@/components/quran/FullQuranReader";
import { PrayerHomeDashboard } from "@/components/home/PrayerHomeDashboard";
import { MushafBookView } from "@/components/mushaf/MushafBookView";
import { SholatKiblatStudio } from "@/components/sholat/SholatKiblatStudio";
import { MushafBrandIcon } from "@/components/ui/MushafBrandIcon";
import { ArabicWritingStudio } from "@/components/writing/ArabicWritingStudio";
import { AudioTrack, AyatItem, WritingTarget } from "@/types/quran";

type StudioMode = "HOME" | "MUSHAF" | "QURAN" | "WRITING" | "SHOLAT";
export type RepeatMode = 1 | 3 | "loop";
export type ReadingAtmosphere = "warm" | "sepia" | "night";

interface SurahQueueState {
  surahNo: number;
  surahName: string;
  ayahs: AyatItem[];
  index: number;
  repeatDone: number;
}

const ATMOSPHERE_STORAGE_KEY = "mushaf-tulis-atmosphere-v1";
const ATMOSPHERE_EVENT = "mushaf-tulis-atmosphere-change";

function subscribeAtmosphere(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(ATMOSPHERE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(ATMOSPHERE_EVENT, callback);
  };
}

function getAtmosphereSnapshot(): ReadingAtmosphere {
  try {
    const saved = localStorage.getItem(ATMOSPHERE_STORAGE_KEY);
    if (saved === "warm" || saved === "sepia" || saved === "night") {
      return saved;
    }
  } catch {
    // Ignore
  }
  return "warm";
}

function getServerAtmosphereSnapshot(): ReadingAtmosphere {
  return "warm";
}

export default function MushafTulisPage() {
  const [mode, setMode] = useState<StudioMode>("HOME");
  const [writingTarget, setWritingTarget] = useState<WritingTarget | null>(null);
  const [atmosphereOverride, setAtmosphereOverride] = useState<ReadingAtmosphere | null>(null);
  const storedAtmosphere = useSyncExternalStore(
    subscribeAtmosphere,
    getAtmosphereSnapshot,
    getServerAtmosphereSnapshot,
  );
  const atmosphere = atmosphereOverride ?? storedAtmosphere;
  const [zenMode, setZenMode] = useState<boolean>(false);

  // Persistent Global Murottal Player + Sequential Ayat Queue
  const [activeTrack, setActiveTrack] = useState<AudioTrack | null>(null);
  const [isAudioPlaying, setIsAudioPlaying] = useState<boolean>(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(1);
  const [activeQueueSurahNo, setActiveQueueSurahNo] = useState<number | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadRef = useRef<HTMLAudioElement | null>(null);
  const queueRef = useRef<SurahQueueState | null>(null);
  const repeatModeRef = useRef<RepeatMode>(1);
  const playQueueAtIndexRef = useRef<((queue: SurahQueueState) => void) | null>(null);

  useEffect(() => {
    repeatModeRef.current = repeatMode;
  }, [repeatMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && zenMode) {
        setZenMode(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [zenMode]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      preloadRef.current = null;
    };
  }, []);

  const handleChangeAtmosphere = (next: ReadingAtmosphere) => {
    setAtmosphereOverride(next);
    try {
      localStorage.setItem(ATMOSPHERE_STORAGE_KEY, next);
    } catch {
      // Ignore
    }
    window.dispatchEvent(new Event(ATMOSPHERE_EVENT));
  };

  const playQueueAtIndex = useCallback((queue: SurahQueueState) => {
    const ayat = queue.ayahs[queue.index];
    const url = ayat?.audio?.["05"];
    if (!ayat || !url) {
      queueRef.current = null;
      setActiveQueueSurahNo(null);
      setIsAudioPlaying(false);
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
    }

    const track: AudioTrack = {
      key: `${queue.surahNo}:${ayat.nomorAyat}`,
      title: `QS ${queue.surahName} : ${ayat.nomorAyat}`,
      subtitle: "Misyari Rasyid Al-Afasy",
      url,
    };

    const audio = new Audio(url);
    audioRef.current = audio;
    queueRef.current = queue;
    setActiveQueueSurahNo(queue.surahNo);
    setActiveTrack(track);
    setIsAudioPlaying(true);

    const nextAyat = queue.ayahs[queue.index + 1];
    if (nextAyat?.audio?.["05"]) {
      const pre = new Audio(nextAyat.audio["05"]);
      pre.preload = "auto";
      preloadRef.current = pre;
    }

    audio.onended = () => {
      const currentQ = queueRef.current;
      if (!currentQ) {
        setIsAudioPlaying(false);
        return;
      }
      const modeVal = repeatModeRef.current;
      if (modeVal === "loop") {
        playQueueAtIndexRef.current?.({ ...currentQ, repeatDone: currentQ.repeatDone + 1 });
        return;
      }
      if (modeVal === 3 && currentQ.repeatDone + 1 < 3) {
        playQueueAtIndexRef.current?.({ ...currentQ, repeatDone: currentQ.repeatDone + 1 });
        return;
      }
      if (currentQ.index + 1 < currentQ.ayahs.length) {
        playQueueAtIndexRef.current?.({
          ...currentQ,
          index: currentQ.index + 1,
          repeatDone: 0,
        });
      } else {
        queueRef.current = null;
        setActiveQueueSurahNo(null);
        setIsAudioPlaying(false);
      }
    };

    audio.onerror = () => setIsAudioPlaying(false);
    audio.play().catch(() => setIsAudioPlaying(false));
  }, []);

  useEffect(() => {
    playQueueAtIndexRef.current = playQueueAtIndex;
  }, [playQueueAtIndex]);

  const handleStartSurahQueue = useCallback(
    (surahNo: number, surahName: string, ayahs: AyatItem[], startIndex = 0) => {
      const targetAyat = ayahs[startIndex];
      if (!targetAyat) return;
      const targetKey = `${surahNo}:${targetAyat.nomorAyat}`;

      if (activeTrack?.key === targetKey && audioRef.current) {
        if (isAudioPlaying) {
          audioRef.current.pause();
          setIsAudioPlaying(false);
        } else {
          audioRef.current.play().catch(() => setIsAudioPlaying(false));
          setIsAudioPlaying(true);
        }
        return;
      }

      playQueueAtIndex({
        surahNo,
        surahName,
        ayahs,
        index: startIndex,
        repeatDone: 0,
      });
    },
    [activeTrack?.key, isAudioPlaying, playQueueAtIndex],
  );

  const handleToggleAudio = useCallback(
    (track: AudioTrack) => {
      if (activeTrack?.key === track.key && audioRef.current) {
        if (isAudioPlaying) {
          audioRef.current.pause();
          setIsAudioPlaying(false);
        } else {
          audioRef.current.play().catch(() => setIsAudioPlaying(false));
          setIsAudioPlaying(true);
        }
        return;
      }

      queueRef.current = null;
      setActiveQueueSurahNo(null);
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(track.url);
      audioRef.current = audio;
      setActiveTrack(track);
      setIsAudioPlaying(true);
      audio.onended = () => setIsAudioPlaying(false);
      audio.onerror = () => setIsAudioPlaying(false);
      audio.play().catch(() => setIsAudioPlaying(false));
    },
    [activeTrack?.key, isAudioPlaying],
  );

  const handleStopAudio = useCallback(() => {
    queueRef.current = null;
    setActiveQueueSurahNo(null);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setActiveTrack(null);
    setIsAudioPlaying(false);
  }, []);

  const handleCycleRepeatMode = useCallback(() => {
    setRepeatMode((prev) => (prev === 1 ? 3 : prev === 3 ? "loop" : 1));
  }, []);

  const handleSendToWriting = (target: WritingTarget) => {
    setZenMode(false);
    setWritingTarget(target);
    setMode("WRITING");
  };

  const activeAudioKey = isAudioPlaying ? activeTrack?.key ?? null : null;

  return (
    <div
      data-atmosphere={atmosphere}
      className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors duration-500 ease-out lg:h-screen lg:overflow-hidden"
    >
      {/* Balanced 3-Zone Soft Header (Hidden smoothly in Mode Tenang) */}
      {!zenMode && (
        <header className="shrink-0 border-b border-[var(--border-soft)] bg-[var(--bg-paper)]/90 px-4 py-2 backdrop-blur-md transition-colors duration-500 sm:px-6">
          <div className="mx-auto grid max-w-[1680px] grid-cols-1 items-center gap-2.5 lg:grid-cols-[minmax(180px,1fr)_auto_minmax(180px,1fr)]">
            {/* Left: Custom Brand Icon + Title */}
            <div className="flex items-center justify-between gap-3 lg:justify-start">
              <button
                type="button"
                onClick={() => {
                  setZenMode(false);
                  setMode("HOME");
                }}
                className="flex items-center gap-2.5 text-left transition-opacity hover:opacity-85"
              >
                <MushafBrandIcon className="h-9 w-9 shrink-0" />
                <div>
                  <h1 className="text-sm font-semibold tracking-tight text-[var(--text-primary)] sm:text-base">
                    Mushaf &amp; Tulis
                  </h1>
                  <p className="hidden font-mono text-[10px] text-[var(--text-muted)] sm:block">
                    Sanctuary Edition
                  </p>
                </div>
              </button>

              {/* Mobile-only compact controls */}
              <div className="flex items-center gap-1.5 lg:hidden">
                {[
                  { id: "warm" as const, icon: Sun },
                  { id: "sepia" as const, icon: Sunset },
                  { id: "night" as const, icon: Moon },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = atmosphere === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleChangeAtmosphere(item.id)}
                      className={`rounded-lg p-1.5 ${
                        active
                          ? "bg-[var(--bg-muted)] text-[var(--text-primary)]"
                          : "text-[var(--text-muted)]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Center: Airy Segmented Pill Tab Bar */}
            <nav
              aria-label="Mode Belajar"
              className="mx-auto grid w-full max-w-3xl grid-cols-2 items-center gap-1 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-muted)]/90 p-1 shadow-xs sm:inline-flex sm:w-auto sm:justify-center"
            >
              <button
                type="button"
                data-testid="tab-home"
                onClick={() => setMode("HOME")}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-all duration-300 ${
                  mode === "HOME"
                    ? "bg-[var(--bg-paper)] text-[var(--accent-emerald)] shadow-xs ring-1 ring-[var(--border-ornament)]/50"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>Waktu Sholat</span>
              </button>
              <button
                type="button"
                onClick={() => setMode("MUSHAF")}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-all duration-300 ${
                  mode === "MUSHAF"
                    ? "bg-[var(--bg-paper)] text-[var(--accent-gold)] shadow-xs ring-1 ring-[var(--border-ornament)]/50"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <BookMarked className="h-3.5 w-3.5" />
                <span>Mushaf Buku</span>
              </button>
              <button
                type="button"
                onClick={() => setMode("QURAN")}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-all duration-300 ${
                  mode === "QURAN"
                    ? "bg-[var(--bg-paper)] text-[var(--accent-emerald)] shadow-xs ring-1 ring-[var(--border-ornament)]/50"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>114 Surah</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setZenMode(false);
                  setMode("WRITING");
                }}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-all duration-300 ${
                  mode === "WRITING"
                    ? "bg-[var(--bg-paper)] text-[var(--accent-emerald)] shadow-xs ring-1 ring-[var(--border-ornament)]/50"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <PenTool className="h-3.5 w-3.5" />
                <span>Nulis Sendiri</span>
              </button>
              <button
                type="button"
                data-testid="tab-sholat"
                onClick={() => setMode("SHOLAT")}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-all duration-300 ${
                  mode === "SHOLAT"
                    ? "bg-[var(--bg-paper)] text-[var(--accent-emerald)] shadow-xs ring-1 ring-[var(--border-ornament)]/50"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Compass className="h-3.5 w-3.5" />
                <span>Sholat &amp; Kiblat</span>
              </button>
            </nav>

            {/* Right: Persistent Murottal Mini-Player + Atmosphere + Mode Tenang */}
            <div className="flex flex-wrap items-center justify-center gap-2 lg:justify-end">
              {activeTrack && (
                <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-accent-soft)] px-2.5 py-1 text-xs text-[var(--accent-emerald)] transition-all duration-300">
                  <Volume2 className={`h-3.5 w-3.5 shrink-0 ${isAudioPlaying ? "animate-pulse" : ""}`} />
                  <span className="max-w-[130px] truncate font-semibold">{activeTrack.title}</span>
                  {activeQueueSurahNo !== null && (
                    <button
                      type="button"
                      onClick={handleCycleRepeatMode}
                      title="Mode Ulangi Ayat (1x / 3x / Loop)"
                      className="inline-flex items-center gap-0.5 rounded-md border border-[var(--border-soft)] bg-[var(--bg-paper)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--accent-emerald)]"
                    >
                      <Repeat className="h-2.5 w-2.5" />
                      <span>{repeatMode === "loop" ? "∞" : `${repeatMode}×`}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleToggleAudio(activeTrack)}
                    aria-label={isAudioPlaying ? "Jeda Murottal" : "Putar Murottal"}
                    className="rounded-md bg-[var(--accent-emerald)] p-1 text-white opacity-90 hover:opacity-100"
                  >
                    {isAudioPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={handleStopAudio}
                    aria-label="Hentikan Murottal"
                    className="rounded-md p-0.5 opacity-70 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Compact 3 Soft Reading Atmospheres */}
              <div
                aria-label="Suasana Kertas"
                className="hidden items-center gap-0.5 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-muted)] p-0.5 lg:flex"
              >
                {[
                  { id: "warm" as const, label: "Hangat", icon: Sun },
                  { id: "sepia" as const, label: "Senja", icon: Sunset },
                  { id: "night" as const, label: "Malam", icon: Moon },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = atmosphere === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleChangeAtmosphere(item.id)}
                      title={`Suasana ${item.label}`}
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-all duration-300 ${
                        active
                          ? "bg-[var(--bg-paper)] text-[var(--text-primary)] shadow-xs"
                          : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  );
                })}
              </div>

              {/* Mode Tenang (Zen Focus) */}
              {mode !== "WRITING" && mode !== "HOME" && (
                <button
                  type="button"
                  onClick={() => setZenMode(true)}
                  title="Mode Tenang — sembunyikan bar untuk baca khusyuk"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] transition-all duration-300 hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
                >
                  <Maximize2 className="h-3 w-3 text-[var(--accent-emerald)]" />
                  <span className="hidden xl:inline">Mode Tenang</span>
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      {/* Floating Subtle Exit Pill in Mode Tenang */}
      {zenMode && (
        <button
          type="button"
          onClick={() => setZenMode(false)}
          className="fixed top-3 right-4 z-50 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-soft)] bg-[var(--bg-paper)]/85 px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] shadow-sm backdrop-blur-md transition-all duration-300 hover:bg-[var(--bg-paper)] hover:text-[var(--text-primary)]"
        >
          <Minimize2 className="h-3 w-3 text-[var(--accent-emerald)]" />
          <span>Keluar Mode Tenang (Esc)</span>
        </button>
      )}

      {/* Main Content */}
      <main className="flex flex-1 min-h-0 flex-col">
        {mode === "HOME" ? (
          <PrayerHomeDashboard
            atmosphere={atmosphere}
            onNavigateMode={(target) => {
              setZenMode(false);
              setMode(target);
            }}
          />
        ) : mode === "MUSHAF" ? (
          <MushafBookView
            onSendToWriting={handleSendToWriting}
            activeAudioKey={activeAudioKey}
            onToggleAudio={handleToggleAudio}
            zenMode={zenMode}
          />
        ) : mode === "QURAN" ? (
          <FullQuranReader
            onSendToWriting={handleSendToWriting}
            activeAudioKey={activeAudioKey}
            activeQueueSurahNo={activeQueueSurahNo}
            isAudioPlaying={isAudioPlaying}
            repeatMode={repeatMode}
            onCycleRepeatMode={handleCycleRepeatMode}
            onStartSurahQueue={handleStartSurahQueue}
            onToggleAudio={handleToggleAudio}
            zenMode={zenMode}
          />
        ) : mode === "WRITING" ? (
          <ArabicWritingStudio
            externalTarget={writingTarget}
            atmosphere={atmosphere}
          />
        ) : (
          <SholatKiblatStudio atmosphere={atmosphere} zenMode={zenMode} />
        )}
      </main>
    </div>
  );
}
