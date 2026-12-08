import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from "adhan";

export type PrayerSlotId =
  | "subuh"
  | "terbit"
  | "dzuhur"
  | "ashar"
  | "maghrib"
  | "isya";

export interface PrayerSlotItem {
  id: PrayerSlotId;
  label: string;
  time: Date;
  formattedTime: string;
  arcT: number;
}

export interface NextPrayerCountdown {
  id: PrayerSlotId;
  label: string;
  time: Date;
  remainingMs: number;
  countdownText: string;
  isTomorrow: boolean;
}

export interface DailyPrayerSchedule {
  slots: PrayerSlotItem[];
  nextPrayer: NextPrayerCountdown;
  sunArcT: number;
  isNight: boolean;
  timeZone: string;
  gregorianLabel: string;
  hijriLabel: string;
}

export interface MonthlyPrayerRow {
  day: number;
  dateLabel: string;
  isToday: boolean;
  subuh: string;
  terbit: string;
  dzuhur: string;
  ashar: string;
  maghrib: string;
  isya: string;
}

/**
 * Horizontal parameter positions [0..1] along the sun-arc curve for the 6 daily milestones.
 * Matches the visual balance of Subuh -> Terbit -> Dzuhur -> Ashar -> Maghrib -> Isya.
 */
export const PRAYER_ARC_T_POSITIONS: readonly number[] = [
  0.09,
  0.254,
  0.418,
  0.582,
  0.746,
  0.91,
] as const;

export function getIndonesianTimeZoneForLng(lng: number): string {
  if (lng >= 131.5) return "Asia/Jayapura";
  if (lng >= 115.0) return "Asia/Makassar";
  return "Asia/Jakarta";
}

function createKemenagParams() {
  const params = CalculationMethod.Singapore();
  params.fajrAngle = 20;
  params.ishaAngle = 18;
  params.madhab = Madhab.Shafi;
  // Standard Kemenag RI ihtiyat (+2 minutes on fardhu prayers)
  params.adjustments = {
    fajr: 2,
    sunrise: 0,
    dhuhr: 2,
    asr: 2,
    maghrib: 2,
    isha: 2,
  };
  return params;
}

export function formatTimeInZone(date: Date, timeZone: string): string {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
  });
  return formatter.format(date);
}

export function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return [hours, minutes, seconds]
    .map((unit) => String(unit).padStart(2, "0"))
    .join(":");
}

export function formatGregorianAndHijri(
  date: Date,
  timeZone: string,
): { gregorianLabel: string; hijriLabel: string } {
  const gregorianLabel = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone,
  }).format(date);

  let hijriLabel = "";
  try {
    const rawHijri = new Intl.DateTimeFormat("id-ID-u-ca-islamic-umalqura", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone,
    }).format(date);
    hijriLabel = rawHijri.replace(/\s*AH$/i, " H");
    if (!hijriLabel.endsWith("H")) {
      hijriLabel = `${hijriLabel} H`;
    }
  } catch {
    hijriLabel = "";
  }

  return { gregorianLabel, hijriLabel };
}

function getLocalCalendarParts(
  date: Date,
  timeZone: string,
): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).formatToParts(date);

  const year = Number(parts.find((p) => p.type === "year")?.value ?? date.getFullYear());
  const month = Number(parts.find((p) => p.type === "month")?.value ?? date.getMonth() + 1);
  const day = Number(parts.find((p) => p.type === "day")?.value ?? date.getDate());
  return { year, month, day };
}

function buildSlotsForLocalDate(
  coords: Coordinates,
  localYear: number,
  localMonth: number,
  localDay: number,
  timeZone: string,
): PrayerSlotItem[] {
  // Use noon UTC for the calendar date so adhan calculates the exact solar day
  const calcDate = new Date(Date.UTC(localYear, localMonth - 1, localDay, 12, 0, 0));
  const times = new PrayerTimes(coords, calcDate, createKemenagParams());

  const raw: Array<{ id: PrayerSlotId; label: string; time: Date }> = [
    { id: "subuh", label: "Subuh", time: times.fajr },
    { id: "terbit", label: "Terbit", time: times.sunrise },
    { id: "dzuhur", label: "Dzuhur", time: times.dhuhr },
    { id: "ashar", label: "Ashar", time: times.asr },
    { id: "maghrib", label: "Maghrib", time: times.maghrib },
    { id: "isya", label: "Isya", time: times.isha },
  ];

  return raw.map((item, index) => ({
    ...item,
    formattedTime: formatTimeInZone(item.time, timeZone),
    arcT: PRAYER_ARC_T_POSITIONS[index],
  }));
}

export function computeDailyPrayerSchedule(
  lat: number,
  lng: number,
  now: Date = new Date(),
  explicitTimeZone?: string,
): DailyPrayerSchedule {
  const timeZone = explicitTimeZone ?? getIndonesianTimeZoneForLng(lng);
  const coords = new Coordinates(lat, lng);
  const { year, month, day } = getLocalCalendarParts(now, timeZone);

  const slots = buildSlotsForLocalDate(coords, year, month, day, timeZone);
  const nowMs = now.getTime();

  // Determine next prayer (excluding "terbit" for fardhu? Actually if before terbit, terbit can be shown or subuh->terbit->dzuhur.
  // In standard Indonesian schedules, Terbit is shown in the 6 slots and Dzuhur follows Terbit.)
  const nextSlot = slots.find((slot) => slot.time.getTime() > nowMs);

  let nextPrayer: NextPrayerCountdown;
  if (nextSlot) {
    const remainingMs = nextSlot.time.getTime() - nowMs;
    nextPrayer = {
      id: nextSlot.id,
      label: nextSlot.label,
      time: nextSlot.time,
      remainingMs,
      countdownText: formatCountdown(remainingMs),
      isTomorrow: false,
    };
  } else {
    const tomorrow = new Date(Date.UTC(year, month - 1, day + 1, 12, 0, 0));
    const tmrTimes = new PrayerTimes(coords, tomorrow, createKemenagParams());
    const remainingMs = Math.max(0, tmrTimes.fajr.getTime() - nowMs);
    nextPrayer = {
      id: "subuh",
      label: "Subuh",
      time: tmrTimes.fajr,
      remainingMs,
      countdownText: formatCountdown(remainingMs),
      isTomorrow: true,
    };
  }

  // Interpolate sun position along the 6-node arc
  const firstMs = slots[0].time.getTime();
  const lastMs = slots[slots.length - 1].time.getTime();
  let sunArcT = 0.02;
  let isNight = false;

  if (nowMs < firstMs) {
    sunArcT = 0.025;
    isNight = true;
  } else if (nowMs >= lastMs) {
    sunArcT = 0.975;
    isNight = true;
  } else {
    for (let i = 0; i < slots.length - 1; i++) {
      const startMs = slots[i].time.getTime();
      const endMs = slots[i + 1].time.getTime();
      if (nowMs >= startMs && nowMs <= endMs) {
        const span = Math.max(1, endMs - startMs);
        const frac = (nowMs - startMs) / span;
        sunArcT = slots[i].arcT + frac * (slots[i + 1].arcT - slots[i].arcT);
        break;
      }
    }
  }

  const { gregorianLabel, hijriLabel } = formatGregorianAndHijri(now, timeZone);

  return {
    slots,
    nextPrayer,
    sunArcT,
    isNight,
    timeZone,
    gregorianLabel,
    hijriLabel,
  };
}

export function computeMonthlyPrayerSchedule(
  lat: number,
  lng: number,
  now: Date = new Date(),
  explicitTimeZone?: string,
): { monthTitle: string; rows: MonthlyPrayerRow[] } {
  const timeZone = explicitTimeZone ?? getIndonesianTimeZoneForLng(lng);
  const coords = new Coordinates(lat, lng);
  const { year, month, day: todayDay } = getLocalCalendarParts(now, timeZone);

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthTitle = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));

  const rows: MonthlyPrayerRow[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const slots = buildSlotsForLocalDate(coords, year, month, d, timeZone);
    const dateLabel = new Intl.DateTimeFormat("id-ID", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(year, month - 1, d)));

    rows.push({
      day: d,
      dateLabel,
      isToday: d === todayDay,
      subuh: slots[0].formattedTime,
      terbit: slots[1].formattedTime,
      dzuhur: slots[2].formattedTime,
      ashar: slots[3].formattedTime,
      maghrib: slots[4].formattedTime,
      isya: slots[5].formattedTime,
    });
  }

  return { monthTitle, rows };
}
