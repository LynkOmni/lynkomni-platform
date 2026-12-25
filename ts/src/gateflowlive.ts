/** LynkGate without barriers (GATE UPDATE, master blueprint section 90; catalog/gate.v1.json free_flow and later): reads from
 *  gantries become passages, passages become trips, trips are priced once and paid later. It works alone. A plate or a tag is only
 *  ever kept as a one-way code; a picture stays with the cameras and is named here only by its own number. */
import { GATE_RULES } from "./gate.generated.js";
import { gtPlateCode, gtTollPrice, gtTooFast } from "./gate.js";
import type { GtToll } from "./gate.js";
import type { GtRes } from "./gatelive.js";

export interface GfPoint { id: string; at_m: number }
export interface GfRead { id: string; point: string; t: number; tag: string | null; plate: string | null; state: "read" | "waiting" | "cannot_read"; picture: string | null; cls: string; by: string | null }
export interface GfAccount { id: string; codes: string[]; home: string | null; discount_bp: number }
export interface GfTrip { key: string; who: string; reads: string[]; from: string; to: string; came: number; left: number; metres: number; missed: string[]; marked: boolean; cls: string; price: number; held: "impossible" | null; home: string | null }
export interface GfBill { id: string; trip: string; who: string; home: string | null; amount: number; fee: number; made: number; due: number; reminded: number | null; state: (typeof GATE_RULES.later.steps)[number]; reason: string }

const gfNo = (why: string): GtRes => ({ ok: false, why });
const gfOk = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;

export class LiveFreeFlow {
  reads: GfRead[] = [];
  accounts: GfAccount[] = [];
  bills: GfBill[] = [];
  told: { t: number; bill: string; what: "reminder" | "late" }[] = [];
  private n = 0;
  /** road: points along it, the price, metres charged when only one point read the vehicle, days to pay, the reminder and the late fee. */
  constructor(public points: readonly GfPoint[], public toll: GtToll, public rules: { single_m: number; pay_days: number; remind_days: number; late_fee: number }, private key: string, public people: readonly { id: string; role: string }[], public now: () => number) {
    if (!points.length || rules.pay_days < GATE_RULES.later.pay_days_min || rules.remind_days >= rules.pay_days || ![rules.single_m, rules.pay_days, rules.remind_days, rules.late_fee, ...points.map((p) => p.at_m)].every(gfOk)) throw new Error("rules");
  }
  private may(who: string, roles: readonly string[]): boolean { const r = this.people.find((p) => p.id === who)?.role; return !!r && roles.includes(r); }

  addAccount(x: { plates?: readonly string[]; tags?: readonly string[]; home?: string; discount_bp?: number }): GtRes {
    const codes = [...(x.plates ?? []).map((p) => gtPlateCode(this.key, p)), ...(x.tags ?? []).map((p) => gtPlateCode(this.key, p))]; if (!codes.length || codes.some((c) => !c)) return gfNo("plate");
    if (this.accounts.some((a) => codes.some((c) => a.codes.includes(c!)))) return gfNo("already_there");
    const id = `gfa${++this.n}`; this.accounts.push({ id, codes: codes as string[], home: x.home ?? null, discount_bp: x.discount_bp ?? 0 }); return { ok: true, id };
  }
  /** One read from a gantry, in any order and at any time later. The same number twice changes nothing. */
  read(x: { id: string; point: string; t: number; tag?: string; plate?: string; sure?: number; picture?: string; cls?: string }): GtRes {
    if (this.reads.some((r) => r.id === x.id)) return { ok: true, id: x.id };
    if (!this.points.some((p) => p.id === x.point)) return gfNo("no_point"); if (!gfOk(x.t) || x.t > this.now()) return gfNo("times");
    const tag = x.tag ? gtPlateCode(this.key, x.tag) : null, sure = !!x.plate && (x.sure ?? 0) >= GATE_RULES.plate.confident, plate = x.plate && sure ? gtPlateCode(this.key, x.plate) : null;
    this.reads.push({ id: x.id, point: x.point, t: x.t, tag, plate, state: tag || plate ? "read" : "waiting", picture: x.picture ?? null, cls: x.cls ?? "car", by: null }); return { ok: true, id: x.id };
  }
  /** A person looks at the picture. What nobody can read is never charged. */
  waiting(): GfRead[] { return this.reads.filter((r) => r.state === "waiting"); }
  look(id: string, plate: string | null, by: string): GtRes {
    const r = this.reads.find((x) => x.id === id); if (!r || r.state !== "waiting") return gfNo("not_waiting"); if (!this.may(by, [...GATE_RULES.roles.booth, "control"])) return gfNo("not_allowed");
    if (plate === null) { r.state = "cannot_read"; r.by = by; return { ok: true, id }; }
    const c = gtPlateCode(this.key, plate); if (!c) return gfNo("plate"); r.plate = c; r.state = "read"; r.by = by; return { ok: true, id };
  }
  private who(r: GfRead): string { const a = this.accounts.find((x) => (r.tag && x.codes.includes(r.tag)) || (r.plate && x.codes.includes(r.plate))); return a?.id ?? r.plate ?? r.tag!; }
  /** Trips, worked from the reads every time, so a late read simply joins its trip until that trip was billed. */
  trips(): GfTrip[] {
    const by = new Map<string, GfRead[]>(); for (const r of this.reads) if (r.state === "read") { const w = this.who(r); by.set(w, [...(by.get(w) ?? []), r]); }
    const at = (id: string): number => this.points.find((p) => p.id === id)!.at_m, out: GfTrip[] = [];
    for (const [who, rows] of by) {
      rows.sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
      const groups: GfRead[][] = []; let dir = 0, bad = false; const flags: boolean[] = [];
      for (const r of rows) {
        const g = groups.at(-1), last = g?.at(-1);
        if (g && last && last.point === r.point && r.t - last.t <= GATE_RULES.free_flow.same_s) { g.push(r); continue; }
        const d = last ? Math.sign(at(r.point) - at(last.point)) : 0;
        if (g && last && gtTooFast(Math.abs(at(r.point) - at(last.point)), r.t - last.t)) { g.push(r); bad = true; flags[flags.length - 1] = true; continue; }
        if (!g || !last || r.t - last.t > GATE_RULES.free_flow.gap_s || d === 0 || (dir !== 0 && d !== dir)) { groups.push([r]); flags.push(false); dir = 0; bad = false; } else { g.push(r); dir = d; if (bad) flags[flags.length - 1] = true; }
      }
      groups.forEach((g, i) => {
        const a = g[0]!, z = g.at(-1)!, lo = Math.min(at(a.point), at(z.point)), hi = Math.max(at(a.point), at(z.point)), seen = new Set(g.map((r) => r.point)), one = seen.size === 1;
        const acc = this.accounts.find((x) => x.id === who), metres = one ? this.rules.single_m : hi - lo, cls = g.map((r) => r.cls).sort((p, q) => g.filter((r) => r.cls === q).length - g.filter((r) => r.cls === p).length || (p < q ? -1 : 1))[0]!;
        const missed = this.points.filter((p) => p.at_m > lo && p.at_m < hi && !seen.has(p.id)).map((p) => p.id), held = flags[i] ? "impossible" as const : null;
        out.push({ key: `${who}|${a.t}`, who, reads: g.map((r) => r.id), from: a.point, to: z.point, came: a.t, left: z.t, metres, missed, marked: one, cls, price: held ? 0 : gtTollPrice(this.toll, { cls, t: a.t, metres, discount_bp: acc?.discount_bp ?? 0 }).price, held, home: acc?.home ?? null });
      });
    }
    return out.sort((a, b) => a.came - b.came || (a.who < b.who ? -1 : 1));
  }
  /** Bills every trip that has surely ended, once. A trip still going, or one with an unread picture in its time, waits. */
  billTrips(): string[] {
    const done: string[] = [], t = this.now(), open = this.waiting();
    for (const x of this.trips()) {
      if (x.held || !x.price || t - x.left <= GATE_RULES.free_flow.gap_s || this.bills.some((b) => b.trip === x.key) || open.some((r) => r.t >= x.came - GATE_RULES.free_flow.gap_s && r.t <= x.left + GATE_RULES.free_flow.gap_s)) continue;
      const id = `gfb${++this.n}`; this.bills.push({ id, trip: x.key, who: x.who, home: x.home, amount: x.price, fee: 0, made: t, due: t + this.rules.pay_days * 86_400, reminded: null, state: "due", reason: "" }); done.push(id);
    }
    return done;
  }
  /** A late read of a billed trip never changes the bill; the difference is shown for a person. */
  changed(): { bill: string; billed: number; now: number }[] { const T = this.trips(); return this.bills.flatMap((b) => { const x = T.find((y) => y.key === b.trip); return b.state !== "cancelled" && x && x.price !== b.amount ? [{ bill: b.id, billed: b.amount, now: x.price }] : []; }); }
  /** Reminders first, then the late fee; never a fee without a reminder at least the reminder time before it. */
  tick(): void {
    const t = this.now(), before = (this.rules.pay_days - this.rules.remind_days) * 86_400;
    for (const b of this.bills) {
      if (b.home) continue;
      if (b.state === "due" && t >= b.due - before) { b.state = "reminded"; b.reminded = t; b.due = Math.max(b.due, t + before); this.told.push({ t, bill: b.id, what: "reminder" }); }
      else if (b.state === "reminded" && t >= b.due) { b.state = "late"; b.fee = this.rules.late_fee; this.told.push({ t, bill: b.id, what: "late" }); }
    }
  }
  /** Only the provider's own answer pays a bill. */
  paid(id: string, amount: number): GtRes { const b = this.bills.find((x) => x.id === id); if (!b) return gfNo("no_bill"); if (b.state === "paid") return { ok: true, id }; if (b.state === "cancelled") return gfNo("cancelled"); if (amount !== b.amount + b.fee) return gfNo("amount"); b.state = "paid"; return { ok: true, id }; }
  cancel(id: string, reason: string, by: string): GtRes { const b = this.bills.find((x) => x.id === id); if (!b) return gfNo("no_bill"); if (!this.may(by, GATE_RULES.roles.decide)) return gfNo("needs_manager"); if (!reason.trim()) return gfNo("reason_missing"); if (b.state === "paid") return gfNo("paid_already"); b.state = "cancelled"; b.reason = reason.trim(); return { ok: true, id }; }
  /** What each other operator owes for its own customers' trips here, each trip once. */
  operators(from: number, until: number): { home: string; trips: number; amount: number }[] {
    const m = new Map<string, { trips: number; amount: number }>(); for (const b of this.bills) if (b.home && b.state !== "cancelled" && b.made >= from && b.made < until) { const x = m.get(b.home) ?? { trips: 0, amount: 0 }; x.trips++; x.amount += b.amount; m.set(b.home, x); }
    return [...m].map(([home, x]) => ({ home, ...x })).sort((a, b) => (a.home < b.home ? -1 : 1));
  }
}
