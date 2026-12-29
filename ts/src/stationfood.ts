/** LynkStation's food and drinks ordered ahead (STATION UPDATE, master blueprint 88.7; catalog/station.v1.json food), on the station's one
 *  record (ts/src/stationlive.ts): the driver pays, the kitchen makes it, and it is handed over at the counter or at a pump. The kitchen
 *  sees an order only when the provider has confirmed the payment; what it cannot make goes back in full, on the provider's answer. */
import { STATION_RULES } from "./station.generated.js";
import { fuWhole } from "./station.js";
import { fuNo } from "./stationlive.js";
import type { FuEntry, FuRes, LiveStation } from "./stationlive.js";

/** `name` is a word key or the station's own words. */
export interface FuDish { id: string; name: string; price: number }
export interface FuMeal { id: string; who: string; lines: { id: string; name: string; qty: number; price: number }[]; total: number; /** A pump, or nothing for the counter. */ to: string; t: number; state: (typeof STATION_RULES.food.states)[number]; by: string }

export class FuFood {
  list: FuMeal[] = []; off = new Set<string>();
  constructor(readonly s: LiveStation, readonly menu: readonly FuDish[]) { s.attach("food.", (e) => this.take(e)); }
  get(id: string): FuMeal | undefined { return this.list.find((m) => m.id === id); }
  total(want: Readonly<Record<string, number>>): number { return this.menu.reduce((a, d) => a + d.price * (want[d.id] ?? 0), 0); }
  private place(to: string): boolean { return !to || this.s.s.pumps.some((p) => p.id === to); }
  order(id: string, who: string, want: Readonly<Record<string, number>>, to: string): FuRes {
    if (this.get(id)) return fuNo("fu_why_twice"); const some = Object.entries(want).filter(([, n]) => n); if (!this.place(to)) return fuNo("fu_why_pump");
    if (!some.length || some.some(([d, n]) => !fuWhole(n) || n > STATION_RULES.food.most_of_one || !this.menu.some((x) => x.id === d) || this.off.has(d))) return fuNo("fu_why_amount");
    this.s.write("food.ordered", { id, who, to, lines: some.map(([d, qty]) => { const x = this.menu.find((y) => y.id === d)!; return { id: d, name: x.name, qty, price: x.price }; }) }, "", `food:${id}`); return { ok: true, id };
  }
  /** The provider's answer to the payment, or to the money going back; it moves an order once. */
  answered(id: string, ok: boolean): void { const m = this.get(id); if (m?.state === "waiting") this.s.write("food.paid", { id, ok }, "provider", `food:${id}/paid`); else if (m?.state === "refund_due" && ok) this.s.write("food.refunded", { id }, "provider", `food:${id}/back`); }
  /** The driver moved to another pump, or comes inside. */
  move(id: string, who: string, to: string): FuRes { const m = this.get(id); if (!m || m.who !== who || !["waiting", "paid"].includes(m.state)) return fuNo("fu_why_order"); if (!this.place(to)) return fuNo("fu_why_pump"); this.s.write("food.moved", { id, to }, ""); return { ok: true }; }
  /** What the kitchen sees, the oldest first. */
  kitchen(): FuMeal[] { return this.list.filter((m) => m.state === "paid").sort((a, b) => a.t - b.t); }
  private staff(id: string, from: string, kind: string, by: string): FuRes { if (this.get(id)?.state !== from) return fuNo("fu_why_order"); if (!this.s.allowed(by, "cook")) return fuNo("fu_why_role"); this.s.write(kind, { id }, by, `food:${id}/${kind}`); return { ok: true }; }
  ready(id: string, by: string): FuRes { return this.staff(id, "paid", "food.ready", by); }
  /** Something has run out: the whole order goes back. */
  cannot(id: string, by: string): FuRes { return this.staff(id, "paid", "food.cannot", by); }
  hand(id: string, by: string): FuRes { return this.staff(id, "ready", "food.handed", by); }
  /** Not to be had now: nobody can order it until it is back. */
  sell(dish: string, on: boolean, by: string): FuRes { if (!this.menu.some((d) => d.id === dish)) return fuNo("fu_why_amount"); if (!this.s.allowed(by, "cook")) return fuNo("fu_why_role"); this.s.write("food.menu", { dish, on }, by); return { ok: true }; }
  private take(e: FuEntry): void {
    const d = e.d as { id: string; who: string; to: string; lines: FuMeal["lines"]; ok: boolean; dish: string; on: boolean };
    if (e.kind === "food.menu") { if (d.on) this.off.delete(d.dish); else this.off.add(d.dish); return; }
    if (e.kind === "food.ordered") { if (!this.get(d.id)) this.list.push({ id: d.id, who: d.who, to: d.to, lines: d.lines, total: d.lines.reduce((a, l) => a + l.qty * l.price, 0), t: e.t, state: "waiting", by: "" }); return; }
    const m = this.get(d.id); if (!m) return; const go = (from: FuMeal["state"], to: FuMeal["state"]): void => { if (m.state === from) { m.state = to; m.by = e.by; } };
    if (e.kind === "food.paid") go("waiting", d.ok ? "paid" : "failed"); else if (e.kind === "food.moved") { if (m.state === "waiting" || m.state === "paid") m.to = d.to; } else if (e.kind === "food.ready") go("paid", "ready"); else if (e.kind === "food.cannot") go("paid", "refund_due"); else if (e.kind === "food.handed") go("ready", "handed"); else if (e.kind === "food.refunded") go("refund_due", "refunded");
  }
}
