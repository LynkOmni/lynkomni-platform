/** LynkGate's distance charge without a roadside (GATE UPDATE, master blueprint section 90; catalog/gate.v1.json road_phone): the
 *  driver's own phone or tracker works out which toll stretches were driven, on the device, with grStretches. Only the stretch and
 *  the time are ever sent: LiveRoadCharge never receives a position. It works alone; LynkMotion's trackers use the same function. */
import { GATE_RULES } from "./gate.generated.js";
import { gtTollPrice } from "./gate.js";
import type { GtToll } from "./gate.js";
import type { GtRes } from "./gatelive.js";
import { locDistanceMm, locInZone } from "./location.js";
import type { LocKept, LocPlace } from "./location.js";

/** A stretch of road with a price: its line in driving order, how wide the road is, and how long it is. */
export interface GrStretch { id: string; points: readonly LocPlace[]; width_m: number; metres: number }
export interface GrDriven { stretch: string; t: number; end: number; sure: boolean }
export interface GrVehicle { id: string; driver: string; cls: string; reader: (typeof GATE_RULES.road_phone.readers)[number]; device: string; trailer: boolean; emission: string; discount_bp: number; since: number; stopped: number | null }
export interface GrLine { id: string; vehicle: string; stretch: string; t: number; by: "device" | "gantry"; state: "counted" | "look" | "left_out"; price: number; bill: string | null; asked: GrAsked | null }
/** A charge the driver says is wrong. Only that one stretch is shown to the operator, because the driver asked. */
export interface GrAsked { t: number; text: string; state: (typeof GATE_RULES.dispute.states)[number]; decided: string | null; reason: string; back: number }
export interface GrBill { id: string; vehicle: string; until: number; lines: number; metres: number; total: number; made: number }

const grNo = (why: string): GtRes => ({ ok: false, why });
const grOk = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;

/** On the device: the stretches driven from their start to their end. Turning off half way is not a stretch; driving beside the road
 *  is not on it; a silence on the way makes it unsure. */
export function grStretches(kept: readonly LocKept[], stretches: readonly GrStretch[]): GrDriven[] {
  const out: GrDriven[] = [], rows = [...kept].filter((f) => f.state === "ok").sort((a, b) => a.t - b.t || a.seq - b.seq);
  for (const s of stretches) {
    const zone = { shape: "corridor" as const, points: s.points, width_m: s.width_m }, reach = Math.min(GATE_RULES.road_phone.reach_m, Math.floor(s.metres / 3)) * 1000, first = s.points[0]!, last = s.points.at(-1)!;
    let from: number | null = null, before = 0, quiet = false;
    for (const f of rows) {
      const p: LocPlace = [f.lat, f.lon];
      if (!locInZone(p, zone)) { from = null; continue; }
      if (from !== null && f.t - before > GATE_RULES.road_phone.gap_s) quiet = true;
      before = f.t;
      if (locDistanceMm(p, first) <= reach) { from = f.t; quiet = false; }
      else if (from !== null && locDistanceMm(p, last) <= reach) { out.push({ stretch: s.id, t: from, end: f.t, sure: !quiet }); from = null; }
    }
  }
  return out.sort((a, b) => a.t - b.t || (a.stretch < b.stretch ? -1 : 1));
}

export class LiveRoadCharge {
  vehicles: GrVehicle[] = [];
  lines: GrLine[] = [];
  bills: GrBill[] = [];
  /** Every look at somebody's single stretches: who and when. */
  looks: { t: number; vehicle: string; by: string; ok: boolean }[] = [];
  private sent = new Map<string, Set<number>>();
  private n = 0;
  constructor(public stretches: readonly { id: string; metres: number }[], public toll: GtToll, public people: readonly { id: string; role: string }[], public now: () => number) {}
  private may(who: string, what: keyof typeof GATE_RULES.roles): boolean { const r = this.people.find((p) => p.id === who)?.role; return !!r && (GATE_RULES.roles[what] as readonly string[]).includes(r); }

  /** The driver says yes on their own device. Without that yes nothing is read and nothing is charged this way. */
  join(x: { vehicle: string; driver: string; cls: string; reader: GrVehicle["reader"]; device: string; yes: boolean; trailer?: boolean; emission?: string; discount_bp?: number }): GtRes {
    if (!x.yes) return grNo("consent"); if (!Object.hasOwn(this.toll.classes, x.cls)) return grNo("class_unknown"); if (!grOk(x.discount_bp ?? 0) || (x.discount_bp ?? 0) > 10_000) return grNo("not_whole");
    if (this.vehicles.some((v) => v.stopped === null && (v.id === x.vehicle || v.device === x.device))) return grNo("already_there");
    this.vehicles.push({ id: x.vehicle, driver: x.driver, cls: x.cls, reader: x.reader, device: x.device, trailer: x.trailer ?? false, emission: x.emission ?? "unknown", discount_bp: x.discount_bp ?? 0, since: this.now(), stopped: null }); return { ok: true, id: x.vehicle };
  }
  /** The driver stops it at any time; from then on the road's own gates and plates are used again. */
  stop(vehicle: string, by: string): GtRes { const v = this.at(vehicle, this.now()); if (!v || v.stopped !== null) return grNo("not_there"); if (v.driver !== by) return grNo("not_yours"); v.stopped = this.now(); return { ok: true, id: vehicle }; }
  private at(vehicle: string, t: number): GrVehicle | undefined { return this.vehicles.find((v) => v.id === vehicle && t >= v.since && (v.stopped === null || t <= v.stopped)); }
  private price(v: GrVehicle | undefined, s: { metres: number }, t: number, cls?: string): number { return gtTollPrice(this.toll, { cls: v?.cls ?? cls ?? "car", t, metres: s.metres, emission: v?.emission ?? "unknown", discount_bp: v?.discount_bp ?? 0, trailer: v?.trailer ?? false }).price; }
  private same(vehicle: string, stretch: string, t: number): GrLine | undefined { return this.lines.find((l) => l.vehicle === vehicle && l.stretch === stretch && l.state !== "left_out" && Math.abs(l.t - t) <= GATE_RULES.road_phone.same_s); }

  /** From the device, in any order and also days later: only the stretch and the time. The same number twice changes nothing. */
  driven(x: { device: string; seq: number; stretch: string; t: number; sure: boolean }): GtRes {
    if (!grOk(x.seq) || !grOk(x.t) || x.t > this.now()) return grNo("times"); const s = this.stretches.find((q) => q.id === x.stretch); if (!s) return grNo("no_stretch");
    const v = this.vehicles.find((q) => q.device === x.device && x.t >= q.since && (q.stopped === null || x.t <= q.stopped)); if (!v) return grNo("consent");
    const had = this.sent.get(x.device) ?? new Set<number>(); if (had.has(x.seq)) return { ok: true }; had.add(x.seq); this.sent.set(x.device, had);
    const was = this.same(v.id, s.id, x.t); if (was) return { ok: true, id: was.id };
    const id = `gr${++this.n}`; this.lines.push({ id, vehicle: v.id, stretch: s.id, t: x.t, by: "device", state: x.sure ? "counted" : "look", price: x.sure ? this.price(v, s, x.t) : 0, bill: null, asked: null }); return { ok: true, id };
  }
  /** The road's own gantry read this vehicle on a stretch. What the device already sent is the same drive; a drive the device was not
   *  sure of is now sure. */
  gantry(vehicle: string, stretch: string, t: number, cls: string): GtRes {
    const s = this.stretches.find((q) => q.id === stretch); if (!s) return grNo("no_stretch"); if (!grOk(t) || t > this.now()) return grNo("times"); if (!Object.hasOwn(this.toll.classes, cls)) return grNo("class_unknown");
    const v = this.at(vehicle, t), was = this.same(vehicle, stretch, t); if (was) { if (was.state === "look") { was.state = "counted"; was.price = this.price(v, s, was.t, cls); } return { ok: true, id: was.id }; }
    const id = `gr${++this.n}`; this.lines.push({ id, vehicle, stretch, t, by: "gantry", state: "counted", price: this.price(v, s, t, cls), bill: null, asked: null }); return { ok: true, id };
  }
  /** Numbers a device skipped: something is still on its way, or was lost. Shown, never charged and never an accusation. */
  missing(device: string): number[] { const had = this.sent.get(device); if (!had?.size) return []; const top = Math.max(...had), out: number[] = []; for (let i = 1; i < top; i++) if (!had.has(i)) out.push(i); return out; }
  /** The driver answers about a stretch the device was not sure of. */
  answer(line: string, drove: boolean, by: string): GtRes {
    const l = this.lines.find((q) => q.id === line); if (!l || l.state !== "look") return grNo("not_waiting"); const v = this.at(l.vehicle, l.t); if (v?.driver !== by) return grNo("not_yours");
    if (drove) { l.state = "counted"; l.price = this.price(v, this.stretches.find((s) => s.id === l.stretch)!, l.t); } else l.state = "left_out"; return { ok: true, id: line };
  }
  /** What a stretch would cost, so the driver knows it before answering. */
  cost(line: string): number { const l = this.lines.find((q) => q.id === line); return l ? l.price || this.price(this.at(l.vehicle, l.t), this.stretches.find((s) => s.id === l.stretch)!, l.t) : 0; }
  /** The driver says a counted stretch is wrong. While somebody looks at it, it goes on no bill. */
  wrong(line: string, text: string, by: string): GtRes {
    const l = this.lines.find((q) => q.id === line); if (!l || l.state !== "counted") return grNo("nothing_due"); if (this.at(l.vehicle, l.t)?.driver !== by) return grNo("not_yours");
    if (!text.trim()) return grNo("reason_missing"); if (l.asked) return grNo("already"); if (this.now() - l.t > GATE_RULES.dispute.days * 86_400) return grNo("too_late");
    l.asked = { t: this.now(), text: text.trim(), state: "open", decided: null, reason: "", back: 0 }; return { ok: true, id: line };
  }
  /** The stretches a driver asked about, and nothing else: this is all the operator sees of anybody's single drives. */
  asked(by: string): GrLine[] { return this.may(by, "decide") || this.may(by, "money") ? this.lines.filter((l) => l.asked).map((l) => ({ ...l, asked: { ...l.asked! } })) : []; }
  /** The operator decides, with a reason. What was already billed is given back; what was not billed is not charged. A sent bill never changes. */
  settle(line: string, right: boolean, reason: string, by: string): GtRes {
    const l = this.lines.find((q) => q.id === line), a = l?.asked; if (!l || !a) return grNo("no_dispute"); if (a.state !== "open") return grNo("already"); if (!this.may(by, "decide")) return grNo("needs_manager"); if (this.at(l.vehicle, l.t)?.driver === by) return grNo("needs_second"); if (!reason.trim()) return grNo("reason_missing");
    a.state = right ? "upheld" : "refused"; a.decided = by; a.reason = reason.trim(); if (right) { a.back = l.price; if (!l.bill) l.state = "left_out"; } return { ok: true, id: line };
  }
  /** The single stretches, for the driver alone. Everybody else sees totals; every look is written down. */
  mine(vehicle: string, by: string): GrLine[] { const ok = this.vehicles.some((v) => v.id === vehicle && v.driver === by); this.looks.push({ t: this.now(), vehicle, by, ok }); return ok ? this.lines.filter((l) => l.vehicle === vehicle && this.vehicles.some((v) => v.id === vehicle && v.driver === by && l.t >= v.since && (v.stopped === null || l.t <= v.stopped))).map((l) => ({ ...l })) : []; }
  /** Bills everything counted before a moment that is over, each line once. What comes later goes on the next bill, and a sent bill
   *  never changes. */
  bill(vehicle: string, until: number, by: string): GtRes {
    if (!this.may(by, "money")) return grNo("not_allowed"); if (!grOk(until) || until > this.now()) return grNo("not_over"); const L = this.lines.filter((l) => l.vehicle === vehicle && l.state === "counted" && !l.bill && l.asked?.state !== "open" && l.t < until); if (!L.length) return grNo("nothing_due");
    const id = `grb${++this.n}`; for (const l of L) l.bill = id; this.bills.push({ id, vehicle, until, lines: L.length, metres: L.reduce((n, l) => n + this.stretches.find((s) => s.id === l.stretch)!.metres, 0), total: L.reduce((n, l) => n + l.price, 0), made: this.now() }); return { ok: true, id };
  }
  /** The time to ask about a charge is over: the single stretches go, the bill's total stays. */
  forget(): number { const t = this.now(), old = (l: GrLine): boolean => { if (l.asked?.state === "open") return false; const b = this.bills.find((q) => q.id === l.bill); return b ? t - b.made > GATE_RULES.road_phone.keep_days * 86_400 : l.state !== "counted" && t - l.t > GATE_RULES.road_phone.keep_days * 86_400; }, n = this.lines.filter(old).length; this.lines = this.lines.filter((l) => !old(l)); return n; }
}
