import type { PrayerStageId } from "@/types/prayer";

const AL_FATIHAH_AYAH_IDS = [1, 2, 3, 4, 5, 6, 7];
const AL_IKHLAS_AYAH_IDS = [6222, 6223, 6224, 6225];

export interface PrayerAudioHandle {
  stop: () => void;
}

function playAyahSequence(
  ayahIds: number[],
  onComplete: () => void,
): PrayerAudioHandle {
  let stopped = false;
  let currentAudio: HTMLAudioElement | null = null;
  let preloadAudio: HTMLAudioElement | null = null;

  const playAt = (idx: number) => {
    if (stopped) return;
    if (idx >= ayahIds.length) {
      onComplete();
      return;
    }

    const url = `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${ayahIds[idx]}.mp3`;
    const audio = new Audio(url);
    currentAudio = audio;

    if (idx + 1 < ayahIds.length) {
      const nextUrl = `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${ayahIds[idx + 1]}.mp3`;
      preloadAudio = new Audio(nextUrl);
      preloadAudio.preload = "auto";
    }

    audio.onended = () => {
      if (!stopped) playAt(idx + 1);
    };
    audio.onerror = () => {
      if (!stopped) onComplete();
    };
    audio.play().catch(() => {
      if (!stopped) onComplete();
    });
  };

  playAt(0);

  return {
    stop: () => {
      stopped = true;
      if (currentAudio) {
        currentAudio.pause();
        currentAudio.onended = null;
        currentAudio.onerror = null;
        currentAudio = null;
      }
      preloadAudio = null;
    },
  };
}

function speakArabicText(
  arabicText: string,
  fallbackMs: number,
  onComplete: () => void,
): PrayerAudioHandle {
  let stopped = false;
  let timerId: ReturnType<typeof setTimeout> | null = null;

  const finish = () => {
    if (stopped) return;
    stopped = true;
    if (timerId !== null) globalThis.clearTimeout(timerId);
    onComplete();
  };

  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    timerId = globalThis.setTimeout(finish, fallbackMs);
    return {
      stop: () => {
        stopped = true;
        if (timerId !== null) globalThis.clearTimeout(timerId);
      },
    };
  }

  try {
    window.speechSynthesis.cancel();
    const cleaned = arabicText.replace(/۝/g, "، ").trim();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = "ar-SA";
    utterance.rate = 0.85;
    utterance.pitch = 0.95;

    const voices = window.speechSynthesis.getVoices();
    const arabicVoice = voices.find((v) => v.lang.toLowerCase().startsWith("ar"));
    if (arabicVoice) {
      utterance.voice = arabicVoice;
    }

    utterance.onend = () => {
      timerId = globalThis.setTimeout(finish, 450);
    };
    utterance.onerror = () => {
      timerId = globalThis.setTimeout(finish, Math.min(fallbackMs, 2500));
    };

    // Safety ceiling in case speechSynthesis hangs silently on some OS configs
    timerId = globalThis.setTimeout(finish, Math.max(fallbackMs + 4000, 12000));
    window.speechSynthesis.speak(utterance);
  } catch {
    timerId = globalThis.setTimeout(finish, fallbackMs);
  }

  return {
    stop: () => {
      stopped = true;
      if (timerId !== null) globalThis.clearTimeout(timerId);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    },
  };
}

/**
 * Plays real Al-Afasy Murottal MP3s for Qur'anic stages (Al-Fatihah & Al-Ikhlas)
 * and Arabic recitation speech for Takbir/Dzikir/Tahiyat/Salam stages.
 */
export function playPrayerStageAudio(
  stageId: PrayerStageId,
  arabicText: string,
  fallbackDurationSec: number,
  onComplete: () => void,
): PrayerAudioHandle {
  const fallbackMs = Math.max(1500, Math.round(fallbackDurationSec * 1000));

  // Niat is silent in the heart, wait calmly before Takbiratul Ihram
  if (stageId === "niat-berdiri") {
    const timerId = window.setTimeout(onComplete, Math.min(fallbackMs, 2500));
    return {
      stop: () => window.clearTimeout(timerId),
    };
  }

  if (stageId === "bersedekap-alfatihah") {
    return playAyahSequence(AL_FATIHAH_AYAH_IDS, onComplete);
  }

  if (stageId === "surah-pendek") {
    return playAyahSequence(AL_IKHLAS_AYAH_IDS, onComplete);
  }

  return speakArabicText(arabicText, fallbackMs, onComplete);
}
