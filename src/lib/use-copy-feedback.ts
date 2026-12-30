"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function useCopyFeedback<K extends string | number = string>(
  durationMs = 1800
): {
  copiedKey: K | null;
  copy: (key: K, text: string) => Promise<boolean>;
  reset: () => void;
} {
  const [copiedKey, setCopiedKey] = useState<K | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const reset = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setCopiedKey(null);
  }, []);

  const copy = useCallback(
    async (key: K, text: string): Promise<boolean> => {
      try {
        await navigator.clipboard.writeText(text);
        setCopiedKey(key);
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
        }
        timerRef.current = window.setTimeout(() => {
          setCopiedKey((current) => (current === key ? null : current));
          timerRef.current = null;
        }, durationMs);
        return true;
      } catch {
        return false;
      }
    },
    [durationMs]
  );

  return { copiedKey, copy, reset };
}
