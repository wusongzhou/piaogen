import { getCachedFxRate, saveCachedFxRate } from "@/lib/db";
import { nowChinaDate } from "@/lib/time";

const FALLBACK_RATES_TO_CNY: Record<string, number> = {
  USD: 7.25,
  HKD: 0.93,
  EUR: 7.85,
  JPY: 0.048,
  GBP: 9.2,
  AUD: 4.75,
  CAD: 5.2,
  SGD: 5.4,
  KRW: 0.0052,
  TWD: 0.225,
  THB: 0.21,
};

function normalizeDate(transDate: string): string {
  const trimmed = transDate.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  return nowChinaDate();
}

async function fetchJsonWithTimeout(url: string): Promise<unknown> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(6000),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}

async function fetchLiveRateToCny(
  currency: string,
  dateStr: string
): Promise<number | null> {
  const urls = [
    `https://api.frankfurter.dev/v1/${dateStr}?base=${encodeURIComponent(currency)}&symbols=CNY`,
    `https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(currency)}&symbols=CNY`,
  ];

  for (const url of urls) {
    try {
      const data = (await fetchJsonWithTimeout(url)) as {
        rates?: Record<string, unknown>;
      };
      const raw = data?.rates?.CNY;
      const rate = typeof raw === "number" ? raw : Number(raw);
      if (Number.isFinite(rate) && rate > 0) {
        return rate;
      }
    } catch {
      // try next endpoint
    }
  }

  try {
    const data = (await fetchJsonWithTimeout(
      `https://open.er-api.com/v6/latest/${encodeURIComponent(currency)}`
    )) as {
      result?: string;
      rates?: Record<string, unknown>;
    };
    const raw = data?.rates?.CNY;
    const rate = typeof raw === "number" ? raw : Number(raw);
    if (Number.isFinite(rate) && rate > 0) {
      return rate;
    }
  } catch {
    // ignore and fall back
  }

  return null;
}

/**
 * Resolve foreign currency to CNY exchange rate using SQLite cache, live API, or fallback table.
 */
export async function getRateToCny(
  currency: string,
  transDate: string
): Promise<{ rate: number; source: "estimated" }> {
  const upper = currency.trim().toUpperCase();
  if (!upper || upper === "CNY" || upper === "RMB") {
    return { rate: 1, source: "estimated" };
  }

  const dateStr = normalizeDate(transDate);
  const cached = getCachedFxRate(upper, dateStr);
  if (cached && Number.isFinite(cached.rate) && cached.rate > 0) {
    return { rate: cached.rate, source: "estimated" };
  }

  const liveRate = await fetchLiveRateToCny(upper, dateStr);
  if (liveRate !== null) {
    saveCachedFxRate(upper, dateStr, liveRate, "live");
    return { rate: liveRate, source: "estimated" };
  }

  const fallback = FALLBACK_RATES_TO_CNY[upper];
  if (fallback && fallback > 0) {
    return { rate: fallback, source: "estimated" };
  }

  throw new Error(`无法获取币种 ${upper} 到 CNY 的参考汇率`);
}
