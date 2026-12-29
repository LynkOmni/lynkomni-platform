/** Self-checkout (LynkPOS; rules in catalog/till.v1.json self, on the shop's one till engine): the shopper scans and pays, and a member of
 *  staff is called only where the rules say so: goods with an age, a weight that does not fit, many things taken off, or a fair draw.
 *  The answer comes from the staff's own device with their own PIN, never on the shopper's screen, and it never accuses anybody. */
import { TILL_RULES } from "./till.generated.js";
import { LiveTill, tlLook, type TlRes, type TlSale, type TlShop } from "./tilllive.js";

export type SfWhy = "age" | "weight" | "taken_off" | "drawn" | "asked";
export interface SfHelp { id: string; sale: string; why: SfWhy; at: number; state: "waiting" | "ok" | "refused"; by: string | null }
const selfNo = (why: string): TlRes => ({ ok: false, why });

export class LiveSelf {
  helps: SfHelp[] = []; sale: string | null = null; /** The bag scale: what it shows now, in grams; null where there is none. */ bag: number | null = null; /** The scale for loose goods: what lies on it now, in grams. */ plate: number | null = null; new_shopper = false; private n = 0; private drawn: number | null = null;
  /** `weigh` tells how heavy one piece is; 0 when nobody knows, and then the bag is not compared. `draw` is a number from 0 to 9,999. */
  constructor(readonly till: LiveTill, private readonly now: () => number, private readonly draw: () => number, private readonly weigh: (sku: string) => number = () => 0) {}
  basket(): TlSale | null { return this.sale ? this.till.sale(this.sale) : null; }
  begin(): TlRes { const s = this.basket(); if (s && ["open", "paying"].includes(s.state)) return selfNo("tl_why_paying"); const r = this.till.open("shopper", { self: true }); this.sale = r.id ?? null; this.bag = this.plate = null; this.drawn = null; return r; }
  scan(code: string, qty = 1000): TlRes { if (!this.sale || this.waiting()) return selfNo("tl_why_state"); return this.till.scan(this.sale, code, qty); }
  /** Goods sold by weight, which carry no code of their own. */
  loose(): string[] { return this.till.shop.items.filter((i) => i.unit === "weight" && !this.till.stopped[i.sku]).map((i) => i.sku); }
  /** The shopper says what lies on the scale; the camera only suggested it. The scale gives the weight, never the shopper. */
  take(sku: string): TlRes { if (!this.sale || this.waiting()) return selfNo("tl_why_state"); if (!this.loose().includes(sku)) return selfNo("tl_why_code"); if (!this.plate || this.plate <= 0) return selfNo("tl_why_amount"); const r = this.till.add(this.sale, sku, this.plate); if (r.ok) this.plate = null; return r; }
  /** The shopper takes one piece off; how often is one of the signs. */
  less(line: string): TlRes { if (!this.sale || this.waiting()) return selfNo("tl_why_state"); const l = this.basket()?.lines.find((x) => x.id === line); return l ? this.till.less(this.sale, line, l.qty % 1000 ? l.qty : 1000, "shopper") : selfNo("tl_why_state"); }
  waiting(): SfHelp | null { return this.helps.find((h) => h.sale === this.sale && h.state === "waiting") ?? null; }
  /** What the goods should weigh; null when one of them is not known. */
  told(): number | null { let g = 0; for (const l of this.basket()?.lines ?? []) { if (l.qty % 1000 || this.till.shop.items.find((i) => i.sku === l.sku)?.unit === "weight") { g += l.qty; continue; } const w = this.weigh(l.sku); if (!w) return null; g += (w * l.qty) / 1000; } return g; }
  call(why: SfWhy = "asked"): TlRes { if (!this.sale) return selfNo("tl_why_state"); if (this.waiting()) return selfNo("tl_why_state"); const h: SfHelp = { id: `h${++this.n}`, sale: this.sale, why, at: this.now(), state: "waiting", by: null }; this.helps.push(h); return { ok: true, id: h.id }; }
  /** Before paying: true when nothing has to be looked at. Each reason is looked at once, and a basket staff already saw is never drawn as well. */
  ready(): boolean {
    const s = this.basket(); if (!s || s.state !== "open" || !s.lines.length || this.waiting()) return false; if (this.till.ageNeeded(s.id)) { this.call("age"); return false; }
    const seen = this.helps.some((h) => h.sale === s.id && h.state === "ok" && h.why !== "age" && h.why !== "asked"); if (seen) return true;
    this.drawn ??= this.draw(); const told = this.told(), why = tlLook(s, { draw: this.drawn, new_shopper: this.new_shopper, age: false, ...(told === null || this.bag === null ? {} : { grams: { told, weighed: this.bag } }) }) as SfWhy | null; if (!why || (why === "drawn" && this.helps.some((h) => h.sale === s.id && h.state === "ok"))) return true; this.call(why); return false;
  }
  /** Staff looked, on their own device. A no to an age takes those goods out; a no to anything else keeps the basket for a manager. */
  answer(id: string, yes: boolean, by: string): TlRes {
    const h = this.helps.find((x) => x.id === id), p = this.till.person(by); if (!h || h.state !== "waiting") return selfNo("tl_why_state"); if (!p) return selfNo("tl_why_person");
    if (h.why === "age") { const r = this.till.age(h.sale, yes ? "id_seen" : "refused", by); if (!r.ok) return r; h.state = yes ? "ok" : "refused"; h.by = by; return r; }
    if (!yes) { const r = this.till.hold(h.sale); if (!r.ok) return r; if (this.sale === h.sale) this.sale = null; } h.state = yes ? "ok" : "refused"; h.by = by; return { ok: true, id };
  }
  /** Only what needs no hand on a drawer: a card or a phone. It counts when the provider says so. */
  pay(way: "card" | "mobile_money"): TlRes { const s = this.basket(); if (!s || this.waiting() || (s.state === "open" && !this.ready())) return selfNo("tl_why_state"); return this.till.pay(s.id, way, this.till.due(s.id)); }
  /** The shopper goes away without paying: the basket is kept at the tills, as a held one. */
  leave(): void { const s = this.basket(); if (s?.state === "open" && s.lines.length) this.till.hold(s.id); for (const h of this.helps) if (h.sale === this.sale && h.state === "waiting") h.state = "refused"; this.sale = null; }
}
/** Two self-checkouts of the sample shop where somebody waits, for the staff screens until the shop's own are joined: goods with an age (or a
 *  shopper who asks), and a scale that shows 250 grams too many. */
export function sfSample(shop: TlShop, now: () => number, sku: string, aged: string | null): { n: number; self: LiveSelf }[] {
  return [5, 6].map((n) => { const S = new LiveSelf(new LiveTill(shop, `K${n}`, now), now, () => 9_999, () => 1000); S.begin(); S.scan(sku); if (n === 6) { S.bag = 1250; S.ready(); } else if (aged) { S.scan(aged); S.ready(); } else S.call(); return { n, self: S }; });
}
export const SF_OFF_G = TILL_RULES.self.weight_off_g;
