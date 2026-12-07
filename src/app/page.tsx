"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BookMarked,
  BookOpen,
  Pause,
  PenTool,
  Play,
  Repeat,
  Volume2,
  X,
} from "lucide-react";
import { FullQuranReader } from "@/components/quran/FullQuranReader";
import { MushafBookView } from "@/components/mushaf/MushafBookView";
import { ArabicWritingStudio } from "@/components/writing/ArabicWritingStudio";
import { AudioTrack, AyatItem, WritingTarget } from "@/types/quran";

type StudioMode = "MUSHAF" | "QURAN" | "WRITING";
export type RepeatMode = 1 | 3 | "loop";

interface SurahQueueState {
  surahNo: number;
  surahName: string;
  ayahs: AyatItem[];
  index: number;
  repeatDone: number;
}

export default function MushafTulisPage() {
  const [mode, setMode] = useState<StudioMode>("MUSHAF");
  const [writingTarget, setWritingTarget] = useState<WritingTarget | null>(null);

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
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      preloadRef.current = null;
    };
  }, []);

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

    // Preload next ayah seamlessly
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

      // If clicking the exact currently active ayah, toggle play/pause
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
    setWritingTarget(target);
    setMode("WRITING");
  };

  const activeAudioKey = isAudioPlaying ? activeTrack?.key ?? null : null;

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F3EA] text-[#1C1917] lg:h-screen lg:overflow-hidden">
      {/* Slim Header, Persistent Murottal Mini-Player & Mode Switcher */}
      <header className="shrink-0 border-b border-[#DFD7C8] bg-[#FCF9F2]/95 px-4 py-2 backdrop-blur-sm sm:px-6">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#14532D]/25 bg-[#E8F0EA]">
              <BookOpen className="h-4 w-4 text-[#14532D]" />
            </div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-[#1C1917]">
                Mushaf &amp; Tulis
              </h1>
              <span className="hidden rounded-full border border-[#D8CEBE] bg-[#F2ECE0] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#92400E] sm:inline">
                Al-Qur&apos;an + Khat Studio
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Persistent Murottal Mini-Bar (visible across ALL modes while active) */}
            {activeTrack && (
              <div className="flex items-center gap-1.5 rounded-xl border border-[#14532D]/30 bg-[#E8F0EA] px-2.5 py-1 text-xs text-[#14532D]">
                <Volume2 className={`h-3.5 w-3.5 shrink-0 ${isAudioPlaying ? "animate-pulse" : ""}`} />
                <span className="max-w-[160px] truncate font-semibold">{activeTrack.title}</span>
                {activeQueueSurahNo !== null && (
                  <button
                    type="button"
                    onClick={handleCycleRepeatMode}
                    title="Mode Ulangi Ayat (1x / 3x / Loop)"
                    className="inline-flex items-center gap-0.5 rounded-md border border-[#14532D]/25 bg-white/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#14532D] hover:bg-white"
                  >
                    <Repeat className="h-2.5 w-2.5" />
                    <span>{repeatMode === "loop" ? "∞" : `${repeatMode}×`}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleToggleAudio(activeTrack)}
                  aria-label={isAudioPlaying ? "Jeda Murottal" : "Putar Murottal"}
                  className="rounded-md bg-[#14532D] p-1 text-white hover:bg-[#166534]"
                >
                  {isAudioPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                </button>
                <button
                  type="button"
                  onClick={handleStopAudio}
                  aria-label="Hentikan Murottal"
                  className="rounded-md p-0.5 text-[#14532D]/70 hover:bg-[#D5E4DA] hover:text-[#14532D]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Primary 3-Mode Switcher */}
            <nav
              aria-label="Mode Belajar"
              className="flex items-center gap-1 rounded-xl border border-[#DDD5C7] bg-[#EFECE3] p-1"
            >
              <button
                type="button"
                onClick={() => setMode("MUSHAF")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  mode === "MUSHAF"
                    ? "bg-[#92400E] text-white shadow-xs"
                    : "text-[#57534E] hover:bg-[#E4DFD3]"
                }`}
              >
                <BookMarked className="h-3.5 w-3.5" />
                <span>Mushaf Buku</span>
              </button>
              <button
                type="button"
                onClick={() => setMode("QURAN")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  mode === "QURAN"
                    ? "bg-[#14532D] text-white shadow-xs"
                    : "text-[#57534E] hover:bg-[#E4DFD3]"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>114 Surah</span>
              </button>
              <button
                type="button"
                onClick={() => setMode("WRITING")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  mode === "WRITING"
                    ? "bg-[#1C1917] text-[#FCF9F2] shadow-xs"
                    : "text-[#57534E] hover:bg-[#E4DFD3]"
                }`}
              >
                <PenTool className="h-3.5 w-3.5" />
                <span>Nulis Sendiri</span>
              </button>
            </nav>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex flex-1 min-h-0 flex-col">
        {mode === "MUSHAF" ? (
          <MushafBookView
            onSendToWriting={handleSendToWriting}
            activeAudioKey={activeAudioKey}
            onToggleAudio={handleToggleAudio}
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
          />
        ) : (
          <ArabicWritingStudio externalTarget={writingTarget} />
        )}
      </main>
    </div>
  );
}
