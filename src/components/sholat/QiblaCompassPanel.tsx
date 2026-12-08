"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  Crosshair,
  Loader2,
  MapPin,
  Navigation,
  Radio,
} from "lucide-react";
import { DEFAULT_QIBLA_CITY, INDONESIAN_CITIES } from "@/data/indonesianCities";
import {
  getSelectedCityIdSnapshot,
  getServerCityIdSnapshot,
  setSelectedCityId,
  subscribeSelectedCity,
} from "@/lib/cityPreference";
import {
  computeQiblaInfo,
  extractCompassHeading,
  KAABAH_LAT_DEG,
  KAABAH_LNG_DEG,
  normalizeAngleDiff,
  type CompassOrientationEventLike,
} from "@/lib/qibla";
import type { IndonesianCityPreset, QiblaInfo } from "@/types/prayer";

export interface QiblaLocationSummary {
  label: string;
  info: QiblaInfo;
}

export interface QiblaCompassPanelProps {
  onLocationSummaryChange?: (summary: QiblaLocationSummary) => void;
}

interface ActiveGpsCoords {
  lat: number;
  lng: number;
  accuracyMeters: number | null;
}

interface CompassTick {
  deg: number;
  isCardinal: boolean;
  isMajor: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const DIAL_CENTER = 160;
const OUTER_RING_RADIUS = 132;

const COMPASS_TICKS: CompassTick[] = Array.from({ length: 72 }, (_, idx) => {
  const deg = idx * 5;
  const isCardinal = deg % 90 === 0;
  const isMajor = deg % 30 === 0;
  const rad = ((deg - 90) * Math.PI) / 180;
  const innerR = isCardinal
    ? OUTER_RING_RADIUS - 14
    : isMajor
      ? OUTER_RING_RADIUS - 10
      : OUTER_RING_RADIUS - 5;

  return {
    deg,
    isCardinal,
    isMajor,
    x1: DIAL_CENTER + Math.cos(rad) * innerR,
    y1: DIAL_CENTER + Math.sin(rad) * innerR,
    x2: DIAL_CENTER + Math.cos(rad) * OUTER_RING_RADIUS,
    y2: DIAL_CENTER + Math.sin(rad) * OUTER_RING_RADIUS,
  };
});

const CARDINAL_MARKERS = [
  { label: "U", deg: 0, isNorth: true },
  { label: "T", deg: 90, isNorth: false },
  { label: "S", deg: 180, isNorth: false },
  { label: "B", deg: 270, isNorth: false },
] as const;

const DISTANCE_FORMATTER = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 0,
});

const subscribeNoop = () => () => {};

function getNeedsCompassPermissionSnapshot(): boolean {
  if (typeof window === "undefined" || typeof DeviceOrientationEvent === "undefined") {
    return false;
  }
  const orientationCtor = DeviceOrientationEvent as unknown as {
    requestPermission?: () => Promise<string>;
  };
  return typeof orientationCtor.requestPermission === "function";
}

function getServerCompassPermissionSnapshot(): boolean {
  return false;
}

function formatCoord(value: number, posHemisphere: string, negHemisphere: string): string {
  const hemisphere = value >= 0 ? posHemisphere : negHemisphere;
  return `${Math.abs(value).toFixed(4)}° ${hemisphere}`;
}

export function QiblaCompassPanel({ onLocationSummaryChange }: QiblaCompassPanelProps) {
  const selectedCityId = useSyncExternalStore(
    subscribeSelectedCity,
    getSelectedCityIdSnapshot,
    getServerCityIdSnapshot,
  );
  const [gpsCoords, setGpsCoords] = useState<ActiveGpsCoords | null>(null);
  const [isLocatingGps, setIsLocatingGps] = useState<boolean>(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  const needsIosPermission = useSyncExternalStore(
    subscribeNoop,
    getNeedsCompassPermissionSnapshot,
    getServerCompassPermissionSnapshot,
  );
  const [iosPermissionGranted, setIosPermissionGranted] = useState<boolean>(false);
  const [sensorNotice, setSensorNotice] = useState<string | null>(null);
  const [sensorHeading, setSensorHeading] = useState<number | null>(null);

  const hasAbsoluteLockRef = useRef<boolean>(false);

  const selectedCity: IndonesianCityPreset = useMemo(() => {
    return (
      INDONESIAN_CITIES.find((city) => city.id === selectedCityId) ?? DEFAULT_QIBLA_CITY
    );
  }, [selectedCityId]);

  const activeCoords = useMemo(() => {
    if (gpsCoords) {
      return { lat: gpsCoords.lat, lng: gpsCoords.lng, isGps: true };
    }
    return { lat: selectedCity.lat, lng: selectedCity.lng, isGps: false };
  }, [gpsCoords, selectedCity]);

  const qiblaInfo = useMemo(() => {
    return computeQiblaInfo(activeCoords.lat, activeCoords.lng);
  }, [activeCoords.lat, activeCoords.lng]);

  const locationLabel = useMemo(() => {
    return activeCoords.isGps
      ? `GPS Browser (${activeCoords.lat.toFixed(2)}°, ${activeCoords.lng.toFixed(2)}°)`
      : selectedCity.name;
  }, [activeCoords.isGps, activeCoords.lat, activeCoords.lng, selectedCity.name]);

  useEffect(() => {
    onLocationSummaryChange?.({
      label: locationLabel,
      info: qiblaInfo,
    });
  }, [locationLabel, qiblaInfo, onLocationSummaryChange]);

  const shouldAttachOrientationListeners = !needsIosPermission || iosPermissionGranted;

  useEffect(() => {
    if (!shouldAttachOrientationListeners || typeof window === "undefined") {
      return;
    }

    const handleOrientation = (event: DeviceOrientationEvent) => {
      const heading = extractCompassHeading(event);
      if (heading === null) {
        return;
      }

      const likeEvent = event as DeviceOrientationEvent & CompassOrientationEventLike;
      const isAbsoluteStream =
        event.type === "deviceorientationabsolute" ||
        event.absolute === true ||
        (typeof likeEvent.webkitCompassHeading === "number" &&
          Number.isFinite(likeEvent.webkitCompassHeading));

      if (isAbsoluteStream) {
        hasAbsoluteLockRef.current = true;
      } else if (hasAbsoluteLockRef.current) {
        return;
      }

      setSensorHeading(heading);
    };

    window.addEventListener("deviceorientationabsolute", handleOrientation as EventListener, true);
    window.addEventListener("deviceorientation", handleOrientation, true);

    return () => {
      window.removeEventListener(
        "deviceorientationabsolute",
        handleOrientation as EventListener,
        true,
      );
      window.removeEventListener("deviceorientation", handleOrientation, true);
    };
  }, [shouldAttachOrientationListeners]);

  const handleCityChange = useCallback((event: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedCityId(event.target.value);
    setGpsCoords(null);
    setGpsNotice(null);
  }, []);

  const handleRequestGps = useCallback(() => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsNotice(
        `GPS browser tidak tersedia di perangkat ini. Koordinat preset kota ${selectedCity.name} tetap digunakan.`,
      );
      return;
    }

    setIsLocatingGps(true);
    setGpsNotice(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setIsLocatingGps(false);
        setGpsCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracyMeters: Number.isFinite(position.coords.accuracy)
            ? position.coords.accuracy
            : null,
        });
        setGpsNotice(null);
      },
      (error) => {
        setIsLocatingGps(false);
        if (error.code === error.PERMISSION_DENIED) {
          setGpsNotice(
            `Izin lokasi GPS ditolak. Koordinat preset kota ${selectedCity.name} tetap digunakan.`,
          );
        } else if (error.code === error.TIMEOUT) {
          setGpsNotice(
            `Waktu pencarian GPS habis. Koordinat preset kota ${selectedCity.name} tetap digunakan.`,
          );
        } else {
          setGpsNotice(
            `Lokasi GPS belum dapat diakses saat ini. Koordinat preset kota ${selectedCity.name} tetap digunakan.`,
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      },
    );
  }, [selectedCity.name]);

  const handleRequestCompassPermission = useCallback(async () => {
    if (typeof DeviceOrientationEvent === "undefined") {
      setSensorNotice("Sensor orientasi perangkat tidak tersedia di browser ini.");
      return;
    }

    const orientationCtor = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<string>;
    };

    if (typeof orientationCtor.requestPermission !== "function") {
      setIosPermissionGranted(true);
      setSensorNotice(null);
      return;
    }

    try {
      const result = await orientationCtor.requestPermission();
      if (result === "granted") {
        setIosPermissionGranted(true);
        setSensorNotice(null);
      } else {
        setSensorNotice(
          "Izin sensor kompas ditolak. Kompas tetap dapat digunakan dalam Mode Statis Utara (0°).",
        );
      }
    } catch {
      setSensorNotice(
        "Sensor kompas iOS gagal diaktifkan. Kompas tetap dapat digunakan dalam Mode Statis Utara (0°).",
      );
    }
  }, []);

  const isSensorActive = sensorHeading !== null;
  const activeDialHeading = sensorHeading ?? 0;
  const angleDiff = normalizeAngleDiff(qiblaInfo.bearingDeg, activeDialHeading);
  const isAlignedToQibla = isSensorActive && Math.abs(angleDiff) <= 5;

  const formattedDistanceKm = DISTANCE_FORMATTER.format(Math.round(qiblaInfo.distanceKm));

  return (
    <section
      aria-label="Kompas Arah Kiblat"
      className="flex flex-col gap-4"
      data-testid="qibla-compass-panel"
    >
      {/* Location Source Controls */}
      <div className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-paper)] p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <MapPin className="h-4 w-4 text-[var(--accent-emerald)]" strokeWidth={1.7} aria-hidden="true" />
            <span>Sumber Lokasi Perhitungan</span>
          </div>
          {activeCoords.isGps ? (
            <span
              data-testid="qibla-gps-active-badge"
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-emerald)] ring-1 ring-[var(--border-ornament)]/60"
            >
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              <span>
                GPS Aktif
                {gpsCoords?.accuracyMeters !== null && gpsCoords?.accuracyMeters !== undefined
                  ? ` (±${Math.round(gpsCoords.accuracyMeters)} m)`
                  : ""}
              </span>
            </span>
          ) : (
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              Preset Kota: {selectedCity.province}
            </span>
          )}
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_auto]">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="qibla-city-select"
              className="text-[11px] font-medium text-[var(--text-secondary)]"
            >
              Pilih Kota Indonesia
            </label>
            <select
              id="qibla-city-select"
              data-testid="qibla-city-select"
              value={selectedCityId}
              onChange={handleCityChange}
              className="h-10 w-full rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--border-ornament)] focus:ring-2 focus:ring-[var(--border-ornament)]/30"
            >
              {INDONESIAN_CITIES.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name} ({city.province})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col justify-end">
            <button
              type="button"
              onClick={handleRequestGps}
              disabled={isLocatingGps}
              data-testid="qibla-gps-button"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-ornament)] bg-[var(--bg-accent-soft)] px-3.5 text-xs font-semibold text-[var(--accent-emerald)] transition-colors hover:bg-[var(--bg-muted)] disabled:cursor-wait disabled:opacity-70"
            >
              {isLocatingGps ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isLocatingGps ? "Mencari GPS..." : "Gunakan GPS Browser"}</span>
            </button>
          </div>
        </div>

        {gpsNotice && (
          <div
            role="status"
            data-testid="qibla-gps-notice"
            className="mt-3 flex items-start gap-2 rounded-xl border border-[var(--border-ornament)]/70 bg-[var(--bg-card)] px-3 py-2 text-xs text-[var(--text-secondary)]"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
            <span>{gpsNotice}</span>
          </div>
        )}
      </div>

      {/* Interactive Compass Dial Card */}
      <div className="rounded-2xl border border-[var(--border-ornament)]/80 bg-[var(--bg-paper)] p-4 shadow-xs sm:p-5">
        {/* Sensor Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-soft)] pb-3">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <Compass className="h-4 w-4 text-[var(--accent-gold)]" strokeWidth={1.65} aria-hidden="true" />
            <span>Dial Kompas Kiblat</span>
          </div>

          {isSensorActive ? (
            <span
              data-testid="qibla-sensor-status"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bg-accent-soft)] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[var(--accent-emerald)] ring-1 ring-[var(--border-ornament)]/60"
            >
              <Radio className="h-3 w-3" aria-hidden="true" />
              <span>Sensor Aktif: {sensorHeading.toFixed(0)}°</span>
            </span>
          ) : (
            <span
              data-testid="qibla-sensor-status"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-soft)] bg-[var(--bg-muted)]/70 px-2.5 py-1 text-[11px] font-medium tabular-nums text-[var(--text-secondary)]"
            >
              <Navigation className="h-3 w-3 text-[var(--accent-gold)]" aria-hidden="true" />
              <span>Mode Statis Utara (0°)</span>
            </span>
          )}
        </div>

        {/* iOS Permission Button (rendered only when requestPermission exists and not yet granted) */}
        {needsIosPermission && !iosPermissionGranted && (
          <div className="mt-3 flex flex-col gap-2 rounded-xl border border-[var(--border-ornament)]/70 bg-[var(--bg-card)] p-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-[var(--text-secondary)]">
              Izinkan akses sensor kompas iOS untuk memutar dial secara langsung mengikuti arah perangkat.
            </p>
            <button
              type="button"
              onClick={handleRequestCompassPermission}
              data-testid="qibla-ios-permission-button"
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#215E3C] px-3.5 py-2 text-xs font-semibold text-[#FAF6EC] transition-colors hover:bg-[#1B4E32]"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Aktifkan Sensor Kompas</span>
            </button>
          </div>
        )}

        {sensorNotice && (
          <div
            role="status"
            className="mt-3 flex items-start gap-2 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-muted)]/60 px-3 py-2 text-xs text-[var(--text-secondary)]"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
            <span>{sensorNotice}</span>
          </div>
        )}

        {/* Alignment Callout Banner */}
        <div className="mt-3 flex items-center justify-center">
          {isAlignedToQibla ? (
            <div
              data-testid="qibla-aligned-badge"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-emerald)] bg-[var(--bg-accent-soft)] px-3.5 py-1 text-xs font-semibold text-[var(--accent-emerald)] shadow-xs"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="tabular-nums">
                Menghadap Kiblat (Sejajar {Math.abs(angleDiff).toFixed(1)}°)
              </span>
            </div>
          ) : isSensorActive ? (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-soft)] bg-[var(--bg-card)] px-3.5 py-1 text-xs font-medium text-[var(--text-secondary)]">
              <span className="tabular-nums">
                Putar perangkat {Math.abs(angleDiff).toFixed(0)}° ke{" "}
                {angleDiff >= 0 ? "kanan" : "kiri"} menuju Ka&apos;bah
              </span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-soft)] bg-[var(--bg-card)] px-3.5 py-1 text-xs font-medium text-[var(--text-secondary)]">
              <span className="tabular-nums">
                Arah Kiblat {qiblaInfo.bearingDeg.toFixed(1)}° ({qiblaInfo.cardinalLabel}) dari Utara sejati
              </span>
            </div>
          )}
        </div>

        {/* SVG Compass Dial */}
        <div className="mt-4 flex justify-center">
          <div className="relative w-full max-w-[300px]">
            <svg
              viewBox="0 0 320 320"
              role="img"
              aria-label={`Kompas Kiblat menunjukkan ${qiblaInfo.bearingDeg.toFixed(1)} derajat ${qiblaInfo.cardinalLabel}`}
              className="h-auto w-full select-none"
              data-testid="qibla-compass-svg"
            >
              {/* Outer Sanctuary Bezel */}
              <circle
                cx={DIAL_CENTER}
                cy={DIAL_CENTER}
                r={148}
                fill="var(--bg-card)"
                stroke={isAlignedToQibla ? "var(--accent-emerald)" : "var(--border-ornament)"}
                strokeWidth={isAlignedToQibla ? 3 : 2}
              />
              <circle
                cx={DIAL_CENTER}
                cy={DIAL_CENTER}
                r={138}
                fill="var(--bg-paper)"
                stroke="var(--border-soft)"
                strokeWidth={1.25}
              />

              {/* Fixed Top Reference Pointer (Device Front) */}
              <polygon
                points="160,6 154,18 166,18"
                fill={isAlignedToQibla ? "var(--accent-emerald)" : "var(--accent-gold)"}
              />

              {/* Rotating Compass Rose */}
              <g
                data-testid="qibla-compass-dial-rotator"
                transform={`rotate(${-activeDialHeading} ${DIAL_CENTER} ${DIAL_CENTER})`}
                style={{ transition: "transform 160ms ease-out" }}
              >
                {/* Inner Ornamental Circle */}
                <circle
                  cx={DIAL_CENTER}
                  cy={DIAL_CENTER}
                  r={88}
                  fill="none"
                  stroke="var(--border-soft)"
                  strokeDasharray="3 4"
                  strokeWidth={1}
                />

                {/* 360-Degree Ticks */}
                {COMPASS_TICKS.map((tick) => (
                  <line
                    key={tick.deg}
                    x1={tick.x1}
                    y1={tick.y1}
                    x2={tick.x2}
                    y2={tick.y2}
                    stroke={
                      tick.deg === 0
                        ? "var(--accent-gold)"
                        : tick.isCardinal
                          ? "var(--text-primary)"
                          : tick.isMajor
                            ? "var(--text-secondary)"
                            : "var(--border-ornament)"
                    }
                    strokeWidth={tick.isCardinal ? 2.2 : tick.isMajor ? 1.5 : 0.9}
                    strokeLinecap="round"
                  />
                ))}

                {/* Cardinal Labels (U, T, S, B) */}
                {CARDINAL_MARKERS.map((cardinal) => {
                  const rad = ((cardinal.deg - 90) * Math.PI) / 180;
                  const labelR = 104;
                  const x = DIAL_CENTER + Math.cos(rad) * labelR;
                  const y = DIAL_CENTER + Math.sin(rad) * labelR;
                  return (
                    <text
                      key={cardinal.label}
                      x={x}
                      y={y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={cardinal.isNorth ? "15" : "13"}
                      fontWeight="700"
                      fill={cardinal.isNorth ? "var(--accent-gold)" : "var(--text-primary)"}
                    >
                      {cardinal.label}
                    </text>
                  );
                })}

                {/* Qibla Bearing Needle + Ka'bah Marker */}
                <g
                  data-testid="qibla-kaabah-marker"
                  data-bearing={qiblaInfo.bearingDeg.toFixed(2)}
                  transform={`rotate(${qiblaInfo.bearingDeg} ${DIAL_CENTER} ${DIAL_CENTER})`}
                >
                  {/* Bearing Ray */}
                  <line
                    x1={DIAL_CENTER}
                    y1={DIAL_CENTER}
                    x2={DIAL_CENTER}
                    y2={42}
                    stroke={isAlignedToQibla ? "var(--accent-emerald)" : "var(--accent-gold)"}
                    strokeWidth={3}
                    strokeLinecap="round"
                  />
                  {/* Subtle Counterweight Tail */}
                  <line
                    x1={DIAL_CENTER}
                    y1={DIAL_CENTER}
                    x2={DIAL_CENTER}
                    y2={198}
                    stroke="var(--border-ornament)"
                    strokeWidth={1.75}
                    strokeLinecap="round"
                  />

                  {/* Ka'bah Target Badge at Outer Rim */}
                  <circle
                    cx={DIAL_CENTER}
                    cy={34}
                    r={16}
                    fill={isAlignedToQibla ? "var(--accent-emerald)" : "var(--bg-paper)"}
                    stroke={isAlignedToQibla ? "var(--accent-emerald)" : "var(--accent-gold)"}
                    strokeWidth={2}
                  />
                  {/* Stylized Ka'bah Cube + Gold Kiswah Band */}
                  <rect
                    x={DIAL_CENTER - 7.5}
                    y={26.5}
                    width={15}
                    height={15}
                    rx={2}
                    fill="#1C1917"
                    stroke="#FAF6EC"
                    strokeWidth={0.9}
                  />
                  <rect
                    x={DIAL_CENTER - 7.5}
                    y={30.5}
                    width={15}
                    height={2.6}
                    fill="#C9A66B"
                  />
                </g>

                {/* Center Pivot Cap */}
                <circle
                  cx={DIAL_CENTER}
                  cy={DIAL_CENTER}
                  r={8}
                  fill="var(--bg-paper)"
                  stroke={isAlignedToQibla ? "var(--accent-emerald)" : "var(--accent-gold)"}
                  strokeWidth={2.5}
                />
                <circle
                  cx={DIAL_CENTER}
                  cy={DIAL_CENTER}
                  r={3}
                  fill={isAlignedToQibla ? "var(--accent-emerald)" : "var(--accent-gold)"}
                />
              </g>
            </svg>
          </div>
        </div>

        {/* Numeric Readouts Grid (tabular-nums) */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-2.5">
            <p className="text-[11px] font-medium text-[var(--text-muted)]">Arah Kiblat</p>
            <p
              data-testid="qibla-bearing-value"
              className="mt-0.5 text-base font-bold tabular-nums text-[var(--accent-emerald)]"
            >
              {qiblaInfo.bearingDeg.toFixed(1)}°{" "}
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                {qiblaInfo.cardinalLabel}
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-2.5">
            <p className="text-[11px] font-medium text-[var(--text-muted)]">
              Jarak ke Masjidil Haram
            </p>
            <p
              data-testid="qibla-distance-value"
              className="mt-0.5 text-base font-bold tabular-nums text-[var(--text-primary)]"
            >
              {formattedDistanceKm} km
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-2.5">
            <p className="text-[11px] font-medium text-[var(--text-muted)]">Koordinat Aktif</p>
            <p
              data-testid="qibla-coords-value"
              className="mt-0.5 text-xs font-semibold tabular-nums text-[var(--text-primary)]"
            >
              {activeCoords.lat.toFixed(4)}°, {activeCoords.lng.toFixed(4)}°
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3 py-2.5">
            <p className="text-[11px] font-medium text-[var(--text-muted)]">Target Ka&apos;bah</p>
            <p className="mt-0.5 text-xs font-semibold tabular-nums text-[var(--text-primary)]">
              {formatCoord(KAABAH_LAT_DEG, "N", "S")}, {formatCoord(KAABAH_LNG_DEG, "E", "W")}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
