export type QariId = "01" | "02" | "03" | "04" | "05" | "06";

export interface QariProfile {
  id: QariId;
  name: string;
  country: string;
  initials: string;
  styleNote: string;
}

export const QARI_LIST: QariProfile[] = [
  {
    id: "01",
    name: "Abdullah Al-Juhany",
    country: "Saudi Arabia",
    initials: "AJ",
    styleNote: "Imam Masjidil Haram · Tartil tenang",
  },
  {
    id: "02",
    name: "Abdul Muhsin Al-Qasim",
    country: "Saudi Arabia",
    initials: "MQ",
    styleNote: "Imam Masjid Nabawi · Halus & jelas",
  },
  {
    id: "03",
    name: "Abdurrahman as-Sudais",
    country: "Saudi Arabia",
    initials: "AS",
    styleNote: "Imam Masjidil Haram · Klasik & tegas",
  },
  {
    id: "04",
    name: "Ibrahim Al-Dossari",
    country: "Saudi Arabia",
    initials: "ID",
    styleNote: "Riwayat Warsh · Mendalam",
  },
  {
    id: "05",
    name: "Misyari Rasyid Al-Afasi",
    country: "Kuwait",
    initials: "MA",
    styleNote: "Populer · Merdu & jernih",
  },
  {
    id: "06",
    name: "Yasser Al-Dosari",
    country: "Saudi Arabia",
    initials: "YD",
    styleNote: "Imam Masjidil Haram · Khusyuk",
  },
];

export const DEFAULT_QARI_ID: QariId = "05";

export function getQariById(id: string): QariProfile {
  return QARI_LIST.find((q) => q.id === id) ?? QARI_LIST[4];
}
