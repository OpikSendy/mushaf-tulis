"use client";

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowRight,
  Bell,
  BookMarked,
  BookOpen,
  CalendarDays,
  Compass,
  MapPin,
  PenTool,
  X,
} from "lucide-react";
import { SanctuarySelect } from "@/components/ui/SanctuarySelect";
import { DEFAULT_QIBLA_CITY, INDONESIAN_CITIES } from "@/data/indonesianCities";
import {
  getServerCityIdSnapshot,
  getSelectedCityIdSnapshot,
  setSelectedCityId,
  subscribeSelectedCity,
} from "@/lib/cityPreference";
import {
  computeDailyPrayerSchedule,
  computeMonthlyPrayerSchedule,
} from "@/lib/prayerTimes";
import type { ReadingAtmosphere } from "@/app/page";

export type HomeShortcutTarget = "MUSHAF" | "QURAN" | "WRITING" | "SHOLAT";

interface PrayerHomeDashboardProps {
  atmosphere: ReadingAtmosphere;
  onNavigateMode: (mode: HomeShortcutTarget) => void;
  onOpenNotificationSettings?: () => void;
}

const ARC_WIDTH = 720;
const ARC_HEIGHT = 114;
const ARC_P0 = { x: 0, y: 102 };
const ARC_P1 = { x: 360, y: -18 };
const ARC_P2 = { x: 720, y: 102 };

function evalArcPoint(t: number): { x: number; y: number } {
  const clamped = Math.max(0, Math.min(1, t));
  const u = 1 - clamped;
  return {
    x: u * u * ARC_P0.x + 2 * u * clamped * ARC_P1.x + clamped * clamped * ARC_P2.x,
    y: u * u * ARC_P0.y + 2 * u * clamped * ARC_P1.y + clamped * clamped * ARC_P2.y,
  };
}

function buildPartialArcPath(t: number): string {
  const clamped = Math.max(0.001, Math.min(1, t));
  const q0 = {
    x: (1 - clamped) * ARC_P0.x + clamped * ARC_P1.x,
    y: (1 - clamped) * ARC_P0.y + clamped * ARC_P1.y,
  };
  const end = evalArcPoint(clamped);
  return `M ${ARC_P0.x} ${ARC_P0.y} Q ${q0.x.toFixed(2)} ${q0.y.toFixed(2)} ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

const FULL_ARC_PATH = `M ${ARC_P0.x} ${ARC_P0.y} Q ${ARC_P1.x} ${ARC_P1.y} ${ARC_P2.x} ${ARC_P2.y}`;

const SHORTCUT_ITEMS: Array<{
  mode: HomeShortcutTarget;
  title: string;
  description: string;
  cta: string;
  accent: "gold" | "emerald";
  icon: typeof BookMarked;
}> = [
  {
    mode: "MUSHAF",
    title: "Mushaf Madinah",
    description: "Tampilan mushaf 15 baris autentik 2 halaman untuk tilawah khusyuk.",
    cta: "Buka Mushaf",
    accent: "gold",
    icon: BookMarked,
  },
  {
    mode: "QURAN",
    title: "114 Surah & Murottal",
    description: "Baca per surah lengkap dengan terjemahan dan antrean murottal.",
    cta: "Pilih Surah",
    accent: "emerald",
    icon: BookOpen,
  },
  {
    mode: "WRITING",
    title: "Nulis Sendiri",
    description: "Latihan menulis huruf & ayat Arab dengan evaluasi bentuk otomatis.",
    cta: "Mulai Menulis",
    accent: "gold",
    icon: PenTool,
  },
  {
    mode: "SHOLAT",
    title: "Sholat 3D & Kiblat",
    description: "Panduan 12 gerakan sholat 3D dengan audio Arab dan kompas kiblat.",
    cta: "Buka Panduan",
    accent: "emerald",
    icon: Compass,
  },
];

export function PrayerHomeDashboard({
  atmosphere,
  onNavigateMode,
  onOpenNotificationSettings,
}: PrayerHomeDashboardProps) {
  const selectedCityId = useSyncExternalStore(
    subscribeSelectedCity,
    getSelectedCityIdSnapshot,
    getServerCityIdSnapshot,
  );

  const selectedCity = useMemo(() => {
    return (
      INDONESIAN_CITIES.find((city) => city.id === selectedCityId) ?? DEFAULT_QIBLA_CITY
    );
  }, [selectedCityId]);

  const [now, setNow] = useState<Date | null>(null);
  const [showMonthlyModal, setShowMonthlyModal] = useState<boolean>(false);

  useEffect(() => {
    const syncTimer = window.setTimeout(() => setNow(new Date()), 0);
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => {
      window.clearTimeout(syncTimer);
      window.clearInterval(timer);
    };
  }, []);

  const schedule = useMemo(() => {
    if (!now) return null;
    return computeDailyPrayerSchedule(selectedCity.lat, selectedCity.lng, now);
  }, [selectedCity.lat, selectedCity.lng, now]);

  const monthlySchedule = useMemo(() => {
    if (!showMonthlyModal || !now || !schedule) return null;
    return computeMonthlyPrayerSchedule(
      selectedCity.lat,
      selectedCity.lng,
      now,
      schedule.timeZone,
    );
  }, [showMonthlyModal, selectedCity.lat, selectedCity.lng, now, schedule]);

  const targetSunArcT = schedule?.sunArcT ?? 0.04;
  const [animatedArcT, setAnimatedArcT] = useState<number>(0.04);
  const animatedArcTRef = useRef<number>(0.04);

  useEffect(() => {
    if (!schedule) return;
    const fromT = animatedArcTRef.current;
    const toT = targetSunArcT;
    const diff = Math.abs(toT - fromT);
    if (diff < 0.0001) return;

    // Smoothly sweep strictly along the quadratic Bezier path when mounting or switching city
    const durationMs = diff < 0.01 ? 220 : Math.min(1150, Math.max(360, diff * 1350));
    const startTime = performance.now();
    let rafId = 0;

    const tick = (nowMs: number) => {
      const elapsed = nowMs - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextT = fromT + (toT - fromT) * eased;
      animatedArcTRef.current = nextT;
      setAnimatedArcT(nextT);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [schedule, targetSunArcT]);

  const sunPoint = useMemo(() => evalArcPoint(animatedArcT), [animatedArcT]);
  const passedArcPath = useMemo(
    () => buildPartialArcPath(animatedArcT),
    [animatedArcT],
  );

  const cityOptions = useMemo(
    () =>
      INDONESIAN_CITIES.map((city) => ({
        value: city.id,
        label: `Kota ${city.name}`,
        subLabel: city.province,
      })),
    [],
  );

  const isNightTheme = atmosphere === "night";

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-6">
        {/* Hero Prayer Times + Animated Sun-Arc Card */}
        <section
          aria-label="Jadwal Waktu Sholat"
          data-testid="prayer-hero-card"
          className="rounded-3xl border border-[var(--border-soft)] bg-[var(--bg-paper)] p-5 shadow-sm transition-colors duration-500 sm:p-8"
        >
          <div className="grid grid-cols-1 items-center gap-7 lg:grid-cols-[270px_1fr] lg:gap-10">
            {/* Left Column: City Selector, Date, Countdown, Full Schedule Link */}
            <div className="flex flex-col items-start justify-between gap-5">
              <div className="space-y-1.5">
                <SanctuarySelect
                  ariaLabel="Pilih Kota Waktu Sholat"
                  dataTestId="home-city-select"
                  value={selectedCity.id}
                  onChange={setSelectedCityId}
                  options={cityOptions}
                  searchable
                  searchPlaceholder="Cari kota..."
                  variant="ghost"
                  leadingIcon={
                    <MapPin className="h-4 w-4 shrink-0 text-[var(--accent-emerald)]" />
                  }
                  triggerClassName="-ml-2"
                  menuClassName="w-64"
                />

                <p className="text-xs text-[var(--text-muted)] sm:text-[13px]">
                  {schedule ? (
                    <>
                      {schedule.gregorianLabel}
                      {schedule.hijriLabel ? ` · ${schedule.hijriLabel}` : ""}
                    </>
                  ) : (
                    "Memuat kalender..."
                  )}
                </p>
              </div>

              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold tracking-[0.14em] text-[var(--text-muted)] uppercase">
                    {schedule ? `Menuju ${schedule.nextPrayer.label}` : "Menuju Sholat"}
                  </span>
                  {schedule?.nextPrayer.isTomorrow && (
                    <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                      Besok
                    </span>
                  )}
                </div>
                <p
                  data-testid="prayer-countdown"
                  className="font-mono text-3xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums sm:text-[40px] sm:leading-none"
                >
                  {schedule ? schedule.nextPrayer.countdownText : "--:--:--"}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <button
                  type="button"
                  data-testid="open-monthly-schedule"
                  onClick={() => setShowMonthlyModal(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-emerald)] transition-opacity hover:opacity-80"
                >
                  <span>Lihat jadwal lengkap</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>

                {onOpenNotificationSettings && (
                  <button
                    type="button"
                    data-testid="open-notification-settings"
                    onClick={onOpenNotificationSettings}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--border-ornament)] hover:text-[var(--accent-emerald)]"
                  >
                    <Bell className="h-3.5 w-3.5 text-[var(--accent-emerald)]" />
                    <span>Pengingat &amp; Adzan</span>
                  </button>
                )}
              </div>
            </div>

            {/* Right Column: Animated Sun-Arc + 6 Prayer Columns */}
            <div className="flex flex-col gap-4">
              {/* Sun-Arc Canvas */}
              <div
                className={`relative overflow-hidden rounded-2xl border border-[var(--border-soft)]/70 ${
                  isNightTheme
                    ? "bg-gradient-to-b from-[#232D26] via-[#1B241E] to-[#171F1A]"
                    : schedule?.isNight
                      ? "bg-gradient-to-b from-[#ECE6D8] via-[#F5EFE2] to-[#E6EFEA]/70"
                      : "bg-gradient-to-b from-[#F5E1C8]/75 via-[#FAF2E4]/60 to-[#E8F0EA]/65"
                }`}
              >
                <svg
                  viewBox={`0 0 ${ARC_WIDTH} ${ARC_HEIGHT}`}
                  className="block aspect-[720/114] w-full max-h-32"
                  aria-hidden="true"
                >
                  <defs>
                    <radialGradient id="sunOrbGlow" cx="50%" cy="50%" r="50%">
                      <stop
                        offset="0%"
                        stopColor={schedule?.isNight ? "#E5C17B" : "#F59E0B"}
                        stopOpacity="0.45"
                      />
                      <stop
                        offset="65%"
                        stopColor={schedule?.isNight ? "#C9A66B" : "#FBBF24"}
                        stopOpacity="0.16"
                      />
                      <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                    </radialGradient>
                    <radialGradient id="sunOrbCore" cx="38%" cy="35%" r="65%">
                      <stop
                        offset="0%"
                        stopColor={schedule?.isNight ? "#FFF4D6" : "#FEF08A"}
                      />
                      <stop
                        offset="55%"
                        stopColor={schedule?.isNight ? "#D6B06A" : "#FBBF24"}
                      />
                      <stop
                        offset="100%"
                        stopColor={schedule?.isNight ? "#A8813E" : "#D97706"}
                      />
                    </radialGradient>
                  </defs>

                  {/* Subtle Horizon Line */}
                  <line
                    x1="0"
                    y1={ARC_P0.y}
                    x2={ARC_WIDTH}
                    y2={ARC_P0.y}
                    stroke="var(--border-soft)"
                    strokeWidth="1"
                    strokeOpacity="0.7"
                  />

                  {/* Future Dotted Arc */}
                  <path
                    d={FULL_ARC_PATH}
                    fill="none"
                    stroke="var(--text-muted)"
                    strokeOpacity="0.32"
                    strokeWidth="1.6"
                    strokeDasharray="3 5"
                  />

                  {/* Passed Solid Golden Arc */}
                  <path
                    d={passedArcPath}
                    fill="none"
                    stroke={isNightTheme ? "#C9A66B" : "#C68B3C"}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />

                  {/* 6 Prayer Milestone Dots */}
                  {schedule &&
                    now &&
                    schedule.slots.map((slot) => {
                      const pt = evalArcPoint(slot.arcT);
                      const isPassed =
                        slot.time.getTime() <= now.getTime() &&
                        animatedArcT + 0.005 >= slot.arcT;
                      const isNext =
                        !schedule.nextPrayer.isTomorrow &&
                        schedule.nextPrayer.id === slot.id;

                      return (
                        <g key={slot.id}>
                          {isNext && (
                            <circle
                              cx={pt.x}
                              cy={pt.y}
                              r={7.5}
                              fill="var(--accent-emerald)"
                              fillOpacity={0.22}
                              className="animate-pulse"
                            />
                          )}
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={isNext ? 4.2 : 3}
                            fill={
                              isNext
                                ? "var(--accent-emerald)"
                                : isPassed
                                  ? isNightTheme
                                    ? "#C9A66B"
                                    : "#C68B3C"
                                  : "var(--text-muted)"
                            }
                            fillOpacity={isNext || isPassed ? 1 : 0.45}
                          />
                        </g>
                      );
                    })}

                  {/* Animated Sun / Moon Orb (moves strictly along Bezier curve) */}
                  <g
                    transform={`translate(${sunPoint.x.toFixed(2)}, ${sunPoint.y.toFixed(2)})`}
                  >
                    <circle r="22" fill="url(#sunOrbGlow)" />
                    <circle
                      r="8.5"
                      fill="url(#sunOrbCore)"
                      stroke={schedule?.isNight ? "#F3E4BC" : "#FFFBEB"}
                      strokeOpacity="0.65"
                      strokeWidth="1.2"
                    />
                  </g>
                </svg>
              </div>

              {/* 6 Prayer Time Columns */}
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 sm:gap-2.5">
                {schedule && now
                  ? schedule.slots.map((slot) => {
                      const isNext =
                        (!schedule.nextPrayer.isTomorrow &&
                          schedule.nextPrayer.id === slot.id) ||
                        (schedule.nextPrayer.isTomorrow && slot.id === "subuh");
                      const isPassed =
                        !schedule.nextPrayer.isTomorrow &&
                        slot.time.getTime() <= now.getTime();

                      return (
                        <div
                          key={slot.id}
                          data-testid={`prayer-slot-${slot.id}`}
                          className={`flex flex-col items-center justify-center rounded-2xl px-2 py-3 text-center transition-all duration-300 ${
                            isNext
                              ? "bg-[var(--bg-accent-soft)] ring-1 ring-[var(--accent-emerald)]/30 shadow-xs"
                              : "bg-transparent"
                          }`}
                        >
                          <span
                            className={`text-xs font-medium ${
                              isNext
                                ? "font-semibold text-[var(--accent-emerald)]"
                                : isPassed
                                  ? "text-[var(--text-muted)]"
                                  : "text-[var(--text-secondary)]"
                            }`}
                          >
                            {slot.label}
                          </span>
                          <span
                            className={`mt-1 font-mono text-base font-bold tabular-nums sm:text-lg ${
                              isNext
                                ? "text-[var(--accent-emerald)]"
                                : isPassed
                                  ? "text-[var(--text-muted)]"
                                  : "text-[var(--text-primary)]"
                            }`}
                          >
                            {slot.formattedTime}
                          </span>
                          {isNext && (
                            <span className="mt-1 text-[10px] font-semibold tracking-wide text-[var(--accent-emerald)]">
                              Berikutnya
                            </span>
                          )}
                        </div>
                      );
                    })
                  : ["Subuh", "Terbit", "Dzuhur", "Ashar", "Maghrib", "Isya"].map(
                      (label) => (
                        <div
                          key={label}
                          className="flex flex-col items-center justify-center rounded-2xl px-2 py-3 text-center"
                        >
                          <span className="text-xs font-medium text-[var(--text-muted)]">
                            {label}
                          </span>
                          <span className="mt-1 font-mono text-base font-bold text-[var(--text-muted)] sm:text-lg">
                            --:--
                          </span>
                        </div>
                      ),
                    )}
              </div>
            </div>
          </div>
        </section>

        {/* Clean Shortcut Cards to Core App Features */}
        <section aria-label="Pintasan Fitur Utama" className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-semibold tracking-[0.12em] text-[var(--text-muted)] uppercase">
              Ruang Ibadah &amp; Belajar
            </h2>
            <span className="font-mono text-[11px] text-[var(--text-muted)]">
              Standar Kemenag RI · {selectedCity.province}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {SHORTCUT_ITEMS.map((item) => {
              const Icon = item.icon;
              const isGold = item.accent === "gold";
              return (
                <button
                  key={item.mode}
                  type="button"
                  data-testid={`shortcut-${item.mode.toLowerCase()}`}
                  onClick={() => onNavigateMode(item.mode)}
                  className="group flex flex-col justify-between rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-paper)] p-5 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-[var(--border-ornament)] hover:shadow-sm"
                >
                  <div>
                    <div
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-soft)] ${
                        isGold
                          ? "bg-[var(--bg-muted)] text-[var(--accent-gold)]"
                          : "bg-[var(--bg-accent-soft)] text-[var(--accent-emerald)]"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-3.5 text-sm font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {item.description}
                    </p>
                  </div>

                  <div
                    className={`mt-4 inline-flex items-center gap-1.5 text-xs font-semibold ${
                      isGold
                        ? "text-[var(--accent-gold)]"
                        : "text-[var(--accent-emerald)]"
                    }`}
                  >
                    <span>{item.cta}</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1" />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Monthly Prayer Schedule Modal */}
      {showMonthlyModal && monthlySchedule && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Jadwal Sholat Bulanan"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setShowMonthlyModal(false)}
        >
          <div
            className="flex max-h-[84vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-[var(--border-soft)] bg-[var(--bg-paper)] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-soft)] px-5 py-4 sm:px-6">
              <div className="flex items-center gap-2.5">
                <CalendarDays className="h-5 w-5 text-[var(--accent-emerald)]" />
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)] sm:text-base">
                    Jadwal Sholat Kota {selectedCity.name} — {monthlySchedule.monthTitle}
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Perhitungan astronomis standar Kemenag RI (Subuh 20°, Isya 18°, Ihtiyat +2 menit)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMonthlyModal(false)}
                aria-label="Tutup jadwal bulanan"
                className="rounded-xl p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto px-4 py-3 sm:px-6">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-[var(--bg-paper)] text-[11px] font-semibold text-[var(--text-muted)] uppercase">
                  <tr className="border-b border-[var(--border-soft)]">
                    <th className="py-2.5 pr-3">Tanggal</th>
                    <th className="px-2 py-2.5 text-center">Subuh</th>
                    <th className="px-2 py-2.5 text-center">Terbit</th>
                    <th className="px-2 py-2.5 text-center">Dzuhur</th>
                    <th className="px-2 py-2.5 text-center">Ashar</th>
                    <th className="px-2 py-2.5 text-center">Maghrib</th>
                    <th className="px-2 py-2.5 text-center">Isya</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-soft)]/60 font-mono tabular-nums">
                  {monthlySchedule.rows.map((row) => (
                    <tr
                      key={row.day}
                      className={
                        row.isToday
                          ? "bg-[var(--bg-accent-soft)] font-semibold text-[var(--accent-emerald)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]/50"
                      }
                    >
                      <td className="py-2 pr-3 font-sans text-xs">{row.dateLabel}</td>
                      <td className="px-2 py-2 text-center">{row.subuh}</td>
                      <td className="px-2 py-2 text-center">{row.terbit}</td>
                      <td className="px-2 py-2 text-center">{row.dzuhur}</td>
                      <td className="px-2 py-2 text-center">{row.ashar}</td>
                      <td className="px-2 py-2 text-center">{row.maghrib}</td>
                      <td className="px-2 py-2 text-center">{row.isya}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
