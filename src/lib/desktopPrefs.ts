import {
  DEFAULT_DESKTOP_PREFS,
  type AdzanTriggerPayload,
  type DesktopNotificationPrefs,
} from "@/types/desktop";

export const DESKTOP_PREFS_STORAGE_KEY = "mushaf-tulis-notification-prefs-v1";

export function readLocalNotificationPrefs(): DesktopNotificationPrefs {
  if (typeof window === "undefined") {
    return {
      ...DEFAULT_DESKTOP_PREFS,
      enabledPrayers: { ...DEFAULT_DESKTOP_PREFS.enabledPrayers },
    };
  }
  try {
    const raw = localStorage.getItem(DESKTOP_PREFS_STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_DESKTOP_PREFS,
        enabledPrayers: { ...DEFAULT_DESKTOP_PREFS.enabledPrayers },
      };
    }
    const parsed = JSON.parse(raw) as Partial<DesktopNotificationPrefs>;
    return {
      ...DEFAULT_DESKTOP_PREFS,
      ...parsed,
      enabledPrayers: {
        ...DEFAULT_DESKTOP_PREFS.enabledPrayers,
        ...(parsed.enabledPrayers ?? {}),
      },
    };
  } catch {
    return {
      ...DEFAULT_DESKTOP_PREFS,
      enabledPrayers: { ...DEFAULT_DESKTOP_PREFS.enabledPrayers },
    };
  }
}

export function writeLocalNotificationPrefs(
  patch: Partial<DesktopNotificationPrefs>,
): DesktopNotificationPrefs {
  const current = readLocalNotificationPrefs();
  const next: DesktopNotificationPrefs = {
    ...current,
    ...patch,
    enabledPrayers: {
      ...current.enabledPrayers,
      ...(patch.enabledPrayers ?? {}),
    },
  };
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(DESKTOP_PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }
  return next;
}

export function resolveAdzanAudioUrl(payload: AdzanTriggerPayload): string | null {
  if (payload.soundMode === "silent") return null;
  if (payload.kind === "pre-reminder" || payload.soundMode === "chime") {
    return "/audio/reminder-chime.wav";
  }
  if (payload.prayerId === "subuh") {
    return "/audio/adzan-subuh.wav";
  }
  return "/audio/adzan-regular.wav";
}
