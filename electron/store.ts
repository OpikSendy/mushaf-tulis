import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import type { DesktopNotificationPrefs } from "../src/types/desktop";

const DEFAULT_PREFS: DesktopNotificationPrefs = {
  cityId: "jakarta",
  autoLaunch: false,
  minimizeToTray: true,
  preReminderMinutes: 10,
  soundMode: "adzan",
  adzanVolume: 0.85,
  pauseMurottalOnAdzan: true,
  enabledPrayers: {
    subuh: true,
    dzuhur: true,
    ashar: true,
    maghrib: true,
    isya: true,
  },
};

export function getPrefsFilePath(userDataDir: string): string {
  return path.join(userDataDir, "preferences.json");
}

export function readDesktopPrefs(userDataDir: string): DesktopNotificationPrefs {
  const filePath = getPrefsFilePath(userDataDir);
  try {
    const raw = readFileSync(filePath, "utf-8");
    const parsed = JSON.parse(raw) as Partial<DesktopNotificationPrefs>;
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      enabledPrayers: {
        ...DEFAULT_PREFS.enabledPrayers,
        ...(parsed.enabledPrayers ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_PREFS, enabledPrayers: { ...DEFAULT_PREFS.enabledPrayers } };
  }
}

export function writeDesktopPrefs(
  userDataDir: string,
  patch: Partial<DesktopNotificationPrefs>,
): DesktopNotificationPrefs {
  const current = readDesktopPrefs(userDataDir);
  const next: DesktopNotificationPrefs = {
    ...current,
    ...patch,
    enabledPrayers: {
      ...current.enabledPrayers,
      ...(patch.enabledPrayers ?? {}),
    },
  };
  mkdirSync(userDataDir, { recursive: true });
  writeFileSync(getPrefsFilePath(userDataDir), JSON.stringify(next, null, 2), "utf-8");
  return next;
}
