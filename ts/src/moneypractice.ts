/** A practice insurer, lender and gift for LynkBooking's pages (section 8): they answer as services/booking_money.py does, a little later, and never touch real money. */
import type { BdAnswer } from "./bookcloud.js";
import type { MnCard, MnPlan } from "./moneycloud.js";
import { OFFERS } from "./offers.generated.js";

export interface MpOrderNow { total: number; open: number; from: number; /** Until when cancelling costs nothing anyway; 0: never. A cover that could never pay is not offered. */ free: number; held: boolean }
export interface MpDoor { now: () => number; at: (order: string) => MpOrderNow; keep: (order: string) => void; /** Money that is no card payment: up to this much of what is open. */ pay: (order: string, amount: number, ref: string) => void; /** What a gift paid and is owed back: it is given back now, and how much. */ back: (order: string) => number; /** The page reads the order again. */ after: (order: string) => void; code: () => string; unit: number; /** An insurer and a lender are signed. */ signed: boolean; /** The partners answer by themselves. */ answers: boolean }
const MP_NAMES = ["Sample insurer", "Sample lender"] as const;
export class PracticeMoney {
  private cards = new Map<string, MnCard & { t: number }>(); private gifts: Map<string, number>;
  constructor(private d: MpDoor) { this.gifts = new Map([["SAMPLEGIFT", 50 * d.unit]]); }
  card(id: string): MnCard { const c = this.cards.get(id); return structuredClone({ ...(c?.cover ? { cover: c.cover } : {}), ...(c?.loan ? { loan: c.loan } : {}) }); }
  due(id: string): number { const c = this.cards.get(id)?.cover; return c?.state === "chosen" ? c.price : 0; }
  private plans(total: number): MnPlan[] { return ([[3, 100], [6, 104], [12, 109]] as const).map(([n, pc]) => { const each = Math.ceil((total * pc) / (100 * n)); return { id: `parts${n}`, name: MP_NAMES[1], n, each, total: pc === 100 ? total : n * each }; }); }
  private put(id: string): MnCard & { t: number } { const c = this.cards.get(id) ?? { t: this.d.now() }; this.cards.set(id, c); return c; }
  private soon(f: () => void, ms: number, id: string): void { if (this.d.answers) setTimeout(() => { f(); this.d.after(id); }, ms); }
  answer(op: string, a: Record<string, unknown>): BdAnswer | null {
    const no = (why: string): BdAnswer => ({ ok: false, why }), code = String(a["code"] ?? "").toUpperCase().replace(/[^0-9A-Z]/g, ""); if (op === "gift_worth") { const n = this.gifts.get(code); return n ? { ok: true, amount: n, until: this.d.now() + 90 * 86_400 } : no("no_gift"); }
    if (!["ways", "cover", "lend", "order_gift", "gift_return"].includes(op)) return null; const id = String(a["order"]), x = this.d.at(id), c = this.put(id), fresh = this.d.signed && x.held && x.open === x.total && x.total > 0, price = Math.floor(x.total / 20), late = OFFERS.cover.late_h * 3600;
    if (op === "ways") return { ok: true, cover: fresh && x.from - late > Math.max(this.d.now(), x.free) ? { price, most: x.total, name: MP_NAMES[0] } : null, plans: fresh && !this.due(id) ? this.plans(x.total) : [] };
    if (op === "cover") { if ((c.cover && c.cover.state !== "chosen") || !fresh || c.loan?.state === "asked") return no("state"); if (a["price"] === null) delete c.cover; else if (a["price"] !== price) return no("changed"); else c.cover = { price, name: MP_NAMES[0], most: x.total, state: "chosen", back: 0, claim: 0 }; return { ok: true }; }
    if (op === "lend") { const p = this.plans(x.total).find((y) => y.id === a["plan"]); if (a["yes"] !== true) return no("consent"); if (!p || !fresh || this.due(id)) return no("no_plan"); c.loan = { name: p.name, n: p.n, each: p.each, total: p.total, state: "asked" }; this.d.keep(id); this.soon(() => this.lender(id, true), 6000, id); return { ok: true }; }
    if (op === "order_gift") { const n = this.gifts.get(code); if (!n) return no("no_gift"); if (!x.held || !x.open || c.loan?.state === "asked") return no("state"); const take = Math.min(n, x.open), left = n - take; this.gifts.delete(code); this.d.pay(id, take, `gift:${code}`); if (!left) return { ok: true, paid: take, left }; const gift = this.d.code(); this.gifts.set(gift.toUpperCase().replace(/[^0-9A-Z]/g, ""), left); return { ok: true, paid: take, left, gift }; }
    const n = this.d.back(id); if (!n) return no("nothing_owed"); const g = this.d.code(); this.gifts.set(g.toUpperCase().replace(/[^0-9A-Z]/g, ""), n); return { ok: true, gifts: [{ code: g, amount: n }] };
  }
  /** The payment with the cover in it is confirmed. */
  paid(id: string): void { const c = this.cards.get(id)?.cover; if (c?.state !== "chosen") return; c.state = "asked"; this.cards.get(id)!.t = this.d.now(); this.soon(() => this.insurer(id, true), 4000, id); }
  insurer(id: string, yes: boolean): void { const c = this.cards.get(id)?.cover; if (c?.state === "asked") { c.state = yes ? "on" : "refused"; if (!yes) c.back = c.price; } else if (c?.state === "claimed") c.state = yes ? "settled" : "denied"; }
  lender(id: string, yes: boolean): void { const l = this.cards.get(id)?.loan, x = this.d.at(id); if (l?.state !== "asked") return; if (yes && !(x.held && x.open === x.total)) { l.state = "late"; return; } l.state = yes ? "yes" : "no"; if (yes) this.d.pay(id, x.total, `loan-${id}`); }
  helps(id: string, fee: number): number { const c = this.cards.get(id)?.cover; return c?.state === "on" && this.d.now() <= this.d.at(id).from - OFFERS.cover.late_h * 3600 ? Math.min(fee, c.most) : 0; }
  cancelled(id: string, fee: number): void {
    const r = this.cards.get(id), c = r?.cover; if (!r || !c || !["chosen", "asked", "on"].includes(c.state)) return; if (c.state === "chosen") { delete r.cover; return; } const n = this.helps(id, fee); if (n) { c.state = "claimed"; c.claim = n; this.soon(() => this.insurer(id, true), 5000, id); return; }
    c.state = "ended"; c.back = !fee && this.d.now() <= r.t + OFFERS.cover.think_days * 86_400 ? c.price : 0;
  }
  /** The business itself could not keep the booking: the cover's price goes back too. */
  off(id: string): void { const c = this.cards.get(id)?.cover; if (c && (c.state === "asked" || c.state === "on")) { c.state = "ended"; c.back = c.price; } }
  /** The cover's price went back. */
  refunded(id: string): void { const c = this.cards.get(id)?.cover; if (c?.back) c.returned = true; }
}
