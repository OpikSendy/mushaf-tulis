import type { PrayerStageId } from "@/types/prayer";

const AL_FATIHAH_AYAH_IDS = [1, 2, 3, 4, 5, 6, 7];
const AL_IKHLAS_AYAH_IDS = [6222, 6223, 6224, 6225];
const TRANSITION_PAUSE_MS = 800;

const LOCAL_STAGE_AUDIO: Partial<Record<PrayerStageId, string>> = {
  "takbiratul-ihram": "/audio/sholat/takbir.mp3",
  "doa-iftitah": "/audio/sholat/iftitah.mp3",
  rukuk: "/audio/sholat/rukuk.mp3",
  itidal: "/audio/sholat/itidal.mp3",
  "sujud-1": "/audio/sholat/sujud.mp3",
  "duduk-iftirasy": "/audio/sholat/iftirasy.mp3",
  "sujud-2": "/audio/sholat/sujud.mp3",
  "duduk-tawarruk": "/audio/sholat/tahiyat.mp3",
  salam: "/audio/sholat/salam.mp3",
};

export interface PrayerAudioHandle {
  stop: () => void;
}

function playUrlSequence(
  urls: string[],
  fallbackMs: number,
  onComplete: () => void,
): PrayerAudioHandle {
  let stopped = false;
  let currentAudio: HTMLAudioElement | null = null;
  let preloadAudio: HTMLAudioElement | null = null;
  let timerId: ReturnType<typeof setTimeout> | null = null;

  const finishWithPause = (delayMs: number) => {
    if (stopped) return;
    timerId = globalThis.setTimeout(() => {
      if (!stopped) onComplete();
    }, delayMs);
  };

  const playAt = (idx: number) => {
    if (stopped) return;
    if (idx >= urls.length) {
      finishWithPause(TRANSITION_PAUSE_MS);
      return;
    }

    const audio = new Audio(urls[idx]);
    currentAudio = audio;

    if (idx + 1 < urls.length) {
      preloadAudio = new Audio(urls[idx + 1]);
      preloadAudio.preload = "auto";
    }

    audio.onended = () => {
      if (!stopped) playAt(idx + 1);
    };
    audio.onerror = () => {
      if (!stopped) finishWithPause(Math.min(fallbackMs, 2000));
    };
    audio.play().catch(() => {
      if (!stopped) finishWithPause(Math.min(fallbackMs, 2000));
    });
  };

  playAt(0);

  return {
    stop: () => {
      stopped = true;
      if (timerId !== null) globalThis.clearTimeout(timerId);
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

/**
 * Plays real Al-Afasy Murottal MP3s for Qur'anic stages (Al-Fatihah & Al-Ikhlas)
 * and bundled Arabic Neural MP3 recitations for Takbir, Iftitah, Rukuk, I'tidal,
 * Sujud, Iftirasy, Tahiyat, and Salam, with a natural transition pause between stages.
 */
export function playPrayerStageAudio(
  stageId: PrayerStageId,
  _arabicText: string,
  fallbackDurationSec: number,
  onComplete: () => void,
): PrayerAudioHandle {
  const fallbackMs = Math.max(1500, Math.round(fallbackDurationSec * 1000));

  // Niat is silent in the heart, wait calmly before Takbiratul Ihram
  if (stageId === "niat-berdiri") {
    const timerId = globalThis.setTimeout(onComplete, Math.min(fallbackMs, 1800));
    return {
      stop: () => globalThis.clearTimeout(timerId),
    };
  }

  if (stageId === "bersedekap-alfatihah") {
    return playUrlSequence(
      AL_FATIHAH_AYAH_IDS.map(
        (id) => `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${id}.mp3`,
      ),
      fallbackMs,
      onComplete,
    );
  }

  if (stageId === "surah-pendek") {
    return playUrlSequence(
      AL_IKHLAS_AYAH_IDS.map(
        (id) => `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${id}.mp3`,
      ),
      fallbackMs,
      onComplete,
    );
  }

  const localUrl = LOCAL_STAGE_AUDIO[stageId];
  if (localUrl) {
    return playUrlSequence([localUrl], fallbackMs, onComplete);
  }

  const timerId = globalThis.setTimeout(onComplete, fallbackMs);
  return {
    stop: () => globalThis.clearTimeout(timerId),
  };
}
