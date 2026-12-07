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

export interface MushafPageAyah {
  number: number;
  text: string;
  translation: string;
  numberInSurah: number;
  juz: number;
  page: number;
  sajda: boolean | object;
  surah: {
    number: number;
    name: string;
    englishName: string;
  };
}

export interface MushafPageData {
  pageNumber: number;
  juz: number;
  surahNames: string[];
  ayahs: MushafPageAyah[];
}

export interface AudioTrack {
  key: string;
  title: string;
  subtitle?: string;
  url: string;
}
