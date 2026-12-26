/** A promise with a remedy (MAP 55): the business says beforehand what a customer gets when a delivery is late, and it is then offered by
 *  itself, once. A message and another time follow the forecast; money follows only a rule of the business that a second owner or manager
 *  approved, only after the delivery really came late, at most once for a delivery and never above the month's most. A promise keeps the
 *  rules of the day it was made. The credit itself is given by the service that holds it, through a door. Whole smallest units only.
 *  Rules: catalog/map.v1.json remedy. Words: web/map (mp_rm_). */
import { MAP_REG } from "./map.generated.js";

const RM = MAP_REG.remedy;
export type RmKind = "message" | "new_time" | "credit";
export interface RmRule { id: string; late_min: number; kind: RmKind; minor: number; currency: string; most_minor: number; by: string; approved: string; from: number | null; until: number | null }
/** One delivery: made is when the promise was given, promised_to its latest moment. expected or arrived says how it went. */
export interface RmCase { order: string; made: number; promised_to: number; expected?: number; arrived?: number; /** The customer changed it or was not there: nothing is owed. */ customer?: boolean }
export interface RmOffer { order: string; rule: string; kind: RmKind; late_s: number; minor: number; currency: string }
type Door = (x: { key: string; order: string; minor: number; currency: string }) => boolean;

export class LiveRemedies {
  rules: RmRule[] = []; offers: (RmOffer & { t: number; taken: boolean })[] = []; private n = 0;
  /** role: what a person may do in this business; many: how many people may approve. The only owner of a one-person business approves alone. */
  constructor(private role: (who: string) => string, private many: () => number) {}
  private may(who: string): boolean { return (RM.who as readonly string[]).includes(this.role(who)); }
  add(x: { late_min: number; kind: RmKind; minor?: number; currency?: string; most_minor?: number; by: string }, now: number): { ok: true; id: string; waits: boolean } | { ok: false; why: "right" | "minutes" | "money" | "twice" } {
    if (!this.may(x.by)) return { ok: false, why: "right" }; if (!Number.isInteger(x.late_min) || x.late_min < RM.late_min[0]! || x.late_min > RM.late_min[1]!) return { ok: false, why: "minutes" };
    const money = x.kind === "credit", minor = money ? x.minor ?? 0 : 0, most = money ? x.most_minor ?? 0 : 0, currency = money ? x.currency ?? "" : ""; if (money && (!Number.isSafeInteger(minor) || !Number.isSafeInteger(most) || minor <= 0 || most < minor || !/^[A-Z]{3}$/.test(currency))) return { ok: false, why: "money" };
    if (this.rules.some((r) => r.until === null && r.kind === x.kind && r.late_min === x.late_min)) return { ok: false, why: "twice" };
    const waits = money && this.many() > 1, id = `rm${++this.n}`; this.rules.push({ id, late_min: x.late_min, kind: x.kind, minor, currency, most_minor: most, by: x.by, approved: waits ? "" : x.by, from: waits ? null : now, until: null }); return { ok: true, id, waits };
  }
  approve(id: string, by: string, now: number): { ok: boolean; why?: "right" | "own" | "gone" } { const r = this.rules.find((x) => x.id === id && x.until === null && x.from === null); if (!r) return { ok: false, why: "gone" }; if (!this.may(by)) return { ok: false, why: "right" }; if (r.by === by) return { ok: false, why: "own" }; r.approved = by; r.from = now; return { ok: true }; }
  /** An ended rule still holds for promises made while it was there. */
  end(id: string, by: string, now: number): boolean { const r = this.rules.find((x) => x.id === id && x.until === null); if (!r || !this.may(by)) return false; if (r.from === null) this.rules = this.rules.filter((x) => x !== r); else r.until = now; return true; }
  private given(currency: string, t: number): number { const m = (x: number): string => new Date(x * 1000).toISOString().slice(0, 7); return this.offers.filter((o) => o.kind === "credit" && o.currency === currency && m(o.t) === m(t)).reduce((a, o) => a + o.minor, 0); }
  /** What is offered now for a delivery: each rule once; of the credits only the highest reached, and never past the month's most. */
  due(c: RmCase, now: number): RmOffer[] {
    if (c.customer) return []; const here = this.rules.filter((r) => r.from !== null && r.from <= c.made && (r.until === null || r.until > c.made)), late = (c.arrived ?? c.expected ?? 0) - c.promised_to, out: RmOffer[] = []; if (late <= 0) return out;
    const had = (r: RmRule): boolean => this.offers.some((o) => o.order === c.order && (r.kind === "credit" ? o.kind === "credit" : o.rule === r.id)), take = (r: RmRule): void => { const o = { order: c.order, rule: r.id, kind: r.kind, late_s: late, minor: r.minor, currency: r.currency }; out.push(o); this.offers.push({ ...o, t: now, taken: false }); };
    if (c.arrived === undefined) for (const r of here) if (r.kind !== "credit" && late >= r.late_min * 60 && !had(r)) take(r);
    if (c.arrived !== undefined) { const r = here.filter((x) => x.kind === "credit" && late >= x.late_min * 60).sort((a, b) => b.late_min - a.late_min)[0]; if (r && !had(r) && this.given(r.currency, now) + r.minor <= r.most_minor) take(r); }
    return out;
  }
  /** The customer takes the credit; the service that holds credits gives it, once, by its key. */
  accept(order: string, door: Door): boolean { const o = this.offers.find((x) => x.order === order && x.kind === "credit" && !x.taken); if (!o || !door({ key: `late:${order}`, order, minor: o.minor, currency: o.currency })) return false; o.taken = true; return true; }
}
