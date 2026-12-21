# 04 — Development Roadmap & Milestones
## Mushaf & Tulis: Hybrid PWA + Electron Desktop Companion

---

## Phase 1 — App Icon Pipeline & PWA Foundation
- [x] Buat script `scripts/generate-icons.ts` menggunakan `sharp` untuk mengonversi `src/app/icon.svg` menjadi:
  - `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`
  - `build/icon.png` (512×512), `build/tray-icon.png` (32×32), dan `build/icon.ico` (multi-size Windows icon)
- [x] Buat `src/app/manifest.ts` dengan metadata Sanctuary, ikon lengkap, dan *shortcuts*.
- [x] Buat `public/sw.js` dengan strategi caching aman (Cache-First aset statis/audio, SWR API, Network-First navigasi) + registrasi ringan di client.
- [x] Perbarui `src/app/layout.tsx` (metadata `manifest`, `icons`, `appleWebApp`, `viewport.themeColor`).

## Phase 2 — TanStack Query Zero-Flicker Data Layer
- [ ] Install `@tanstack/react-query` dan buat `src/components/providers/AppProviders.tsx`.
- [ ] Migrasikan fetch daftar 114 Surah (`page.tsx` & `FullQuranReader.tsx`), detail Surah, dan Tafsir (`tafsirApi.ts`) ke TanStack Query hooks dengan `staleTime` panjang agar perpindahan tab dan reload terasa instan.
- [ ] Tambahkan unit test untuk hook/cache helper.

## Phase 3 — Electron Desktop Shell, System Tray & Adzan Scheduler
- [ ] Install `electron`, `electron-builder`, `concurrently`, `wait-on` sebagai devDependencies.
- [ ] Buat `src/types/desktop.ts` sebagai kontrak tipe bersama antara Renderer dan Electron.
- [ ] Implementasi `electron/store.ts` (`userData/preferences.json`) dan `electron/scheduler.ts` (berbasis `adhan` Kemenag RI + `powerMonitor` resume-safe).
- [ ] Implementasi `electron/preload.ts` (`contextBridge` aman) dan `electron/main.ts` (`BrowserWindow` dengan ikon kustom, Single Instance Lock, Close-to-Tray, Dynamic Tray Tooltip & Menu, Native OS Notification, Auto-Launch).
- [ ] Siapkan audio lokal offline (`public/audio/adzan-regular.mp3`, `adzan-subuh.mp3`, `reminder-chime.mp3`).

## Phase 4 — Desktop Notification & Adzan UI Controls
- [ ] Buat `src/components/desktop/NotificationSettingsModal.tsx` (akses dari Beranda Waktu Sholat / Header):
  - Toggle notifikasi per waktu sholat (Subuh, Dzuhur, Ashar, Maghrib, Isya)
  - Pilihan pengingat pra-sholat (Off / 5 / 10 / 15 menit)
  - Pilihan suara (Adzan Penuh / Chime / Senyap) & slider volume
  - Toggle *Jalankan otomatis saat Windows menyala* & *Minimize ke System Tray*
  - Tombol **Tes Notifikasi & Adzan** + Banner **Hentikan Adzan** saat aktif
- [ ] Sinkronisasi otomatis perubahan kota & status Play/Pause Murottal dengan Electron Tray.

## Phase 5 — Verification, Visual Screenshot Proof & Packaging
- [ ] Tambah unit tests untuk `AdzanScheduler` (hitung next trigger, pre-reminder, rollover Subuh besok, per-prayer toggle).
- [ ] Jalankan `bun test`, `eslint` pada semua file baru/diubah, dan `bun run build`.
- [ ] Verifikasi live browser (PWA manifest & SW registration + UI Pengaturan Notifikasi + screenshot proof) serta uji jalan aplikasi Electron desktop (`bun run dev:desktop`).
- [ ] Konfigurasi `electron-builder` untuk build Windows `.exe` (`bun run build:desktop`).
- [ ] Commit lokal bertahap secara atomik untuk setiap milestone.
