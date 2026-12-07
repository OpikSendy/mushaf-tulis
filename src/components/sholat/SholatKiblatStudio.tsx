"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  BookOpenText,
  ChevronLeft,
  ChevronRight,
  Compass,
  Pause,
  Play,
  RotateCcw,
  User,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { ReadingAtmosphere } from "@/app/page";
import { DEFAULT_QIBLA_CITY } from "@/data/indonesianCities";
import { PRAYER_STAGES } from "@/data/prayerStages";
import { playPrayerStageAudio, type PrayerAudioHandle } from "@/lib/prayerAudio";
import { computeQiblaInfo } from "@/lib/qibla";
import type { CameraViewPreset, PrayerGender } from "@/types/prayer";
import { PrayerStageGuidePanel } from "./PrayerStageGuidePanel";
import {
  QiblaCompassPanel,
  type QiblaLocationSummary,
} from "./QiblaCompassPanel";

const PrayerSceneCanvas = dynamic(() => import("./PrayerSceneCanvas"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full flex-col items-center justify-center rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-paper)] p-6 text-center">
      <div className="mb-3 h-8 w-8 animate-spin rounded-full border-2 border-[var(--border-ornament)] border-t-[var(--accent-emerald)]" />
      <p className="text-sm font-semibold text-[var(--text-primary)]">
        Menyiapkan Ruang Simulasi Sholat 3D
      </p>
      <p className="mt-1 text-xs text-[var(--text-secondary)]">
        Memuat model sajadah dan postur gerakan sholat...
      </p>
    </div>
  ),
});

export interface SholatKiblatStudioProps {
  atmosphere: ReadingAtmosphere;
  zenMode?: boolean;
}

const CAMERA_PRESET_OPTIONS: ReadonlyArray<{
  id: CameraViewPreset;
  label: string;
}> = [
  { id: "three-quarter", label: "3/4" },
  { id: "side", label: "Samping" },
  { id: "front", label: "Depan" },
  { id: "top", label: "Atas" },
];

export function SholatKiblatStudio({
  atmosphere,
  zenMode = false,
}: SholatKiblatStudioProps) {
  const [gender, setGender] = useState<PrayerGender>("male");
  const [stageIndex, setStageIndex] = useState<number>(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const audioHandleRef = useRef<PrayerAudioHandle | null>(null);
  const [cameraPreset, setCameraPreset] =
    useState<CameraViewPreset>("three-quarter");
  const [resetSignal, setResetSignal] = useState<number>(0);

  const [activeRightTab, setActiveRightTab] = useState<"guide" | "kiblat">(
    "guide"
  );
  const [mobileSection, setMobileSection] = useState<"tutorial" | "kiblat">(
    "tutorial"
  );

  const [qiblaSummary, setQiblaSummary] = useState<QiblaLocationSummary>(() => ({
    label: DEFAULT_QIBLA_CITY.name,
    info: computeQiblaInfo(DEFAULT_QIBLA_CITY.lat, DEFAULT_QIBLA_CITY.lng),
  }));

  const totalStages = PRAYER_STAGES.length;
  const currentStage = PRAYER_STAGES[stageIndex] ?? PRAYER_STAGES[0];

  // Auto-play 1 rakaat state machine: synchronized with Murottal/Arabic recitation when soundEnabled
  useEffect(() => {
    if (audioHandleRef.current) {
      audioHandleRef.current.stop();
      audioHandleRef.current = null;
    }

    if (!isAutoPlaying) {
      return;
    }

    const active = PRAYER_STAGES[stageIndex];
    if (!active) return;

    const advanceToNext = () => {
      if (stageIndex >= PRAYER_STAGES.length - 1) {
        setIsAutoPlaying(false);
      } else {
        setStageIndex((prev) =>
          Math.min(PRAYER_STAGES.length - 1, prev + 1)
        );
      }
    };

    if (soundEnabled) {
      const handle = playPrayerStageAudio(
        active.id,
        active.arabicText,
        active.durationSec,
        advanceToNext,
      );
      audioHandleRef.current = handle;
      return () => {
        handle.stop();
        audioHandleRef.current = null;
      };
    }

    const delayMs = Math.max(
      500,
      Math.round((active.durationSec ?? 4) * 1000)
    );
    const timerId = window.setTimeout(advanceToNext, delayMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [isAutoPlaying, stageIndex, soundEnabled]);

  const handleSelectCameraPreset = useCallback((preset: CameraViewPreset) => {
    setCameraPreset(preset);
    setResetSignal((n) => n + 1);
  }, []);

  const handleResetCamera = useCallback(() => {
    setCameraPreset("three-quarter");
    setResetSignal((n) => n + 1);
  }, []);

  const handlePrevStage = useCallback(() => {
    setIsAutoPlaying(false);
    setStageIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const handleNextStage = useCallback(() => {
    setIsAutoPlaying(false);
    setStageIndex((prev) => Math.min(PRAYER_STAGES.length - 1, prev + 1));
  }, []);

  const handleSelectStage = useCallback((index: number) => {
    setIsAutoPlaying(false);
    setStageIndex(Math.min(PRAYER_STAGES.length - 1, Math.max(0, index)));
  }, []);

  const handleToggleAutoPlay = useCallback(() => {
    if (isAutoPlaying) {
      setIsAutoPlaying(false);
      return;
    }
    if (stageIndex >= PRAYER_STAGES.length - 1) {
      setStageIndex(0);
    }
    setIsAutoPlaying(true);
  }, [isAutoPlaying, stageIndex]);

  return (
    <div
      data-testid="sholat-kiblat-studio"
      className={`flex flex-1 min-h-0 flex-col px-3 sm:px-6 ${
        zenMode ? "py-3 lg:py-4" : "py-3 lg:py-3.5"
      }`}
    >
      {/* Mobile (< 1024px) Compact Top Sub-Switcher */}
      <div className="mb-3 flex items-center justify-between gap-2 lg:hidden">
        <div
          role="tablist"
          aria-label="Sub-mode Sholat dan Kiblat"
          className="grid w-full grid-cols-2 gap-1 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-muted)]/90 p-1 shadow-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileSection === "tutorial"}
            data-testid="mobile-tab-tutorial"
            onClick={() => setMobileSection("tutorial")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
              mobileSection === "tutorial"
                ? "bg-[var(--bg-paper)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-ornament)]/60"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <BookOpenText className="h-3.5 w-3.5 text-[var(--accent-emerald)]" />
            <span>Tutorial Sholat 3D</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mobileSection === "kiblat"}
            data-testid="mobile-tab-kiblat"
            onClick={() => setMobileSection("kiblat")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
              mobileSection === "kiblat"
                ? "bg-[var(--bg-paper)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-ornament)]/60"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Compass className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            <span>Kompas Kiblat</span>
            <span className="font-mono text-[10px] font-bold tabular-nums text-[var(--accent-emerald)]">
              {qiblaSummary.info.bearingDeg.toFixed(0)}°
            </span>
          </button>
        </div>
      </div>

      {/* Main 12-Column Sanctuary Grid */}
      <div className="mx-auto grid w-full max-w-[1680px] flex-1 min-h-0 grid-cols-1 gap-3 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] lg:gap-4">
        {/* Left/Center: 3D Prayer Viewport + Top Toolbar + Bottom Playback */}
        <section
          aria-label="Simulasi Gerakan Sholat 3D"
          className={`${
            mobileSection === "tutorial" ? "flex" : "hidden lg:flex"
          } flex-col min-h-0 gap-2.5 lg:col-span-7`}
        >
          {/* Top Toolbar: Gender Switch + Camera Presets */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-paper)] px-3 py-2 shadow-xs">
            {/* Gender Toggle */}
            <div
              role="group"
              aria-label="Pilih Postur Sholat"
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-muted)]/80 p-0.5"
            >
              <button
                type="button"
                data-testid="gender-male"
                aria-pressed={gender === "male"}
                onClick={() => setGender("male")}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  gender === "male"
                    ? "bg-[var(--bg-paper)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-ornament)]/70"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <User
                  className={`h-3.5 w-3.5 ${
                    gender === "male"
                      ? "text-[var(--accent-emerald)]"
                      : "text-[var(--text-muted)]"
                  }`}
                  aria-hidden="true"
                />
                <span>Laki-laki</span>
              </button>

              <button
                type="button"
                data-testid="gender-female"
                aria-pressed={gender === "female"}
                onClick={() => setGender("female")}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  gender === "female"
                    ? "bg-[var(--bg-paper)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-ornament)]/70"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <User
                  className={`h-3.5 w-3.5 ${
                    gender === "female"
                      ? "text-[var(--accent-emerald)]"
                      : "text-[var(--text-muted)]"
                  }`}
                  aria-hidden="true"
                />
                <span>Perempuan</span>
              </button>
            </div>

            {/* Camera Presets + Reset */}
            <div
              role="group"
              aria-label="Sudut Kamera 3D"
              className="flex flex-wrap items-center gap-1"
            >
              {CAMERA_PRESET_OPTIONS.map((preset) => {
                const isActive = cameraPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`camera-preset-${preset.id}`}
                    aria-pressed={isActive}
                    onClick={() => handleSelectCameraPreset(preset.id)}
                    className={`whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      isActive
                        ? "border-[var(--border-ornament)] bg-[var(--bg-accent-soft)] text-[var(--text-primary)]"
                        : "border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}

              <button
                type="button"
                data-testid="camera-reset-btn"
                onClick={handleResetCamera}
                title="Reset Sudut Kamera"
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[var(--border-soft)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
              >
                <RotateCcw
                  className="h-3 w-3 text-[var(--accent-gold)]"
                  aria-hidden="true"
                />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* 3D Viewport Wrapper (unobstructed canvas on mobile & desktop) */}
          <div
            data-testid="prayer-scene-viewport"
            className="relative h-[340px] w-full shrink-0 overflow-hidden rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-paper)] shadow-xs sm:h-[420px] lg:h-auto lg:min-h-0 lg:flex-1 lg:shrink"
          >
            <PrayerSceneCanvas
              stage={currentStage}
              gender={gender}
              atmosphere={atmosphere}
              cameraPreset={cameraPreset}
              resetSignal={resetSignal}
            />
          </div>

          {/* Bottom Playback & Stage Selector Bar */}
          <div className="flex shrink-0 flex-col gap-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-paper)] px-3 py-2.5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Prev / Play Otomatis 1 Rakaat / Next */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="prev-stage-btn"
                  onClick={handlePrevStage}
                  disabled={stageIndex === 0}
                  aria-label="Tahap Sebelumnya"
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-muted)] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Prev</span>
                </button>

                <button
                  type="button"
                  data-testid="autoplay-btn"
                  onClick={handleToggleAutoPlay}
                  aria-pressed={isAutoPlaying}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#215E3C] px-3 py-1.5 text-xs font-semibold text-[#FAF6EC] shadow-xs transition-colors hover:bg-[#1B4E32]"
                >
                  {isAutoPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Jeda</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Play Otomatis 1 Rakaat</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  data-testid="next-stage-btn"
                  onClick={handleNextStage}
                  disabled={stageIndex >= totalStages - 1}
                  aria-label="Tahap Berikutnya"
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-muted)] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  data-testid="sound-toggle-btn"
                  onClick={() => setSoundEnabled((v) => !v)}
                  aria-pressed={soundEnabled}
                  title={soundEnabled ? "Suara Murottal & Bacaan Aktif" : "Mode Bisu (Tanpa Suara)"}
                  className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    soundEnabled
                      ? "border-[var(--border-ornament)] bg-[var(--bg-accent-soft)] text-[var(--accent-emerald)]"
                      : "border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-muted)]"
                  }`}
                >
                  {soundEnabled ? (
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">{soundEnabled ? "Suara" : "Bisu"}</span>
                </button>
              </div>

              {/* Stage Progress Readout */}
              <div className="flex items-center gap-2">
                <span
                  data-testid="stage-counter"
                  className="rounded-lg border border-[var(--border-ornament)]/60 bg-[var(--bg-accent-soft)] px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums text-[var(--text-primary)]"
                >
                  {currentStage.stepNumber} / {totalStages}
                </span>
                <span className="max-w-[190px] truncate text-xs font-semibold text-[var(--text-primary)] sm:max-w-[240px]">
                  {currentStage.name}
                </span>
              </div>
            </div>

            {/* Clickable 1..12 Stage Pills */}
            <div
              role="group"
              aria-label="Pilih Tahapan Sholat"
              className="grid grid-cols-4 gap-1.5 sm:grid-cols-6"
            >
              {PRAYER_STAGES.map((stage, idx) => {
                const isSelected = idx === stageIndex;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    data-testid={`stage-pill-${stage.stepNumber}`}
                    aria-pressed={isSelected}
                    title={`Tahap ${stage.stepNumber}: ${stage.name}`}
                    onClick={() => handleSelectStage(idx)}
                    className={`flex flex-col items-center justify-center rounded-xl border px-1 py-1.5 text-center transition-colors ${
                      isSelected
                        ? "border-[var(--border-ornament)] bg-[var(--bg-accent-soft)] text-[var(--text-primary)] ring-1 ring-[var(--border-ornament)]/70"
                        : "border-[var(--border-soft)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span
                      className={`font-mono text-[11px] font-bold tabular-nums ${
                        isSelected
                          ? "text-[var(--accent-emerald)]"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      {stage.stepNumber}
                    </span>
                    <span className="mt-0.5 max-w-full truncate text-[10px] leading-tight font-medium">
                      {stage.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right Pane: Desktop Tabbed Card / Mobile Guide or Kiblat */}
        <aside
          aria-label="Panduan Bacaan dan Kompas Kiblat"
          className="flex flex-col min-h-0 lg:col-span-5"
        >
          <div className="flex flex-1 min-h-0 flex-col lg:overflow-hidden lg:rounded-2xl lg:border lg:border-[var(--border-soft)] lg:bg-[var(--bg-card)]/50 lg:p-3 lg:shadow-xs">
            {/* Desktop Right-Pane Tab Switcher + Live Qibla Header Pill */}
            <div className="hidden shrink-0 items-center justify-between gap-2 pb-3 lg:flex">
              <div
                role="tablist"
                aria-label="Panel Informasi Sholat dan Kiblat"
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-muted)]/90 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeRightTab === "guide"}
                  data-testid="right-tab-guide"
                  onClick={() => setActiveRightTab("guide")}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    activeRightTab === "guide"
                      ? "bg-[var(--bg-paper)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-ornament)]/60"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <BookOpenText
                    className="h-3.5 w-3.5 text-[var(--accent-emerald)]"
                    aria-hidden="true"
                  />
                  <span>Panduan Bacaan &amp; Fiqih</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeRightTab === "kiblat"}
                  data-testid="right-tab-kiblat"
                  onClick={() => setActiveRightTab("kiblat")}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    activeRightTab === "kiblat"
                      ? "bg-[var(--bg-paper)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-ornament)]/60"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Compass
                    className="h-3.5 w-3.5 text-[var(--accent-gold)]"
                    aria-hidden="true"
                  />
                  <span>Kompas Kiblat</span>
                </button>
              </div>

              {/* Compact Qibla Status Pill (1-click jump to Kompas Kiblat) */}
              <button
                type="button"
                data-testid="qibla-header-badge"
                onClick={() => setActiveRightTab("kiblat")}
                title="Buka Kompas Kiblat"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-ornament)]/70 bg-[var(--bg-paper)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] shadow-xs transition-colors hover:bg-[var(--bg-accent-soft)]"
              >
                <Compass
                  className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]"
                  aria-hidden="true"
                />
                <span className="max-w-[96px] truncate">
                  {qiblaSummary.label}
                </span>
                <span className="font-mono font-bold tabular-nums text-[var(--accent-emerald)]">
                  {qiblaSummary.info.bearingDeg.toFixed(1)}°
                </span>
              </button>
            </div>

            {/* Scrollable Body (single mounted instance of each panel) */}
            <div className="min-h-0 flex-1 lg:overflow-y-auto lg:pr-1">
              <div
                className={`${
                  mobileSection === "tutorial" ? "block" : "hidden"
                } ${activeRightTab === "guide" ? "lg:block" : "lg:hidden"}`}
              >
                <PrayerStageGuidePanel
                  stage={currentStage}
                  gender={gender}
                  totalStages={totalStages}
                />
              </div>

              <div
                className={`${
                  mobileSection === "kiblat" ? "block" : "hidden"
                } ${activeRightTab === "kiblat" ? "lg:block" : "lg:hidden"}`}
              >
                <QiblaCompassPanel onLocationSummaryChange={setQiblaSummary} />
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default SholatKiblatStudio;
