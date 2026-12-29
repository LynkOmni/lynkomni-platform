/** LynkStation's electric charging (STATION UPDATE, master blueprint 88.5; catalog/station.v1.json charging), on the station's one record
 *  (ts/src/stationlive.ts): sessions, the site's power shared fairly, reservations, the bill by time of day and the idle fee. */
import { STATION_RULES } from "./station.generated.js";
import { fuChargeBill, fuShare, fuWhole } from "./station.js";
import type { FuBill, FuPlan } from "./station.js";
import { fuNo, fuOffline } from "./stationlive.js";
import type { FuEntry, FuPaid, FuRes, FuWay, LiveStation } from "./stationlive.js";

export interface FuPoint { id: string; most: number; least?: number }
export interface FuCharge { id: string; point: string; most: number; least: number; plan: FuPlan; meter0: number; readings: [number, number][]; state: "charging" | "waiting_power" | "stopped" | "idle" | "done"; watts: number; left: number | null; bill: FuBill | null; pays: FuPaid[]; by: string }
export interface FuHold { id: string; point: string; who: string; from: number; until: number }

export class FuChargers {
  list: FuCharge[] = []; holds: FuHold[] = []; limit: number; halted = false;
  constructor(readonly s: LiveStation, readonly points: readonly FuPoint[], limit: number, public plan: FuPlan) { this.limit = limit; s.attach("charge.", (e) => this.take(e)); s.attach("stop", (e) => { if (!e.d["pump"]) this.halt(e.t); }); s.attach("go_on", (e) => { if (!e.d["pump"]) { this.halted = false; for (const c of this.on()) c.state = "waiting_power"; this.share(); } }); s.attach("confirmed", (e) => { const p = this.list.flatMap((c) => c.pays).find((x) => x.id === e.d["pay"]); if (p?.state === "waiting") p.state = e.d["ok"] ? "paid" : "failed"; }); }
  on(): FuCharge[] { return this.list.filter((c) => c.state === "charging" || c.state === "waiting_power" || c.state === "stopped"); }
  at(point: string): FuCharge | undefined { return this.list.find((c) => c.point === point && c.state !== "done"); }
  given(c: FuCharge): number { return c.readings.at(-1)![1] - c.readings[0]![1]; }
  /** Everybody on the site together never gets more than the site has. */
  used(): number { return this.on().reduce((a, c) => a + c.watts, 0); }
  private halt(_t: number): void { this.halted = true; for (const c of this.on()) { c.state = "stopped"; c.watts = 0; } }
  /** Who got least so far goes first; the same for everybody who charges. */
  private share(): void {
    if (this.halted) return; const cars = [...this.on()].sort((a, b) => this.given(a) - this.given(b) || a.readings[0]![0] - b.readings[0]![0] || (a.id < b.id ? -1 : 1)), g = fuShare(this.limit, cars.map((c) => ({ id: c.id, most: c.most, least: c.least })));
    for (const c of cars) { c.watts = g[c.id]!; c.state = c.watts ? "charging" : "waiting_power"; }
  }
  hold(point: string, who: string, from: number, until: number, by: string): FuRes { if (!this.points.some((p) => p.id === point) || until <= from) return fuNo("fu_why_charger"); if (by && !this.s.allowed(by, "sell")) return fuNo("fu_why_role"); if (this.holds.some((h) => h.point === point && h.from < until && h.until > from)) return fuNo("fu_why_busy"); const id = `hold-${this.holds.length + 1}`; this.s.write("charge.hold", { id, point, who, from, until }, by); return { ok: true, id }; }
  /** A car plugs in. Nothing starts before the driver saw the price. */
  start(point: string, o: { meter: number; most: number; least?: number; seen: boolean; who?: string; by?: string }): FuRes {
    const p = this.points.find((x) => x.id === point), t = this.s.clock(); if (!p || !fuWhole(o.meter, o.most) || !o.most) return fuNo("fu_why_charger"); if (this.halted) return fuNo("fu_why_stopped"); if (this.at(point)) return fuNo("fu_why_busy"); if (!o.seen) return fuNo("fu_why_price_first");
    if (this.holds.some((h) => h.point === point && h.from <= t && t < h.until && h.who !== o.who)) return fuNo("fu_why_reserved"); const id = `ch-${this.s.dev}-${this.list.length + 1}`;
    this.s.write("charge.start", { id, point, meter: o.meter, most: Math.min(o.most, p.most), least: Math.min(o.least ?? p.least ?? STATION_RULES.charging.least_watts, o.most, p.most), plan: this.plan }, o.by ?? "", `charge:${id}`); return { ok: true, id };
  }
  /** The charger's own meter; it only goes up. */
  meter(point: string, wh: number): FuRes { const c = this.at(point); if (!c || c.state === "idle" || !fuWhole(wh) || wh < c.readings.at(-1)![1]) return fuNo("fu_why_reading"); this.s.write("charge.meter", { id: c.id, wh }, ""); return { ok: true }; }
  turn(): void { this.s.write("charge.turn", {}, ""); }
  power(limit: number, by: string): FuRes { if (!fuWhole(limit)) return fuNo("fu_why_amount"); if (!this.s.allowed(by, "decide")) return fuNo("fu_why_role"); this.s.write("charge.limit", { limit }, by); return { ok: true }; }
  /** Full, or stopped by the driver: the last reading of the legal meter. */
  end(point: string, wh: number): FuRes { const c = this.at(point); if (!c || c.state === "idle" || !fuWhole(wh) || wh < c.readings.at(-1)![1]) return fuNo("fu_why_reading"); this.s.write("charge.end", { id: c.id, wh }, "", `chargeend:${c.id}`); return { ok: true, id: c.id }; }
  leave(point: string): FuRes & { bill?: FuBill } { const c = this.at(point); if (!c || c.state !== "idle") return fuNo("fu_why_charger"); this.s.write("charge.left", { id: c.id }, "", `chargeleft:${c.id}`); return { ok: true, id: c.id, bill: c.bill! }; }
  due(c: FuCharge): number { return (c.bill?.total ?? 0) - c.pays.filter((p) => p.state !== "failed").reduce((a, p) => a + p.amount, 0); }
  pay(id: string, way: FuWay, amount: number, by: string): FuRes { const c = this.list.find((x) => x.id === id); if (!c?.bill) return fuNo("fu_why_fill"); if (by ? !this.s.allowed(by, "sell") : way === "cash") return fuNo("fu_why_role"); if (!fuWhole(amount) || !amount || amount > this.due(c)) return fuNo("fu_why_amount"); const pay = `${id}-p${c.pays.length + 1}`; this.s.write("charge.paid", { id, way, amount, pay }, by); return { ok: true, id: pay }; }
  private take(e: FuEntry): void {
    const d = e.d as { id: string; point: string; who: string; from: number; until: number; meter: number; most: number; least: number; plan: FuPlan; wh: number; limit: number; way: FuWay; amount: number; pay: string }, c = this.list.find((x) => x.id === d.id);
    switch (e.kind) {
      case "charge.hold": this.holds.push({ id: d.id, point: d.point, who: d.who, from: d.from, until: d.until }); break;
      case "charge.start": this.list.push({ id: d.id, point: d.point, most: d.most, least: d.least, plan: d.plan, meter0: d.meter, readings: [[e.t, d.meter]], state: "waiting_power", watts: 0, left: null, bill: null, pays: [], by: e.by }); this.share(); break;
      case "charge.meter": c?.readings.push([e.t, d.wh]); break;
      case "charge.turn": this.share(); break;
      case "charge.limit": this.limit = d.limit; this.share(); break;
      case "charge.end": if (c) { c.readings.push([e.t, d.wh]); c.state = "idle"; c.watts = 0; c.bill = fuChargeBill(c.readings, c.plan, this.s.s.offset); this.share(); } break;
      case "charge.left": if (c) { c.left = e.t; c.state = "done"; c.bill = fuChargeBill(c.readings, c.plan, this.s.s.offset, e.t); } break;
      case "charge.paid": c?.pays.push({ id: d.pay, way: d.way, amount: d.amount, state: fuOffline(d.way) ? "paid" : "waiting" }); break;
    }
  }
}
