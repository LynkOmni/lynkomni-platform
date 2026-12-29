/** Paid before it shows (LynkAds; build section 12): the TypeScript twin of core/ad_prepaid.py, checked against
 *  contract/vectors/ad-prepaid.v1.json. Money counts only once the payment partner has confirmed it. Whole US cents. */
import { AD_SALES } from "./adsales.generated.js";

type PurseLine = [number, "asked" | "confirmed" | "failed" | "disputed"];
const APR = AD_SALES.prepaid, APR_FEE = AD_SALES.prices.managed_bps;
export const AD_PAY_LEAST: number = APR.least;
export const adGross = (cost: number, managed: boolean): number => cost + (managed ? Math.floor((cost * APR_FEE) / 10_000) : 0);
export const adNet = (held: number, managed: boolean): number => (managed ? Math.floor((held * 10_000) / (10_000 + APR_FEE)) : held);
const aprSum = (x: Iterable<number>): number => { let s = 0; for (const n of x) s += n; return s; };

export class AdPurse {
  asked: Record<string, PurseLine> = {}; added = 0; last = 0; backs: Record<string, PurseLine> = {}; held: Record<string, number> = {};
  private out(): number { return aprSum(Object.values(this.backs).filter((b) => b[1] !== "failed").map((b) => b[0])); }
  ask(key: string, cents: number): string { if (this.asked[key]) return "again"; if (cents < APR.least) return "least"; this.asked[key] = [cents, "asked"]; return ""; }
  answer(key: string, ok: boolean): string { const x = this.asked[key]; if (x?.[1] !== "asked") return "nothing"; x[1] = ok ? "confirmed" : "failed"; if (ok) { this.added += x[0]; this.last = x[0]; } return ""; }
  /** The bank took a confirmed payment back: it counts no more, and every ad keeps only what it has used. */
  disputed(key: string, used: Record<string, number>): string { const x = this.asked[key]; if (x?.[1] !== "confirmed") return "nothing"; x[1] = "disputed"; this.added -= x[0]; for (const i of Object.keys(this.held)) this.held[i] = Math.min(this.held[i]!, used[i] ?? 0); return ""; }
  won(key: string): string { const x = this.asked[key]; if (x?.[1] !== "disputed") return "nothing"; x[1] = "confirmed"; this.added += x[0]; return ""; }
  owed(used: Record<string, number>): number { return Math.max(0, -this.left(used)); }
  free(): number { return this.added - aprSum(Object.values(this.held)) - this.out(); }
  /** Holds the next small step for an advert near the end of its own; returns what is held for it now. */
  step(i: string, most: number, used: number): number {
    let h = this.held[i] ?? 0;
    if (h < most && (h - used) * 100 <= APR.step * APR.near_pct) { h += Math.max(0, Math.min(Math.max(APR.step, used - h), most - h, this.free())); this.held[i] = h; }
    return h;
  }
  done(i: string, used: number): void { if (i in this.held) this.held[i] = Math.min(this.held[i]!, used); }
  back(key: string, cents: number): string { if (this.backs[key]) return "again"; if (!(cents > 0 && cents <= this.free())) return "free"; this.backs[key] = [cents, "asked"]; return ""; }
  back_answer(key: string, ok: boolean): string { const x = this.backs[key]; if (x?.[1] !== "asked") return "nothing"; x[1] = ok ? "confirmed" : "failed"; return ""; }
  left(used: Record<string, number>): number { return this.added - aprSum(Object.values(used)) - this.out(); }
  low(used: Record<string, number>): boolean { return this.last > 0 && this.left(used) * 100 <= this.last * APR.low_pct; }
}
