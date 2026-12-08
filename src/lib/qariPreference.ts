import { DEFAULT_QARI_ID, QARI_LIST, type QariId } from "@/data/qaris";

export const SELECTED_QARI_STORAGE_KEY = "mushaf-tulis-qari-id-v1";
export const SELECTED_QARI_EVENT = "mushaf-tulis-qari-change";

export function subscribeSelectedQari(callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  window.addEventListener("storage", callback);
  window.addEventListener(SELECTED_QARI_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(SELECTED_QARI_EVENT, callback);
  };
}

export function getSelectedQariIdSnapshot(): QariId {
  if (typeof window === "undefined") {
    return DEFAULT_QARI_ID;
  }
  try {
    const saved = localStorage.getItem(SELECTED_QARI_STORAGE_KEY);
    if (saved && QARI_LIST.some((q) => q.id === saved)) {
      return saved as QariId;
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_QARI_ID;
}

export function getServerQariIdSnapshot(): QariId {
  return DEFAULT_QARI_ID;
}

export function setSelectedQariId(qariId: string): void {
  if (typeof window === "undefined") {
    return;
  }
  const valid = QARI_LIST.find((q) => q.id === qariId);
  const nextId: QariId = valid ? valid.id : DEFAULT_QARI_ID;
  try {
    localStorage.setItem(SELECTED_QARI_STORAGE_KEY, nextId);
  } catch {
    // Ignore storage write errors
  }
  window.dispatchEvent(new Event(SELECTED_QARI_EVENT));
}
