import { afterEach, describe, expect, test } from "bun:test";
import {
  QURAN_QUERY_KEYS,
  fetchSurahDetail,
  fetchSurahList,
} from "@/lib/quranQueries";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("TanStack quranQueries data layer", () => {
  test("produces stable canonical query keys", () => {
    expect(QURAN_QUERY_KEYS.surahList).toEqual(["surah-list"]);
    expect(QURAN_QUERY_KEYS.surahDetail(1)).toEqual(["surah-detail", 1]);
    expect(QURAN_QUERY_KEYS.tafsir(114)).toEqual(["tafsir", 114]);
  });

  test("fetchSurahList parses valid payload and throws on HTTP error", async () => {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          data: [
            {
              nomor: 1,
              nama: "الفاتحة",
              namaLatin: "Al-Fatihah",
              jumlahAyat: 7,
              tempatTurun: "Mekah",
              arti: "Pembukaan",
              deskripsi: "",
              audioFull: {},
            },
          ],
        }),
        { status: 200 },
      )) as unknown as typeof fetch;

    const list = await fetchSurahList();
    expect(list).toHaveLength(1);
    expect(list[0].namaLatin).toBe("Al-Fatihah");

    globalThis.fetch = (async () =>
      new Response("Server Error", { status: 500 })) as unknown as typeof fetch;
    await expect(fetchSurahList()).rejects.toThrow("HTTP 500");
  });

  test("fetchSurahDetail validates surah range and parses detail", async () => {
    await expect(fetchSurahDetail(0)).rejects.toThrow("Nomor surah tidak valid");
    await expect(fetchSurahDetail(115)).rejects.toThrow("Nomor surah tidak valid");

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          data: {
            nomor: 1,
            nama: "الفاتحة",
            namaLatin: "Al-Fatihah",
            jumlahAyat: 7,
            tempatTurun: "Mekah",
            arti: "Pembukaan",
            deskripsi: "",
            audioFull: {},
            ayat: [],
          },
        }),
        { status: 200 },
      )) as unknown as typeof fetch;

    const detail = await fetchSurahDetail(1);
    expect(detail.nomor).toBe(1);
    expect(detail.namaLatin).toBe("Al-Fatihah");
  });
});
