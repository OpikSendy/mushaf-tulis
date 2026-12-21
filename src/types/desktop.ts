export type AdzanSoundMode = "adzan" | "chime" | "silent";

export type SchedulablePrayerId =
  | "subuh"
  | "dzuhur"
  | "ashar"
  | "maghrib"
  | "isya";

export interface PrayerNotificationToggles {
  subuh: boolean;
  dzuhur: boolean;
  ashar: boolean;
  maghrib: boolean;
  isya: boolean;
}

export interface DesktopNotificationPrefs {
  cityId: string;
  autoLaunch: boolean;
  minimizeToTray: boolean;
  preReminderMinutes: 0 | 5 | 10 | 15;
  soundMode: AdzanSoundMode;
  adzanVolume: number;
  pauseMurottalOnAdzan: boolean;
  enabledPrayers: PrayerNotificationToggles;
}

export interface AdzanTriggerPayload {
  kind: "pre-reminder" | "adzan";
  prayerId: SchedulablePrayerId;
  prayerLabel: string;
  cityName: string;
  formattedTime: string;
  soundMode: AdzanSoundMode;
  volume: number;
}

export interface MurottalTrayState {
  isPlaying: boolean;
  title: string | null;
}

export type DesktopNavMode = "HOME" | "MUSHAF" | "QURAN" | "AUDIO" | "SHOLAT";

export interface MushafDesktopBridge {
  isDesktop: true;
  getPrefs: () => Promise<DesktopNotificationPrefs>;
  updatePrefs: (
    patch: Partial<DesktopNotificationPrefs>,
  ) => Promise<DesktopNotificationPrefs>;
  syncMurottalState: (state: MurottalTrayState) => void;
  testAdzan: (prayerId?: "dzuhur" | "subuh") => Promise<void>;
  stopAdzan: () => void;
  onAdzanTrigger: (
    handler: (payload: AdzanTriggerPayload) => void,
  ) => () => void;
  onAdzanStop: (handler: () => void) => () => void;
  onTrayToggleMurottal: (handler: () => void) => () => void;
  onNavigateMode: (handler: (mode: DesktopNavMode) => void) => () => void;
}

export const DEFAULT_DESKTOP_PREFS: DesktopNotificationPrefs = {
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

declare global {
  interface Window {
    mushafDesktop?: MushafDesktopBridge;
  }
}
