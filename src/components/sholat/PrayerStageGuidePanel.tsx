"use client";

import React from "react";
import { BookOpenText, CheckCircle2, Clock, Compass, User } from "lucide-react";
import type { PrayerGender, PrayerStage } from "@/types/prayer";

export interface PrayerStageGuidePanelProps {
  stage: PrayerStage;
  gender: PrayerGender;
  totalStages?: number;
}

export function PrayerStageGuidePanel({
  stage,
  gender,
  totalStages = 12,
}: PrayerStageGuidePanelProps) {
  const isMaleActive = gender === "male";
  const isFemaleActive = gender === "female";

  return (
    <section
      aria-label={`Panduan ${stage.name}`}
      className="flex flex-col gap-4"
      data-testid="prayer-stage-guide"
    >
      {/* Header: Stage Counter, Title & Posture Summary */}
      <header className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-paper)] p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent-emerald)]">
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-lg bg-[var(--bg-accent-soft)] px-2 font-mono text-[11px] font-bold tabular-nums text-[var(--accent-emerald)] ring-1 ring-[var(--border-ornament)]/50">
              {stage.stepNumber}/{totalStages}
            </span>
            <span className="tabular-nums tracking-tight">
              Tahap {stage.stepNumber} dari {totalStages}
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-soft)] bg-[var(--bg-muted)]/70 px-2.5 py-1 text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
            <Clock className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
            <span>Durasi {stage.durationSec.toFixed(1)} dtk</span>
          </div>
        </div>

        <h2 className="mt-2.5 text-lg font-bold tracking-tight text-[var(--text-primary)] sm:text-xl">
          {stage.name}
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-[13px]">
          {stage.postureSummary}
        </p>
      </header>

      {/* Arabic Recitation, Latin Transliteration & Indonesian Translation */}
      <article className="rounded-2xl border border-[var(--border-ornament)]/80 bg-[var(--bg-paper)] p-4 shadow-xs sm:p-5">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-soft)] pb-2.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-gold)]">
            <BookOpenText className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
            <span>Bacaan Sholat</span>
          </div>
          <span className="text-[11px] font-medium text-[var(--text-muted)]">
            {stage.shortLabel}
          </span>
        </div>

        {/* Arabic Block */}
        <div
          dir="rtl"
          lang="ar"
          data-testid="prayer-stage-arabic"
          className="font-arabic mt-4 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-4 py-4 text-right text-2xl leading-[2.1] text-[var(--text-primary)] sm:px-5 sm:text-3xl sm:leading-[2.15]"
        >
          {stage.arabicText}
        </div>

        {/* Latin Transliteration */}
        <div className="mt-4 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Transliterasi Latin
          </p>
          <p
            data-testid="prayer-stage-latin"
            className="text-sm leading-relaxed font-medium italic text-[var(--text-primary)]"
          >
            {stage.latinText}
          </p>
        </div>

        {/* Indonesian Translation */}
        <div className="mt-3.5 border-t border-[var(--border-soft)] pt-3.5 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Arti Bahasa Indonesia
          </p>
          <p
            data-testid="prayer-stage-translation"
            className="text-xs leading-relaxed text-[var(--text-secondary)] sm:text-[13px]"
          >
            {stage.indonesianTranslation}
          </p>
        </div>
      </article>

      {/* Fiqh Differences: Male vs Female + Common Note */}
      <article className="rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-paper)] p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <Compass className="h-4 w-4 text-[var(--accent-emerald)]" strokeWidth={1.65} aria-hidden="true" />
            <span>Perbandingan Tata Cara Fiqih</span>
          </div>
          <span className="text-[11px] font-medium text-[var(--text-muted)]">
            Mode aktif: {isMaleActive ? "Laki-laki" : "Perempuan"}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {/* Male Posture Card */}
          <div
            data-testid="fiqh-card-male"
            className={`rounded-xl border p-3 transition-colors duration-200 ${
              isMaleActive
                ? "border-[var(--border-ornament)] bg-[var(--bg-accent-soft)] ring-1 ring-[var(--border-ornament)]/50"
                : "border-[var(--border-soft)] bg-[var(--bg-card)]/70"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <User
                  className={`h-3.5 w-3.5 ${
                    isMaleActive ? "text-[var(--accent-emerald)]" : "text-[var(--text-muted)]"
                  }`}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Posisi Laki-laki</span>
              </div>
              {isMaleActive && (
                <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-paper)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-emerald)] ring-1 ring-[var(--border-ornament)]/60">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  <span>Aktif</span>
                </span>
              )}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              {stage.fiqhDifferences.male}
            </p>
          </div>

          {/* Female Posture Card */}
          <div
            data-testid="fiqh-card-female"
            className={`rounded-xl border p-3 transition-colors duration-200 ${
              isFemaleActive
                ? "border-[var(--border-ornament)] bg-[var(--bg-accent-soft)] ring-1 ring-[var(--border-ornament)]/50"
                : "border-[var(--border-soft)] bg-[var(--bg-card)]/70"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <User
                  className={`h-3.5 w-3.5 ${
                    isFemaleActive ? "text-[var(--accent-emerald)]" : "text-[var(--text-muted)]"
                  }`}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Posisi Perempuan</span>
              </div>
              {isFemaleActive && (
                <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-paper)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-emerald)] ring-1 ring-[var(--border-ornament)]/60">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  <span>Aktif</span>
                </span>
              )}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              {stage.fiqhDifferences.female}
            </p>
          </div>
        </div>

        {/* Common Fiqh Note */}
        <div className="mt-3 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-muted)]/60 px-3 py-2.5">
          <p className="text-[11px] font-semibold text-[var(--accent-gold)]">
            Catatan Tuma&apos;ninah &amp; Rukun
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            {stage.fiqhDifferences.commonNote}
          </p>
        </div>
      </article>
    </section>
  );
}
