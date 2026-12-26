/** The Suppliers' Calendar (LL piece 3, E16; owner 26 December 2026; section 8; blueprint 64.12.12): how many of a thing are free on each day, so that the same chair is never
 *  promised twice. The port of core/supply_calendar.py, held to it by contract/vectors/supply.v1.json. A device only shows and asks; the cloud alone holds and confirms
 *  (services/supply_calendar.py). Days are whole: a thing hired from the 5th to the 7th is away on all three, and on the days its owner needs to clean it. */
import { LAYOUTS } from "./layouts.generated.js";

const SC_NEEDS = LAYOUTS.needs;
export type ScItem = (typeof SC_NEEDS.items)[number];
export interface ScThing { id: string; by: string; item: ScItem; /** A table: for how many people. */ size: number; name: string; have: number; /** Broken or lent elsewhere. */ out: number; /** For each day, whole minor units. */ price: number; /** Days to clean and mend it afterwards. */ gap: number }
export interface ScUse { ref: string; thing: string; n: number; from: number; to: number; state: "held" | "booked"; until: number }
export type ScWhy = "few" | "days" | "number" | "none" | "used" | "late";
export type ScRes = { ok: true } | { ok: false; why: ScWhy; /** How many are free in those days. */ free?: number };
/** The number of a day, from yyyy-mm-dd; NaN when it is none. */
export function scDay(s: string): number { const t = /^\d{4}-\d\d-\d\d$/.test(s) ? Date.parse(`${s}T00:00:00Z`) : NaN; return Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== s ? NaN : t / 86_400_000; }
export const scDate = (d: number): string => new Date(d * 86_400_000).toISOString().slice(0, 10);
const scWhole = (n: number, a: number, z: number): boolean => Number.isInteger(n) && n >= a && n <= z;
export class SupplyCal {
  things = new Map<string, ScThing>(); uses: ScUse[] = []; /** What the cloud says is free, by thing and day. */ known = new Map<string, number>();
  constructor(private now: () => number) {}
  put(x: ScThing): ScRes { if (!x.id || !scWhole(x.have, 0, 1e7) || !scWhole(x.out, 0, x.have) || !scWhole(x.price, 0, Number.MAX_SAFE_INTEGER) || !scWhole(x.gap, 0, SC_NEEDS.gap_most) || !scWhole(x.size, 0, 100) || !x.name.trim()) return { ok: false, why: "number" }; this.things.set(x.id, { ...x }); return { ok: true }; }
  private live(u: ScUse): boolean { return u.state === "booked" || u.until > this.now(); }
  /** Free on one day, or on the fullest of several: what is promised, and what is still being cleaned, is away. */
  free(id: string, from: number, to = from, but = ""): number {
    const x = this.things.get(id); if (!x) return 0; if (from === to && this.known.has(`${id}|${from}`)) return this.known.get(`${id}|${from}`)!; const l = this.uses.filter((u) => u.thing === id && u.ref !== but && this.live(u) && u.from <= to + x.gap && u.to + x.gap >= from), at = [from, ...l.map((u) => u.from).filter((d) => d > from && d <= to + x.gap)];
    return Math.max(0, x.have - x.out - at.reduce((most, d) => Math.max(most, l.reduce((n, u) => n + (u.from <= d && u.to + x.gap >= d ? u.n : 0), 0)), 0));
  }
  private bad(n: number, from: number, to: number): ScWhy | "" { return !scWhole(n, 1, 1e7) ? "number" : !Number.isInteger(from) || !Number.isInteger(to) || to < from || to - from >= SC_NEEDS.days_most ? "days" : from < Math.floor(this.now() / 86400) ? "late" : ""; }
  /** Kept for a short time while the host decides and pays; the first who asks has it. */
  hold(ref: string, id: string, n: number, from: number, to: number): ScRes {
    const why = this.bad(n, from, to); if (why) return { ok: false, why }; if (!this.things.has(id)) return { ok: false, why: "none" }; const was = this.uses.find((u) => u.ref === ref); if (was && this.live(was)) return was.thing === id && was.n === n && was.from === from && was.to === to ? { ok: true } : { ok: false, why: "used" };
    const free = this.free(id, from, to, ref); if (free < n) return { ok: false, why: "few", free }; this.uses = this.uses.filter((u) => u.ref !== ref); this.uses.push({ ref, thing: id, n, from, to, state: "held", until: this.now() + SC_NEEDS.hold_min * 60 }); return { ok: true };
  }
  /** Promised for good. A hold that ran out is taken again only when the things are still free. */
  confirm(ref: string): ScRes { const u = this.uses.find((x) => x.ref === ref); if (!u) return { ok: false, why: "none" }; if (u.state === "booked") return { ok: true }; const free = this.free(u.thing, u.from, u.to, ref); if (!this.live(u) && free < u.n) return { ok: false, why: "few", free }; u.state = "booked"; return { ok: true }; }
  release(ref: string): ScRes { const i = this.uses.findIndex((u) => u.ref === ref); if (i < 0) return { ok: false, why: "none" }; this.uses.splice(i, 1); return { ok: true }; }
  /** Fewer than before: the days on which more is promised than there will be, for a person to settle; a promise is never dropped. */
  short(id: string): number[] { const x = this.things.get(id); if (!x) return []; const l = this.uses.filter((u) => u.thing === id && this.live(u)), out = new Set<number>(); for (const d of new Set(l.map((u) => u.from))) if (l.reduce((n, u) => n + (u.from <= d && u.to + x.gap >= d ? u.n : 0), 0) > x.have - x.out) out.add(d); return [...out].sort((a, b) => a - b); }
  /** Who has enough of it in those days, the cheapest first; a table for more people than asked also does, never a smaller one. */
  offers(item: ScItem, n: number, from: number, to: number, size = 0): { thing: ScThing; free: number; total: number }[] { return [...this.things.values()].filter((x) => x.item === item && x.size >= size).map((x) => ({ thing: x, free: this.free(x.id, from, to), total: x.price * n * (to - from + 1) })).filter((x) => x.free >= n && n > 0).sort((a, b) => a.total - b.total || a.thing.size - b.thing.size || (a.thing.id < b.thing.id ? -1 : 1)); }
}
