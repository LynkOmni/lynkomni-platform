/** The plan mixer and the budget finder (SAVER improvements 5, 31, 33 and 34), on the one sum of ts/src/saver.ts. */
export interface MixSet { family: string; tier: string }
/** The most services for an amount: every set of the services asked for is tried at the first paid tier, the one with the most
 *  services wins, then the one with the larger normal price; after that each plan moves up a tier while it still fits, the dearest
 *  first. price: what a set really costs, LynkSaver included. */
export function mixBudget(from: readonly string[], tiers: (f: string) => readonly { tier: string; price: number }[], budget: number, price: (s: MixSet[]) => number): MixSet[] {
  const fams = from.filter((f) => tiers(f).length).slice(0, 14), first = fams.map((f) => tiers(f)[0]!), n = fams.length;
  let best: MixSet[] = [], most = 0, worth = -1;
  for (let m = 1; m < 1 << n; m++) {
    let k = 0, w = 0; for (let i = 0; i < n; i++) if ((m >> i) & 1) { k++; w += first[i]!.price; }
    if (k < most || (k === most && w <= worth) || w - Math.floor((w * 3) / 4) > budget) continue;      // a set never costs less than a quarter of its prices
    const s = fams.flatMap((f, i) => ((m >> i) & 1 ? [{ family: f, tier: first[i]!.tier }] : []));
    if (price(s) <= budget) { best = s; most = k; worth = w; }
  }
  const by = best.slice().sort((a, b) => tiers(b.family)[0]!.price - tiers(a.family)[0]!.price);
  for (const x of by) for (const up of tiers(x.family).slice(1)) { const s = best.map((y) => (y.family === x.family ? { family: y.family, tier: up.tier } : y)); if (price(s) <= budget) best = s; else break; }
  return best;
}
/** A typed amount as whole minor units, or null: digits in any script the page reads, one decimal mark, never a guess. */
export function mixAmount(text: string, decimals: number): number | null {
  const s = text.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x6f0)).replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x966)).replace(/[০-৯]/g, (c) => String(c.charCodeAt(0) - 0x9e6)).replace(/[\s\u00a0\u202f$]/g, "").replace("٫", ".").replace(",", ".");
  const m = /^(\d{1,9})(?:\.(\d*))?$/.exec(s); if (!m || (m[2] ?? "").length > decimals) return null;
  return Number(m[1]) * 10 ** decimals + Number((m[2] ?? "").padEnd(decimals, "0") || 0);
}
