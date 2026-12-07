"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BookMarked,
  BookOpen,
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
import { MushafBookView } from "@/components/mushaf/MushafBookView";
import { ArabicWritingStudio } from "@/components/writing/ArabicWritingStudio";
import { AudioTrack, AyatItem, WritingTarget } from "@/types/quran";

type StudioMode = "MUSHAF" | "QURAN" | "WRITING";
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

export default function MushafTulisPage() {
  const [mode, setMode] = useState<StudioMode>("MUSHAF");
  const [writingTarget, setWritingTarget] = useState<WritingTarget | null>(null);
  const [atmosphere, setAtmosphere] = useState<ReadingAtmosphere>("warm");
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

  useEffect(() => {
    repeatModeRef.current = repeatMode;
  }, [repeatMode]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(ATMOSPHERE_STORAGE_KEY) as ReadingAtmosphere | null;
      if (saved === "warm" || saved === "sepia" || saved === "night") {
        setAtmosphere(saved);
      }
    } catch {
      // Ignore
    }
  }, []);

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
    setAtmosphere(next);
    try {
      localStorage.setItem(ATMOSPHERE_STORAGE_KEY, next);
    } catch {
      // Ignore
    }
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
        playQueueAtIndex({ ...currentQ, repeatDone: currentQ.repeatDone + 1 });
        return;
      }
      if (modeVal === 3 && currentQ.repeatDone + 1 < 3) {
        playQueueAtIndex({ ...currentQ, repeatDone: currentQ.repeatDone + 1 });
        return;
      }
      if (currentQ.index + 1 < currentQ.ayahs.length) {
        playQueueAtIndex({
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
      {/* Slim Soft Header (Hidden smoothly in Mode Tenang) */}
      {!zenMode && (
        <header className="shrink-0 border-b border-[var(--border-soft)] bg-[var(--bg-paper)]/90 px-4 py-2 backdrop-blur-md transition-colors duration-500 sm:px-6">
          <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border-soft)] bg-[var(--bg-accent-soft)]">
                <BookOpen className="h-4 w-4 text-[var(--accent-emerald)]" />
              </div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                  Mushaf &amp; Tulis
                </h1>
                <span className="hidden rounded-full border border-[var(--border-soft)] bg-[var(--bg-muted)] px-2.5 py-0.5 font-mono text-[10px] font-medium text-[var(--accent-gold)] sm:inline">
                  Sanctuary Edition
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Persistent Murottal Mini-Bar */}
              {activeTrack && (
                <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-accent-soft)] px-2.5 py-1 text-xs text-[var(--accent-emerald)] transition-all duration-300">
                  <Volume2 className={`h-3.5 w-3.5 shrink-0 ${isAudioPlaying ? "animate-pulse" : ""}`} />
                  <span className="max-w-[150px] truncate font-semibold">{activeTrack.title}</span>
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

              {/* 3 Soft Reading Atmospheres */}
              <div
                aria-label="Suasana Kertas"
                className="flex items-center gap-0.5 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-muted)] p-0.5"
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
                      <Icon className="h-3 w-3" />
                      <span className="hidden md:inline">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Mode Tenang (Zen Focus) */}
              {mode !== "WRITING" && (
                <button
                  type="button"
                  onClick={() => setZenMode(true)}
                  title="Mode Tenang — sembunyikan bar untuk baca khusyuk"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-paper)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-all duration-300 hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
                >
                  <Maximize2 className="h-3 w-3 text-[var(--accent-emerald)]" />
                  <span className="hidden sm:inline">Mode Tenang</span>
                </button>
              )}

              {/* Soft 3-Mode Switcher */}
              <nav
                aria-label="Mode Belajar"
                className="flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-muted)] p-1"
              >
                <button
                  type="button"
                  onClick={() => setMode("MUSHAF")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-all duration-300 ${
                    mode === "MUSHAF"
                      ? "bg-[var(--accent-gold)] text-white shadow-xs"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-paper)]/60"
                  }`}
                >
                  <BookMarked className="h-3.5 w-3.5" />
                  <span>Mushaf Buku</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("QURAN")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-all duration-300 ${
                    mode === "QURAN"
                      ? "bg-[var(--accent-emerald)] text-white shadow-xs"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-paper)]/60"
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
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-all duration-300 ${
                    mode === "WRITING"
                      ? "bg-[var(--accent-emerald)] text-white shadow-xs"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-paper)]/60"
                  }`}
                >
                  <PenTool className="h-3.5 w-3.5" />
                  <span>Nulis Sendiri</span>
                </button>
              </nav>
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
        {mode === "MUSHAF" ? (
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
        ) : (
          <ArabicWritingStudio externalTarget={writingTarget} />
        )}
      </main>
    </div>
  );
}
