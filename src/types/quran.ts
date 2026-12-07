export interface SurahSummary {
  nomor: number;
  nama: string;
  namaLatin: string;
  jumlahAyat: number;
  tempatTurun: "Mekah" | "Madinah" | string;
  arti: string;
  deskripsi: string;
  audioFull: Record<string, string>;
}

export interface AyatItem {
  nomorAyat: number;
  teksArab: string;
  teksLatin: string;
  teksIndonesia: string;
  audio: Record<string, string>;
}

export interface SurahDetail extends SurahSummary {
  ayat: AyatItem[];
}

export interface WritingTarget {
  label: string;
  arabicText: string;
  translation?: string;
  sourceRef?: string;
}

export interface SavedWritingNote {
  id: string;
  label: string;
  dataUrl: string;
  createdAt: string;
}

export interface MushafWord {
  id: number;
  position: number;
  textUthmani: string;
  charType: "word" | "end" | string;
  lineNumber: number;
  verseKey: string;
}

export interface MushafVerseMeta {
  id: number;
  verseKey: string;
  surahNumber: number;
  verseNumber: number;
  juzNumber: number;
  pageNumber: number;
  fullArabic: string;
  translation: string;
}

export interface MushafPageData {
  pageNumber: number;
  juz: number;
  surahNumbers: number[];
  wordsByLine: Record<number, MushafWord[]>;
  surahBannersByLine: Record<number, number>;
  basmalahLines: number[];
  versesByKey: Record<string, MushafVerseMeta>;
}

export interface AudioTrack {
  key: string;
  title: string;
  subtitle?: string;
  url: string;
}
