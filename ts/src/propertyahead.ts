/** LynkProperty looking ahead (section 9B; rules in catalog/property.v1.json ahead): the months to come, a year's budget, a rent
 *  suggested from the business's own agreements, a tenant's rent record, viewings and offers to buy. Nothing here decides anything. */
import { PROPERTY } from "./property.generated.js";
import { letAdd, letDayOk, letDays, letMonths, letRound } from "./propertylive.js";
import type { LetLease, LetRes, LetUnit, LiveProperty } from "./propertylive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const LA_REG = PROPERTY.ahead;
export interface LaBudget { place: string; year: string; lines: { kind: string; amount: number }[]; by: string; ok: string | null }
export interface LaOffer { id: string; place: string; unit: string | null; person: string; amount: number; words: string; ends: string; state: "open" | "taken" | "not_taken" | "back"; reason: string }
export interface LaView { id: string; unit: string; from: number; to: number; person: string | null; came: boolean | null; /** By video: never with the exact address or a door. */ video?: boolean; room?: { person: boolean; staff: string | null } }
export interface LaRecord { person: string; made: string; currency: string; from: string; to: string | null; bills: number; on_time: number; late_days: number[]; owed: number; print: string }
const laNo = (why: string): LetRes => ({ ok: false, why }), laWhole = (n: number, min = 0): boolean => Number.isSafeInteger(n) && n >= min;

export class LiveAhead {
  budgets: LaBudget[] = []; offers: LaOffer[] = []; views: LaView[] = [];
  private n = 0;
  /** video: whether the video partner is signed here (ledger live_video). */
  constructor(public h: LiveProperty, public now: () => number, public video: () => boolean = () => false) {}

  /** Rent the signed agreements bring in each month to come, and how much of last year's rent has no agreement yet. */
  months(place: string, n = 12): { month: string; rent: number; leases: number }[] {
    const first = `${this.h.today().slice(0, 7)}-01`, on = this.h.leases.filter((l) => this.h.unit(l.unit)!.place === place && this.h.signedAll(l));
    return Array.from({ length: n }, (_, i) => { const a = letMonths(first, i), b = letAdd(letMonths(first, i + 1), -1); let rent = 0, leases = 0; for (const l of on) { const e = this.h.ends(l); if (l.from > b || (e !== null && e < a)) continue; leases++; for (let d = this.start(l, a); d <= b && (e === null || d <= e); d = letAdd(this.h.period(l, d).to, 1)) if (d >= a) { const t = this.h.period(l, d).to; rent += this.h.rentFor(l, d, e !== null && e < t ? e : t); } } return { month: a.slice(0, 7), rent, leases }; });
  }
  /** The first period of an agreement that begins on or after a day. */
  private start(l: LetLease, day: string): string { if (day <= l.from) return l.from; const p = this.h.period(l, day); return p.from >= day ? p.from : letAdd(p.to, 1); }

  setBudget(by: string, place: string, year: string, lines: { kind: string; amount: number }[]): LetRes { if (!this.h.can(by, LA_REG.set)) return laNo("not_allowed"); if (!this.h.place(place) || !/^\d{4}$/.test(year)) return laNo("place"); if (!lines.length || lines.some((l) => !(LA_REG.kinds as readonly string[]).includes(l.kind) || !laWhole(l.amount)) || new Set(lines.map((l) => l.kind)).size !== lines.length) return laNo("amount"); if (this.budgets.some((b) => b.place === place && b.year === year && b.ok)) return laNo("already"); this.budgets = [...this.budgets.filter((b) => b.place !== place || b.year !== year), { place, year, lines: structuredClone(lines), by, ok: null }]; return { ok: true }; }
  okBudget(place: string, year: string, by: string): LetRes { const b = this.budgets.find((x) => x.place === place && x.year === year); if (!this.h.can(by, LA_REG.decide)) return laNo("not_allowed"); if (!b || b.ok) return laNo("nothing_waiting"); if (b.by === by) return laNo("own_work"); b.ok = by; return { ok: true }; }
  /** A budget beside what was billed and spent up to a day. Better is money more than planned coming in, or less going out. */
  against(place: string, year: string, to = this.h.today()): { kind: string; plan: number; real: number; better: number }[] {
    const b = this.budgets.find((x) => x.place === place && x.year === year && x.ok); if (!b) return []; const from = `${year}-01-01`, end = to < `${year}-12-31` ? to : `${year}-12-31`, days = letDays(from, end) + 1, all = letDays(from, `${year}-12-31`) + 1;
    return b.lines.map((l) => { const cost = (PROPERTY.owners.costs as readonly string[]).includes(l.kind) && !(PROPERTY.rent.kinds as readonly string[]).includes(l.kind); const real = cost ? this.h.costs.filter((c) => c.place === place && c.ok && c.kind === l.kind && c.day >= from && c.day <= end).reduce((n, c) => n + c.amount, 0) : this.h.bills.filter((x) => x.kind === l.kind && this.h.unit(this.h.lease(x.lease)!.unit)!.place === place && x.from >= from && x.from <= end).reduce((n, x) => n + x.amount - x.off, 0); const plan = letRound(BigInt(l.amount) * BigInt(Math.max(0, days)), BigInt(all)); return { kind: l.kind, plan, real, better: cost ? plan - real : real - plan }; });
  }

  /** A rent suggested for a unit: from the business's own agreements for the same kind of unit in the same currency, by size where sizes are kept. Too few, and none is given. */
  suggest(unit: string, day = this.h.today()): { low: number; middle: number; high: number; from: number } | null {
    const u = this.h.unit(unit)!, cur = this.h.place(u.place)!.currency, same = this.h.leases.filter((l) => { const x = this.h.unit(l.unit)!; return x.id !== unit && x.kind === u.kind && this.h.place(x.place)!.currency === cur && l.every === "month" && this.h.signedAll(l) && l.from <= day && (this.h.ends(l) === null || this.h.ends(l)! >= letMonths(day, -12)); });
    const sized = u.area > 0 && same.every((l) => this.h.unit(l.unit)!.area > 0); if (same.length < LA_REG.least) return null; const v = same.map((l) => { const x: LetUnit = this.h.unit(l.unit)!, r = this.h.rentOn(l, day); return sized ? letRound(BigInt(r) * BigInt(u.area), BigInt(x.area)) : r; }).sort((a, b) => a - b), at = (q: number): number => v[Math.floor(((v.length - 1) * q) / 4)]!;
    return { low: at(1), middle: at(2), high: v[Math.ceil(((v.length - 1) * 3) / 4)]!, from: v.length };
  }

  /** What a tenant may take to the next landlord: only when they ask, only days and amounts, with a print anyone can check. */
  record(person: string, lease: string): LaRecord | null {
    const l = this.h.lease(lease); if (!l || !l.tenants.includes(person) || !this.h.signedAll(l)) return null; const day = this.h.today(), bills = this.h.bills.filter((b) => b.lease === lease && b.due <= day && b.amount > b.off && b.kind !== "late");
    const paid = (id: string): string | null => { const b = bills.find((x) => x.id === id)!; if (this.h.open(b) > 0) return null; const parts = this.h.pays.filter((p) => p.state === "confirmed").flatMap((p) => p.put.filter((x) => x.bill === id && x.amount > 0).map(() => p.day)).sort(); return parts.at(-1) ?? null; };
    const late = bills.map((b) => { const p = paid(b.id); return Math.max(0, letDays(b.due, p ?? day)); }), out = { person, made: day, currency: this.h.placeOf(l).currency, from: l.from, to: this.h.ends(l), bills: bills.length, on_time: late.filter((x) => x === 0).length, late_days: late.filter((x) => x > 0).sort((a, b) => a - b), owed: this.h.owed(lease) }; return { ...out, print: laPrint(out) };
  }

  // ---- viewings ----
  addView(by: string, unit: string, from: number, to: number, video = false): LetRes { if (!this.h.can(by, PROPERTY.places.set)) return laNo("not_allowed"); if (!this.h.unit(unit)) return laNo("place"); if (video && !this.video()) return laNo("soon"); if (to <= from || from < this.now()) return laNo("days"); if (this.views.some((v) => v.unit === unit && v.from < to && v.to > from)) return laNo("taken"); const id = `v${++this.n}`; this.views.push({ id, unit, from, to, person: null, came: null, ...(video ? { video } : {}) }); return { ok: true, id }; }
  /** Whether the room of a viewing by video is open now for this person: they booked it, or they work here. */
  mayEnter(id: string, who: string): boolean { const v = this.views.find((x) => x.id === id), n = this.now(); return !!v?.video && !!v.person && n >= v.from - PROPERTY.video.before_s && n < v.to && (v.person === who || this.h.can(who, PROPERTY.places.set)); }
  /** Going in and out. The room holds one person and one of the business; nothing of it is kept. */
  enter(id: string, who: string): LetRes { if (!this.mayEnter(id, who)) return laNo("room_shut"); const v = this.views.find((x) => x.id === id)!, r = (v.room ??= { person: false, staff: null }); if (v.person === who) r.person = true; else { if (r.staff && r.staff !== who) return laNo("taken"); r.staff = who; } return { ok: true }; }
  leaveRoom(id: string, who: string): LetRes { const v = this.views.find((x) => x.id === id), r = v?.room; if (!r) return laNo("nothing_waiting"); if (v!.person === who) r.person = false; else if (r.staff === who) r.staff = null; if (!r.person && !r.staff) delete v!.room; return { ok: true }; }
  takeView(id: string, person: string): LetRes { const v = this.views.find((x) => x.id === id); if (!v || v.from < this.now()) return laNo("days"); if (v.person) return laNo("taken"); if (this.views.some((x) => x.person === person && x.from < v.to && x.to > v.from)) return laNo("same_time"); if (this.views.some((x) => x.unit === v.unit && x.person === person && x.from >= this.now())) return laNo("already"); v.person = person; return { ok: true }; }
  leaveView(id: string, person: string): LetRes { const v = this.views.find((x) => x.id === id); if (!v || v.person !== person || v.from < this.now()) return laNo("nothing_waiting"); v.person = null; delete v.room; return { ok: true }; }

  // ---- offers to buy ----
  offer(person: string, d: { place: string; unit?: string; amount: number; words: string; ends: string }): LetRes { if (!this.h.place(d.place) || (d.unit && this.h.unit(d.unit)?.place !== d.place)) return laNo("place"); if (!laWhole(d.amount, 1)) return laNo("amount"); if (!letDayOk(d.ends) || d.ends < this.h.today()) return laNo("days"); const unit = d.unit ?? null; if (this.offers.some((o) => o.place === d.place && o.unit === unit && o.state === "taken")) return laNo("taken"); for (const o of this.offers) if (o.person === person && o.place === d.place && o.unit === unit && o.state === "open") o.state = "back"; const id = `f${++this.n}`; this.offers.push({ id, place: d.place, unit, person, amount: d.amount, words: d.words.trim(), ends: d.ends, state: "open", reason: "" }); return { ok: true, id }; }
  offersFor(who: string): LaOffer[] { const own = this.h.ownerSees(who); return this.offers.filter((o) => o.person === who || own.includes(o.place) || this.h.can(who, LA_REG.decide)); }
  /** The owner takes one; the others open for the same thing are answered with a reason. */
  take(id: string, by: string, others: string): LetRes { const o = this.offers.find((x) => x.id === id); if (!o || o.state !== "open" || o.ends < this.h.today()) return laNo("nothing_waiting"); if (!this.h.can(by, LA_REG.decide) && !this.h.sharesOn(this.h.place(o.place)!, this.h.today()).some((s) => s.owner === by)) return laNo("not_allowed"); const rest = this.offers.filter((x) => x !== o && x.place === o.place && x.unit === o.unit && x.state === "open"); if (rest.length && !others.trim()) return laNo("reason"); o.state = "taken"; for (const x of rest) { x.state = "not_taken"; x.reason = others.trim(); } return { ok: true }; }
}
/** The print of a rent record: anyone who is given one works it out again. */
export function laPrint(r: Omit<LaRecord, "print">): string { return shaHex(sha256(shaUtf8(JSON.stringify([r.person, r.made, r.currency, r.from, r.to, r.bills, r.on_time, r.late_days, r.owed])))); }
