import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans, Scheherazade_New } from "next/font/google";
import "./globals.css";

const scheherazade = Scheherazade_New({
  variable: "--font-arabic",
  subsets: ["arabic", "latin"],
  weight: ["400", "600", "700"],
});

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrains = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Mushaf & Tulis — Belajar Al-Qur'an & Latihan Menulis Arab",
  description:
    "Platform belajar Al-Qur'an lengkap 114 surah dengan mode hafalan, murottal, dan kanvas latihan menulis khat/arab sendiri.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${scheherazade.variable} ${jakarta.variable} ${jetbrains.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#F7F3EA] text-[#1C1917]">
        {children}
      </body>
    </html>
  );
}
