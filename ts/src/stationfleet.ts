/** LynkStation's fleet cards and fuel limits for each vehicle (STATION UPDATE, master blueprint 88.12 and 88.13), on the station's one
 *  record (ts/src/stationlive.ts). A vehicle is known only by a one-way code. A limit holds at the pump; what two stations sold without
 *  hearing of each other is shown afterwards as Please check, never taken back. */
import { STATION_RULES } from "./station.generated.js";
import { fuFleetLeft, fuFleetWhy, fuRationLeft, fuWhole } from "./station.js";
import type { FuCard, FuFleetWhy, FuGrade } from "./station.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { fuNo } from "./stationlive.js";
import type { FuEntry, FuRes, LiveStation } from "./stationlive.js";

const F_DAY = 86_400;
export interface FuFleetCard extends Omit<FuCard, "used_day" | "used_month"> { id: string; customer: string; vehicle: string; pin: string; offline: number | null }
export interface FuUse { id: string; card: string | null; vehicle: string; station: string; grade: FuGrade; qty: number; amount: number; t: number; odometer: number | null; allowed_by: string | null }
export interface FuRation { grades: readonly FuGrade[]; qty: number; ref: string }
/** A card's PIN is only ever kept as a one-way code of the card and the PIN together. */
export const fuPinCode = (card: string, pin: string): string => shaHex(sha256(shaUtf8(`station-card/${card}/${pin}`)));
const fuDayOf = (t: number, offset: number): number => Math.floor((t + offset) / F_DAY);
const fuMonthOf = (t: number, offset: number): string => new Date((t + offset) * 1000).toISOString().slice(0, 7);

export class FuFleet {
  uses: FuUse[] = []; private told = new Set<string>(); private wait: Record<string, { card: string | null; vehicle: string; odometer: number | null; allowed_by: string | null }> = {}; ration: FuRation | null = null;
  constructor(readonly s: LiveStation, readonly cards: readonly FuFleetCard[], /** Whether the other stations can be heard now. */ private online: () => boolean = () => true) { s.attach("fleet.", (e) => this.take(e)); for (const k of ["nozzle_down", "power_back"]) s.attach(k, (e) => this.closed(e)); }
  card(id: string): FuFleetCard | undefined { return this.cards.find((c) => c.id === id); }
  used(card: string, t = this.s.clock()): { day: number; month: number } { const o = this.s.s.offset, m = fuMonthOf(t, o), x = this.uses.filter((u) => u.card === card && fuMonthOf(u.t, o) === m); return { month: x.reduce((a, u) => a + u.qty, 0), day: x.filter((u) => fuDayOf(u.t, o) === fuDayOf(t, o)).reduce((a, u) => a + u.qty, 0) }; }
  rationUsed(vehicle: string, t = this.s.clock()): number { const o = this.s.s.offset; return this.uses.filter((u) => u.vehicle === vehicle && this.ration?.grades.includes(u.grade) && fuDayOf(u.t, o) === fuDayOf(t, o)).reduce((a, u) => a + u.qty, 0); }
  setRation(r: FuRation | null, by: string): FuRes { if (!this.s.allowed(by, "decide")) return fuNo("fu_why_role"); if (r && (!r.ref.trim() || !fuWhole(r.qty))) return fuNo("fu_why_ref"); this.s.write("fleet.ration", { ration: r }, by); return { ok: true }; }

  /** A fleet card at the pump: its limits and its vehicle's fuel. The wrong fuel never starts; a manager may allow it with a reason. */
  begin(pump: string, id: string, o: { pin: string; grade: FuGrade; odometer?: number; allow?: { by: string; why: string } }): FuRes & { all?: FuFleetWhy[]; right?: readonly FuGrade[] } {
    const c = this.card(id); if (!c) return fuNo("fu_why_card"); if (c.pin !== fuPinCode(id, o.pin)) return fuNo("fu_why_pin"); if (o.odometer !== undefined && !fuWhole(o.odometer)) return fuNo("fu_why_amount");
    const t = this.s.clock(), local = t + this.s.s.offset, u = this.used(id), full: FuCard = { ...c, used_day: u.day, used_month: u.month }, all = fuFleetWhy(full, { grade: o.grade, station: this.s.s.id, weekday: (Math.floor(local / F_DAY) + 3) % 7, minute: Math.floor((local % F_DAY) / 60), qty: 1 });
    const ok = !!o.allow && this.s.allowed(o.allow.by, "decide") && !!o.allow.why.trim(), left = all.filter((x) => !(ok && x === "wrong_fuel")); if (left.length) return { ...fuNo(left[0] === "wrong_fuel" ? "fu_why_wrong_fuel" : "fu_why_limit"), all: left, ...(left[0] === "wrong_fuel" && c.fuel ? { right: c.fuel } : {}) };
    return this.open(pump, o.grade, [fuFleetLeft(full), this.online() ? null : c.offline], { card: id, vehicle: c.vehicle, odometer: o.odometer ?? null, allowed_by: all.includes("wrong_fuel") ? o.allow!.by : null }, "");
  }
  /** Any other vehicle while the government limits fuel: only up to what is left for it today. */
  rationed(pump: string, vehicle: string, grade: FuGrade, by: string): FuRes { if (!this.s.allowed(by, "sell")) return fuNo("fu_why_role"); return this.open(pump, grade, [], { card: null, vehicle, odometer: null, allowed_by: null }, by); }
  private open(pump: string, grade: FuGrade, most: readonly (number | null)[], d: { card: string | null; vehicle: string; odometer: number | null; allowed_by: string | null }, by: string): FuRes {
    const caps = [...most, this.ration?.grades.includes(grade) ? fuRationLeft(this.ration.qty, this.rationUsed(d.vehicle)) : null].filter((x): x is number => x !== null), stop = caps.length ? Math.min(...caps) : null; if (stop === 0) return fuNo("fu_why_limit");
    const p = this.s.now_[pump]; if (!p || p.held || p.need || !["free", "nozzle_up"].includes(p.state)) return fuNo("fu_why_busy"); this.s.write("fleet.begin", { pump, ...d }, by); this.s.write("authorised", { pump, stop, off: 0, only: grade }, by); return { ok: true };
  }
  private closed(e: FuEntry): void {
    for (const [pump, w] of Object.entries(this.wait)) {
      if (this.s.now_[pump]!.nozzle || (e.d["pump"] && e.d["pump"] !== pump)) continue; delete this.wait[pump]; const f = this.s.fills.at(-1); const g = this.s.fills.filter((x) => x.id.startsWith(`${pump}:${e.key}`)).at(-1) ?? null; if (!g || !f || !g.qty) continue;
      if (w.card) g.pays.push({ id: `${g.id}/account`, way: "account", amount: g.amount, state: "paid" });
      this.hear({ id: `${this.s.s.id}/${g.id}`, card: w.card, vehicle: w.vehicle, station: this.s.s.id, grade: g.grade, qty: g.qty, amount: g.amount, t: e.t, odometer: w.odometer, allowed_by: w.allowed_by }, e.t);
    }
  }
  /** One more use, from this station or another: the limits and the vehicle's own numbers are looked at again. */
  private hear(u: FuUse, now: number): void {
    if (this.uses.some((x) => x.id === u.id)) return; const c = u.card ? this.card(u.card) : undefined, last = this.uses.filter((x) => x.vehicle === u.vehicle && x.odometer !== null && x.t < u.t).sort((a, b) => a.t - b.t).at(-1);
    this.uses.push(u); this.uses.sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1)); const tell = (flag: "over_tank" | "odometer_back" | "offline_over_limit" | "ration_over", of: string): void => { const k = `${flag}/${of}`; if (!this.told.has(k)) { this.told.add(k); this.s.mark(now, flag, of); } };
    if (c?.tank !== null && c?.tank !== undefined && u.qty > c.tank) tell("over_tank", u.id); if (u.odometer !== null && last && (u.odometer < last.odometer! || u.odometer > last.odometer! + STATION_RULES.fleet.odometer_max_jump)) tell("odometer_back", u.id);
    if (c) { const x = this.used(c.id, u.t); if ((c.day !== null && x.day > c.day) || (c.month !== null && x.month > c.month)) tell("offline_over_limit", `${c.id}/${fuDayOf(u.t, this.s.s.offset)}`); } if (this.ration && this.rationUsed(u.vehicle, u.t) > this.ration.qty) tell("ration_over", `${u.vehicle}/${fuDayOf(u.t, this.s.s.offset)}`);
  }
  /** What the other stations sold, once each. */
  heard(uses: readonly FuUse[]): void { for (const u of uses) if (!this.uses.some((x) => x.id === u.id)) this.s.write("fleet.heard", { use: u }, "", `fleet:${u.id}`); }
  /** The month's invoice for one customer: a line for every fill, and nothing else. */
  invoice(customer: string, month: string): { lines: FuUse[]; qty: number; total: number } { const mine = new Set(this.cards.filter((c) => c.customer === customer).map((c) => c.id)), lines = this.uses.filter((u) => u.card && mine.has(u.card) && fuMonthOf(u.t, this.s.s.offset) === month); return { lines, qty: lines.reduce((a, u) => a + u.qty, 0), total: lines.reduce((a, u) => a + u.amount, 0) }; }
  private take(e: FuEntry): void { if (e.kind === "fleet.begin") { const { pump, ...w } = e.d as { pump: string; card: string | null; vehicle: string; odometer: number | null; allowed_by: string | null }; this.wait[pump] = w; } else if (e.kind === "fleet.heard") this.hear(e.d["use"] as FuUse, e.t); else if (e.kind === "fleet.ration") this.ration = e.d["ration"] as FuRation | null; }
}
