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
  Headphones,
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
import { MurottalAudioStudio } from "@/components/audio/MurottalAudioStudio";
import { FullQuranReader } from "@/components/quran/FullQuranReader";
import { PrayerHomeDashboard } from "@/components/home/PrayerHomeDashboard";
import { MushafBookView } from "@/components/mushaf/MushafBookView";
import { SholatKiblatStudio } from "@/components/sholat/SholatKiblatStudio";
import { MushafBrandIcon } from "@/components/ui/MushafBrandIcon";
import { ArabicWritingStudio } from "@/components/writing/ArabicWritingStudio";
import { getQariById, type QariId } from "@/data/qaris";
import {
  enterFullscreenSafe,
  exitFullscreenSafe,
  requestScreenWakeLock,
  setMediaSessionPlaybackState,
  updateMediaSessionMetadata,
  type WakeLockHandle,
} from "@/lib/focusMode";
import {
  getSelectedQariIdSnapshot,
  getServerQariIdSnapshot,
  setSelectedQariId,
  subscribeSelectedQari,
} from "@/lib/qariPreference";
import { AudioTrack, AyatItem, SurahSummary, WritingTarget } from "@/types/quran";

type StudioMode = "HOME" | "MUSHAF" | "QURAN" | "AUDIO" | "WRITING" | "SHOLAT";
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
  const [showDndTip, setShowDndTip] = useState<boolean>(false);
  const [readerInitialSurahNo, setReaderInitialSurahNo] = useState<number>(1);

  const selectedQariId = useSyncExternalStore(
    subscribeSelectedQari,
    getSelectedQariIdSnapshot,
    getServerQariIdSnapshot,
  );

  // Full-Surah Murottal Playlist State
  const [surahList, setSurahList] = useState<SurahSummary[]>([]);
  const [surahListLoading, setSurahListLoading] = useState<boolean>(false);
  const [surahListError, setSurahListError] = useState<string | null>(null);
  const [activeFullSurahNo, setActiveFullSurahNo] = useState<number | null>(null);
  const [audioCurrentTime, setAudioCurrentTime] = useState<number>(0);
  const [audioDuration, setAudioDuration] = useState<number>(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [repeatSurah, setRepeatSurah] = useState<boolean>(false);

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
  const playFullSurahRef = useRef<
    ((surah: SurahSummary, qariOverride?: QariId, seekSec?: number) => void) | null
  >(null);
  const wakeLockRef = useRef<WakeLockHandle | null>(null);
  const surahListRef = useRef<SurahSummary[]>([]);
  const repeatSurahRef = useRef<boolean>(false);
  const selectedQariIdRef = useRef<QariId>(selectedQariId);
  const playbackRateRef = useRef<number>(1);
  const isMutedRef = useRef<boolean>(false);

  useEffect(() => {
    repeatModeRef.current = repeatMode;
  }, [repeatMode]);

  useEffect(() => {
    surahListRef.current = surahList;
  }, [surahList]);

  useEffect(() => {
    repeatSurahRef.current = repeatSurah;
  }, [repeatSurah]);

  useEffect(() => {
    selectedQariIdRef.current = selectedQariId;
  }, [selectedQariId]);

  useEffect(() => {
    playbackRateRef.current = playbackRate;
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    isMutedRef.current = isMuted;
    if (audioRef.current) {
      audioRef.current.muted = isMuted;
    }
  }, [isMuted]);

  // Lazy-load 114 surahs when entering AUDIO mode
  useEffect(() => {
    if (mode !== "AUDIO" || surahList.length > 0) return;
    let cancelled = false;
    async function loadSurahIndex() {
      setSurahListLoading(true);
      setSurahListError(null);
      try {
        const res = await fetch("https://equran.id/api/v2/surat");
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!cancelled && Array.isArray(json?.data)) {
          setSurahList(json.data);
        }
      } catch (err) {
        if (!cancelled) {
          setSurahListError(
            err instanceof Error ? err.message : "Gagal memuat daftar putar",
          );
        }
      } finally {
        if (!cancelled) setSurahListLoading(false);
      }
    }
    loadSurahIndex();
    return () => {
      cancelled = true;
    };
  }, [mode, surahList.length]);

  // Screen Wake Lock during Zen Mode or active Audio Playback
  useEffect(() => {
    const shouldLock = zenMode || isAudioPlaying;
    if (!shouldLock) {
      wakeLockRef.current?.release();
      wakeLockRef.current = null;
      return;
    }

    let cancelled = false;
    requestScreenWakeLock().then((handle) => {
      if (cancelled) {
        handle?.release();
      } else {
        wakeLockRef.current = handle;
      }
    });

    const handleVisibility = () => {
      if (document.visibilityState === "visible" && (zenMode || isAudioPlaying)) {
        requestScreenWakeLock().then((handle) => {
          if (!cancelled) wakeLockRef.current = handle;
          else handle?.release();
        });
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibility);
      wakeLockRef.current?.release();
      wakeLockRef.current = null;
    };
  }, [zenMode, isAudioPlaying]);

  // Sync Zen Mode exit if user exits browser fullscreen via Esc
  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement && zenMode) {
        setZenMode(false);
        setShowDndTip(false);
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, [zenMode]);

  useEffect(() => {
    if (!showDndTip) return;
    const timer = window.setTimeout(() => setShowDndTip(false), 5000);
    return () => window.clearTimeout(timer);
  }, [showDndTip]);

  const handleEnterZenMode = useCallback(() => {
    setZenMode(true);
    setShowDndTip(true);
    void enterFullscreenSafe();
  }, []);

  const handleExitZenMode = useCallback(() => {
    setZenMode(false);
    setShowDndTip(false);
    void exitFullscreenSafe();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && zenMode) {
        handleExitZenMode();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [zenMode, handleExitZenMode]);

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
    const qariId = selectedQariIdRef.current;
    const url = ayat?.audio?.[qariId] ?? ayat?.audio?.["05"];
    if (!ayat || !url) {
      queueRef.current = null;
      setActiveQueueSurahNo(null);
      setIsAudioPlaying(false);
      setMediaSessionPlaybackState("none");
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
    }

    const qariProfile = getQariById(qariId);
    const track: AudioTrack = {
      key: `${queue.surahNo}:${ayat.nomorAyat}`,
      title: `QS ${queue.surahName} : ${ayat.nomorAyat}`,
      subtitle: qariProfile.name,
      url,
    };

    const audio = new Audio(url);
    audio.playbackRate = playbackRateRef.current;
    audio.muted = isMutedRef.current;
    audioRef.current = audio;
    queueRef.current = queue;
    setActiveFullSurahNo(null);
    setActiveQueueSurahNo(queue.surahNo);
    setActiveTrack(track);
    setIsAudioPlaying(true);
    updateMediaSessionMetadata({
      title: track.title,
      artist: qariProfile.name,
    });
    setMediaSessionPlaybackState("playing");

    const nextAyat = queue.ayahs[queue.index + 1];
    const nextUrl = nextAyat?.audio?.[qariId] ?? nextAyat?.audio?.["05"];
    if (nextUrl) {
      const pre = new Audio(nextUrl);
      pre.preload = "auto";
      preloadRef.current = pre;
    }

    audio.onended = () => {
      const currentQ = queueRef.current;
      if (!currentQ) {
        setIsAudioPlaying(false);
        setMediaSessionPlaybackState("paused");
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
        setMediaSessionPlaybackState("none");
      }
    };

    audio.onerror = () => {
      setIsAudioPlaying(false);
      setMediaSessionPlaybackState("paused");
    };
    audio.play().catch(() => {
      setIsAudioPlaying(false);
      setMediaSessionPlaybackState("paused");
    });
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
      if (
        activeTrack?.key === track.key &&
        activeTrack?.url === track.url &&
        audioRef.current
      ) {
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
    [activeTrack?.key, activeTrack?.url, isAudioPlaying],
  );

  const playFullSurah = useCallback(
    (surah: SurahSummary, qariOverride?: QariId, seekSec = 0) => {
      const qariId = qariOverride ?? selectedQariIdRef.current;
      const url = surah.audioFull?.[qariId] ?? surah.audioFull?.["05"];
      if (!url) return;

      queueRef.current = null;
      setActiveQueueSurahNo(null);
      if (audioRef.current) {
        audioRef.current.pause();
      }

      const qariProfile = getQariById(qariId);
      const track: AudioTrack = {
        key: `full:${surah.nomor}:${qariId}`,
        title: `QS ${surah.namaLatin}`,
        subtitle: qariProfile.name,
        url,
      };

      const audio = new Audio(url);
      audio.playbackRate = playbackRateRef.current;
      audio.muted = isMutedRef.current;
      audioRef.current = audio;

      setActiveFullSurahNo(surah.nomor);
      setActiveTrack(track);
      setAudioCurrentTime(seekSec);
      setAudioDuration(0);
      setIsAudioPlaying(true);

      updateMediaSessionMetadata({
        title: `QS ${surah.namaLatin} (${surah.arti})`,
        artist: qariProfile.name,
      });
      setMediaSessionPlaybackState("playing");

      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration)) {
          setAudioDuration(audio.duration);
          if (seekSec > 0 && seekSec < audio.duration) {
            audio.currentTime = seekSec;
          }
        }
      };

      audio.ontimeupdate = () => {
        setAudioCurrentTime(audio.currentTime);
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setAudioDuration(audio.duration);
        }
      };

      audio.onended = () => {
        if (repeatSurahRef.current) {
          audio.currentTime = 0;
          audio.play().catch(() => setIsAudioPlaying(false));
          return;
        }
        const list = surahListRef.current;
        const idx = list.findIndex((s) => s.nomor === surah.nomor);
        if (idx >= 0 && idx + 1 < list.length) {
          playFullSurahRef.current?.(list[idx + 1]);
        } else {
          setIsAudioPlaying(false);
          setMediaSessionPlaybackState("paused");
        }
      };

      audio.onerror = () => {
        setIsAudioPlaying(false);
        setMediaSessionPlaybackState("paused");
      };

      audio.play().catch(() => {
        setIsAudioPlaying(false);
        setMediaSessionPlaybackState("paused");
      });
    },
    [],
  );

  useEffect(() => {
    playFullSurahRef.current = playFullSurah;
  }, [playFullSurah]);

  const handleToggleFullSurahPlayPause = useCallback(() => {
    if (!audioRef.current) {
      const target =
        surahList.find((s) => s.nomor === activeFullSurahNo) ?? surahList[0];
      if (target) playFullSurah(target);
      return;
    }
    if (isAudioPlaying) {
      audioRef.current.pause();
      setIsAudioPlaying(false);
      setMediaSessionPlaybackState("paused");
    } else {
      audioRef.current.play().catch(() => setIsAudioPlaying(false));
      setIsAudioPlaying(true);
      setMediaSessionPlaybackState("playing");
    }
  }, [activeFullSurahNo, isAudioPlaying, playFullSurah, surahList]);

  const handleNextFullSurah = useCallback(() => {
    if (surahList.length === 0) return;
    const currentIdx = surahList.findIndex(
      (s) => s.nomor === (activeFullSurahNo ?? 1),
    );
    const nextIdx = currentIdx >= 0 ? (currentIdx + 1) % surahList.length : 0;
    playFullSurah(surahList[nextIdx]);
  }, [activeFullSurahNo, playFullSurah, surahList]);

  const handlePrevFullSurah = useCallback(() => {
    if (surahList.length === 0) return;
    const currentIdx = surahList.findIndex(
      (s) => s.nomor === (activeFullSurahNo ?? 1),
    );
    const prevIdx =
      currentIdx >= 0
        ? (currentIdx - 1 + surahList.length) % surahList.length
        : 0;
    playFullSurah(surahList[prevIdx]);
  }, [activeFullSurahNo, playFullSurah, surahList]);

  const handleSeekAudio = useCallback((seconds: number) => {
    if (!audioRef.current || !Number.isFinite(seconds)) return;
    const clamped = Math.max(0, Math.min(audioRef.current.duration || seconds, seconds));
    audioRef.current.currentTime = clamped;
    setAudioCurrentTime(clamped);
  }, []);

  const handleSelectQari = useCallback(
    (qariId: QariId) => {
      setSelectedQariId(qariId);
      if (activeFullSurahNo !== null) {
        const currentSurah = surahListRef.current.find(
          (s) => s.nomor === activeFullSurahNo,
        );
        if (currentSurah) {
          const resumeTime = audioRef.current?.currentTime ?? 0;
          playFullSurah(currentSurah, qariId, resumeTime);
        }
      }
    },
    [activeFullSurahNo, playFullSurah],
  );

  // Wire OS Lock Screen / Media Session handlers
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
      return;
    }
    try {
      navigator.mediaSession.setActionHandler("play", () => {
        audioRef.current?.play().catch(() => {});
        setIsAudioPlaying(true);
        setMediaSessionPlaybackState("playing");
      });
      navigator.mediaSession.setActionHandler("pause", () => {
        audioRef.current?.pause();
        setIsAudioPlaying(false);
        setMediaSessionPlaybackState("paused");
      });
      navigator.mediaSession.setActionHandler("previoustrack", () => {
        if (activeFullSurahNo !== null) handlePrevFullSurah();
      });
      navigator.mediaSession.setActionHandler("nexttrack", () => {
        if (activeFullSurahNo !== null) handleNextFullSurah();
      });
    } catch {
      // Ignore unsupported MediaSession action handlers
    }
  }, [activeFullSurahNo, handleNextFullSurah, handlePrevFullSurah]);

  const handleStopAudio = useCallback(() => {
    queueRef.current = null;
    setActiveQueueSurahNo(null);
    setActiveFullSurahNo(null);
    setAudioCurrentTime(0);
    setAudioDuration(0);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setActiveTrack(null);
    setIsAudioPlaying(false);
    setMediaSessionPlaybackState("none");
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
                data-testid="tab-quran"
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
                data-testid="tab-audio"
                onClick={() => setMode("AUDIO")}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-all duration-300 ${
                  mode === "AUDIO"
                    ? "bg-[var(--bg-paper)] text-[var(--accent-emerald)] shadow-xs ring-1 ring-[var(--border-ornament)]/50"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Headphones className="h-3.5 w-3.5" />
                <span>Murottal</span>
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
                    onClick={() =>
                      activeFullSurahNo !== null
                        ? handleToggleFullSurahPlayPause()
                        : handleToggleAudio(activeTrack)
                    }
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
                  onClick={handleEnterZenMode}
                  title="Mode Tenang — layar penuh & cegah layar redup untuk khusyuk"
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

      {/* Floating Subtle Exit Pill & DND Reminder in Mode Tenang */}
      {zenMode && (
        <>
          <button
            type="button"
            onClick={handleExitZenMode}
            className="fixed top-3 right-4 z-50 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-soft)] bg-[var(--bg-paper)]/85 px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] shadow-sm backdrop-blur-md transition-all duration-300 hover:bg-[var(--bg-paper)] hover:text-[var(--text-primary)]"
          >
            <Minimize2 className="h-3 w-3 text-[var(--accent-emerald)]" />
            <span>Keluar Mode Tenang (Esc)</span>
          </button>
          {showDndTip && (
            <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[var(--border-soft)] bg-[var(--bg-paper)]/90 px-4 py-1.5 text-[11px] text-[var(--text-secondary)] shadow-sm backdrop-blur-md">
              Layar penuh &amp; Wake Lock aktif · Aktifkan Mode Jangan Ganggu (DND) perangkat untuk kekhusyukan penuh
            </div>
          )}
        </>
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
            atmosphere={atmosphere}
            selectedQariId={selectedQariId}
            zenMode={zenMode}
          />
        ) : mode === "QURAN" ? (
          <FullQuranReader
            key={`quran-${readerInitialSurahNo}`}
            initialSurahNo={readerInitialSurahNo}
            selectedQariId={selectedQariId}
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
        ) : mode === "AUDIO" ? (
          <MurottalAudioStudio
            surahList={surahList}
            listLoading={surahListLoading}
            listError={surahListError}
            activeSurahNo={activeFullSurahNo}
            isAudioPlaying={isAudioPlaying}
            currentTimeSec={audioCurrentTime}
            durationSec={audioDuration}
            playbackRate={playbackRate}
            isMuted={isMuted}
            repeatSurah={repeatSurah}
            selectedQariId={selectedQariId}
            onSelectQari={handleSelectQari}
            onPlaySurah={(surah) => playFullSurah(surah)}
            onTogglePlayPause={handleToggleFullSurahPlayPause}
            onNextSurah={handleNextFullSurah}
            onPrevSurah={handlePrevFullSurah}
            onSeekTo={handleSeekAudio}
            onChangePlaybackRate={setPlaybackRate}
            onToggleMute={() => setIsMuted((prev) => !prev)}
            onToggleRepeatSurah={() => setRepeatSurah((prev) => !prev)}
            onReadSurah={(surahNo) => {
              setZenMode(false);
              setReaderInitialSurahNo(surahNo);
              setMode("QURAN");
            }}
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
