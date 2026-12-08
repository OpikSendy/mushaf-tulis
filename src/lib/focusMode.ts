export async function enterFullscreenSafe(): Promise<boolean> {
  if (typeof document === "undefined") return false;
  const el = document.documentElement;
  if (!el.requestFullscreen || document.fullscreenElement) {
    return Boolean(document.fullscreenElement);
  }
  try {
    await el.requestFullscreen();
    return true;
  } catch {
    return false;
  }
}

export async function exitFullscreenSafe(): Promise<void> {
  if (typeof document === "undefined" || !document.fullscreenElement) return;
  try {
    await document.exitFullscreen();
  } catch {
    // Ignore exit errors
  }
}

export interface WakeLockHandle {
  release: () => Promise<void>;
}

export async function requestScreenWakeLock(): Promise<WakeLockHandle | null> {
  if (typeof navigator === "undefined" || !("wakeLock" in navigator)) {
    return null;
  }
  try {
    const sentinel = await navigator.wakeLock.request("screen");
    return {
      release: async () => {
        try {
          await sentinel.release();
        } catch {
          // Ignore release errors
        }
      },
    };
  } catch {
    return null;
  }
}

export function updateMediaSessionMetadata(params: {
  title: string;
  artist: string;
  album?: string;
}): void {
  if (
    typeof navigator === "undefined" ||
    !("mediaSession" in navigator) ||
    typeof MediaMetadata === "undefined"
  ) {
    return;
  }
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: params.title,
      artist: params.artist,
      album: params.album ?? "Mushaf & Tulis · Sanctuary Audio",
    });
  } catch {
    // Ignore MediaMetadata errors on unsupported browsers
  }
}

export function setMediaSessionPlaybackState(
  state: "playing" | "paused" | "none",
): void {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
    return;
  }
  try {
    navigator.mediaSession.playbackState = state;
  } catch {
    // Ignore
  }
}
