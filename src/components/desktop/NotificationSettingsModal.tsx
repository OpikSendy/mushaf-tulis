"use client";

import React from "react";
import {
  Bell,
  BellOff,
  Laptop,
  Play,
  Square,
  Volume2,
  X,
} from "lucide-react";
import type {
  AdzanSoundMode,
  DesktopNotificationPrefs,
  SchedulablePrayerId,
} from "@/types/desktop";

export interface NotificationSettingsModalProps {
  open: boolean;
  isDesktop: boolean;
  prefs: DesktopNotificationPrefs;
  cityName: string;
  isAdzanPlaying: boolean;
  onClose: () => void;
  onUpdatePrefs: (patch: Partial<DesktopNotificationPrefs>) => void;
  onTestAdzan: (prayerId: "dzuhur" | "subuh") => void;
  onStopAdzan: () => void;
}

const PRAYER_LABELS: Array<{ id: SchedulablePrayerId; label: string }> = [
  { id: "subuh", label: "Subuh" },
  { id: "dzuhur", label: "Dzuhur" },
  { id: "ashar", label: "Ashar" },
  { id: "maghrib", label: "Maghrib" },
  { id: "isya", label: "Isya" },
];

const PRE_REMINDER_OPTIONS: Array<{ value: 0 | 5 | 10 | 15; label: string }> = [
  { value: 0, label: "Mati" },
  { value: 5, label: "5 mnt" },
  { value: 10, label: "10 mnt" },
  { value: 15, label: "15 mnt" },
];

const SOUND_OPTIONS: Array<{ value: AdzanSoundMode; label: string; desc: string }> = [
  { value: "adzan", label: "Nada Adzan", desc: "Audio utama saat masuk waktu" },
  { value: "chime", label: "Chime Lembut", desc: "Dentingan singkat & tenang" },
  { value: "silent", label: "Senyap", desc: "Hanya notifikasi visual" },
];

export function NotificationSettingsModal({
  open,
  isDesktop,
  prefs,
  cityName,
  isAdzanPlaying,
  onClose,
  onUpdatePrefs,
  onTestAdzan,
  onStopAdzan,
}: NotificationSettingsModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan Pengingat Sholat dan Adzan"
      data-testid="notification-settings-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[var(--border-soft)] bg-[var(--bg-paper)] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-soft)] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-soft)] bg-[var(--bg-accent-soft)] text-[var(--accent-emerald)]">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)] sm:text-base">
                Pengingat Sholat &amp; Adzan
              </h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                Jadwal Kota {cityName} · Standar Kemenag RI
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan notifikasi"
            className="rounded-xl p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Runtime Status Pill */}
          <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3.5 py-2.5 text-xs">
            <Laptop className="h-4 w-4 shrink-0 text-[var(--accent-emerald)]" />
            <span className="text-[var(--text-secondary)]">
              {isDesktop ? (
                <>
                  <strong className="text-[var(--text-primary)]">
                    Mode Desktop Aktif:
                  </strong>{" "}
                  Pengingat berjalan 24/7 di System Tray walau jendela ditutup.
                </>
              ) : (
                <>
                  <strong className="text-[var(--text-primary)]">
                    Mode Web / PWA:
                  </strong>{" "}
                  Tes suara aktif di browser. Untuk pengingat otomatis 24/7 di
                  background, jalankan aplikasi Desktop Electron.
                </>
              )}
            </span>
          </div>

          {/* Prayer Toggles */}
          <div className="space-y-2">
            <p className="text-[11px] font-semibold tracking-[0.12em] text-[var(--text-muted)] uppercase">
              Waktu Sholat Aktif
            </p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {PRAYER_LABELS.map((item) => {
                const enabled = prefs.enabledPrayers[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`toggle-prayer-${item.id}`}
                    onClick={() =>
                      onUpdatePrefs({
                        enabledPrayers: {
                          ...prefs.enabledPrayers,
                          [item.id]: !enabled,
                        },
                      })
                    }
                    className={`flex flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2.5 text-xs font-semibold transition-all ${
                      enabled
                        ? "border-[var(--accent-emerald)]/40 bg-[var(--bg-accent-soft)] text-[var(--accent-emerald)]"
                        : "border-[var(--border-soft)] bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                    }`}
                  >
                    {enabled ? (
                      <Bell className="h-3.5 w-3.5" />
                    ) : (
                      <BellOff className="h-3.5 w-3.5" />
                    )}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pre-reminder */}
          <div className="space-y-2">
            <p className="text-[11px] font-semibold tracking-[0.12em] text-[var(--text-muted)] uppercase">
              Pengingat Sebelum Waktu Sholat
            </p>
            <div className="grid grid-cols-4 gap-2">
              {PRE_REMINDER_OPTIONS.map((opt) => {
                const active = prefs.preReminderMinutes === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdatePrefs({ preReminderMinutes: opt.value })}
                    className={`rounded-xl border px-2 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? "border-[var(--accent-gold)] bg-[var(--bg-muted)] text-[var(--accent-gold)]"
                        : "border-[var(--border-soft)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sound Mode & Volume */}
          <div className="space-y-3">
            <p className="text-[11px] font-semibold tracking-[0.12em] text-[var(--text-muted)] uppercase">
              Mode Suara &amp; Volume
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {SOUND_OPTIONS.map((opt) => {
                const active = prefs.soundMode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdatePrefs({ soundMode: opt.value })}
                    className={`rounded-2xl border p-3 text-left transition-colors ${
                      active
                        ? "border-[var(--accent-emerald)]/50 bg-[var(--bg-accent-soft)]"
                        : "border-[var(--border-soft)] bg-[var(--bg-canvas)] hover:border-[var(--border-ornament)]"
                    }`}
                  >
                    <p
                      className={`text-xs font-semibold ${
                        active
                          ? "text-[var(--accent-emerald)]"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      {opt.label}
                    </p>
                    <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            {prefs.soundMode !== "silent" && (
              <div className="flex items-center gap-3 rounded-2xl border border-[var(--border-soft)] bg-[var(--bg-card)] px-3.5 py-2.5">
                <Volume2 className="h-4 w-4 shrink-0 text-[var(--accent-emerald)]" />
                <input
                  type="range"
                  aria-label="Volume Adzan"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={prefs.adzanVolume}
                  onChange={(e) =>
                    onUpdatePrefs({ adzanVolume: Number(e.target.value) })
                  }
                  className="h-1.5 flex-1 cursor-pointer accent-[var(--accent-emerald)]"
                />
                <span className="w-10 text-right font-mono text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                  {Math.round(prefs.adzanVolume * 100)}%
                </span>
              </div>
            )}
          </div>

          {/* Behavior Toggles */}
          <div className="space-y-2.5 border-t border-[var(--border-soft)] pt-4">
            <label className="flex cursor-pointer items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-semibold text-[var(--text-primary)]">
                  Jeda Murottal Otomatis saat Adzan
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Menjaga suara Adzan tidak bertabrakan dengan murottal aktif
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.pauseMurottalOnAdzan}
                onChange={(e) =>
                  onUpdatePrefs({ pauseMurottalOnAdzan: e.target.checked })
                }
                className="h-4 w-4 accent-[var(--accent-emerald)]"
              />
            </label>

            {isDesktop && (
              <>
                <label className="flex cursor-pointer items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">
                      Minimize ke System Tray saat Ditutup
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Aplikasi tetap aktif ringan di taskbar pojok kanan bawah
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.minimizeToTray}
                    onChange={(e) =>
                      onUpdatePrefs({ minimizeToTray: e.target.checked })
                    }
                    className="h-4 w-4 accent-[var(--accent-emerald)]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">
                      Jalankan Otomatis saat Windows Menyala
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Pengingat sholat langsung siap tanpa dibuka manual
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.autoLaunch}
                    onChange={(e) =>
                      onUpdatePrefs({ autoLaunch: e.target.checked })
                    }
                    className="h-4 w-4 accent-[var(--accent-emerald)]"
                  />
                </label>
              </>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--border-soft)] bg-[var(--bg-card)] px-5 py-3.5 sm:px-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="test-adzan-button"
              onClick={() => onTestAdzan("dzuhur")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-emerald)] px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Tes Adzan Dzuhur</span>
            </button>
            <button
              type="button"
              onClick={() => onTestAdzan("subuh")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-soft)] bg-[var(--bg-paper)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              <span>Tes Subuh</span>
            </button>
          </div>

          {isAdzanPlaying && (
            <button
              type="button"
              data-testid="stop-adzan-modal-button"
              onClick={onStopAdzan}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-gold)]/40 bg-[var(--bg-muted)] px-3 py-2 text-xs font-semibold text-[var(--accent-gold)]"
            >
              <Square className="h-3 w-3 fill-current" />
              <span>Hentikan</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
