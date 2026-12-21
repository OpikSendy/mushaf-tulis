import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from "adhan";
import type {
  AdzanTriggerPayload,
  DesktopNotificationPrefs,
  SchedulablePrayerId,
} from "../src/types/desktop";

export interface CityCoordEntry {
  id: string;
  name: string;
  lat: number;
  lng: number;
}

export const DESKTOP_CITIES: CityCoordEntry[] = [
  { id: "banda-aceh", name: "Banda Aceh", lat: 5.5483, lng: 95.3238 },
  { id: "medan", name: "Medan", lat: 3.5952, lng: 98.6722 },
  { id: "padang", name: "Padang", lat: -0.9471, lng: 100.4172 },
  { id: "palembang", name: "Palembang", lat: -2.9761, lng: 104.7754 },
  { id: "jakarta", name: "Jakarta", lat: -6.2088, lng: 106.8456 },
  { id: "bandung", name: "Bandung", lat: -6.9175, lng: 107.6191 },
  { id: "semarang", name: "Semarang", lat: -6.9667, lng: 110.4167 },
  { id: "yogyakarta", name: "Yogyakarta", lat: -7.7956, lng: 110.3695 },
  { id: "surabaya", name: "Surabaya", lat: -7.2575, lng: 112.7521 },
  { id: "denpasar", name: "Denpasar", lat: -8.6705, lng: 115.2126 },
  { id: "balikpapan", name: "Balikpapan", lat: -1.2379, lng: 116.8529 },
  { id: "makassar", name: "Makassar", lat: -5.1477, lng: 119.4327 },
  { id: "manado", name: "Manado", lat: 1.4748, lng: 124.8421 },
  { id: "jayapura", name: "Jayapura", lat: -2.5916, lng: 140.669 },
];

export interface ScheduledPrayerEvent {
  triggerAt: Date;
  payload: AdzanTriggerPayload;
}

export interface NextPrayerSummary {
  prayerId: SchedulablePrayerId;
  prayerLabel: string;
  formattedTime: string;
  countdownText: string;
  cityName: string;
}

function getTimeZoneForLng(lng: number): string {
  if (lng >= 131.5) return "Asia/Jayapura";
  if (lng >= 115.0) return "Asia/Makassar";
  return "Asia/Jakarta";
}

function createKemenagParams() {
  const params = CalculationMethod.Singapore();
  params.fajrAngle = 20;
  params.ishaAngle = 18;
  params.madhab = Madhab.Shafi;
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

function formatTime(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
  }).format(date);
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function resolveDesktopCity(cityId: string): CityCoordEntry {
  return DESKTOP_CITIES.find((c) => c.id === cityId) ?? DESKTOP_CITIES[4];
}

function getLocalDateParts(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).formatToParts(now);

  return {
    year: Number(parts.find((p) => p.type === "year")?.value ?? now.getFullYear()),
    month: Number(parts.find((p) => p.type === "month")?.value ?? now.getMonth() + 1),
    day: Number(parts.find((p) => p.type === "day")?.value ?? now.getDate()),
  };
}

function buildDayPrayers(
  city: CityCoordEntry,
  year: number,
  month: number,
  day: number,
  timeZone: string,
): Array<{ id: SchedulablePrayerId; label: string; time: Date; formattedTime: string }> {
  const coords = new Coordinates(city.lat, city.lng);
  const calcDate = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const times = new PrayerTimes(coords, calcDate, createKemenagParams());

  return [
    { id: "subuh", label: "Subuh", time: times.fajr, formattedTime: formatTime(times.fajr, timeZone) },
    { id: "dzuhur", label: "Dzuhur", time: times.dhuhr, formattedTime: formatTime(times.dhuhr, timeZone) },
    { id: "ashar", label: "Ashar", time: times.asr, formattedTime: formatTime(times.asr, timeZone) },
    { id: "maghrib", label: "Maghrib", time: times.maghrib, formattedTime: formatTime(times.maghrib, timeZone) },
    { id: "isya", label: "Isya", time: times.isha, formattedTime: formatTime(times.isha, timeZone) },
  ];
}

export function computeNextPrayerSummary(
  prefs: DesktopNotificationPrefs,
  now: Date = new Date(),
): NextPrayerSummary {
  const city = resolveDesktopCity(prefs.cityId);
  const tz = getTimeZoneForLng(city.lng);
  const { year, month, day } = getLocalDateParts(now, tz);
  const today = buildDayPrayers(city, year, month, day, tz);
  const nowMs = now.getTime();

  const nextToday = today.find((p) => p.time.getTime() > nowMs);
  if (nextToday) {
    return {
      prayerId: nextToday.id,
      prayerLabel: nextToday.label,
      formattedTime: nextToday.formattedTime,
      countdownText: formatCountdown(nextToday.time.getTime() - nowMs),
      cityName: city.name,
    };
  }

  const tmr = new Date(Date.UTC(year, month - 1, day + 1, 12, 0, 0));
  const tomorrow = buildDayPrayers(
    city,
    tmr.getUTCFullYear(),
    tmr.getUTCMonth() + 1,
    tmr.getUTCDate(),
    tz,
  );
  const subuhTmr = tomorrow[0];
  return {
    prayerId: subuhTmr.id,
    prayerLabel: subuhTmr.label,
    formattedTime: subuhTmr.formattedTime,
    countdownText: formatCountdown(subuhTmr.time.getTime() - nowMs),
    cityName: city.name,
  };
}

export function computeNextScheduledEvent(
  prefs: DesktopNotificationPrefs,
  now: Date = new Date(),
): ScheduledPrayerEvent | null {
  const city = resolveDesktopCity(prefs.cityId);
  const tz = getTimeZoneForLng(city.lng);
  const { year, month, day } = getLocalDateParts(now, tz);
  const tmr = new Date(Date.UTC(year, month - 1, day + 1, 12, 0, 0));

  const candidates = [
    ...buildDayPrayers(city, year, month, day, tz),
    ...buildDayPrayers(
      city,
      tmr.getUTCFullYear(),
      tmr.getUTCMonth() + 1,
      tmr.getUTCDate(),
      tz,
    ),
  ];

  const nowMs = now.getTime();
  const events: ScheduledPrayerEvent[] = [];

  for (const prayer of candidates) {
    if (!prefs.enabledPrayers[prayer.id]) continue;

    if (prefs.preReminderMinutes > 0) {
      const preMs = prayer.time.getTime() - prefs.preReminderMinutes * 60 * 1000;
      if (preMs > nowMs) {
        events.push({
          triggerAt: new Date(preMs),
          payload: {
            kind: "pre-reminder",
            prayerId: prayer.id,
            prayerLabel: prayer.label,
            cityName: city.name,
            formattedTime: prayer.formattedTime,
            soundMode: prefs.soundMode === "silent" ? "silent" : "chime",
            volume: prefs.adzanVolume,
          },
        });
      }
    }

    if (prayer.time.getTime() > nowMs) {
      events.push({
        triggerAt: prayer.time,
        payload: {
          kind: "adzan",
          prayerId: prayer.id,
          prayerLabel: prayer.label,
          cityName: city.name,
          formattedTime: prayer.formattedTime,
          soundMode: prefs.soundMode,
          volume: prefs.adzanVolume,
        },
      });
    }
  }

  events.sort((a, b) => a.triggerAt.getTime() - b.triggerAt.getTime());
  return events[0] ?? null;
}
