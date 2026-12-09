"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

interface BrandMarkProps {
  className?: string;
}

const STAMP_PATH =
  "M 4 4 H 9 A 3 3 0 0 0 15 4 H 19 A 3 3 0 0 0 25 4 H 29 A 3 3 0 0 0 35 4 H 39 A 3 3 0 0 0 45 4 H 49 A 3 3 0 0 0 55 4 H 60 V 9 A 3 3 0 0 0 60 15 V 19 A 3 3 0 0 0 60 25 V 29 A 3 3 0 0 0 60 35 V 39 A 3 3 0 0 0 60 45 V 49 A 3 3 0 0 0 60 55 V 60 H 55 A 3 3 0 0 0 49 60 H 45 A 3 3 0 0 0 39 60 H 35 A 3 3 0 0 0 29 60 H 25 A 3 3 0 0 0 19 60 H 15 A 3 3 0 0 0 9 60 H 4 V 55 A 3 3 0 0 0 4 49 V 45 A 3 3 0 0 0 4 39 V 35 A 3 3 0 0 0 4 29 V 25 A 3 3 0 0 0 4 19 V 15 A 3 3 0 0 0 4 9 Z";

const TICKET_PATH =
  "M 21.5 24.5 H 42.5 A 1.5 1.5 0 0 1 44 26 V 29.6 A 2.4 2.4 0 0 0 44 34.4 V 38 A 1.5 1.5 0 0 1 42.5 39.5 H 21.5 A 1.5 1.5 0 0 1 20 38 V 34.4 A 2.4 2.4 0 0 0 20 29.6 V 26 A 1.5 1.5 0 0 1 21.5 24.5 Z";

/**
 * Black & gold perforated postage stamp emblem with an inner ticket-stub motif.
 */
export function BrandMark({ className }: BrandMarkProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `stamp-bg-${uid}`;
  const goldStrokeId = `stamp-gold-${uid}`;
  const goldFillId = `stamp-fill-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("size-8 shrink-0", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bgId} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2A2622" />
          <stop offset="48%" stopColor="#141413" />
          <stop offset="100%" stopColor="#0B0A09" />
        </linearGradient>
        <linearGradient id={goldStrokeId} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F6DFAC" />
          <stop offset="50%" stopColor="#D4A152" />
          <stop offset="100%" stopColor="#9A6B29" />
        </linearGradient>
        <linearGradient id={goldFillId} x1="20" y1="24" x2="44" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F8E4B6" />
          <stop offset="55%" stopColor="#DFB164" />
          <stop offset="100%" stopColor="#B88336" />
        </linearGradient>
      </defs>

      {/* Perforated obsidian stamp body + metallic gold rim */}
      <path
        d={STAMP_PATH}
        fill={`url(#${bgId})`}
        stroke={`url(#${goldStrokeId})`}
        strokeWidth="1.35"
        strokeLinejoin="round"
      />

      {/* Inner Art-Deco double gold frame */}
      <rect
        x="11"
        y="11"
        width="42"
        height="42"
        rx="2.5"
        stroke={`url(#${goldStrokeId})`}
        strokeWidth="1.35"
        opacity="0.92"
      />
      <rect
        x="13.5"
        y="13.5"
        width="37"
        height="37"
        rx="1.5"
        stroke={`url(#${goldStrokeId})`}
        strokeWidth="0.65"
        opacity="0.45"
      />

      {/* Corner rosette dots */}
      <circle cx="16.5" cy="16.5" r="1.1" fill={`url(#${goldFillId})`} opacity="0.85" />
      <circle cx="47.5" cy="16.5" r="1.1" fill={`url(#${goldFillId})`} opacity="0.85" />
      <circle cx="16.5" cy="47.5" r="1.1" fill={`url(#${goldFillId})`} opacity="0.85" />
      <circle cx="47.5" cy="47.5" r="1.1" fill={`url(#${goldFillId})`} opacity="0.85" />

      {/* Circular postmark halo */}
      <circle
        cx="32"
        cy="32"
        r="14.5"
        stroke={`url(#${goldStrokeId})`}
        strokeWidth="0.9"
        strokeDasharray="2.2 2"
        opacity="0.52"
      />

      {/* Luminous gold ticket-stub centerpiece */}
      <path d={TICKET_PATH} fill={`url(#${goldFillId})`} />
      <line
        x1="37"
        y1="26.8"
        x2="37"
        y2="37.2"
        stroke="#141413"
        strokeWidth="1.2"
        strokeDasharray="1.6 1.5"
        strokeLinecap="round"
        opacity="0.72"
      />
      <rect x="23.5" y="29.4" width="10" height="1.9" rx="0.95" fill="#141413" opacity="0.84" />
      <rect x="23.5" y="33.1" width="6.8" height="1.9" rx="0.95" fill="#141413" opacity="0.68" />
    </svg>
  );
}
