/** Prices a person follows, for every service of LynkBooking (section 8; blueprint 64.12.12): the page's side of services/booking_person.py. A followed price is a search of the page: the offers it
 *  found, each in its own service's words, and the page's own view, so that the same search opens again. The cloud looks every hour and says it once; nothing is booked by itself.
 *  PracticeFollows answers the same calls without a server, by the prices of the sample's own engines. */
import type { BdAnswer } from "./bookcloud.js";

export interface FcOffer { in: "lines" | "rentals" | "bookings" | "listing"; business: string; ask: Record<string, unknown> }
export interface FcWant { view: string; date: string; currency: string; list: FcOffer[] }
export interface FcRow { id: string; kind: string; view: string; under: number; currency: string; until: string; told: number | null }
export const FC_MOST = 40;
type FcTell = (op: string, a: Record<string, unknown>) => Promise<BdAnswer | null>;

export class FollowCloud {
  rows: FcRow[] = [];
  constructor(private tell: FcTell, readonly kind: string) {}
  async read(): Promise<void> { const r = await this.tell("follows", {}); if (r) this.rows = (r["follows"] as FcRow[]).filter((x) => x.kind === this.kind); }
  async add(w: FcWant, under: number): Promise<boolean> { const r = await this.tell("follow", { ...w, list: w.list.slice(0, FC_MOST), kind: this.kind, under }); if (r) await this.read(); return !!r; }
  async stop(id: string): Promise<void> { if (await this.tell("unfollow", { id })) this.rows = this.rows.filter((x) => x.id !== id); }
}
export class PracticeFollows {
  private l: (FcRow & { list: FcOffer[] })[] = []; private n = 0;
  constructor(private price: (x: FcOffer) => number | null) {}
  private low(l: readonly FcOffer[]): number | null { const p = l.flatMap((x) => this.price(x) ?? []); return p.length ? Math.min(...p) : null; }
  /** null: not one of these calls. */
  answer(op: string, a: Record<string, unknown>): BdAnswer | null {
    if (op === "follow") { const w = a as unknown as FcWant & { kind: string; under: number }, low = this.low(w.list); if (low === null) return { ok: false, why: "full" }; if (low <= w.under) return { ok: false, why: "cheaper" }; this.l = [...this.l.filter((x) => x.view !== w.view), { id: `f${++this.n}`, kind: w.kind, view: w.view, under: w.under, currency: w.currency, until: w.date, told: null, list: w.list }]; return { ok: true, id: `f${this.n}` }; }
    if (op === "unfollow") { this.l = this.l.filter((x) => x.id !== a["id"]); return { ok: true }; }
    if (op !== "follows") return null; for (const x of this.l) if (x.told === null) { const n = this.low(x.list); if (n !== null && n <= x.under) x.told = n; } return { ok: true, follows: this.l.map(({ list: _l, ...x }) => x) };
  }
}
