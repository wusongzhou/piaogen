"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  animate,
  MotionConfig,
  motion,
  useReducedMotion,
  type Variants,
} from "motion/react";

export const EASE_EDITORIAL = [0.22, 1, 0.36, 1] as const;

export const SPRING_PILL = {
  type: "spring" as const,
  stiffness: 420,
  damping: 34,
  mass: 0.8,
};

export const SPRING_SOFT = {
  type: "spring" as const,
  stiffness: 320,
  damping: 30,
};

export const staggerContainerVariants: Variants = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.045,
    },
  },
};

export const fadeUpItemVariants: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.32,
      ease: EASE_EDITORIAL,
    },
  },
};

/** Gentle scroll-reveal: fades and lifts content once as it enters the viewport. */
export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, delay, ease: EASE_EDITORIAL }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <MotionConfig
      reducedMotion="user"
      transition={{ ease: EASE_EDITORIAL, duration: 0.28 }}
    >
      {children}
    </MotionConfig>
  );
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const CELL_HEIGHT = "1.22em";

/**
 * One rolling digit: a vertical 0–9 reel inside a clipped window.
 * The reel is translated with motion, so changing the digit scrolls it into place.
 */
function RollingDigit({
  digit,
  delay,
  reduced,
}: {
  digit: number;
  delay: number;
  reduced: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className="relative inline-block overflow-hidden"
      style={{ height: CELL_HEIGHT, width: "1ch" }}
    >
      <motion.span
        className="flex flex-col"
        initial={{ y: "0%" }}
        animate={{ y: `${-digit * 10}%` }}
        transition={
          reduced
            ? { duration: 0 }
            : { duration: 0.72, delay, ease: EASE_EDITORIAL }
        }
      >
        {DIGITS.map((d) => (
          <span
            key={d}
            className="block shrink-0 text-center"
            style={{ height: CELL_HEIGHT, lineHeight: CELL_HEIGHT }}
          >
            {d}
          </span>
        ))}
      </motion.span>
    </span>
  );
}

interface AnimatedNumberProps {
  value: number;
  format: (n: number) => string;
  className?: string;
}

/**
 * Odometer-style number. The formatted string is split into characters:
 * digits become rolling reels, everything else (¥ , . 笔 …) stays static.
 * Digits are keyed from the right so the ones place keeps its identity
 * when the number of digits changes.
 */
export function AnimatedNumber({
  value,
  format,
  className,
}: AnimatedNumberProps) {
  const reduced = useReducedMotion() ?? false;
  const text = format(value);
  const chars = Array.from(text);

  return (
    <span
      className={className}
      role="text"
      aria-label={text}
      style={{
        display: "inline-flex",
        fontVariantNumeric: "tabular-nums",
        lineHeight: CELL_HEIGHT,
      }}
    >
      {chars.map((ch, i) => {
        const fromRight = chars.length - 1 - i;
        const isDigit = ch >= "0" && ch <= "9";
        if (isDigit) {
          return (
            <RollingDigit
              key={`d-${fromRight}`}
              digit={Number(ch)}
              delay={Math.min(fromRight * 0.035, 0.22)}
              reduced={reduced}
            />
          );
        }
        return (
          <span
            key={`s-${fromRight}`}
            aria-hidden="true"
            className="inline-block whitespace-pre"
            style={{ height: CELL_HEIGHT, lineHeight: CELL_HEIGHT }}
          >
            {ch}
          </span>
        );
      })}
    </span>
  );
}

const PUNCTUATION_RE = /[，。、,.：；!?！？]/;

interface TypewriterTextProps {
  text: string;
  className?: string;
  startDelay?: number;
  charInterval?: number;
  punctuationPause?: number;
  showCursor?: boolean;
}

/**
 * Editorial typewriter headline driven by Motion's `animate()` timeline.
 * Reserves exact final layout space invisibly so wrapping/height never shifts,
 * adds a gentle pause after punctuation, and respects `prefers-reduced-motion`.
 */
export function TypewriterText({
  text,
  className,
  startDelay = 0.15,
  charInterval = 0.09,
  punctuationPause = 0.28,
  showCursor = true,
}: TypewriterTextProps) {
  const reduced = useReducedMotion() ?? false;
  const [visibleCount, setVisibleCount] = useState(0);

  const { chars, schedule, totalDuration } = useMemo(() => {
    const list = Array.from(text);
    const times: number[] = [];
    let t = startDelay;
    for (let i = 0; i < list.length; i += 1) {
      times.push(t);
      t += charInterval;
      if (PUNCTUATION_RE.test(list[i])) {
        t += punctuationPause;
      }
    }
    const lastTime = times.length > 0 ? times[times.length - 1] : 0;
    return {
      chars: list,
      schedule: times,
      totalDuration: Math.max(lastTime + 0.02, 0.02),
    };
  }, [text, startDelay, charInterval, punctuationPause]);

  useEffect(() => {
    if (reduced || chars.length === 0) return;

    const controls = animate(0, totalDuration, {
      duration: totalDuration,
      ease: "linear",
      onUpdate(elapsed) {
        let count = 0;
        while (count < schedule.length && schedule[count] <= elapsed + 0.0001) {
          count += 1;
        }
        setVisibleCount((prev) => (prev === count ? prev : count));
      },
      onComplete() {
        setVisibleCount(chars.length);
      },
    });

    return () => {
      controls.stop();
    };
  }, [reduced, chars.length, schedule, totalDuration]);

  if (reduced) {
    return <span className={className}>{text}</span>;
  }

  const done = visibleCount >= chars.length;

  const renderCursor = (atStart = false) =>
    showCursor ? (
      <motion.span
        aria-hidden="true"
        className={`pointer-events-none absolute top-[0.1em] h-[0.84em] w-[2.5px] rounded-full bg-brand ${
          atStart ? "left-0" : "left-full ml-[0.14em]"
        }`}
        animate={done ? { opacity: [1, 1, 0, 0] } : { opacity: 1 }}
        transition={
          done
            ? {
                duration: 1,
                repeat: Infinity,
                times: [0, 0.48, 0.52, 1],
                ease: "linear",
              }
            : { duration: 0.1 }
        }
      />
    ) : null;

  return (
    <span className={`relative inline-block ${className ?? ""}`}>
      <span className="sr-only">{text}</span>
      <span
        aria-hidden="true"
        className="invisible inline-block pr-[0.28em] select-none"
      >
        {chars.map((ch, idx) => (
          <span key={`p-${idx}`} className="inline-block whitespace-pre">
            {ch}
          </span>
        ))}
      </span>
      <span
        aria-hidden="true"
        className="absolute inset-0 pr-[0.28em]"
      >
        {visibleCount === 0 && renderCursor(true)}
        {chars.slice(0, visibleCount).map((ch, idx) => (
          <motion.span
            key={`${idx}-${ch}`}
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14, ease: EASE_EDITORIAL }}
            className="relative inline-block whitespace-pre"
          >
            {ch}
            {idx === visibleCount - 1 && renderCursor(false)}
          </motion.span>
        ))}
      </span>
    </span>
  );
}
