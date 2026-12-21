# 02 — Technical Requirement Document (TRD) & Architecture
## Mushaf & Tulis: Hybrid PWA + Electron Desktop Companion

---

## 1. Tech Stack Confirmation

| Lapisan | Teknologi | Peran |
| :--- | :--- | :--- |
| **Web / UI Core** | Next.js `16.5.0` (App Router, Turbopack), React `19.3.1`, Tailwind CSS v4 | UI utama aplikasi (Web, PWA, dan Renderer Electron) |
| **Runtime & Package Manager** | Bun `1.3.14` | Package manager, script runner, dan unit test runner (`bun test`) |
| **Client Data & Cache** | `@tanstack/react-query` v5 | Caching 114 Surah, Tafsir, Mushaf, dan *zero-flicker reload* |
| **PWA** | Next.js `src/app/manifest.ts` + Native `public/sw.js` | Installable Web App & offline asset caching (tanpa plugin webpack legacy) |
| **Desktop Shell** | `electron` + `electron-builder` | System Tray, Close-to-Tray, Native OS Notification, Auto-Launch, Installer `.exe` |
| **Prayer Calculation** | `adhan` `^4.4.6` (shared logic) | Perhitungan Kemenag RI identik di Web & Electron Main Process |
| **Icon Generator** | `sharp` + `png-to-ico` (dev script) | Generate otomatis `.png` multi-ukuran & `.ico` dari `src/app/icon.svg` |

> **Catatan Arsitektur**: Next.js 16 menggunakan Turbopack secara default. Oleh karena itu, PWA dibangun menggunakan **Next.js built-in `app/manifest.ts` + hand-crafted Service Worker (`public/sw.js`)** — jauh lebih bersih, kompatibel 100% dengan Turbopack, dan bebas konflik `next-pwa` webpack lama.

---

## 2. System Architecture Diagram

```mermaid
flowchart TD
    subgraph Shared["Shared Domain Logic (src/lib/)"]
        PT["prayerTimes.ts (adhan Kemenag RI)"]
        Cities["indonesianCities.ts"]
        Qaris["qaris.ts"]
    end

    subgraph Renderer["Next.js 16 Renderer (Web / PWA / Electron Window)"]
        UI["Mushaf & Tulis UI (React 19)"]
        TQ["TanStack Query Cache + Local Persistence"]
        Audio["Global Murottal & Adzan Audio Engine"]
        SW["PWA Service Worker (public/sw.js)"]
        UI <--> TQ
        UI <--> Audio
        UI -.-> SW
    end

    subgraph Bridge["Electron Preload (contextBridge)"]
        API["window.mushafDesktop (Typed IPC)"]
    end

    subgraph Main["Electron Main Process (Node.js)"]
        Win["BrowserWindow (Close-to-Tray)"]
        Tray["Windows System Tray + Dynamic Countdown"]
        Sched["AdzanScheduler (Kemenag RI Timer)"]
        Notif["Native OS Notification"]
        Store["Local Config JSON (userData)"]
        Auto["Auto-Launch (app.setLoginItemSettings)"]
    end

    PT --> UI
    PT --> Sched
    Cities --> Sched
    UI <--> API
    API <--> Main
    Sched --> Notif
    Sched -->|"IPC: adzan-trigger"| Audio
    Tray -->|"IPC: murottal-toggle / open-tab"| UI
    Main <--> Store
    Main --> Win
    Main --> Auto
```

---

## 3. Desktop Lifecycle & Adzan Playback Strategy

1. **Single Instance Lock (`app.requestSingleInstanceLock()`)**
   - Mencegah aplikasi terbuka dua kali; jika user mengklik shortcut `.exe` saat aplikasi sudah berjalan di System Tray, jendela yang ada akan di-restore & difokuskan.
2. **Close-to-Tray vs Quit**
   - Event `close` pada `BrowserWindow` dicegah (`event.preventDefault(); win.hide()`) kecuali flag `isQuitting === true` (ketika user memilih **"Keluar Sepenuhnya"** dari menu Tray).
3. **Audio Adzan di Background**
   - Karena `BrowserWindow` hanya di-`hide()` (tidak dihancurkan) saat masuk ke Tray, `<audio>` di renderer (atau hidden audio channel) tetap siap memutar MP3 Adzan lokal (`/audio/adzan-regular.mp3`, `/audio/adzan-subuh.mp3`, `/audio/chime-reminder.mp3`) secara instan ketika Main Process mengirim event `mushaf:adzan-trigger`.
   - Saat `mushaf:adzan-trigger` diterima:
     1. Jika Murottal sedang berputar, otomatis di-pause.
     2. Audio Adzan diputar sesuai preferensi user.
     3. Native OS Notification muncul dengan judul (misal *"Waktu Dzuhur Telah Tiba — Kota Jakarta"*) dan tombol klik untuk membuka aplikasi / menghentikan Adzan.
     4. Menu Tray otomatis menampilkan item **"Hentikan Adzan"**.
4. **Efisiensi Scheduler**
   - `AdzanScheduler` menghitung jadwal hari ini (dan Subuh besok) memakai `adhan` + koordinat kota aktif, lalu memasang *single `setTimeout`* ke event terdekat (pra-sholat atau tepat waktu sholat), ditambah *heartbeat* ringan tiap 60 detik untuk memperbarui tooltip/label countdown di System Tray dan menangani perubahan jam/bangun dari *sleep* (`powerMonitor.on('resume')`).

---

## 4. Security & IPC Boundary

- `BrowserWindow.webPreferences`:
  - `contextIsolation: true`
  - `nodeIntegration: false`
  - `sandbox: true`
  - `preload: path.join(__dirname, "preload.cjs")`
- Renderer **tidak pernah** mengakses `fs`, `child_process`, atau `electron` secara langsung. Semua interaksi melewati kontrak bertipe di `window.mushafDesktop` (dan aplikasi web/PWA biasa mendeteksi `typeof window.mushafDesktop !== "undefined"` secara aman tanpa error).

---

## 5. Folder Structure Specification

```text
mushaf-tulis/
├── docs/
│   ├── 01_PRD.md
│   ├── 02_TRD.md
│   ├── 03_DATA_AND_IPC_SPEC.md
│   └── 04_ROADMAP_TASKS.md
├── electron/
│   ├── main.ts                 # Electron Main Process, Window, Tray, PowerMonitor
│   ├── preload.ts              # Typed contextBridge (window.mushafDesktop)
│   ├── scheduler.ts            # Kemenag RI Adzan & Pre-Adzan Scheduler
│   ├── store.ts                # JSON preferences persistence in app.getPath('userData')
│   └── tsconfig.json           # Compile Electron TS -> dist-electron/*.cjs
├── build/
│   ├── icon.ico                # Generated Windows multi-size icon
│   ├── icon.png                # Generated 512x512 desktop icon
│   └── tray-icon.png           # Generated 32x32 crisp tray icon
├── public/
│   ├── icons/
│   │   ├── icon-192.png
│   │   ├── icon-512.png
│   │   ├── icon-maskable-512.png
│   │   └── apple-touch-icon.png
│   ├── audio/
│   │   ├── adzan-regular.mp3   # Audio Adzan lokal (offline)
│   │   ├── adzan-subuh.mp3     # Audio Adzan Subuh lokal (offline)
│   │   └── reminder-chime.mp3  # Chime pengingat pra-sholat
│   └── sw.js                   # PWA Service Worker
├── scripts/
│   └── generate-icons.ts       # SVG -> PNG & ICO automated asset pipeline
└── src/
    ├── app/
    │   ├── manifest.ts         # Next.js Web App Manifest
    │   └── layout.tsx          # Metadata icons, manifest link, QueryProvider, SW registration
    ├── components/
    │   ├── providers/
    │   │   └── AppProviders.tsx # TanStack QueryClientProvider + Desktop IPC Bridge Hook
    │   └── desktop/
    │       └── NotificationSettingsModal.tsx # UI Pengaturan Adzan, Suara, & Auto-Start
    └── types/
        └── desktop.ts          # Shared TypeScript interfaces for IPC & Desktop Prefs
```

---

## 6. Build & Execution Strategy

### Development Mode
- **Web / PWA**: `bun run dev` (Next.js Turbopack di `http://localhost:3000`).
- **Desktop Dev**: `bun run dev:desktop` (menjalankan Next.js dev server + compile `electron/*.ts` + meluncurkan Electron menunjuk ke dev server).

### Production Packaging (Windows)
- `next.config.ts` mendukung mode produksi (`next build` + `output: "standalone"` untuk dibundel ke dalam resource Electron agar **100% offline tanpa perlu server eksternal** saat `.exe` dibuka!).
- `bun run build:desktop`:
  1. `bun run generate:icons` (memastikan `.ico` & `.png` selalu sinkron dengan `icon.svg`).
  2. `bun run build` (Next.js production standalone build).
  3. Compile `electron/` → `dist-electron/`.
  4. `electron-builder --win` → menghasilkan installer NSIS (`Mushaf-Tulis-Setup.exe`) dan versi portable.
