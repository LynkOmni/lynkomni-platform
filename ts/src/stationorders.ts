/** LynkStation's orders from customers (STATION UPDATE, master blueprint 88.17): fuel and gas cylinders brought to a home, a farm or a site.
 *  On the station's one record (ts/src/stationlive.ts). The price and the fee are shown before the order and kept; fuel is paid by the
 *  van's meter, never above what was ordered; an order is delivered only on the customer's own hand-over code, kept only as a one-way
 *  mark. Fuel leaves its tank when the van is loaded. No name, address or phone number is ever in the record: only their references. */
import { STATION_RULES } from "./station.generated.js";
import { fuAmount, fuWhole } from "./station.js";
import type { FuGrade } from "./station.js";
import { fuNo } from "./stationlive.js";
import type { FuEntry, FuRes, LiveStation } from "./stationlive.js";
import type { FuCylKind } from "./stationstock.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

export interface FuOffer { fuel: Partial<Record<FuGrade, { least: number; most: number }>>; gas: readonly FuCylKind[]; fee: number; /** No fee from this amount on; null: always. */ free_from: number | null }
export interface FuOrder { id: string; who: string; place: string; kind: "fuel" | "gas"; grade: FuGrade | null; qty: number; price: number; gas: string | null; count: number; empties: number; deposit: number; /** The deposit of one cylinder on the day it was ordered. */ each: number; fee: number; day: number; mark: string; tries: number; state: (typeof STATION_RULES.orders.states)[number]; van: string | null; ticket: [number, number] | null; given: number; amount: number; way: "cash" | "provider" | null; why: string }
export interface FuWant { kind: "fuel" | "gas"; grade?: FuGrade; qty?: number; gas?: string; count?: number; empties?: number; day: number }
/** Made slowly on purpose (many rounds), because a code of six digits could otherwise be tried out from the record. */
const FU_ROUNDS = 2_000;
const fuMark = (order: string, code: string): string => { let x = sha256(shaUtf8(`station-order/${order}/${code}`)); for (let i = 0; i < FU_ROUNDS; i++) x = sha256(x); return shaHex(x); };

export class FuOrders {
  list: FuOrder[] = []; vans: Record<string, Partial<Record<FuGrade, number>>> = {}; offer: FuOffer;
  constructor(readonly s: LiveStation, offer: FuOffer) { this.offer = offer; s.attach("order.", (e) => this.take(e)); }
  get(id: string): FuOrder | undefined { return this.list.find((o) => o.id === id); }
  /** What it costs before anyone orders; null when the station does not offer it. */
  quote(w: FuWant): { goods: number; deposit: number; fee: number; total: number; price: number } | null {
    let goods = 0, deposit = 0, price = 0;
    if (w.kind === "fuel") { const o = w.grade && this.offer.fuel[w.grade]; price = (w.grade && this.s.live[w.grade]) || 0; if (!o || !price || !fuWhole(w.qty ?? -1) || w.qty! < o.least || w.qty! > o.most) return null; goods = fuAmount(w.qty!, price); }
    else { const k = this.offer.gas.find((x) => x.id === w.gas), n = w.count ?? 0, back = w.empties ?? 0; if (!k || !fuWhole(n, back) || !n || back > n) return null; price = k.price; goods = k.price * n; deposit = k.deposit * (n - back); }
    const fee = this.offer.free_from !== null && goods >= this.offer.free_from ? 0 : this.offer.fee; return { goods, deposit, fee, total: goods + deposit + fee, price };
  }
  /** `who` and `place` are references only. The code is made on the customer's own phone and never leaves it. */
  place(id: string, who: string, place: string, w: FuWant, code: string): FuRes {
    if (this.get(id)) return fuNo("fu_why_twice"); const q = this.quote(w), today = Math.floor(this.s.clock() / 86_400); if (!q) return fuNo("fu_why_amount"); if (!fuWhole(w.day) || w.day < today || w.day > today + STATION_RULES.orders.days_ahead_max) return fuNo("fu_why_day"); if (!new RegExp(`^[0-9]{${STATION_RULES.orders.code_digits}}$`).test(code)) return fuNo("fu_why_code");
    this.s.write("order.placed", { id, who, place, ...w, price: q.price, fee: q.fee, deposit: q.deposit, ...(w.kind === "gas" ? { each: this.offer.gas.find((x) => x.id === w.gas)!.deposit } : {}), mark: fuMark(id, code) }, "", `order:${id}`); return { ok: true, id };
  }
  answer(id: string, yes: boolean, by: string, why = ""): FuRes { const o = this.get(id); if (o?.state !== "placed") return fuNo("fu_why_order"); if (!this.s.allowed(by, "sell")) return fuNo("fu_why_role"); if (!yes && !why.trim()) return fuNo("fu_why_reason"); this.s.write("order.answered", { id, yes, why }, by, `answer:${id}`); return { ok: true }; }
  /** The customer may stop an order until the van leaves. */
  cancel(id: string, who: string): FuRes { const o = this.get(id); if (!o || o.who !== who || !["placed", "accepted"].includes(o.state)) return fuNo("fu_why_order"); this.s.write("order.cancelled", { id }, "", `cancel:${id}`); return { ok: true }; }
  /** Fuel goes from a nozzle into the van: it leaves the tank now, and is no sale yet. */
  load(van: string, nozzle: string, qty: number, by: string): FuRes { const n = this.s.s.pumps.flatMap((p) => p.nozzles).find((x) => x.id === nozzle); if (!n || !fuWhole(qty) || !qty) return fuNo("fu_why_amount"); if (!this.s.allowed(by, "sell") && !this.s.allowed(by, "deliver")) return fuNo("fu_why_role"); this.s.write("order.loaded", { van, nozzle, grade: n.grade, qty }, by); return { ok: true }; }
  leave(id: string, van: string, by: string): FuRes { const o = this.get(id); if (o?.state !== "accepted") return fuNo("fu_why_order"); if (!this.s.allowed(by, "deliver")) return fuNo("fu_why_role"); if (o.kind === "fuel" && (this.vans[van]?.[o.grade!] ?? 0) < this.out(van, o.grade!) + o.qty) return fuNo("fu_why_van"); this.s.write("order.left", { id, van }, by, `left:${id}`); return { ok: true }; }
  /** What the van must still bring to others. */
  private out(van: string, grade: FuGrade): number { return this.list.filter((o) => o.van === van && o.grade === grade && o.state === "on_the_way").reduce((a, o) => a + o.qty, 0); }
  /** The van's stops, the ones on the way first. */
  stops(van: string): FuOrder[] { return this.list.filter((o) => o.state === "on_the_way" ? o.van === van : o.state === "accepted" || (o.state === "delivered" && o.van === van)).sort((a, b) => (a.state === b.state ? a.day - b.day : a.state === "delivered" ? -1 : b.state === "delivered" ? 1 : a.state === "on_the_way" ? -1 : 1)); }
  /** Delivered: the van's meter for fuel, how many full cylinders and how many empty ones back for gas, and the customer's own code. */
  deliver(id: string, code: string, by: string, d: { from?: number; to?: number; count?: number; empties?: number }): FuRes & { left?: number } {
    const o = this.get(id); if (o?.state !== "on_the_way") return fuNo("fu_why_order"); if (!this.s.allowed(by, "deliver")) return fuNo("fu_why_role"); if (o.tries >= STATION_RULES.orders.code_tries) return { ...fuNo("fu_why_code_locked"), left: 0 };
    const given = o.kind === "fuel" ? (fuWhole(d.from ?? -1, d.to ?? -1) ? d.to! - d.from! : -1) : d.count ?? -1, back = d.empties ?? 0; if (!fuWhole(given, back) || given < 0 || !given || given > (o.kind === "fuel" ? o.qty : o.count) || (o.kind === "gas" && back > given)) return fuNo("fu_why_reading"); if (o.kind === "fuel" && given > (this.vans[o.van!]?.[o.grade!] ?? 0)) return fuNo("fu_why_van");
    if (fuMark(id, code) !== o.mark) { this.s.write("order.wrong_code", { id }, by); return { ...fuNo("fu_why_code"), left: STATION_RULES.orders.code_tries - o.tries }; }
    this.s.write("order.delivered", { id, given, back, ticket: o.kind === "fuel" ? [d.from, d.to] : null }, by, `delivered:${id}`); return { ok: true };
  }
  /** After too many wrong codes only an owner or a manager lets the driver try again. */
  again(id: string, by: string): FuRes { const o = this.get(id); if (o?.state !== "on_the_way" || !o.tries) return fuNo("fu_why_order"); if (!this.s.allowed(by, "decide")) return fuNo("fu_why_role"); this.s.write("order.again", { id }, by); return { ok: true }; }
  cash(id: string, given: number, by: string): FuRes & { change?: number } { const o = this.get(id); if (o?.state !== "delivered" || o.way) return fuNo("fu_why_order"); if (!this.s.allowed(by, "deliver")) return fuNo("fu_why_role"); if (!fuWhole(given) || given < o.amount) return fuNo("fu_why_amount"); this.s.write("order.paid", { id, way: "cash" }, by, `paid:${id}`); return { ok: true, change: given - o.amount }; }
  /** The customer asks to pay on their phone; only the provider's own answer pays. */
  answered(id: string, ok: boolean): void { const o = this.get(id); if (ok && o?.state === "delivered") this.s.write("order.paid", { id, way: "provider" }, "provider", `paid:${id}`); }
  private take(e: FuEntry): void {
    const d = e.d as { id: string; who: string; place: string; kind: "fuel" | "gas"; grade?: FuGrade; qty?: number; gas?: string; count?: number; empties?: number; day: number; price: number; fee: number; deposit: number; each?: number; mark: string; yes: boolean; why: string; van: string; nozzle: string; given: number; back: number; ticket: [number, number] | null; way: "cash" | "provider" };
    if (e.kind === "order.placed") { this.list.push({ id: d.id, who: d.who, place: d.place, kind: d.kind, grade: d.grade ?? null, qty: d.qty ?? 0, price: d.price, gas: d.gas ?? null, count: d.count ?? 0, empties: d.empties ?? 0, deposit: d.deposit, each: d.each ?? 0, fee: d.fee, day: d.day, mark: d.mark, tries: 0, state: "placed", van: null, ticket: null, given: 0, amount: 0, way: null, why: "" }); return; }
    if (e.kind === "order.loaded") { const v = (this.vans[d.van] ??= {}); v[d.grade!] = (v[d.grade!] ?? 0) + d.qty!; this.s.manual.push({ t: e.t, nozzle: d.nozzle, qty: d.qty! }); this.s.meters[d.nozzle] = (this.s.meters[d.nozzle]! + d.qty!) % 10 ** this.s.s.digits; return; }
    const o = this.get(d.id); if (!o) return;
    if (e.kind === "order.answered") { o.state = d.yes ? "accepted" : "refused"; o.why = d.why; } else if (e.kind === "order.cancelled") o.state = "cancelled"; else if (e.kind === "order.left") { o.state = "on_the_way"; o.van = d.van; } else if (e.kind === "order.wrong_code") o.tries += 1; else if (e.kind === "order.again") o.tries = 0;
    else if (e.kind === "order.paid") { o.state = "paid"; o.way = d.way; }
    else if (e.kind === "order.delivered") {
      o.state = "delivered"; o.given = d.given; o.ticket = d.ticket; if (o.kind === "fuel") { o.amount = fuAmount(d.given, o.price) + o.fee; this.vans[o.van!]![o.grade!]! -= d.given; }
      else { const each = o.each; o.empties = d.back; o.deposit = each * (d.given - d.back); o.amount = o.price * d.given + o.deposit + o.fee; }
    }
  }
}
