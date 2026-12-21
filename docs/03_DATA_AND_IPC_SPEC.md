# 03 — Local Data Schema, Electron IPC & PWA Cache Specification

---

## 1. Local Data & Preferences Schema (Zero External DB)

Karena **Mushaf & Tulis** bersifat *local-first* dan offline-capable, seluruh state persisten disimpan secara lokal tanpa membutuhkan database server:
- **Browser / PWA**: `localStorage` + TanStack Query Cache.
- **Electron Desktop**: `userData/preferences.json` (tersinkron dua arah dengan renderer saat startup & perubahan).

```mermaid
erDiagram
    DESKTOP_PREFERENCES {
        string cityId "default: jakarta"
        string qariId "default: 05"
        string atmosphere "warm | sepia | night"
        boolean autoLaunch "default: false"
        boolean minimizeToTray "default: true"
        int preReminderMinutes "0 | 5 | 10 | 15"
        string soundMode "adzan | chime | silent"
        float adzanVolume "0.0 - 1.0"
        boolean pauseMurottalOnAdzan "default: true"
    }

    PRAYER_TOGGLES {
        boolean subuh "default: true"
        boolean dzuhur "default: true"
        boolean ashar "default: true"
        boolean maghrib "default: true"
        boolean isya "default: true"
    }

    TANSTACK_QUERY_CACHE {
        string queryKey "surah-list | surah-detail:{no} | tafsir:{no} | mushaf-page:{no}"
        json data "Cached API payload"
        number updatedAt "Unix timestamp ms"
        number staleTime "24h - 7d"
    }

    DESKTOP_PREFERENCES ||--|| PRAYER_TOGGLES : contains
```

### TypeScript Contract (`src/types/desktop.ts`)
```ts
export type AdzanSoundMode = "adzan" | "chime" | "silent";

export interface PrayerNotificationToggles {
  subuh: boolean;
  dzuhur: boolean;
  ashar: boolean;
  maghrib: boolean;
  isya: boolean;
}

export interface DesktopNotificationPrefs {
  cityId: string;
  autoLaunch: boolean;
  minimizeToTray: boolean;
  preReminderMinutes: 0 | 5 | 10 | 15;
  soundMode: AdzanSoundMode;
  adzanVolume: number;
  pauseMurottalOnAdzan: boolean;
  enabledPrayers: PrayerNotificationToggles;
}

export interface AdzanTriggerPayload {
  kind: "pre-reminder" | "adzan";
  prayerId: "subuh" | "dzuhur" | "ashar" | "maghrib" | "isya";
  prayerLabel: string;
  cityName: string;
  formattedTime: string;
  soundMode: AdzanSoundMode;
  volume: number;
}
```

---

## 2. Electron IPC Channel Contracts (`window.mushafDesktop`)

### Renderer → Main (`ipcRenderer.invoke` / `send`)
| Channel | Direction | Payload | Response / Behavior |
| :--- | :--- | :--- | :--- |
| `mushaf:get-prefs` | Invoke | `void` | Mengembalikan `DesktopNotificationPrefs` dari `userData/preferences.json`. |
| `mushaf:update-prefs` | Invoke | `Partial<DesktopNotificationPrefs>` | Menyimpan preferensi baru, meng-update `app.setLoginItemSettings` jika `autoLaunch` berubah, dan me-reschedule `AdzanScheduler`. |
| `mushaf:sync-murottal-state` | Send | `{ isPlaying: boolean; title: string | null }` | Memperbarui label tombol Play/Pause di System Tray. |
| `mushaf:test-adzan` | Invoke | `{ prayerId: "dzuhur" \| "subuh" }` | Memicu Native Notification + event `mushaf:adzan-trigger` untuk pengujian langsung. |
| `mushaf:stop-adzan` | Send | `void` | Menghentikan status Adzan aktif & menyembunyikan item "Hentikan Adzan" di Tray. |

### Main → Renderer (`webContents.send`)
| Channel | Payload | Handler di Renderer |
| :--- | :--- | :--- |
| `mushaf:adzan-trigger` | `AdzanTriggerPayload` | Menjeda Murottal jika aktif, memutar MP3 Adzan/Chime sesuai `soundMode`, menampilkan banner ringkas "Hentikan Adzan". |
| `mushaf:adzan-stop` | `void` | Menghentikan audio Adzan yang sedang diputar di renderer. |
| `mushaf:tray-toggle-murottal` | `void` | Menjalankan `Play / Pause` pada global Murottal player di `page.tsx`. |
| `mushaf:navigate-mode` | `"HOME" \| "MUSHAF" \| "QURAN" \| "AUDIO" \| "SHOLAT"` | Membuka tab tertentu saat dipilih dari menu Tray / klik Notifikasi OS. |

---

## 3. TanStack Query Cache Policy

| Query Key | Source | `staleTime` | `gcTime` | Tujuan UX |
| :--- | :--- | :--- | :--- | :--- |
| `["surah-list"]` | `https://equran.id/api/v2/surat` | `7 hari` | `30 hari` | Daftar 114 Surah instan tanpa reload di tab 114 Surah & Murottal |
| `["surah-detail", surahNo]` | `https://equran.id/api/v2/surat/{no}` | `7 hari` | `30 hari` | Buka ulang surah tanpa kedip loading |
| `["tafsir", surahNo]` | `https://equran.id/api/v2/tafsir/{no}` | `7 hari` | `30 hari` | Overlay Tafsir 3D langsung tampil untuk surah yang pernah dibuka |
| `["mushaf-page", pageNo]` | `api.quran.com` / loader Mushaf | `7 hari` | `30 hari` | Balik halaman 2D/3D mulus + prefetch halaman `n+1` & `n+2` |

---

## 4. PWA Service Worker Caching Matrix (`public/sw.js`)

| Resource Type | Pattern | Strategy | Notes |
| :--- | :--- | :--- | :--- |
| App Icons & Local Audio | `/icons/*`, `/audio/*` | **Cache-First** | Instan & 100% offline untuk Adzan & sholat |
| Static Next Assets | `/_next/static/*` | **Cache-First** | Immutable hashed bundles |
| Quran / Tafsir API JSON | `equran.id/api/v2/*` | **Stale-While-Revalidate** | Tampil instan dari cache, update diam-diam di background |
| Document Navigation | `/` | **Network-First (Cache Fallback)** | Tetap terbuka saat offline |
