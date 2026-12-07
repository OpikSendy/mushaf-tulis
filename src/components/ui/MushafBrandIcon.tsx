import React from "react";

export function MushafBrandIcon({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Subtle Rub el Hizb 8-point geometric frame */}
      <rect
        x="12"
        y="12"
        width="40"
        height="40"
        rx="5"
        stroke="var(--border-ornament)"
        strokeWidth="2.4"
      />
      <rect
        x="12"
        y="12"
        width="40"
        height="40"
        rx="5"
        transform="rotate(45 32 32)"
        stroke="var(--accent-emerald)"
        strokeWidth="2.2"
        strokeOpacity="0.85"
      />
      {/* Open Mushaf Pages */}
      <path
        d="M17.5 25.5C22.2 24 27.8 24.6 32 27.8C36.2 24.6 41.8 24 46.5 25.5V42C41.8 40.5 36.2 41.1 32 44.2C27.8 41.1 22.2 40.5 17.5 42V25.5Z"
        fill="var(--bg-paper)"
        stroke="var(--accent-emerald)"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M32 27.8V44.2"
        stroke="var(--accent-emerald)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Qalam Nib */}
      <path d="M32 15.5L35.4 21.2L32 24.8L28.6 21.2L32 15.5Z" fill="var(--accent-gold)" />
    </svg>
  );
}
