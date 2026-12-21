import { contextBridge, ipcRenderer } from "electron";
import type {
  AdzanTriggerPayload,
  DesktopNavMode,
  DesktopNotificationPrefs,
  MurottalTrayState,
  MushafDesktopBridge,
} from "../src/types/desktop";

function subscribeChannel<T>(channel: string, handler: (arg: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, arg: T) => handler(arg);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

const bridge: MushafDesktopBridge = {
  isDesktop: true,
  getPrefs: () => ipcRenderer.invoke("mushaf:get-prefs"),
  updatePrefs: (patch: Partial<DesktopNotificationPrefs>) =>
    ipcRenderer.invoke("mushaf:update-prefs", patch),
  syncMurottalState: (state: MurottalTrayState) => {
    ipcRenderer.send("mushaf:sync-murottal-state", state);
  },
  testAdzan: (prayerId = "dzuhur") =>
    ipcRenderer.invoke("mushaf:test-adzan", { prayerId }),
  stopAdzan: () => {
    ipcRenderer.send("mushaf:stop-adzan");
  },
  onAdzanTrigger: (handler: (payload: AdzanTriggerPayload) => void) =>
    subscribeChannel("mushaf:adzan-trigger", handler),
  onAdzanStop: (handler: () => void) =>
    subscribeChannel("mushaf:adzan-stop", () => handler()),
  onTrayToggleMurottal: (handler: () => void) =>
    subscribeChannel("mushaf:tray-toggle-murottal", () => handler()),
  onNavigateMode: (handler: (mode: DesktopNavMode) => void) =>
    subscribeChannel("mushaf:navigate-mode", handler),
};

contextBridge.exposeInMainWorld("mushafDesktop", bridge);
