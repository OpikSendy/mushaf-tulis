import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  Notification,
  powerMonitor,
  Tray,
} from "electron";
import path from "node:path";
import type {
  AdzanTriggerPayload,
  DesktopNavMode,
  DesktopNotificationPrefs,
  MurottalTrayState,
} from "../src/types/desktop";
import {
  computeNextPrayerSummary,
  computeNextScheduledEvent,
  resolveDesktopCity,
} from "./scheduler";
import { readDesktopPrefs, writeDesktopPrefs } from "./store";

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let isAdzanActive = false;
let murottalState: MurottalTrayState = { isPlaying: false, title: null };
let schedulerTimer: NodeJS.Timeout | null = null;
let trayTickTimer: NodeJS.Timeout | null = null;

const APP_URL = process.env.MUSHAF_DESKTOP_URL || "http://localhost:3000";

function getRootDir(): string {
  return app.isPackaged ? process.resourcesPath : path.resolve(__dirname, "..");
}

function getBuildAsset(filename: string): string {
  return path.join(getRootDir(), "build", filename);
}

function restoreMainWindow(targetMode?: DesktopNavMode) {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  if (targetMode) {
    mainWindow.webContents.send("mushaf:navigate-mode", targetMode);
  }
}

function rebuildTrayMenu() {
  if (!tray) return;
  const prefs = readDesktopPrefs(app.getPath("userData"));
  const summary = computeNextPrayerSummary(prefs);

  tray.setToolTip(
    `Mushaf & Tulis · Menuju ${summary.prayerLabel} (${summary.countdownText}) · ${summary.cityName}`,
  );

  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: `Menuju ${summary.prayerLabel} · ${summary.formattedTime} (${summary.cityName})`,
      enabled: false,
    },
    {
      label: `Sisa waktu: ${summary.countdownText}`,
      enabled: false,
    },
    { type: "separator" },
    {
      label: murottalState.isPlaying
        ? `Jeda Murottal${murottalState.title ? ` (${murottalState.title})` : ""}`
        : "Putar / Lanjutkan Murottal",
      click: () => {
        mainWindow?.webContents.send("mushaf:tray-toggle-murottal");
      },
    },
    ...(isAdzanActive
      ? [
          {
            label: "Hentikan Adzan",
            click: () => {
              isAdzanActive = false;
              mainWindow?.webContents.send("mushaf:adzan-stop");
              rebuildTrayMenu();
            },
          } satisfies Electron.MenuItemConstructorOptions,
        ]
      : []),
    { type: "separator" },
    {
      label: "Buka Mushaf & Tulis",
      click: () => restoreMainWindow(),
    },
    {
      label: "Waktu Sholat",
      click: () => restoreMainWindow("HOME"),
    },
    {
      label: "Mushaf Buku",
      click: () => restoreMainWindow("MUSHAF"),
    },
    {
      label: "Murottal Audio",
      click: () => restoreMainWindow("AUDIO"),
    },
    { type: "separator" },
    {
      label: "Jalankan saat Windows Menyala",
      type: "checkbox",
      checked: prefs.autoLaunch,
      click: (item) => {
        const updated = writeDesktopPrefs(app.getPath("userData"), {
          autoLaunch: item.checked,
        });
        app.setLoginItemSettings({ openAtLogin: updated.autoLaunch });
        rebuildTrayMenu();
      },
    },
    {
      label: "Keluar Sepenuhnya",
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ];

  tray.setContextMenu(Menu.buildFromTemplate(template));
}

function fireAdzanEvent(payload: AdzanTriggerPayload) {
  const title =
    payload.kind === "pre-reminder"
      ? `${payload.prayerLabel} sebentar lagi (${payload.formattedTime})`
      : `Waktu ${payload.prayerLabel} Telah Tiba — ${payload.cityName}`;
  const body =
    payload.kind === "pre-reminder"
      ? `Bersiap menuju sholat ${payload.prayerLabel} di Kota ${payload.cityName}.`
      : `Saatnya menunaikan sholat ${payload.prayerLabel} (${payload.formattedTime}).`;

  if (Notification.isSupported()) {
    const notif = new Notification({
      title,
      body,
      icon: getBuildAsset("icon.png"),
      silent: payload.soundMode === "silent",
    });
    notif.on("click", () => restoreMainWindow("HOME"));
    notif.show();
  }

  if (payload.kind === "adzan" && payload.soundMode !== "silent") {
    isAdzanActive = true;
  }
  mainWindow?.webContents.send("mushaf:adzan-trigger", payload);
  rebuildTrayMenu();
}

function rescheduleAdzan() {
  if (schedulerTimer) {
    clearTimeout(schedulerTimer);
    schedulerTimer = null;
  }
  const prefs = readDesktopPrefs(app.getPath("userData"));
  const nextEvent = computeNextScheduledEvent(prefs);
  if (!nextEvent) {
    rebuildTrayMenu();
    return;
  }

  const delayMs = Math.max(1000, nextEvent.triggerAt.getTime() - Date.now());
  // Cap single setTimeout to 6 hours to remain resilient to system clock/sleep
  const MAX_TIMEOUT_MS = 6 * 60 * 60 * 1000;
  if (delayMs > MAX_TIMEOUT_MS) {
    schedulerTimer = setTimeout(rescheduleAdzan, MAX_TIMEOUT_MS);
  } else {
    schedulerTimer = setTimeout(() => {
      fireAdzanEvent(nextEvent.payload);
      rescheduleAdzan();
    }, delayMs);
  }
  rebuildTrayMenu();
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 920,
    minHeight: 640,
    title: "Mushaf & Tulis — Sanctuary Desktop",
    icon: getBuildAsset("icon.png"),
    autoHideMenuBar: true,
    backgroundColor: "#F7F3EA",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadURL(APP_URL);

  mainWindow.on("close", (event) => {
    const prefs = readDesktopPrefs(app.getPath("userData"));
    if (!isQuitting && prefs.minimizeToTray) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function registerIpc() {
  ipcMain.handle("mushaf:get-prefs", () => {
    return readDesktopPrefs(app.getPath("userData"));
  });

  ipcMain.handle(
    "mushaf:update-prefs",
    (_event, patch: Partial<DesktopNotificationPrefs>) => {
      const updated = writeDesktopPrefs(app.getPath("userData"), patch);
      if (typeof patch.autoLaunch === "boolean") {
        app.setLoginItemSettings({ openAtLogin: updated.autoLaunch });
      }
      rescheduleAdzan();
      return updated;
    },
  );

  ipcMain.on("mushaf:sync-murottal-state", (_event, state: MurottalTrayState) => {
    murottalState = state;
    rebuildTrayMenu();
  });

  ipcMain.handle(
    "mushaf:test-adzan",
    (_event, args: { prayerId?: "dzuhur" | "subuh" }) => {
      const prefs = readDesktopPrefs(app.getPath("userData"));
      const city = resolveDesktopCity(prefs.cityId);
      const prayerId = args?.prayerId ?? "dzuhur";
      fireAdzanEvent({
        kind: "adzan",
        prayerId,
        prayerLabel: prayerId === "subuh" ? "Subuh" : "Dzuhur",
        cityName: city.name,
        formattedTime: prayerId === "subuh" ? "04:15" : "11:54",
        soundMode: prefs.soundMode,
        volume: prefs.adzanVolume,
      });
    },
  );

  ipcMain.on("mushaf:stop-adzan", () => {
    isAdzanActive = false;
    mainWindow?.webContents.send("mushaf:adzan-stop");
    rebuildTrayMenu();
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => restoreMainWindow());

  app.whenReady().then(() => {
    app.setAppUserModelId("com.mushaftulis.desktop");
    registerIpc();
    createWindow();

    tray = new Tray(getBuildAsset("tray-icon.png"));
    tray.on("click", () => restoreMainWindow());

    rescheduleAdzan();
    trayTickTimer = setInterval(rebuildTrayMenu, 30_000);

    powerMonitor.on("resume", () => {
      rescheduleAdzan();
    });
  });

  app.on("before-quit", () => {
    isQuitting = true;
    if (schedulerTimer) clearTimeout(schedulerTimer);
    if (trayTickTimer) clearInterval(trayTickTimer);
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin" && isQuitting) {
      app.quit();
    }
  });
}
