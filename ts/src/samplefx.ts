// Sample exchange rates: every sample that needs a rate between two currencies takes it from the one placeholder table
// (ts/src/fxsample.generated.ts, written by tools/fx_sample.py from core/money.py USD_RATES), so a sample always fits the
// books' own currency. Where either currency has no rate there, the answer is null and the sample leaves that part out,
// never guessing (owner 2026-12-18, v0.209.4).
import { SAMPLE_USD_RATES } from "./fxsample.generated.js";

/** The other currency a sample uses beside the books' own: euros, or US dollars when the books are in euros. */
export function sampleOther(base: string): string { return base === "EUR" ? "USD" : "EUR"; }

/** `base` per 1 `fx` as a whole number over `den`, worked exactly and rounded once (half up); null when a rate is unknown. */
export function sampleQuote(fx: string, base: string, den = 10000): number | null {
  const parse = (v: string | undefined): [bigint, bigint] | null => {
    if (!v || !/^\d+(\.\d+)?$/.test(v)) return null;
    const [i, d = ""] = v.split(".");
    return [BigInt(i + d), 10n ** BigInt(d.length)];
  };
  const b = parse(SAMPLE_USD_RATES[base]), f = parse(SAMPLE_USD_RATES[fx]);
  if (!b || !f || f[0] === 0n || b[0] === 0n) return null;
  const top = b[0] * f[1] * BigInt(den), bottom = f[0] * b[1];
  return Number((top * 2n + bottom) / (bottom * 2n));
}

/** The same table as a rate between minor units ([to, from], exact up to one millionth), for LynkExchange's sample sellers and rates. */
export function sampleRate(from: string, to: string, decimals: (cur: string) => number): [number, number] | null { const q = sampleQuote(from, to, 1_000_000); return q ? [q * 10 ** decimals(to), 1_000_000 * 10 ** decimals(from)] : null; }
