import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mushaf & Tulis — Sanctuary Edition",
    short_name: "Mushaf & Tulis",
    description:
      "Waktu Sholat Kemenag RI, Mushaf Madinah 2D/3D, 114 Surah, Murottal 6 Qari, dan Latihan Menulis Arab.",
    start_url: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#F7F3EA",
    theme_color: "#215E3C",
    lang: "id",
    categories: ["education", "books", "lifestyle"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
