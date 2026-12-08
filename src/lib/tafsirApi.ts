import type {
  TafsirAyatItem,
  TafsirSurahData,
  TafsirSurahResponse,
} from "@/types/mushaf3d";

const TAFSIR_API_BASE = "https://equran.id/api/v2/tafsir";

interface InflightEntry {
  surahNo: number;
  promise: Promise<TafsirSurahData>;
  controller: AbortController;
  activeCallers: number;
  hasUnabortableCaller: boolean;
}

const tafsirCache = new Map<number, TafsirSurahData>();
const inflightRequests = new Map<number, InflightEntry>();

function createAbortError(message = "Permintaan tafsir dibatalkan."): Error {
  if (typeof DOMException !== "undefined") {
    return new DOMException(message, "AbortError");
  }
  const err = new Error(message);
  err.name = "AbortError";
  return err;
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export function validateSurahNumber(nomorSurah: number): number {
  if (
    typeof nomorSurah !== "number" ||
    !Number.isInteger(nomorSurah) ||
    nomorSurah < 1 ||
    nomorSurah > 114
  ) {
    throw new RangeError(
      `Nomor surah tidak valid (${String(nomorSurah)}). Harus bilangan bulat antara 1 dan 114.`,
    );
  }
  return nomorSurah;
}

export function parseTafsirSurahResponse(payload: unknown): TafsirSurahData {
  if (!payload || typeof payload !== "object") {
    throw new Error("Format respons tafsir tidak valid (bukan objek JSON).");
  }

  const record = payload as Partial<TafsirSurahResponse>;
  if (record.code !== 200) {
    throw new Error(
      `Respons tafsir gagal dengan kode ${String(record.code ?? "unknown")}${
        record.message ? `: ${record.message}` : ""
      }.`,
    );
  }

  const data = record.data;
  if (!data || typeof data !== "object") {
    throw new Error("Data tafsir surah tidak ditemukan dalam respons.");
  }

  if (
    typeof data.nomor !== "number" ||
    !Number.isInteger(data.nomor) ||
    data.nomor < 1 ||
    data.nomor > 114
  ) {
    throw new Error("Nomor surah pada data tafsir tidak valid.");
  }

  if (!Array.isArray(data.tafsir)) {
    throw new Error("Daftar tafsir ayat tidak tersedia dalam respons surah.");
  }

  const normalizedTafsir: TafsirAyatItem[] = [];
  for (const item of data.tafsir) {
    if (
      item &&
      typeof item === "object" &&
      typeof item.ayat === "number" &&
      typeof item.teks === "string"
    ) {
      normalizedTafsir.push({
        ayat: item.ayat,
        teks: item.teks,
      });
    }
  }

  return {
    nomor: data.nomor,
    nama: typeof data.nama === "string" ? data.nama : "",
    namaLatin: typeof data.namaLatin === "string" ? data.namaLatin : "",
    jumlahAyat:
      typeof data.jumlahAyat === "number"
        ? data.jumlahAyat
        : normalizedTafsir.length,
    tempatTurun: typeof data.tempatTurun === "string" ? data.tempatTurun : "",
    arti: typeof data.arti === "string" ? data.arti : "",
    deskripsi: typeof data.deskripsi === "string" ? data.deskripsi : "",
    audioFull:
      data.audioFull && typeof data.audioFull === "object" ? data.audioFull : {},
    tafsir: normalizedTafsir,
    suratSelanjutnya:
      data.suratSelanjutnya && typeof data.suratSelanjutnya === "object"
        ? data.suratSelanjutnya
        : false,
    suratSebelumnya:
      data.suratSebelumnya && typeof data.suratSebelumnya === "object"
        ? data.suratSebelumnya
        : false,
  };
}

export function getAyatTafsir(
  surahData: TafsirSurahData | null | undefined,
  nomorAyat: number,
): TafsirAyatItem | null {
  if (
    !surahData ||
    !Array.isArray(surahData.tafsir) ||
    typeof nomorAyat !== "number" ||
    !Number.isInteger(nomorAyat) ||
    nomorAyat < 1
  ) {
    return null;
  }

  return surahData.tafsir.find((item) => item.ayat === nomorAyat) ?? null;
}

function attachCallerToInflight(
  entry: InflightEntry,
  signal?: AbortSignal,
): Promise<TafsirSurahData> {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }

  entry.activeCallers += 1;

  if (!signal) {
    entry.hasUnabortableCaller = true;
    return entry.promise;
  }

  return new Promise<TafsirSurahData>((resolve, reject) => {
    let settled = false;

    const onAbort = () => {
      if (settled) return;
      settled = true;
      entry.activeCallers = Math.max(0, entry.activeCallers - 1);
      if (!entry.hasUnabortableCaller && entry.activeCallers === 0) {
        if (inflightRequests.get(entry.surahNo) === entry) {
          inflightRequests.delete(entry.surahNo);
        }
        entry.controller.abort();
      }
      reject(createAbortError());
    };

    signal.addEventListener("abort", onAbort, { once: true });

    entry.promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        if (settled) return;
        settled = true;
        resolve(value);
      },
      (err) => {
        signal.removeEventListener("abort", onAbort);
        if (settled) return;
        settled = true;
        reject(err);
      },
    );
  });
}

export async function fetchSurahTafsir(
  nomorSurah: number,
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<TafsirSurahData> {
  const validSurahNo = validateSurahNumber(nomorSurah);

  if (signal?.aborted) {
    throw createAbortError();
  }

  const cached = tafsirCache.get(validSurahNo);
  if (cached) {
    return cached;
  }

  const existingInflight = inflightRequests.get(validSurahNo);
  if (existingInflight) {
    return attachCallerToInflight(existingInflight, signal);
  }

  const controller = new AbortController();
  const entry: InflightEntry = {
    surahNo: validSurahNo,
    promise: Promise.resolve() as unknown as Promise<TafsirSurahData>,
    controller,
    activeCallers: 0,
    hasUnabortableCaller: false,
  };

  entry.promise = (async () => {
    try {
      const response = await fetcher(`${TAFSIR_API_BASE}/${validSurahNo}`, {
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(
          `Gagal memuat tafsir surah ${validSurahNo} (HTTP ${response.status}).`,
        );
      }

      const payload: unknown = await response.json();
      const parsed = parseTafsirSurahResponse(payload);
      tafsirCache.set(validSurahNo, parsed);
      return parsed;
    } catch (error) {
      if (isAbortError(error)) {
        throw error;
      }
      if (error instanceof Error) {
        throw error.message.startsWith("Gagal memuat tafsir surah")
          ? error
          : new Error(
              `Gagal memuat tafsir surah ${validSurahNo}: ${error.message}`,
            );
      }
      throw new Error(
        `Gagal memuat tafsir surah ${validSurahNo}: kesalahan tidak diketahui.`,
      );
    } finally {
      if (inflightRequests.get(validSurahNo) === entry) {
        inflightRequests.delete(validSurahNo);
      }
    }
  })();

  inflightRequests.set(validSurahNo, entry);
  return attachCallerToInflight(entry, signal);
}

export function clearTafsirCache(): void {
  tafsirCache.clear();
  inflightRequests.clear();
}
