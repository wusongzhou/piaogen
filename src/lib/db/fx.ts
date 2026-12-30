import { getDb } from "./connection";

export function getCachedFxRate(
  currency: string,
  rateDate: string
): { rate: number; source: string } | null {
  const row = getDb()
    .prepare(
      "SELECT rate, source FROM fx_rates WHERE currency = ? AND rate_date = ?"
    )
    .get(currency.toUpperCase(), rateDate) as
    | { rate: number; source: string }
    | undefined;
  return row ?? null;
}

export function saveCachedFxRate(
  currency: string,
  rateDate: string,
  rate: number,
  source: string
): void {
  getDb()
    .prepare(
      `INSERT INTO fx_rates (currency, rate_date, rate, source)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(currency, rate_date) DO UPDATE SET
         rate = excluded.rate,
         source = excluded.source`
    )
    .run(currency.toUpperCase(), rateDate, rate, source);
}
