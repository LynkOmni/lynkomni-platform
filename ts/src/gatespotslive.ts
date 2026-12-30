/** LynkGate's parking spaces (GATE UPDATE, master blueprint section 90; catalog/gate.v1.json spots): which are free, the nearest one
 *  that fits, spaces booked ahead, charging bays, and where a car is parked. It stands on LiveGate; LynkBooking and LynkStation may
 *  hand in bookings and what a charger says, and it works the same without them. */
import { GATE_RULES } from "./gate.generated.js";
import { gtMark, type GtRes, type LiveGate } from "./gatelive.js";

export type GsKind = (typeof GATE_RULES.spots.kinds)[number];
export interface GsSpot { id: string; site: string; level: string; row: string; no: number; kind: GsKind; walk_m: number; state: "free" | "taken" | "out" | "not_known"; t: number; code: string | null }
export interface GsBooking { id: string; site: string; kind: GsKind; from: number; until: number; who: string; code: string; state: "booked" | "here" | "left" | "not_come" | "cancelled"; came: number | null }
/** What a site asks for a bay that stays taken after the charging is done, and the free time charging gives on the way out. */
export interface GsBayRule { back_s: number; block_s: number; price: number; most: number; gift_s: number }
export interface GsCharge { id: string; spot: string; stay: string | null; began: number; done: number | null; gone: number | null }

const gsNo = (why: string): GtRes => ({ ok: false, why });
const gsOk = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;

export class LiveGateSpots {
  spots: GsSpot[] = [];
  bookings: GsBooking[] = [];
  charges: GsCharge[] = [];
  bays: Record<string, GsBayRule> = {};
  /** Looks for a parked car: when, where and whether it was found. Never the plate. */
  looks: { t: number; site: string; by: string; found: boolean }[] = [];
  /** Who may use a wide space: the one-way code of the plate, and its last two signs to know it again. */
  private wide = new Map<string, string>();
  private n = 0;
  constructor(public g: LiveGate) {}
  private id(p: string): string { return `${p}${++this.n}`; }
  private may(who: string, what: keyof typeof GATE_RULES.roles): boolean { const r = this.g.people.find((p) => p.id === who)?.role; return !!r && (GATE_RULES.roles[what] as readonly string[]).includes(r); }

  addRow(x: { site: string; level: string; row: string; first: number; count: number; kind: GsKind; walk_m: number }, by: string): GtRes {
    if (!this.may(by, "manage")) return gsNo("not_allowed"); if (!this.g.site(x.site)) return gsNo("no_site"); if (![x.first, x.count, x.walk_m].every(gsOk) || !x.count) return gsNo("not_whole");
    const nos = [...Array(x.count).keys()].map((i) => x.first + i); if (this.spots.some((s) => s.site === x.site && s.level === x.level && s.row === x.row && nos.includes(s.no))) return gsNo("already_there");
    for (const no of nos) this.spots.push({ id: this.id("gsp"), site: x.site, level: x.level, row: x.row, no, kind: x.kind, walk_m: x.walk_m, state: "not_known", t: 0, code: null }); return { ok: true };
  }
  /** A space's own sensor, or a person walking past. A late word never undoes a newer one. */
  seen(spot: string, taken: boolean, t: number, plate?: string): GtRes { const s = this.spots.find((q) => q.id === spot); if (!s) return gsNo("no_spot"); if (!gsOk(t) || t > this.g.now()) return gsNo("times"); if (s.state === "out" || t < s.t) return { ok: true, id: spot }; s.state = taken ? "taken" : "free"; s.t = t; s.code = taken ? (plate ? this.g.codeOf(plate) : s.code) : null; return { ok: true, id: spot }; }
  /** Out of use, for repairs or an event, and back in use. */
  use(spot: string, on: boolean, by: string): GtRes { const s = this.spots.find((q) => q.id === spot); if (!s) return gsNo("no_spot"); if (!this.may(by, "manage")) return gsNo("not_allowed"); s.state = on ? "not_known" : "out"; s.t = this.g.now(); s.code = null; return { ok: true, id: spot }; }
  /** What may be shown for a space now: a sensor that went quiet is not known, never free. */
  state(s: GsSpot): GsSpot["state"] { return s.state === "free" && this.g.now() - s.t > GATE_RULES.spots.stale_s ? "not_known" : s.state; }

  // ---- who may use a wide space
  allowWide(plate: string, by: string): GtRes { const c = this.g.codeOf(plate); if (!c) return gsNo("plate"); if (!this.may(by, "manage")) return gsNo("not_allowed"); this.wide.set(c, gtMark(plate)); return { ok: true }; }
  /** The vehicles that may use one, as their last two signs. */
  wides(): { code: string; mark: string }[] { return [...this.wide].map(([code, mark]) => ({ code, mark })); }
  notWide(code: string, by: string): GtRes { if (!this.may(by, "manage")) return gsNo("not_allowed"); this.wide.delete(code); return { ok: true }; }
  /** The rows of a site as an owner sees them. */
  rows(site: string): { level: string; row: string; kind: GsKind; first: number; last: number; count: number }[] {
    const m = new Map<string, { level: string; row: string; kind: GsKind; first: number; last: number; count: number }>(); for (const s of this.spots) if (s.site === site) { const k = JSON.stringify([s.level, s.row, s.kind]), r = m.get(k); if (r) { r.first = Math.min(r.first, s.no); r.last = Math.max(r.last, s.no); r.count++; } else m.set(k, { level: s.level, row: s.row, kind: s.kind, first: s.no, last: s.no, count: 1 }); } return [...m.values()];
  }
  /** A row goes only while no car stands in it and nobody has booked more spaces of its kind than stay. */
  dropRow(x: { site: string; level: string; row: string; kind: GsKind }, by: string): GtRes {
    if (!this.may(by, "manage")) return gsNo("not_allowed"); const l = this.spots.filter((s) => s.site === x.site && s.level === x.level && s.row === x.row && s.kind === x.kind); if (!l.length) return gsNo("no_spot"); if (l.some((s) => s.state === "taken") || this.charges.some((c) => c.gone === null && l.some((s) => s.id === c.spot))) return gsNo("somebody");
    const stay = this.spots.filter((s) => s.site === x.site && s.kind === x.kind && s.state !== "out" && !l.includes(s)).length; if (this.bookings.filter((b) => b.site === x.site && b.kind === x.kind && (b.state === "booked" || b.state === "here")).length > stay) return gsNo("booked"); this.spots = this.spots.filter((s) => !l.includes(s)); return { ok: true };
  }
  /** Wide spaces with a car whose permit is not on the list: Please check, never an accusation. */
  lookAt(site: string): string[] { return this.spots.filter((s) => s.site === site && s.kind === "wide" && s.state === "taken" && s.code && !this.wide.has(s.code)).map((s) => s.id); }

  // ---- booked ahead
  /** Counts bookings at each moment one starts, so no moment is ever overbooked. */
  book(x: { site: string; kind: GsKind; from: number; until: number; plate: string; who: string }): GtRes {
    const code = this.g.codeOf(x.plate); if (!code) return gsNo("plate"); if (!gsOk(x.from) || !gsOk(x.until) || x.until <= x.from || x.until <= this.g.now()) return gsNo("times"); if (this.g.plan === "Free") return gsNo("higher_plan");
    if (x.kind === "wide" && !this.wide.has(code)) return gsNo("needs_permit"); const room = this.spots.filter((s) => s.site === x.site && s.kind === x.kind && s.state !== "out").length; if (!room) return gsNo("no_spot");
    const B = this.bookings.filter((b) => b.site === x.site && (b.state === "booked" || b.state === "here") && b.from < x.until && x.from < b.until); if (B.some((b) => b.code === code)) return gsNo("already");
    const mine = B.filter((b) => b.kind === x.kind), at = [x.from, ...mine.map((b) => b.from).filter((t) => t > x.from)]; if (at.some((t) => mine.filter((b) => b.from <= t && t < b.until).length >= room)) return gsNo("full");
    const id = this.id("gsb"); this.bookings.push({ id, site: x.site, kind: x.kind, from: x.from, until: x.until, who: x.who, code, state: "booked", came: null }); return { ok: true, id };
  }
  cancel(id: string, by: string): GtRes { const b = this.bookings.find((q) => q.id === id); if (!b || b.state !== "booked") return gsNo("no_booking"); if (b.who !== by && !this.may(by, "manage")) return gsNo("not_yours"); b.state = "cancelled"; return { ok: true, id }; }
  /** A driver who did not come in time gives the space back; a running-late driver may say so before that. */
  late(id: string, by: string): GtRes { const b = this.bookings.find((q) => q.id === id), t = this.g.now(); this.tick(); if (!b || b.state !== "booked") return gsNo("no_booking"); if (b.who !== by) return gsNo("not_yours"); if (t < b.from) return gsNo("not_yet"); this.later.set(id, t); return { ok: true, id }; }
  private later = new Map<string, number>();
  tick(): void { const t = this.g.now(); for (const b of this.bookings) if (b.state === "booked" && t >= Math.min(b.until, Math.max(b.from, this.later.get(b.id) ?? 0) + GATE_RULES.spots.grace_s)) b.state = "not_come"; }
  /** Spaces kept for drivers expected soon or now. */
  private kept(site: string, kind: GsKind): number { this.tick(); const t = this.g.now(); return this.bookings.filter((b) => b.site === site && b.kind === kind && b.state === "booked" && b.from - GATE_RULES.spots.hold_s <= t).length; }
  /** Booked drivers still here after their time. The site decides what to do; nothing is charged by itself. */
  over(site: string): string[] { return this.bookings.filter((b) => b.site === site && b.state === "here" && this.g.now() >= b.until).map((b) => b.id); }

  // ---- showing the way
  /** Free spaces of a kind anyone may take now, less those kept for bookings. */
  free(site: string, kind: GsKind): number { return Math.max(0, this.spots.filter((s) => s.site === site && s.kind === kind && this.state(s) === "free").length - this.kept(site, kind)); }
  /** For the signs: what each level shows, never more than is there. */
  levels(site: string, kind: GsKind = "any"): { level: string; free: number }[] {
    const L = [...new Set(this.spots.filter((s) => s.site === site && s.kind === kind).map((s) => s.level))].map((level) => ({ level, free: this.spots.filter((s) => s.site === site && s.kind === kind && s.level === level && this.state(s) === "free").length, walk: Math.min(...this.spots.filter((s) => s.site === site && s.kind === kind && s.level === level).map((s) => s.walk_m)) }));
    let hold = this.kept(site, kind); for (const l of [...L].sort((a, b) => a.walk - b.walk)) { const n = Math.min(hold, l.free); l.free -= n; hold -= n; }         // booked drivers get the nearest ones
    return L.map(({ level, free }) => ({ level, free }));
  }
  /** A vehicle comes in. A booked one gets the nearest space of its kind; anyone else one that is not kept. */
  guide(site: string, plate: string, kind: GsKind = "any"): GtRes & { spot?: GsSpot; booked?: boolean } {
    const c = this.g.codeOf(plate), t = this.g.now(); if (!c) return gsNo("plate"); this.tick();
    const b = this.bookings.find((q) => q.site === site && q.code === c && q.state === "booked" && t >= q.from - GATE_RULES.spots.early_s && t < q.until), want = b?.kind ?? kind; if (!b && want === "wide" && !this.wide.has(c)) return gsNo("needs_permit");
    if (!b && !this.free(site, want)) return gsNo("full"); const s = this.spots.filter((q) => q.site === site && q.kind === want && this.state(q) === "free").sort((x, y) => x.walk_m - y.walk_m || x.no - y.no || (x.id < y.id ? -1 : 1))[b ? 0 : this.kept(site, want)]; if (!s) return gsNo("full");
    if (b) { b.state = "here"; b.came = t; } return { ok: true, id: s.id, spot: { ...s }, booked: !!b };
  }
  leave(plate: string, site: string): void { const c = this.g.codeOf(plate); for (const b of this.bookings) if (b.code === c && b.site === site && b.state === "here") b.state = "left"; for (const s of this.spots) if (s.code === c && s.site === site) { s.state = "free"; s.t = this.g.now(); s.code = null; } }

  // ---- charging bays
  bayRule(site: string, r: GsBayRule, by: string): GtRes { if (!this.may(by, "manage")) return gsNo("not_allowed"); if (!Object.values(r).every(gsOk) || !r.block_s) return gsNo("not_whole"); this.bays[site] = { ...r }; return { ok: true }; }
  /** What the charger says: plugged in, done, or unplugged. */
  charger(spot: string, what: "began" | "done" | "gone", stay: string | null = null): GtRes {
    const s = this.spots.find((q) => q.id === spot && q.kind === "charging"); if (!s) return gsNo("no_spot"); const c = this.charges.find((q) => q.spot === spot && q.gone === null), t = this.g.now();
    if (what === "began") { if (c) return gsNo("already"); const id = this.id("gsc"); this.charges.push({ id, spot, stay, began: t, done: null, gone: null }); this.seen(spot, true, t); return { ok: true, id }; }
    if (!c) return gsNo("not_charging"); if (what === "done") { if (c.done === null) { c.done = t; const gift = this.bays[s.site]?.gift_s ?? 0; if (gift && c.stay) this.g.give(c.stay, "charging", gift); } } else { if (c.done === null) c.done = t; c.gone = t; } return { ok: true, id: c.id };
  }
  /** What a bay costs for staying after the charging was done: each started block after the time to come back, never above the most. */
  staying(charge: string): { from: number | null; price: number } {
    const c = this.charges.find((q) => q.id === charge)!, r = this.bays[this.spots.find((s) => s.id === c.spot)!.site]; if (!r || c.done === null) return { from: null, price: 0 };
    const from = c.done + r.back_s, over = Math.max(0, (c.gone ?? this.g.now()) - from); return { from, price: Math.min(r.most, Math.ceil(over / r.block_s) * r.price) };
  }

  // ---- where is my car
  /** With its own ticket, or with the plate and about when it came. After a few wrong tries the place waits, so nobody can guess. */
  where(x: { site: string; ticket: string } | { site: string; plate: string; came: number }, by: string): GtRes & { level?: string; row?: string; no?: number; sure?: boolean } {
    const t = this.g.now(), r = GATE_RULES.spots; if (this.looks.filter((l) => l.by === by && !l.found && t - l.t < r.tries_s).length >= r.tries) return gsNo("wait");
    const q = "ticket" in x ? this.g.stays.find((s) => s.id === x.ticket && s.site === x.site && s.left === null) : this.g.stays.find((s) => s.site === x.site && s.left === null && s.plate !== null && s.plate === this.g.codeOf(x.plate) && Math.abs(s.came - x.came) <= r.find_s);
    const s = q?.plate ? this.spots.find((p) => p.site === x.site && p.code === q.plate) : undefined; this.looks.push({ t, site: x.site, by, found: !!q }); if (!q) return gsNo("not_found"); if (!s) return gsNo("not_seen"); return { ok: true, level: s.level, row: s.row, no: s.no, sure: s.state === "taken" };
  }
}
