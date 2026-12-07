"use client";

import React, { useState } from "react";
import { BookMarked, BookOpen, PenTool } from "lucide-react";
import { FullQuranReader } from "@/components/quran/FullQuranReader";
import { MushafBookView } from "@/components/mushaf/MushafBookView";
import { ArabicWritingStudio } from "@/components/writing/ArabicWritingStudio";
import { WritingTarget } from "@/types/quran";

type StudioMode = "MUSHAF" | "QURAN" | "WRITING";

export default function MushafTulisPage() {
  const [mode, setMode] = useState<StudioMode>("MUSHAF");
  const [writingTarget, setWritingTarget] = useState<WritingTarget | null>(null);

  const handleSendToWriting = (target: WritingTarget) => {
    setWritingTarget(target);
    setMode("WRITING");
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F3EA] text-[#1C1917] lg:h-screen lg:overflow-hidden">
      {/* Slim Header & Mode Switcher */}
      <header className="shrink-0 border-b border-[#DFD7C8] bg-[#FCF9F2]/95 px-4 py-2.5 backdrop-blur-sm sm:px-6">
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#14532D]/25 bg-[#E8F0EA]">
              <BookOpen className="h-4.5 w-4.5 text-[#14532D]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-[#1C1917] sm:text-lg">
                  Mushaf &amp; Tulis
                </h1>
                <span className="rounded-full border border-[#D8CEBE] bg-[#F2ECE0] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#92400E]">
                  Al-Qur&apos;an + Khat Studio
                </span>
              </div>
              <p className="text-[11px] text-[#78716C]">
                Belajar 114 Surah Lengkap, Mode Hafalan &amp; Kanvas Menulis Arab Mandiri
              </p>
            </div>
          </div>

          {/* Primary 3-Mode Switcher */}
          <nav
            aria-label="Mode Belajar"
            className="flex items-center gap-1 rounded-xl border border-[#DDD5C7] bg-[#EFECE3] p-1"
          >
            <button
              type="button"
              onClick={() => setMode("MUSHAF")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === "MUSHAF"
                  ? "bg-[#92400E] text-white shadow-xs"
                  : "text-[#57534E] hover:bg-[#E4DFD3]"
              }`}
            >
              <BookMarked className="h-3.5 w-3.5" />
              <span>Mushaf Buku</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("QURAN")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === "QURAN"
                  ? "bg-[#14532D] text-white shadow-xs"
                  : "text-[#57534E] hover:bg-[#E4DFD3]"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>114 Surah</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("WRITING")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === "WRITING"
                  ? "bg-[#1C1917] text-[#FCF9F2] shadow-xs"
                  : "text-[#57534E] hover:bg-[#E4DFD3]"
              }`}
            >
              <PenTool className="h-3.5 w-3.5" />
              <span>Nulis Sendiri</span>
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex flex-1 min-h-0 flex-col">
        {mode === "MUSHAF" ? (
          <MushafBookView onSendToWriting={handleSendToWriting} />
        ) : mode === "QURAN" ? (
          <FullQuranReader onSendToWriting={handleSendToWriting} />
        ) : (
          <ArabicWritingStudio externalTarget={writingTarget} />
        )}
      </main>
    </div>
  );
}
