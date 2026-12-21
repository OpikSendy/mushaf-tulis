import { useQuery } from "@tanstack/react-query";
import { fetchSurahTafsir } from "@/lib/tafsirApi";
import type { SurahDetail, SurahSummary } from "@/types/quran";

export const SURAH_LIST_CACHE_KEY = "mushaf-tulis-surah-list-cache-v1";

export const QURAN_QUERY_KEYS = {
  surahList: ["surah-list"] as const,
  surahDetail: (surahNo: number) => ["surah-detail", surahNo] as const,
  tafsir: (surahNo: number) => ["tafsir", surahNo] as const,
};

export function readCachedSurahList(): SurahSummary[] | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = localStorage.getItem(SURAH_LIST_CACHE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as SurahSummary[];
    }
  } catch {
    // Ignore storage read errors
  }
  return undefined;
}

export function writeCachedSurahList(list: SurahSummary[]): void {
  if (typeof window === "undefined" || list.length === 0) return;
  try {
    localStorage.setItem(SURAH_LIST_CACHE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchSurahList(signal?: AbortSignal): Promise<SurahSummary[]> {
  const res = await fetch("https://equran.id/api/v2/surat", { signal });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const json = await res.json();
  if (!Array.isArray(json?.data)) {
    throw new Error("Format daftar surah tidak valid");
  }
  const list = json.data as SurahSummary[];
  writeCachedSurahList(list);
  return list;
}

export async function fetchSurahDetail(
  surahNo: number,
  signal?: AbortSignal,
): Promise<SurahDetail> {
  if (!Number.isInteger(surahNo) || surahNo < 1 || surahNo > 114) {
    throw new RangeError(`Nomor surah tidak valid: ${surahNo}`);
  }
  const res = await fetch(`https://equran.id/api/v2/surat/${surahNo}`, { signal });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const json = await res.json();
  if (!json?.data || typeof json.data.nomor !== "number") {
    throw new Error("Format detail surah tidak valid");
  }
  return json.data as SurahDetail;
}

export function useSurahListQuery(enabled = true) {
  return useQuery({
    queryKey: QURAN_QUERY_KEYS.surahList,
    queryFn: ({ signal }) => fetchSurahList(signal),
    initialData: () => readCachedSurahList(),
    initialDataUpdatedAt: () => (readCachedSurahList() ? Date.now() : 0),
    enabled,
  });
}

export function useSurahDetailQuery(surahNo: number, enabled = true) {
  return useQuery({
    queryKey: QURAN_QUERY_KEYS.surahDetail(surahNo),
    queryFn: ({ signal }) => fetchSurahDetail(surahNo, signal),
    enabled: enabled && surahNo >= 1 && surahNo <= 114,
  });
}

export function useSurahTafsirQuery(surahNo: number, enabled = true) {
  return useQuery({
    queryKey: QURAN_QUERY_KEYS.tafsir(surahNo),
    queryFn: ({ signal }) => fetchSurahTafsir(surahNo, signal),
    enabled: enabled && surahNo >= 1 && surahNo <= 114,
  });
}
