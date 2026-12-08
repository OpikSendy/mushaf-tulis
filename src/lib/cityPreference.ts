import { DEFAULT_QIBLA_CITY, INDONESIAN_CITIES } from "@/data/indonesianCities";

export const SELECTED_CITY_STORAGE_KEY = "mushaf-tulis-city-id-v1";
export const SELECTED_CITY_EVENT = "mushaf-tulis-city-change";

export function subscribeSelectedCity(callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  window.addEventListener("storage", callback);
  window.addEventListener(SELECTED_CITY_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(SELECTED_CITY_EVENT, callback);
  };
}

export function getSelectedCityIdSnapshot(): string {
  if (typeof window === "undefined") {
    return DEFAULT_QIBLA_CITY.id;
  }
  try {
    const saved = localStorage.getItem(SELECTED_CITY_STORAGE_KEY);
    if (saved && INDONESIAN_CITIES.some((city) => city.id === saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return DEFAULT_QIBLA_CITY.id;
}

export function getServerCityIdSnapshot(): string {
  return DEFAULT_QIBLA_CITY.id;
}

export function setSelectedCityId(cityId: string): void {
  if (typeof window === "undefined") {
    return;
  }
  const valid = INDONESIAN_CITIES.some((city) => city.id === cityId);
  const nextId = valid ? cityId : DEFAULT_QIBLA_CITY.id;
  try {
    localStorage.setItem(SELECTED_CITY_STORAGE_KEY, nextId);
  } catch {
    // Ignore storage write errors
  }
  window.dispatchEvent(new Event(SELECTED_CITY_EVENT));
}
