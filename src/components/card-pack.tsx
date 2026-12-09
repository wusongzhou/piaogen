"use client";

import Image from "next/image";
import { useEffect, useRef, type ReactNode } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import { ChevronRight } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { EASE_EDITORIAL } from "@/components/motion-primitives";

export type PackStage = "sealed" | "drawn" | "exiting";

const BODY_H = 296;
const STRIP_H = 52;
const CARD_TUCK = 46;

/** Deterministic zig-zag polygon points across full width. */
function zigzag(teeth: number, yHigh: string, yLow: string): string[] {
  const pts: string[] = [];
  for (let i = 0; i < teeth; i += 1) {
    pts.push(`${((i / teeth) * 100).toFixed(2)}% ${yHigh}`);
    pts.push(`${(((i + 0.5) / teeth) * 100).toFixed(2)}% ${yLow}`);
  }
  pts.push(`100% ${yHigh}`);
  return pts;
}

// Top tear strip: crimped top + interlocking bottom zig-zag teeth
const STRIP_CLIP = `polygon(${[
  ...zigzag(22, "0px", "5px"),
  ...zigzag(18, `${STRIP_H}px`, `${STRIP_H - 7}px`).reverse(),
].join(",")})`;

// Pack body: interlocking top zig-zag teeth + crimped bottom edge
const BODY_CLIP = `polygon(${[
  ...zigzag(18, "7px", "0px"),
  ...zigzag(22, `${BODY_H}px`, `${BODY_H - 5}px`).reverse(),
].join(",")})`;

const SPARKS = Array.from({ length: 12 }, (_, i) => {
  const angle = (i / 12) * Math.PI * 2 + 0.25;
  const dist = 96 + ((i * 37) % 5) * 20;
  return {
    i,
    x: Math.cos(angle) * dist,
    y: Math.sin(angle) * dist * 0.65 - 24,
  };
});

interface CardPackShellProps {
  stage: PackStage;
  onOpen: () => void;
  children: ReactNode;
}

function TearStrip({
  reduced,
  onOpen,
}: {
  reduced: boolean;
  onOpen: () => void;
}) {
  const didDragRef = useRef(false);
  const tearX = useMotionValue(0);
  const tearProgress = useTransform(tearX, [0, 130], [0, 1], { clamp: true });
  const stripRotate = useTransform(tearX, [0, 160], [0, -14]);
  const stripLiftY = useTransform(tearX, [0, 160], [0, -16]);
  const dragGlowOpacity = useTransform(tearProgress, [0, 0.15, 1], [0, 0.55, 1]);

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={
        reduced
          ? { opacity: 0 }
          : {
              x: 240,
              y: -95,
              rotate: 22,
              opacity: 0,
              transition: {
                duration: 0.55,
                ease: [0.22, 0.8, 0.36, 1],
              },
            }
      }
      transition={{ duration: 0.35, delay: 0.12, ease: EASE_EDITORIAL }}
      className="absolute inset-x-0 -top-[50px] z-40"
      style={{ height: STRIP_H, transformOrigin: "100% 100%" }}
    >
      <motion.div
        role="button"
        tabIndex={0}
        aria-label="向右滑动或点击撕开顶部封条"
        onClick={() => {
          if (didDragRef.current) return;
          onOpen();
        }}
        drag={reduced ? false : "x"}
        dragConstraints={{ left: 0, right: 240 }}
        dragElastic={0.08}
        dragSnapToOrigin
        onDragStart={() => {
          didDragRef.current = true;
        }}
        onDragEnd={(_, info) => {
          requestAnimationFrame(() => {
            didDragRef.current = false;
          });
          if (info.offset.x > 95 || info.velocity.x > 300) {
            tearX.jump(0);
            onOpen();
          }
        }}
        whileHover={reduced ? undefined : { y: -2 }}
        className="relative h-full w-full cursor-grab touch-none active:cursor-grabbing"
        style={{
          x: tearX,
          y: stripLiftY,
          rotate: stripRotate,
          transformOrigin: "100% 100%",
        }}
      >
        <div
          className="relative flex h-full w-full items-center justify-between px-5 shadow-md"
          style={{
            clipPath: STRIP_CLIP,
            background:
              "repeating-linear-gradient(90deg, rgba(255,232,208,0.12) 0 2px, transparent 2px 6px), linear-gradient(180deg, #3c3834 0%, #1d1c1a 100%)",
          }}
        >
          <span className="font-mono text-[9px] tracking-[0.26em] text-[#E6C7A8]/70">
            TEAR HERE
          </span>
          <span className="mx-3 h-[1px] flex-1 border-t border-dashed border-[#D97757]/55" />
          <span className="inline-flex items-center gap-0.5 font-mono text-[9px] tracking-[0.18em] text-[#FFD9B8]/80">
            SLIDE
            <ChevronRight className="size-3 text-brand" />
          </span>
        </div>

        {/* Tear seam progress glow */}
        {!reduced && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] origin-left bg-gradient-to-r from-[#FFD9B8] via-brand to-[#FFD9B8]"
            style={{
              scaleX: tearProgress,
              opacity: dragGlowOpacity,
            }}
          />
        )}
      </motion.div>
    </motion.div>
  );
}

/**
 * Persistent collector booster pack built with Motion:
 * - Drag the top foil strip horizontally (or click/press Enter) to tear it open.
 * - The booster pack sleeve stays permanently anchored below, cradling the
 *   extracted login card while exposing the key input & submit controls above.
 */
export function CardPackShell({
  stage,
  onOpen,
  children,
}: CardPackShellProps) {
  const reduced = useReducedMotion() ?? false;
  const sealed = stage === "sealed";
  const drawn = stage === "drawn";
  const exiting = stage === "exiting";

  const openRef = useRef(onOpen);
  useEffect(() => {
    openRef.current = onOpen;
  });

  // 3D tilt + foil sheen MotionValues (active while sealed)
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const smoothX = useSpring(pointerX, { stiffness: 220, damping: 24 });
  const smoothY = useSpring(pointerY, { stiffness: 220, damping: 24 });
  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-8, 8]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [8, -8]);
  const sheenPercent = useTransform(smoothX, [-0.5, 0.5], [-35, 135]);
  const sheenBg = useTransform(
    sheenPercent,
    (pos) =>
      `linear-gradient(115deg, transparent ${pos - 24}%, rgba(255,222,190,0.26) ${pos}%, transparent ${pos + 24}%)`
  );

  useEffect(() => {
    pointerX.jump(0);
    pointerY.jump(0);
    smoothX.jump(0);
    smoothY.jump(0);
    if (!sealed) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sealed, pointerX, pointerY, smoothX, smoothY]);

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!sealed || reduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    pointerX.set((e.clientX - rect.left) / rect.width - 0.5);
    pointerY.set((e.clientY - rect.top) / rect.height - 0.5);
  }

  function handlePointerLeave() {
    pointerX.set(0);
    pointerY.set(0);
  }

  return (
    <motion.div
      className="relative mx-auto w-full max-w-[376px]"
      initial={false}
      animate={{
        paddingTop: sealed ? 52 : 215,
      }}
      transition={
        reduced
          ? { duration: 0 }
          : { type: "spring", stiffness: 190, damping: 24, mass: 0.9 }
      }
    >
      {/* Persistent Pack Assembly */}
      <motion.div
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={
          reduced || !sealed
            ? { height: BODY_H }
            : {
                height: BODY_H,
                perspective: 960,
                rotateX,
                rotateY,
                transformStyle: "preserve-3d",
              }
        }
        animate={
          exiting
            ? { y: 12, opacity: 0.92 }
            : { y: 0, opacity: 1 }
        }
        transition={{ duration: 0.4, ease: EASE_EDITORIAL }}
        className="relative w-full"
      >
        {/* LAYER 1 (z-10): Metallic Foil Inner Lining Back Wall */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 overflow-hidden shadow-[0_24px_60px_-15px_rgba(20,20,19,0.55)]"
          style={{
            height: BODY_H,
            clipPath: BODY_CLIP,
            background:
              "linear-gradient(180deg, #4b4741 0%, #242220 22%, #141413 100%)",
          }}
        >
          {/* Inner metallic rim highlight */}
          <div
            className="absolute inset-x-3 top-0 h-10 opacity-75"
            style={{
              background:
                "linear-gradient(180deg, rgba(255,232,208,0.28), transparent)",
            }}
          />
          <div
            className="absolute inset-x-0 top-0 h-12 opacity-20"
            style={{
              background:
                "repeating-linear-gradient(90deg, rgba(255,255,255,0.22) 0 1px, transparent 1px 4px)",
            }}
          />
        </div>

        {/* LAYER 2 (z-20): Extracted Login Card anchored inside the sleeve */}
        <motion.div
          inert={!drawn}
          initial={false}
          animate={
            exiting
              ? { opacity: 0, y: -150, scale: 1.03 }
              : drawn
                ? { opacity: 1, y: 0, scale: 1 }
                : { opacity: 0, y: 185, scale: 0.88 }
          }
          transition={
            reduced
              ? { duration: 0 }
              : exiting
                ? { duration: 0.42, ease: EASE_EDITORIAL }
                : drawn
                  ? {
                      type: "spring",
                      stiffness: 200,
                      damping: 22,
                      mass: 0.9,
                      delay: 0.14,
                    }
                  : { duration: 0.35, ease: EASE_EDITORIAL }
          }
          className={`absolute left-[14px] right-[14px] z-20 ${
            drawn ? "pointer-events-auto" : "pointer-events-none"
          }`}
          style={{ bottom: BODY_H - CARD_TUCK }}
        >
          {children}
        </motion.div>

        {/* Tear flash & sparks at the sleeve mouth */}
        <AnimatePresence>
          {drawn && !reduced && (
            <motion.div
              key="tear-burst"
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 z-40"
              initial={{ opacity: 1 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <motion.div
                className="absolute left-1/2 -top-16 -translate-x-1/2 rounded-full"
                style={{
                  width: 300,
                  height: 130,
                  background:
                    "radial-gradient(closest-side, rgba(255,226,196,0.92), rgba(217,119,87,0.32) 55%, transparent)",
                }}
                initial={{ opacity: 0, scale: 0.4 }}
                animate={{ opacity: [0, 1, 0], scale: [0.4, 1.3, 1.7] }}
                transition={{ duration: 0.65, ease: "easeOut" }}
              />
              {SPARKS.map((s) => (
                <motion.span
                  key={s.i}
                  className="absolute left-1/2 top-0 size-1.5 rounded-full bg-[#FFD9B8]"
                  initial={{ x: 0, y: 0, opacity: 0, scale: 1 }}
                  animate={{
                    x: s.x,
                    y: s.y,
                    opacity: [0, 1, 0],
                    scale: [1, 1.35, 0],
                  }}
                  transition={{ duration: 0.72, delay: 0.05, ease: "easeOut" }}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* LAYER 3 (z-30): Persistent Front Foil Sleeve Face */}
        <div
          className={`absolute inset-x-0 top-0 z-30 ${
            sealed ? "pointer-events-auto" : "pointer-events-none"
          }`}
          style={{ height: BODY_H }}
        >
          <motion.div
            onClick={sealed ? onOpen : undefined}
            role={sealed ? "button" : undefined}
            tabIndex={sealed ? 0 : undefined}
            aria-label={sealed ? "点击或向右滑动顶部封条撕开卡包" : undefined}
            whileHover={sealed && !reduced ? { scale: 1.012 } : undefined}
            whileTap={sealed && !reduced ? { scale: 0.985 } : undefined}
            className={`relative h-full w-full overflow-hidden select-none ${
              sealed ? "cursor-pointer outline-none" : ""
            }`}
            style={{
              clipPath: BODY_CLIP,
              backgroundColor: "#141413",
            }}
          >
            {/* Generated Art-Deco Guilloché Foil Artwork */}
            <Image
              src="/pack-cover.jpg"
              alt=""
              aria-hidden="true"
              fill
              sizes="376px"
              priority
              draggable={false}
              className="object-cover object-center opacity-95"
            />

            {/* Vignette + subtle inner depth */}
            <div
              aria-hidden="true"
              className="absolute inset-0"
              style={{
                background:
                  "radial-gradient(circle at 50% 44%, rgba(20,20,19,0.35), rgba(20,20,19,0.72) 82%)",
              }}
            />

            {/* Bottom foil crimp texture */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-6 opacity-35"
              style={{
                background:
                  "repeating-linear-gradient(90deg, rgba(255,230,205,0.22) 0 2px, transparent 2px 6px), linear-gradient(180deg, transparent, rgba(0,0,0,0.6))",
              }}
            />

            {/* Interactive holographic sheen while sealed */}
            {sealed && !reduced && (
              <motion.div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{ backgroundImage: sheenBg }}
              />
            )}

            {/* Idle sweep sheen while sealed */}
            {sealed && !reduced && (
              <motion.span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-1/3 -skew-x-12"
                style={{
                  background:
                    "linear-gradient(90deg, transparent, rgba(255,232,208,0.16), transparent)",
                }}
                initial={{ x: "-160%" }}
                animate={{ x: "420%" }}
                transition={{
                  duration: 1.5,
                  repeat: Infinity,
                  repeatDelay: 2.8,
                  ease: EASE_EDITORIAL,
                }}
              />
            )}

            {/* Editorial Pack Typography — shifts slightly down when drawn so it frames cleanly */}
            <motion.div
              className="relative flex h-full flex-col items-center justify-center px-6 text-center"
              animate={drawn ? { y: 12 } : { y: 0 }}
              transition={{ duration: 0.45, ease: EASE_EDITORIAL }}
            >
              <span className="font-mono text-[9px] tracking-[0.32em] text-[#E6C7A8]/70">
                SERIES 01 · FOIL EDITION
              </span>
              <BrandMark className="mt-3 size-12 drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)]" />
              <span className="mt-2.5 font-serif text-4xl font-medium tracking-tight text-[#FAF9F5]">
                票根
              </span>
              <span
                aria-hidden="true"
                className="mt-2 h-[1.5px] w-24"
                style={{
                  background:
                    "linear-gradient(90deg, transparent, #D97757, transparent)",
                }}
              />
              <span className="mt-2 font-mono text-[9px] tracking-[0.26em] text-[#FAF9F5]/55">
                PERSONAL LEDGER
              </span>
              <motion.span
                className="mt-4 inline-flex items-center gap-1 rounded-full border border-[#D97757]/35 bg-[#141413]/75 px-3 py-1 text-[11px] text-[#F5DEC6]"
                animate={
                  sealed
                    ? { opacity: [0.65, 1, 0.65], y: 0 }
                    : { opacity: 0, y: 6 }
                }
                transition={{
                  duration: sealed ? 2 : 0.25,
                  repeat: sealed ? Infinity : 0,
                }}
              >
                向右滑或点击撕开
                <ChevronRight className="size-3 text-brand" />
              </motion.span>
            </motion.div>
          </motion.div>
        </div>

        {/* TOP CRIMPED TEAR STRIP (z-40): Motion drag="x" + snap-back + fly-off exit */}
        <AnimatePresence initial={false}>
          {sealed && (
            <TearStrip key="tear-strip" reduced={reduced} onOpen={onOpen} />
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}

/**
 * Custom collector access-key card drawn out of the booster pack.
 * Compact champagne-ivory foil aesthetic with metallic vault chip & Art-Deco frame.
 */
export function KeyCardFrame({
  drawn,
  badge = "KEY · 001",
  children,
}: {
  drawn: boolean;
  badge?: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion() ?? false;

  return (
    <div
      className="relative overflow-hidden rounded-[20px] border border-[#D97757]/45 p-4 pb-14 shadow-[0_18px_40px_-14px_rgba(20,20,19,0.32)]"
      style={{
        background:
          "linear-gradient(155deg, #FFFDF9 0%, #F7F3EA 52%, #EFE7D8 100%)",
      }}
    >
      {/* Inner Art-Deco foil hairline frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[6px] rounded-[14px] border border-[#C99B6B]/35"
      />
      {/* Corner ticks */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-3 size-2 border-l border-t border-[#C99B6B]/65"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-3 size-2 border-r border-t border-[#C99B6B]/65"
      />

      {/* Holographic draw sweep */}
      {drawn && !reduced && (
        <motion.span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12"
          style={{
            background:
              "linear-gradient(90deg, transparent, rgba(217,119,87,0.2), rgba(255,255,255,0.55), transparent)",
          }}
          initial={{ x: "-140%" }}
          animate={{ x: "320%" }}
          transition={{ duration: 0.85, delay: 0.2, ease: EASE_EDITORIAL }}
        />
      )}

      {/* Metallic vault chip & serial */}
      <div className="relative mb-3.5 flex items-center justify-between px-0.5">
        <svg
          viewBox="0 0 36 24"
          className="h-[18px] w-[27px] shrink-0"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="vault-chip-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#E6C7A8" />
              <stop offset="50%" stopColor="#D97757" />
              <stop offset="100%" stopColor="#B85C3D" />
            </linearGradient>
          </defs>
          <rect
            x="0.75"
            y="0.75"
            width="34.5"
            height="22.5"
            rx="4.5"
            fill="url(#vault-chip-grad)"
            fillOpacity="0.22"
            stroke="#C46341"
            strokeOpacity="0.6"
            strokeWidth="1"
          />
          <path
            d="M12 1v22M24 1v22M1 8.5h11M24 8.5h11M1 15.5h11M24 15.5h11M12 12h12"
            stroke="#C46341"
            strokeOpacity="0.55"
            strokeWidth="1"
            fill="none"
          />
        </svg>
        <span className="font-mono text-[10px] tracking-[0.22em] text-[#7D6E5D]">
          {badge}
        </span>
      </div>

      <div className="relative">{children}</div>
    </div>
  );
}
