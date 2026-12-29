/** LynkStation's tanks, deliveries, shifts by meter and gas cylinders (STATION UPDATE, master blueprint sections 88.6, 88.8 to 88.11), on
 *  the station's one record (ts/src/stationlive.ts). A reading is never made up; a difference is Please check, never an accusation. */
import { STATION_RULES } from "./station.generated.js";
import { fuAmount, fuDelivery, fuFromDip, fuLeak, fuMeter, fuTankDay, fuWhole } from "./station.js";
import type { FuChart, FuGrade, FuPart, FuPartOut, FuTankDay } from "./station.js";
import { fuNo } from "./stationlive.js";
import type { FuEntry, FuRes, LiveStation } from "./stationlive.js";

export interface FuTank { id: string; grade: FuGrade; size: number; level: number; chart?: FuChart; factor: number | null; base: boolean; owner: "own" | "consignment" }
export interface FuReading { mm?: number; qty?: number; water: number; tenths: number }
export interface FuTankClose extends FuTankDay { tank: string; t: number; opening: number; delivered: number; sold: number; back: number; reading: number; leak: boolean }
export interface FuComp { id: string; tank: string; noted: number; noted_tenths: number; check: "none" | "passed" | "failed"; before: number | null; sold_at: number; after: number | null; tenths: number; sold: number }
export interface FuTruck { id: string; supplier: string; state: "on_the_way" | "arrived" | "done"; comps: FuComp[]; result: { parts: (FuPartOut & { comp: string })[]; short: number; pay: number } | null; by: string }

export class FuTanks {
  tanks: FuTank[]; level: Record<string, number> = {}; water: Record<string, number> = {}; days: FuTankClose[] = []; trucks: FuTruck[] = [];
  private from: Record<string, { sold: number; back: number; delivered: number; level: number }> = {}; private got: Record<string, number> = {};
  constructor(readonly s: LiveStation, tanks: readonly FuTank[]) { this.tanks = tanks.map((t) => ({ ...t })); for (const t of tanks) { this.level[t.id] = t.level; this.got[t.id] = 0; this.from[t.id] = { sold: 0, back: 0, delivered: 0, level: t.level }; } s.attach("tank.", (e) => this.take(e)); }
  tank(id: string): FuTank | undefined { return this.tanks.find((t) => t.id === id); }
  private nozzles(tank: string): string[] { return this.s.s.pumps.flatMap((p) => p.nozzles).filter((n) => n.tank === tank).map((n) => n.id); }
  /** Everything drawn from a tank until a moment, by the pump meters; a calibration test comes back. */
  drawn(tank: string, until = Infinity): { sold: number; back: number } {
    const nz = this.nozzles(tank); let sold = 0, back = 0; for (const f of this.s.fills) if (f.t <= until && nz.includes(f.nozzle)) { sold += f.qty; if (f.kind === "test") back += f.qty; } for (const f of this.s.manual) if (f.t <= until && nz.includes(f.nozzle)) sold += f.qty; return { sold, back };
  }
  /** What should be in the tank now. */
  book(tank: string): number { const a = this.from[tank]!, d = this.drawn(tank); return a.level + this.got[tank]! - a.delivered - (d.sold - a.sold) + (d.back - a.back); }
  low(tank: string): boolean { const t = this.tank(tank)!; return this.book(tank) * 10_000 < t.size * STATION_RULES.tanks.low_bp; }
  private read(tank: FuTank, r: FuReading): number | null { const q = r.qty ?? (tank.chart && r.mm !== undefined ? fuFromDip(tank.chart, r.mm) : null); return q !== null && fuWhole(q, r.water) && q <= tank.size ? q : null; }

  /** The daily check: what the tank holds against what it should hold. */
  closeDay(tank: string, r: FuReading, by: string): FuRes { const t = this.tank(tank); if (!t) return fuNo("fu_why_tank"); if (!this.s.allowed(by, "receive")) return fuNo("fu_why_role"); const q = this.read(t, r); if (q === null) return fuNo("fu_why_reading"); this.s.write("tank.day", { tank, qty: q, water: r.water }, by); return { ok: true }; }
  /** A tanker on its way, with what its note says for each compartment. */
  order(id: string, supplier: string, comps: readonly { id: string; tank: string; noted: number; noted_tenths: number }[], by: string): FuRes {
    if (!this.s.allowed(by, "receive")) return fuNo("fu_why_role"); if (this.trucks.some((x) => x.id === id)) return fuNo("fu_why_twice"); if (!comps.length || comps.some((c) => !this.tank(c.tank) || !fuWhole(c.noted) || !c.noted) || new Set(comps.map((c) => c.id)).size !== comps.length) return fuNo("fu_why_amount");
    this.s.write("tank.truck", { id, supplier, comps }, by, `truck:${id}`); return { ok: true, id };
  }
  /** The quality check comes before the first drop: a compartment that failed never joins the tank. */
  quality(truck: string, comp: string, o: { water: number; density_ok: boolean; colour_ok: boolean }, by: string): FuRes & { passed?: boolean } {
    const c = this.comp(truck, comp); if (!c || c.check !== "none") return fuNo("fu_why_truck"); if (!this.s.allowed(by, "receive")) return fuNo("fu_why_role"); const passed = o.water === 0 && o.density_ok && o.colour_ok;
    this.s.write("tank.quality", { truck, comp, passed, ...o }, by, `quality:${truck}:${comp}`); return { ok: true, passed };
  }
  private comp(truck: string, comp: string): FuComp | undefined { return this.trucks.find((x) => x.id === truck && x.state !== "done")?.comps.find((c) => c.id === comp); }
  begin(truck: string, comp: string, before: FuReading, by: string): FuRes {
    const c = this.comp(truck, comp); if (!c || c.before !== null) return fuNo("fu_why_truck"); if (!this.s.allowed(by, "receive")) return fuNo("fu_why_role"); if (c.check !== "passed") return fuNo("fu_why_quality"); const t = this.tank(c.tank)!, q = this.read(t, before); if (q === null) return fuNo("fu_why_reading");
    if (q + c.noted > t.size) return fuNo("fu_why_room"); if (this.trucks.some((x) => x.comps.some((y) => y.tank === c.tank && y.before !== null && y.after === null))) return fuNo("fu_why_busy");
    this.s.write("tank.begin", { truck, comp, qty: q }, by, `begin:${truck}:${comp}`); return { ok: true };
  }
  end(truck: string, comp: string, after: FuReading, by: string): FuRes { const c = this.comp(truck, comp); if (!c || c.before === null || c.after !== null) return fuNo("fu_why_truck"); if (!this.s.allowed(by, "receive")) return fuNo("fu_why_role"); const q = this.read(this.tank(c.tank)!, after); if (q === null) return fuNo("fu_why_reading"); this.s.write("tank.end", { truck, comp, qty: q, tenths: after.tenths }, by, `end:${truck}:${comp}`); return { ok: true }; }
  /** The delivery is done when every compartment is in the tank or refused; what is paid is worked out by compartment. */
  finish(truck: string, by: string): FuRes { const x = this.trucks.find((y) => y.id === truck); if (!x || x.state === "done") return fuNo("fu_why_truck"); if (!this.s.allowed(by, "receive")) return fuNo("fu_why_role"); if (x.comps.some((c) => c.check !== "failed" && c.after === null)) return fuNo("fu_why_open"); this.s.write("tank.done", { truck }, by, `done:${truck}`); return { ok: true }; }

  private take(e: FuEntry): void {
    const d = e.d as { tank: string; qty: number; water: number; id: string; supplier: string; comps: { id: string; tank: string; noted: number; noted_tenths: number }[]; truck: string; comp: string; passed: boolean; tenths: number };
    if (e.kind === "tank.day") {
      const a = this.from[d.tank]!, n = this.drawn(d.tank, e.t), sold = n.sold - a.sold, back = n.back - a.back, delivered = this.got[d.tank]! - a.delivered, r = fuTankDay(a.level, delivered, sold, back, d.qty), before = this.days.filter((x) => x.tank === d.tank).map((x) => x.diff), leak = fuLeak([...before, r.diff]);
      this.days.push({ tank: d.tank, t: e.t, opening: a.level, delivered, sold, back, reading: d.qty, leak, ...r }); this.from[d.tank] = { sold: n.sold, back: n.back, delivered: this.got[d.tank]!, level: d.qty }; this.level[d.tank] = d.qty; this.water[d.tank] = d.water;
      if (r.check) this.s.mark(e.t, "short_day", d.tank); if (leak && !this.days.filter((x) => x.tank === d.tank).slice(-2, -1)[0]?.leak) this.s.mark(e.t, "leak", d.tank); if (d.water > STATION_RULES.tanks.water_max_mm) this.s.mark(e.t, "water", d.tank); return;
    }
    if (e.kind === "tank.truck") { this.trucks.push({ id: d.id, supplier: d.supplier, state: "on_the_way", by: e.by, result: null, comps: d.comps.map((c) => ({ ...c, check: "none", before: null, sold_at: 0, after: null, tenths: 150, sold: 0 })) }); return; }
    const x = this.trucks.find((y) => y.id === d.truck)!, c = x.comps.find((y) => y.id === d.comp);
    if (e.kind === "tank.quality" && c) { x.state = "arrived"; c.check = d.passed ? "passed" : "failed"; if (!d.passed) this.s.mark(e.t, "quality_failed", `${x.id}:${c.id}`); }
    else if (e.kind === "tank.begin" && c) { c.before = d.qty; const n = this.drawn(c.tank, e.t); c.sold_at = n.sold - n.back; }
    else if (e.kind === "tank.end" && c) { c.after = d.qty; c.tenths = d.tenths; const n = this.drawn(c.tank, e.t); c.sold = n.sold - n.back - c.sold_at; this.got[c.tank] = this.got[c.tank]! + c.after - c.before! + c.sold; }
    else if (e.kind === "tank.done") {
      const done = x.comps.filter((y) => y.after !== null), out = done.map((y) => { const t = this.tank(y.tank)!; return { comp: y.id, ...fuDelivery([{ noted: y.noted, noted_tenths: y.noted_tenths, before: y.before!, after: y.after!, tenths: y.tenths, sold: y.sold } satisfies FuPart], t.factor, t.base).parts[0]! }; });
      x.state = "done"; x.result = { parts: out, short: out.reduce((a, p) => a + (p.check ? p.short : 0), 0), pay: out.reduce((a, p) => a + p.pay, 0) }; for (const p of out) if (p.check) this.s.mark(e.t, "delivery_short", `${x.id}:${p.comp}`);
    }
  }
}

// ---- shifts by the meters ----------------------------------------------------------------------------------------------------
export interface FuShift { id: string; who: string; from: number; to: number | null; start: Record<string, number>; parts: { meters: Record<string, number>; price: Partial<Record<FuGrade, number>> }[]; end: Record<string, number> | null; drops: number[]; others: number; sales: { nozzle: string; qty: number; amount: number }[]; total: number; cash_due: number; diff: number; /** Meters read before the shift is closed, from a basic phone for example. */ noted?: Record<string, number> }
export class FuShifts {
  list: FuShift[] = [];
  constructor(readonly s: LiveStation) { s.attach("shift.", (e) => this.take(e)); }
  private grade(nz: string): FuGrade | undefined { return this.s.s.pumps.flatMap((p) => p.nozzles).find((n) => n.id === nz)?.grade; }
  private open_(id: string): FuShift | undefined { return this.list.find((x) => x.id === id && x.to === null); }
  private same(x: FuShift, m: Record<string, number>): boolean { return Object.keys(x.start).every((n) => fuWhole(m[n])) && Object.keys(m).length === Object.keys(x.start).length; }
  open(who: string, meters: Record<string, number>): FuRes {
    if (!this.s.allowed(who, "sell")) return fuNo("fu_why_role"); if (!Object.keys(meters).length || Object.keys(meters).some((n) => !this.grade(n)) || !fuWhole(...Object.values(meters))) return fuNo("fu_why_reading"); if (this.list.some((x) => x.to === null && Object.keys(x.start).some((n) => n in meters))) return fuNo("fu_why_busy");
    const id = `shift-${this.list.length + 1}`; this.s.write("shift.open", { id, meters }, who, `shift:${this.s.dev}:${id}`); return { ok: true, id };
  }
  /** Read the meters when a price changes, so each part of the shift is sold at its own price. */
  priced(id: string, meters: Record<string, number>, before: Partial<Record<FuGrade, number>>, by: string): FuRes { const x = this.open_(id); if (!x || !this.same(x, meters)) return fuNo("fu_why_reading"); if (!this.s.allowed(by, "sell")) return fuNo("fu_why_role"); this.s.write("shift.price", { id, meters, before }, by); return { ok: true }; }
  drop(id: string, amount: number, by: string): FuRes { if (!this.open_(id) || !fuWhole(amount) || !amount) return fuNo("fu_why_amount"); if (!this.s.allowed(by, "sell")) return fuNo("fu_why_role"); this.s.write("shift.drop", { id, amount }, by); return { ok: true }; }
  /** The meters read ahead of closing (a basic phone sends them): kept for the close, nothing is sold by them yet. */
  note(id: string, meters: Record<string, number>, by: string): FuRes { const x = this.open_(id); if (!x || !this.same(x, meters)) return fuNo("fu_why_reading"); if (!this.s.allowed(by, "sell")) return fuNo("fu_why_role"); this.s.write("shift.read", { id, meters }, by); return { ok: true }; }
  /** Close with the last readings, the cash counted now and what was paid any other way. */
  close(id: string, meters: Record<string, number>, cash: number, others: number, by: string): FuRes { const x = this.open_(id); if (!x || !this.same(x, meters)) return fuNo("fu_why_reading"); if (!fuWhole(cash, others)) return fuNo("fu_why_amount"); if (!this.s.allowed(by, "sell")) return fuNo("fu_why_role"); this.s.write("shift.close", { id, meters, cash, others, price: { ...this.s.live } }, by, `close:${this.s.dev}:${id}`); return { ok: true }; }
  private take(e: FuEntry): void {
    const d = e.d as { id: string; meters: Record<string, number>; before: Partial<Record<FuGrade, number>>; price: Partial<Record<FuGrade, number>>; amount: number; cash: number; others: number };
    if (e.kind === "shift.open") { this.list.push({ id: d.id, who: e.by, from: e.t, to: null, start: d.meters, parts: [], end: null, drops: [], others: 0, sales: [], total: 0, cash_due: 0, diff: 0 }); return; }
    const x = this.open_(d.id); if (!x) return;
    if (e.kind === "shift.price") x.parts.push({ meters: d.meters, price: d.before }); else if (e.kind === "shift.drop") x.drops.push(d.amount); else if (e.kind === "shift.read") x.noted = d.meters;
    else if (e.kind === "shift.close") {
      const all = [...x.parts, { meters: d.meters, price: d.price }]; let from = x.start; x.end = d.meters; x.to = e.t; x.others = d.others;
      for (const p of all) { for (const n of Object.keys(x.start)) { const qty = fuMeter(from[n]!, p.meters[n]!, this.s.s.digits); if (qty) x.sales.push({ nozzle: n, qty, amount: fuAmount(qty, p.price[this.grade(n)!] ?? 0) }); } from = p.meters; }
      for (const n of Object.keys(x.start)) {
        const typed = this.s.fills.filter((f) => f.nozzle === n && f.t >= x.from && f.t <= e.t).reduce((a, f) => a + f.qty, 0), qty = x.sales.filter((y) => y.nozzle === n).reduce((a, y) => a + y.qty, 0) - typed;
        if (qty > 0) { this.s.manual.push({ t: e.t, nozzle: n, qty }); this.s.meters[n] = d.meters[n]!; }
      }
      x.total = x.sales.reduce((a, y) => a + y.amount, 0); x.cash_due = x.total - d.others; x.diff = d.cash + x.drops.reduce((a, y) => a + y, 0) - x.cash_due; if (x.diff) this.s.mark(e.t, "cash_difference", x.id);
    }
  }
}

// ---- gas cylinders -----------------------------------------------------------------------------------------------------------
export interface FuCylKind { id: string; price: number; deposit: number }
export interface FuCyl { serial: string; kind: string; state: "full" | "empty" | "with_customer" | "kept"; expires: number; paid: number }
export class FuCylinders {
  all = new Map<string, FuCyl>(); held = 0; sales = 0; kept = 0;
  constructor(readonly s: LiveStation, readonly kinds: readonly FuCylKind[]) { s.attach("cyl.", (e) => this.take(e)); }
  private kind(id: string): FuCylKind { return this.kinds.find((k) => k.id === id)!; }
  expired(c: FuCyl): boolean { return c.expires <= this.s.clock(); }
  add(serial: string, kind: string, state: "full" | "empty", expires: number, by: string): FuRes { if (!this.s.allowed(by, "receive")) return fuNo("fu_why_role"); if (this.all.has(serial)) return fuNo("fu_why_twice"); if (!this.kinds.some((k) => k.id === kind)) return fuNo("fu_why_cylinder"); this.s.write("cyl.add", { serial, kind, state, expires }, by, `cyl:${serial}`); return { ok: true }; }
  fill(serial: string, by: string): FuRes { const c = this.all.get(serial); if (!c || c.state !== "empty") return fuNo("fu_why_cylinder"); if (!this.s.allowed(by, "receive")) return fuNo("fu_why_role"); if (this.expired(c)) return fuNo("fu_why_expired"); this.s.write("cyl.fill", { serial }, by); return { ok: true }; }
  /** A new one with its deposit, or an empty one given back in the same act: then the deposit goes along, and only a difference is paid. */
  sell(serial: string, by: string, back: string | null = null): FuRes & { pay?: number } {
    const c = this.all.get(serial), b = back === null ? null : this.all.get(back); if (!c || c.state !== "full") return fuNo("fu_why_cylinder"); if (!this.s.allowed(by, "sell")) return fuNo("fu_why_role"); if (this.expired(c)) return fuNo("fu_why_expired"); if (back !== null && b?.state !== "with_customer") return fuNo("fu_why_back");
    const k = this.kind(c.kind), pay = k.price + k.deposit - (b?.paid ?? 0); this.s.write("cyl.sell", { serial, back, price: k.price, deposit: k.deposit }, by); return { ok: true, pay };
  }
  /** The cylinder comes back for good: exactly the deposit that was paid for it goes back. */
  giveBack(serial: string, by: string): FuRes & { pay?: number } { const c = this.all.get(serial); if (c?.state !== "with_customer") return fuNo("fu_why_back"); if (!this.s.allowed(by, "sell")) return fuNo("fu_why_role"); const pay = c.paid; this.s.write("cyl.back", { serial }, by); return { ok: true, pay }; }
  /** Lost or kept for good: only then is the deposit income. */
  keep(serial: string, by: string): FuRes { const c = this.all.get(serial); if (c?.state !== "with_customer") return fuNo("fu_why_back"); if (!this.s.allowed(by, "decide")) return fuNo("fu_why_role"); this.s.write("cyl.keep", { serial }, by); return { ok: true }; }
  count(): Record<string, number> { const out: Record<string, number> = {}; for (const c of this.all.values()) { const k = c.state !== "with_customer" && c.state !== "kept" && this.expired(c) ? "expired" : c.state; out[k] = (out[k] ?? 0) + 1; } return out; }
  /** The money held for customers is exactly the deposits of the cylinders they have. */
  agrees(): boolean { return this.held === [...this.all.values()].reduce((a, c) => a + (c.state === "with_customer" ? c.paid : 0), 0); }
  private take(e: FuEntry): void {
    const d = e.d as { serial: string; kind: string; state: "full" | "empty"; expires: number; back: string | null; price: number; deposit: number }; if (e.kind === "cyl.add") { this.all.set(d.serial, { serial: d.serial, kind: d.kind, state: d.state, expires: d.expires, paid: 0 }); return; }
    const c = this.all.get(d.serial)!, home = (x: FuCyl): void => { this.held -= x.paid; x.paid = 0; x.state = "empty"; };
    if (e.kind === "cyl.fill") c.state = "full"; else if (e.kind === "cyl.back") home(c); else if (e.kind === "cyl.keep") { this.held -= c.paid; this.kept += c.paid; c.paid = 0; c.state = "kept"; }
    else if (e.kind === "cyl.sell") { if (d.back) home(this.all.get(d.back)!); c.state = "with_customer"; c.paid = d.deposit; this.held += d.deposit; this.sales += d.price; }
  }
}
