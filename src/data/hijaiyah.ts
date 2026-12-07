import { WritingTarget } from "@/types/quran";

export interface HijaiyahLetter {
  letter: string;
  name: string;
  translit: string;
  makhraj: string;
  harakatSample: string;
}

export const HIJAIYAH_LETTERS: HijaiyahLetter[] = [
  { letter: "ا", name: "Alif", translit: "a", makhraj: "Rongga mulut (Al-Jauf)", harakatSample: "اَ  اِ  اُ" },
  { letter: "ب", name: "Ba", translit: "b", makhraj: "Dua bibir (Asy-Syafatan)", harakatSample: "بَ  بِ  بُ" },
  { letter: "ت", name: "Ta", translit: "t", makhraj: "Ujung lidah & pangkal gigi seri atas", harakatSample: "تَ  تِ  تُ" },
  { letter: "ث", name: "Tsa", translit: "ts", makhraj: "Ujung lidah & ujung gigi seri atas", harakatSample: "ثَ  ثِ  ثُ" },
  { letter: "ج", name: "Jim", translit: "j", makhraj: "Tengah lidah & langit-langit atas", harakatSample: "جَ  جِ  جُ" },
  { letter: "ح", name: "Ha", translit: "h", makhraj: "Tengah tenggorokan (Al-Halq)", harakatSample: "حَ  حِ  حُ" },
  { letter: "خ", name: "Kha", translit: "kh", makhraj: "Atas tenggorokan", harakatSample: "خَ  خِ  خُ" },
  { letter: "د", name: "Dal", translit: "d", makhraj: "Ujung lidah & pangkal gigi seri atas", harakatSample: "دَ  دِ  دُ" },
  { letter: "ذ", name: "Dzal", translit: "dz", makhraj: "Ujung lidah & ujung gigi seri atas", harakatSample: "ذَ  ذِ  ذُ" },
  { letter: "ر", name: "Ra", translit: "r", makhraj: "Ujung lidah agak ke punggung lidah", harakatSample: "رَ  رِ  رُ" },
  { letter: "ز", name: "Zai", translit: "z", makhraj: "Ujung lidah & gigi seri bawah", harakatSample: "زَ  زِ  زُ" },
  { letter: "س", name: "Sin", translit: "s", makhraj: "Ujung lidah & gigi seri bawah", harakatSample: "سَ  سِ  سُ" },
  { letter: "ش", name: "Syin", translit: "sy", makhraj: "Tengah lidah & langit-langit atas", harakatSample: "شَ  شِ  شُ" },
  { letter: "ص", name: "Shad", translit: "sh", makhraj: "Ujung lidah & gigi seri bawah (tebal)", harakatSample: "صَ  صِ  صُ" },
  { letter: "ض", name: "Dhad", translit: "dh", makhraj: "Sisi lidah & gigi geraham atas", harakatSample: "ضَ  ضِ  ضُ" },
  { letter: "ط", name: "Tha", translit: "th", makhraj: "Ujung lidah & pangkal gigi seri atas (tebal)", harakatSample: "طَ  طِ  طُ" },
  { letter: "ظ", name: "Zha", translit: "zh", makhraj: "Ujung lidah & ujung gigi seri atas (tebal)", harakatSample: "ظَ  ظِ  ظُ" },
  { letter: "ع", name: "'Ain", translit: "'a", makhraj: "Tengah tenggorokan", harakatSample: "عَ  عِ  عُ" },
  { letter: "غ", name: "Ghain", translit: "gh", makhraj: "Atas tenggorokan", harakatSample: "غَ  غِ  غُ" },
  { letter: "ف", name: "Fa", translit: "f", makhraj: "Bibir bawah bagian dalam & gigi seri atas", harakatSample: "فَ  فِ  فُ" },
  { letter: "ق", name: "Qaf", translit: "q", makhraj: "Pangkal lidah & langit-langit lunak", harakatSample: "قَ  قِ  قُ" },
  { letter: "ك", name: "Kaf", translit: "k", makhraj: "Pangkal lidah & langit-langit keras", harakatSample: "كَ  كِ  كُ" },
  { letter: "ل", name: "Lam", translit: "l", makhraj: "Ujung tepi lidah & gusi atas", harakatSample: "لَ  لِ  لُ" },
  { letter: "م", name: "Mim", translit: "m", makhraj: "Dua bibir merapat", harakatSample: "مَ  مِ  مُ" },
  { letter: "ن", name: "Nun", translit: "n", makhraj: "Ujung lidah & gusi atas", harakatSample: "نَ  نِ  نُ" },
  { letter: "ه", name: "Ha", translit: "h", makhraj: "Pangkal tenggorokan", harakatSample: "هَ  هِ  هُ" },
  { letter: "و", name: "Wau", translit: "w", makhraj: "Dua bibir membulat", harakatSample: "وَ  وِ  وُ" },
  { letter: "ي", name: "Ya", translit: "y", makhraj: "Tengah lidah & langit-langit atas", harakatSample: "يَ  يِ  يُ" },
];

export const STARTER_WRITING_VERSES: WritingTarget[] = [
  {
    label: "Basmalah (Al-Fatihah : 1)",
    arabicText: "بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ",
    translation: "Dengan nama Allah Yang Maha Pengasih, Maha Penyayang.",
    sourceRef: "QS. Al-Fatihah : 1",
  },
  {
    label: "Al-Fatihah : 2",
    arabicText: "اَلْحَمْدُ لِلّٰهِ رَبِّ الْعٰلَمِيْنَ",
    translation: "Segala puji bagi Allah, Tuhan seluruh alam.",
    sourceRef: "QS. Al-Fatihah : 2",
  },
  {
    label: "Al-Ikhlas : 1",
    arabicText: "قُلْ هُوَ اللّٰهُ اَحَدٌ",
    translation: "Katakanlah (Muhammad), 'Dialah Allah, Yang Maha Esa.'",
    sourceRef: "QS. Al-Ikhlas : 1",
  },
  {
    label: "Al-Insyirah : 5",
    arabicText: "فَاِنَّ مَعَ الْعُسْرِ يُسْرًا",
    translation: "Maka sesungguhnya beserta kesulitan ada kemudahan.",
    sourceRef: "QS. Al-Insyirah : 5",
  },
];
