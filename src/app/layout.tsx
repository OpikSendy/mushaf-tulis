import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans, Scheherazade_New } from "next/font/google";
import { AppProviders } from "@/components/providers/AppProviders";
import { PwaRegistrar } from "@/components/providers/PwaRegistrar";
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

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#215E3C" },
    { media: "(prefers-color-scheme: dark)", color: "#131915" },
  ],
};

export const metadata: Metadata = {
  title: "Mushaf & Tulis — Belajar Al-Qur'an & Latihan Menulis Arab",
  description:
    "Platform belajar Al-Qur'an lengkap 114 surah dengan mode hafalan, murottal, dan kanvas latihan menulis khat/arab sendiri.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Mushaf & Tulis",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${scheherazade.variable} ${jakarta.variable} ${jetbrains.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#F7F3EA] text-[#1C1917]">
        <AppProviders>
          <PwaRegistrar />
          {children}
        </AppProviders>
      </body>
    </html>
  );
}
