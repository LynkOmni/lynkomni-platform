/** LynkStock's working stock for order to cash (enterprise step 3; catalog/requirements.v1.json SD-003; rules in catalog/o2c.v1.json
 *  stock). Items are kept by warehouse in whole thousandths; cost is the moving average in minor units per whole unit. Available is on
 *  hand less what orders hold; an order line holds what is available and the rest waits as a backorder, filled first come first
 *  served when stock arrives. A delivery takes held units off hand at the average cost and returns that cost so it is posted once;
 *  a return in good condition comes back at the cost it left at. Each delivery and return is kept by its own number, so the same
 *  one is never taken twice. Nothing here posts money itself: the caller posts the cost it is given, once. */
import { mulDiv } from "./books.js";

export interface Res { ok: boolean; why?: string; id?: string }
export interface Item { sku: string; name: string }
interface Level { onHand: number; value: number }   // thousandths; total value in minor units
export interface Hold { id: string; ref: string; sku: string; wh: string; qty: number; held: number; delivered: number; at: number }
export interface Move { id: string; kind: "receive" | "deliver" | "return_good" | "return_damaged" | "adjust"; sku: string; wh: string; qty: number; cost: number; ref: string; day: string }

const stWholeQty = (q: number): boolean => Number.isInteger(q) && q > 0;

export class LiveStock {
  items: Item[] = []; holds: Hold[] = []; moves: Move[] = [];
  private levels = new Map<string, Level>(); private n = 0;
  private key = (sku: string, wh: string): string => `${sku}@${wh}`;
  private lvl(sku: string, wh: string): Level { const k = this.key(sku, wh); let l = this.levels.get(k); if (!l) { l = { onHand: 0, value: 0 }; this.levels.set(k, l); } return l; }
  private nextId(p: string): string { this.n++; return `${p}${this.n}`; }

  addItem(sku: string, name: string): Res {
    if (!/^[A-Za-z0-9._-]{1,32}$/.test(sku)) return { ok: false, why: "st_why_sku" };
    if (!name.trim()) return { ok: false, why: "st_why_name" };
    if (this.items.some((i) => i.sku === sku)) return { ok: true, id: sku };
    this.items.push({ sku, name: name.trim() }); return { ok: true, id: sku };
  }
  onHand = (sku: string, wh: string): number => this.lvl(sku, wh).onHand;
  held = (sku: string, wh: string): number => this.holds.filter((h) => h.sku === sku && h.wh === wh).reduce((s, h) => s + h.held, 0);
  available = (sku: string, wh: string): number => this.onHand(sku, wh) - this.held(sku, wh);
  /** Average cost in minor units for one whole unit (1,000 thousandths). */
  avgCost(sku: string, wh: string): number { const l = this.lvl(sku, wh); return l.onHand ? mulDiv(l.value, 1000, l.onHand) : 0; }
  value = (sku: string, wh: string): number => this.lvl(sku, wh).value;
  totalValue = (): number => [...this.levels.values()].reduce((s, l) => s + l.value, 0);

  /** Stock arrives at a unit cost; backorders waiting for it are filled in the order they were placed. */
  receive(o: { sku: string; wh: string; qty: number; unitCost: number; ref: string; day: string }): Res {
    if (!this.items.some((i) => i.sku === o.sku)) return { ok: false, why: "st_why_sku" };
    if (!stWholeQty(o.qty) || !Number.isInteger(o.unitCost) || o.unitCost < 0) return { ok: false, why: "st_why_qty" };
    const l = this.lvl(o.sku, o.wh), cost = mulDiv(o.qty, o.unitCost, 1000);
    l.onHand += o.qty; l.value += cost;
    this.moves.push({ id: this.nextId("m"), kind: "receive", sku: o.sku, wh: o.wh, qty: o.qty, cost, ref: o.ref, day: o.day });
    this.fillBackorders(o.sku, o.wh);
    return { ok: true };
  }
  private fillBackorders(sku: string, wh: string): void {
    for (const h of this.holds.filter((x) => x.sku === sku && x.wh === wh).sort((a, b) => a.at - b.at)) {
      const want = h.qty - h.delivered - h.held, can = Math.min(want, this.available(sku, wh));
      if (can > 0) h.held += can;
    }
  }
  /** An order line holds what is available now; the rest is a backorder. */
  hold(o: { ref: string; sku: string; wh: string; qty: number }): Res & { held?: number; backorder?: number } {
    if (!this.items.some((i) => i.sku === o.sku)) return { ok: false, why: "st_why_sku" };
    if (!stWholeQty(o.qty)) return { ok: false, why: "st_why_qty" };
    const held = Math.max(0, Math.min(o.qty, this.available(o.sku, o.wh))), id = this.nextId("h");
    this.holds.push({ id, ref: o.ref, sku: o.sku, wh: o.wh, qty: o.qty, held, delivered: 0, at: this.n });
    return { ok: true, id, held, backorder: o.qty - held };
  }
  backorder = (h: Hold): number => h.qty - h.delivered - h.held;
  /** Gives back what a cancelled line still holds; anything waiting stops waiting. */
  release(holdId: string): Res {
    const h = this.holds.find((x) => x.id === holdId);
    if (!h) return { ok: false, why: "st_why_hold" };
    h.held = 0; h.qty = h.delivered;
    this.fillOthers(h.sku, h.wh);
    return { ok: true };
  }
  private fillOthers(sku: string, wh: string): void { this.fillBackorders(sku, wh); }
  /** Delivers held units of a line: off hand at the average cost. Returns the cost to post (once, by the delivery's number). */
  deliver(o: { holdId: string; qty: number; ref: string; day: string }): Res & { cost?: number } {
    const h = this.holds.find((x) => x.id === o.holdId);
    if (!h) return { ok: false, why: "st_why_hold" };
    if (this.moves.some((m) => m.kind === "deliver" && m.ref === o.ref && m.sku === h.sku)) return { ok: false, why: "st_why_twice" };
    if (!stWholeQty(o.qty) || o.qty > h.held) return { ok: false, why: "st_why_more_than_held" };
    const l = this.lvl(h.sku, h.wh), cost = o.qty === l.onHand ? l.value : mulDiv(l.value, o.qty, l.onHand);
    l.onHand -= o.qty; l.value -= cost; h.held -= o.qty; h.delivered += o.qty;
    this.moves.push({ id: this.nextId("m"), kind: "deliver", sku: h.sku, wh: h.wh, qty: o.qty, cost, ref: o.ref, day: o.day });
    return { ok: true, cost };
  }
  /** What a delivery's units cost per whole unit when they left (for returns at the same cost). */
  deliveredUnitCost(ref: string, sku: string): number | null {
    const m = this.moves.find((x) => x.kind === "deliver" && x.ref === ref && x.sku === sku);
    return m ? mulDiv(m.cost, 1000, m.qty) : null;
  }
  /** Goods sent back to the supplier leave stock at the cost they came in at (the order's price), so the books and the stock agree. */
  sendBack(o: { sku: string; wh: string; qty: number; unitCost: number; ref: string; day: string }): Res & { cost?: number } {
    if (this.moves.some((m) => m.kind === "adjust" && m.ref === o.ref && m.sku === o.sku)) return { ok: false, why: "st_why_twice" };
    if (!stWholeQty(o.qty) || o.qty > this.available(o.sku, o.wh)) return { ok: false, why: "st_why_qty" };
    const l = this.lvl(o.sku, o.wh), cost = mulDiv(o.qty, o.unitCost, 1000);
    l.onHand -= o.qty; l.value -= cost;
    this.moves.push({ id: this.nextId("m"), kind: "adjust", sku: o.sku, wh: o.wh, qty: -o.qty, cost: -cost, ref: o.ref, day: o.day });
    return { ok: true, cost };
  }
  /** Goods come back. Good condition goes on hand at the cost it left at (returned to post back); damaged stays off hand. */
  returnIn(o: { sku: string; wh: string; qty: number; unitCost: number; condition: "good" | "damaged"; ref: string; day: string }): Res & { cost?: number } {
    if (this.moves.some((m) => m.kind.startsWith("return") && m.ref === o.ref && m.sku === o.sku)) return { ok: false, why: "st_why_twice" };
    if (!stWholeQty(o.qty)) return { ok: false, why: "st_why_qty" };
    const cost = mulDiv(o.qty, o.unitCost, 1000);
    if (o.condition === "good") { const l = this.lvl(o.sku, o.wh); l.onHand += o.qty; l.value += cost; this.fillBackorders(o.sku, o.wh); }
    this.moves.push({ id: this.nextId("m"), kind: o.condition === "good" ? "return_good" : "return_damaged", sku: o.sku, wh: o.wh, qty: o.qty, cost: o.condition === "good" ? cost : 0, ref: o.ref, day: o.day });
    return { ok: true, cost: o.condition === "good" ? cost : 0 };
  }
}
