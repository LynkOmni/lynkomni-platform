/** One campaign over many platforms (LynkAds; build section 12): the TypeScript twin of core/ad_reach.py, checked against
 *  contract/vectors/ad-reach.v1.json. Money is whole US cents. */
import { AD_FORMATS } from "./adformats.generated.js";

export type AdReachState = "queued" | "sent" | "confirmed" | "failed" | "stopped";
export interface AdReachRow { want: number; has: number; asked: number | null; spent: number; state: AdReachState; why: string }
const AR = AD_FORMATS.reach;
const arDiv = (a: number, b: number): number => Number(BigInt(a) / BigInt(b));
const arShare = (total: number, n: number, w: number): [number, number] => { const x = BigInt(total) * BigInt(n), d = BigInt(w); return [Number(x / d), Number(x % d)]; };

/** The total shared by weight, to the last cent. */
export function adSplit(total: number, weights: Record<string, number>): Record<string, number> {
  const keys = Object.keys(weights), w = keys.reduce((s, k) => s + weights[k]!, 0), out: Record<string, number> = {};
  if (w <= 0 || total <= 0) { for (const k of keys) out[k] = 0; return out; }
  const rest = new Map<string, number>();
  for (const k of keys) { const [q, r] = arShare(total, weights[k]!, w); out[k] = q; rest.set(k, r); }
  const left = total - keys.reduce((s, k) => s + out[k]!, 0);
  for (const k of [...keys].sort((a, b) => rest.get(b)! - rest.get(a)! || (a < b ? -1 : a > b ? 1 : 0)).slice(0, left)) out[k]! += 1;
  return out;
}
/** The limit in a platform's own currency, rounded down so it is never above the budget. */
export const adAbroad = (cents: number, rate: readonly [number, number]): number => Number((BigInt(cents) * BigInt(rate[0])) / BigInt(rate[1]));

/** Limits asked of and confirmed by each platform; an unanswered question counts at its highest. */
export class AdReach {
  readonly p: Record<string, AdReachRow> = {}; stopping = false; kept: Record<string, number> | null = null; goal: number | null = null;
  constructor(public total: number, wanted: Record<string, number>) {
    let sum = 0; for (const [k, n] of Object.entries(wanted)) { this.p[k] = { want: n, has: 0, asked: null, spent: 0, state: "queued", why: "" }; sum += n; }
    if (sum > total) throw new Error("over the budget");
  }
  held(k: string): number { const x = this.p[k]!; return Math.max(x.has, x.asked ?? 0, x.spent); }
  ask(): [string, number][] {
    const out: [string, number][] = [], rows = Object.entries(this.p);
    for (const [k, x] of rows) {
      if (x.asked !== null || x.state === "failed" || x.state === "stopped") continue;
      const goal = this.stopping ? 0 : Math.max(x.want, x.spent);
      if (this.stopping && x.state === "queued") { x.state = "stopped"; continue; }
      if (goal < x.has || this.stopping) { x.asked = goal; out.push([k, goal]); }
    }
    if (this.stopping) return out;
    let free = this.total - rows.reduce((s, [k]) => s + this.held(k), 0);
    for (const [k, x] of rows) {
      if (x.asked !== null || x.state === "failed" || x.state === "stopped" || x.want <= x.has) continue;
      const n = Math.min(x.want, x.has + free); if (n <= x.has) continue;
      free -= Math.max(0, n - this.held(k)); x.asked = n; if (x.state === "queued") x.state = "sent"; out.push([k, n]);
    }
    return out;
  }
  answer(k: string, ok: boolean, why = ""): string {
    const x = this.p[k]!; if (x.asked === null) return "nothing_asked";
    const n = x.asked; x.asked = null;
    if (ok) { x.has = n; x.state = this.stopping && !n ? "stopped" : "confirmed"; x.why = ""; }
    else if (x.has === 0 && x.state === "sent") { x.state = "failed"; x.why = why; this.share(k); } else x.why = why;
    this.settle(); return "";
  }
  /** A new budget for the whole campaign: more counts at once, less only as the platforms confirm lower limits (goal is where total goes). */
  resize(total: number): string {
    if (this.stopping) return "stopping";
    const rows = Object.entries(this.p), live = rows.filter(([, x]) => x.state !== "failed" && x.state !== "stopped"), rest = total - rows.reduce((s, [k, x]) => s + (x.state !== "failed" && x.state !== "stopped" ? x.spent : this.held(k)), 0);
    if (rest < 0 || total <= 0 || !live.length) return "spent";
    const now = this.kept ?? Object.fromEntries(rows.map(([k, x]) => [k, x.want]));
    for (const [k, n] of Object.entries(adSplit(rest, Object.fromEntries(live.map(([q, x]) => [q, Math.max(1, now[q]! - x.spent)]))))) { if (this.kept) this.kept[k] = this.p[k]!.spent + n; else this.p[k]!.want = this.p[k]!.spent + n; }
    this.goal = total; this.settle(); return "";
  }
  private settle(): void { if (this.goal === null) return; this.total = Math.max(this.goal, Object.keys(this.p).reduce((s, k) => s + this.held(k), 0)); if (this.total === this.goal) this.goal = null; }
  spent(k: string, cents: number): void { const x = this.p[k]!; x.spent = Math.max(x.spent, cents); }
  lose(k: string, why: string): void { const x = this.p[k]!; x.has = Math.max(x.has, x.asked ?? 0); x.state = "failed"; x.why = why; x.asked = null; this.share(k); }
  back(k: string): void { const x = this.p[k]!; if (x.state === "failed") { x.state = x.has ? "confirmed" : "queued"; x.why = ""; x.want = x.has; } }
  private share(k: string): void {
    const x = this.p[k]!, gone = (this.kept ? this.kept[k]! : x.want) - this.held(k); x.want = this.held(k);
    const rest: Record<string, number> = {}; for (const [q, y] of Object.entries(this.p)) if (q !== k && y.state !== "failed" && y.state !== "stopped") rest[q] = Math.max(1, y.want);
    if (gone > 0) for (const [q, n] of Object.entries(adSplit(gone, rest))) { if (this.kept) this.kept[q]! += n; else this.p[q]!.want += n; }
    if (this.kept) this.kept[k] = this.held(k);
  }
  move(results: Record<string, number>): [string, string, number] | null {
    const judged: [string, bigint, number][] = []; if (this.kept) return null;
    for (const [k, x] of Object.entries(this.p)) {
      const n = results[k] ?? 0; if (x.state !== "confirmed" || x.asked !== null || !x.spent) continue;
      if (n >= AR.judge_results || x.spent * 100 >= x.has * AR.judge_spent_pct) judged.push([k, BigInt(x.spent), n]);
    }
    if (judged.length < 2) return null;
    const one = (n: number): bigint => BigInt(Math.max(1, n));
    judged.sort((a, b) => { const l = a[1] * one(b[2]), r = b[1] * one(a[2]); return l > r ? 1 : l < r ? -1 : a[0] > b[0] ? 1 : -1; });
    const best = judged[0]!, worst = judged[judged.length - 1]!;
    if (!best[2] || worst[1] * BigInt(best[2]) * 100n < best[1] * one(worst[2]) * BigInt(AR.dearer_pct)) return null;
    const w = this.p[worst[0]]!, left = w.want - w.spent; if (left <= 0) return null;
    const n = arDiv(left * AR.step_pct, 100); if (n <= 0) return null;
    w.want -= n; this.p[best[0]]!.want += n; return [worst[0], best[0], n];
  }
  /** Rest (sold out, too busy) and wake: every limit goes down to what is spent, and later back to what it was. */
  rest(on = true): void {
    if (on && !this.kept && !this.stopping) { this.kept = {}; for (const [k, x] of Object.entries(this.p)) { this.kept[k] = x.want; x.want = x.spent; } }
    else if (!on && this.kept) { for (const [k, n] of Object.entries(this.kept)) this.p[k]!.want = Math.max(n, this.p[k]!.spent); this.kept = null; }
  }
  stop(): void { this.stopping = true; }
  waiting(): string[] { return Object.keys(this.p).filter((k) => this.p[k]!.asked !== null); }
}

export interface AdTruth { orders: number; taken_off: number; not_from_adverts: number; claimed: number; platforms: Record<string, { claimed: number; counted: number; over: number }> }
/** One honest count from LynkOmni's own confirmed sales beside what each platform claims. */
export function adTruth(orders: readonly { id: string; by: string; state: string }[], claims: Record<string, number>): AdTruth {
  const seen = new Set<string>(), by: Record<string, number> = {}; let own = 0, off = 0, from = 0;
  for (const k of Object.keys(claims)) by[k] = 0;
  for (const o of orders) { if (seen.has(o.id)) continue; seen.add(o.id); if (o.state !== "confirmed") { off++; continue; } own++; if (o.by in by) { by[o.by]!++; from++; } }
  const platforms: AdTruth["platforms"] = {}; for (const [k, n] of Object.entries(claims)) platforms[k] = { claimed: n, counted: by[k]!, over: n - by[k]! };
  return { orders: own, taken_off: off, not_from_adverts: own - from, claimed: Object.values(claims).reduce((a, b) => a + b, 0), platforms };
}
