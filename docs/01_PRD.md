# 01 — Product Requirement Document (PRD)
## Mushaf & Tulis: Hybrid PWA + Electron Desktop Companion

---

## 1. Project Overview & Objectives

**Mushaf & Tulis** telah memiliki fitur inti lengkap berbasis web (Waktu Sholat Kemenag RI + Sun-Arc, Mushaf Madinah 15 baris 2D & 3D di atas Rekal, 114 Surah, Murottal 6 Qari, Nulis Sendiri, serta Tutorial Sholat 3D & Kiblat).

Namun, keterbatasan *sandbox* browser membuat dua kebutuhan ibadah harian di desktop tidak dapat berjalan maksimal:
1. **Pengingat Sholat & Adzan Otomatis di Background**: Browser tidak dapat memutar audio Adzan atau mengirim notifikasi terjadwal secara andal ketika semua jendela/tab ditutup.
2. **Pengalaman Reload & Navigasi Tanpa Kedip**: Pengambilan data 114 Surah, Tafsir, dan halaman Mushaf masih bergantung pada *in-memory state* komponen yang hilang saat reload.

**Tujuan Inisiatif Hybrid PWA + Electron Desktop**:
- Menghadirkan **PWA** yang dapat di-install langsung dari browser modern dengan ikon resmi, *app shell* cepat, dan *caching* aset offline.
- Menghadirkan **Electron Desktop Companion** yang hidup di **System Tray Windows** 24/7, menampilkan *countdown* sholat berikutnya, mengirim **Native OS Notification + Audio Adzan otomatis**, serta menyediakan kontrol cepat **Murottal** tanpa membuka browser.
- Mengintegrasikan **TanStack Query** agar perpindahan tab, *re-open* aplikasi, dan *reload* tidak terasa lambat atau berkedip (*stale-while-revalidate* + persistensi lokal).

---

## 2. Target Users & User Stories

### Persona 1 — Pekerja Remote / Developer Desktop (contoh: *Rangga Pratama*)
- **As a** pengguna laptop harian yang bekerja 8–10 jam di depan layar,
- **I want** ikon aplikasi kecil di System Tray yang memberi notifikasi 10 menit sebelum waktu sholat dan memutar Adzan tepat waktu meski browser sedang tertutup,
- **So that** saya tidak terlewat waktu sholat saat fokus bekerja.

### Persona 2 — Pendengar Murottal & Pembaca Mushaf (contoh: *Cut Mutia*)
- **As a** pengguna yang sering menyimak Murottal sambil bekerja dan membaca Mushaf saat istirahat,
- **I want** mengontrol Play/Pause Murottal langsung dari System Tray dan membuka halaman Mushaf tanpa loading berulang,
- **So that** pengalaman ibadah terasa tenang, instan, dan bebas distraksi.

### Persona 3 — Pengguna Web / Multi-Perangkat (contoh: *Bagus Tri Wicaksono*)
- **As a** pengguna yang tidak ingin meng-install `.exe` di perangkat kantor,
- **I want** meng-install versi PWA langsung dari Edge/Chrome dengan ikon aplikasi yang rapi,
- **So that** saya tetap mendapatkan jendela aplikasi terpisah dan dukungan offline.

---

## 3. Core Features & Prioritization

### P0 — Must Have (Fase Inti)
1. **Unified App Icon Pipeline**
   - Generate otomatis seluruh ukuran ikon dari sumber tunggal [icon.svg](file:///c:/Capstone/mushaf-tulis/src/app/icon.svg):
     - PWA: `192×192`, `512×512`, `maskable-512×512`, `apple-touch-icon` (`180×180`).
     - Electron Desktop: `build/icon.ico` (multi-size 16–256px untuk Windows), `build/icon.png` (`512×512`), `build/tray-icon.png` (`32×32` crisp).
2. **PWA Foundation (`manifest.ts` + Service Worker)**
   - Web App Manifest resmi Next.js (`src/app/manifest.ts`) dengan `display: "standalone"`, `theme_color` & `background_color` Sanctuary (`#F7F3EA`), serta *shortcuts* ke Waktu Sholat, Mushaf, dan Murottal.
   - Service Worker ringan (`public/sw.js`) untuk caching *app shell*, ikon, font, dan audio lokal.
3. **TanStack Query Data & Cache Layer**
   - Mengelola fetch daftar 114 Surah, detail Surah, Tafsir (`equran.id`), dan halaman Mushaf dengan `staleTime` panjang + persistensi cache lokal sehingga reload/pindah mode tidak memunculkan *loading flicker*.
4. **Electron Desktop App + System Tray**
   - Membungkus aplikasi Next.js dalam jendela Electron yang bersih (tanpa menu bar default browser yang mengganggu).
   - **Close-to-Tray**: Menutup jendela tidak mematikan aplikasi; aplikasi tetap aktif ringan di System Tray.
   - **Menu System Tray**:
     - Header status non-klik: `Menuju Dzuhur · 02:14:00 (Jakarta)`
     - `Putar / Jeda Murottal`
     - `Buka Mushaf & Tulis`
     - `Hentikan Adzan` (muncul saat Adzan aktif)
     - `Jalankan saat Windows Menyala` (checkbox)
     - `Keluar Sepenuhnya`
5. **Background Adzan & Pre-Adzan Notification Scheduler**
   - Menggunakan perhitungan astronomi `adhan` standar **Kemenag RI** yang sama persis dengan web (`Subuh 20°`, `Isya 18°`, Syafi'i, ihtiyat `+2 menit`).
   - Tersinkron otomatis saat user mengganti kota di aplikasi.
   - Pengingat pra-sholat yang bisa diatur (misal 10 menit sebelum masuk waktu) + Native OS Notification + pemutaran audio Adzan lokal (Adzan biasa & Adzan Subuh) dengan tombol hentikan.

### P1 — Should Have
1. **Pengaturan Notifikasi Per-Waktu Sholat**
   - Toggle aktif/nonaktif untuk masing-masing: Subuh, Dzuhur, Ashar, Maghrib, Isya; pilih mode suara (**Adzan Penuh**, **Takbir Singkat / Chime**, atau **Notifikasi Senyap**).
2. **Auto-Pause Murottal Saat Adzan Berkumandang**
   - Jika Murottal sedang diputar ketika waktu sholat tiba, Murottal otomatis dijeda agar tidak bertabrakan dengan suara Adzan.
3. **Quick Adzan Test Button**
   - Tombol "Tes Notifikasi & Suara Adzan" di panel pengaturan desktop agar user bisa memverifikasi volume dan notifikasi OS kapan saja.

### P2 — Nice to Have
1. **Global Media Keyboard Shortcut** (opsional) untuk Play/Pause Murottal saat aplikasi di-minimize.
2. **Mini Floating Widget** (opsional di masa depan) khusus countdown sholat.

---

## 4. Acceptance Criteria

- [ ] Seluruh ikon PWA (`192`, `512`, `maskable`, `apple-touch-icon`) dan Electron (`icon.ico`, `icon.png`, `tray-icon.png`) ter-generate tajam dari `src/app/icon.svg`.
- [ ] Aplikasi web lolos audit installability PWA (valid `manifest.webmanifest`, service worker terdaftar tanpa error).
- [ ] Perpindahan tab dan reload data 114 Surah / Tafsir / Mushaf menggunakan TanStack Query tanpa *flicker* loading berulang pada data yang sudah ter-cache.
- [ ] Aplikasi Electron berjalan mulus di Windows dengan ikon kustom di Taskbar & System Tray, mendukung *minimize-to-tray*.
- [ ] Mengubah kota di UI langsung menyinkronkan jadwal `AdzanScheduler` di proses utama Electron melalui IPC.
- [ ] Notifikasi pra-sholat & pemicu Adzan (termasuk tombol Tes Adzan & Hentikan Adzan) berfungsi nyata dan otomatis menjeda Murottal yang sedang aktif.
- [ ] `bun test`, `eslint` pada file terkait, dan `bun run build` lulus tanpa error.

---

## 5. Non-Functional Requirements

- **Keamanan Electron**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` pada renderer, komunikasi eksklusif lewat `preload.ts`.
- **Efisiensi Resource**: Saat di-minimize ke System Tray, CPU idle mendekati 0% (scheduler mengecek tiap 15–30 detik atau berbasis *next-trigger timeout*, bukan polling 100ms).
- **Offline-First**: Perhitungan jadwal sholat (`adhan`) dan file audio Adzan disimpan lokal sehingga pengingat sholat tetap bekerja 100% tanpa internet.
- **Anti-Bloat**: Tanpa backend server tambahan atau database eksternal; seluruh preferensi disimpan lokal.
