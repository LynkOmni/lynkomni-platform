/** LynkStock's working stock (enterprise steps 3 and 4b; catalog/requirements.v1.json SD-003, WH-001 and WH-002; rules in
 *  catalog/o2c.v1.json stock and catalog/stock.v1.json). Items are kept by warehouse in whole thousandths of their base unit; money
 *  is whole minor units. Each item keeps one costing method (moving average, FIFO or specific identification) and is tracked by
 *  nothing, lot (with expiry) or serial; stock sits in layers (one per receipt, lot or serial, with its bin) so any lot or serial can
 *  be traced and FIFO and specific costs are exact. Available is on hand less what orders hold; an order line holds what is
 *  available and the rest waits as a backorder, filled first come first served when stock arrives. A delivery takes held units off
 *  hand at its cost and returns that cost so it is posted once; a return in good condition comes back at the cost it left at.
 *  Transfers ship at cost into transit and arrive at the same cost; counts and write-offs move stock only after a second person
 *  approves. Nothing here posts money itself: the caller posts the cost it is given, once, by the record's own number. */
import { mulDiv } from "./books.js";
import { STOCK } from "./stock.generated.js";

export interface Res { ok: boolean; why?: string; id?: string }
export type Costing = typeof STOCK.costing.methods[number];
export type Tracking = typeof STOCK.tracking.kinds[number];
export interface AltUnit { code: string; per: number }
export interface Item { sku: string; name: string; unit: string; units: AltUnit[]; tracking: Tracking; expiry: boolean; costing: Costing; parent: string; attrs: Record<string, string> }
interface Level { onHand: number; value: number; negValue: number }   // thousandths; total value in minor units; value charged on a negative balance
/** One piece of stock: a receipt's quantity (or one lot, or one serial) in a bin, with what it cost. */
export interface Layer { id: string; sku: string; wh: string; bin: string; lot: string; serial: string; expiry: string; qty: number; value: number; day: string; seq: number; ref: string }
export interface Hold { id: string; ref: string; sku: string; wh: string; qty: number; held: number; delivered: number; at: number }
export interface Trace { lot: string; serial: string; qty: number }
export interface Move { id: string; kind: "receive" | "deliver" | "return_good" | "return_damaged" | "adjust" | "sale" | "transfer_out" | "transfer_in" | "count" | "write_off" | "bin_move" | "to_production" | "maintenance" | "landed"; sku: string; wh: string; qty: number; cost: number; ref: string; day: string; picks?: Trace[] }
export interface Warehouse { code: string; name: string; kind: typeof STOCK.warehouses.kinds[number]; bins: { zone: string; bin: string }[] }
export interface Flag { id: string; kind: "negative"; sku: string; wh: string; qty: number; ref: string; day: string; open: boolean }
export interface TransferLine { sku: string; qty: number; value: number; received: number; arrived: number; layers: Layer[] }
export interface Transfer { no: string; from: string; to: string; day: string; by: string; lines: TransferLine[]; state: typeof STOCK.transfers.states[number]; receipts: number }
export interface CountLine { sku: string; lot: string; serial: string; bin: string; expected: number; counted: number | null }
export interface Count { no: string; wh: string; blind: boolean; by: string; day: string; lines: CountLine[]; state: typeof STOCK.counts.states[number]; approvedBy: string; why: string; value: number }
export interface WriteOff { no: string; sku: string; wh: string; lot: string; serial: string; qty: number; reason: typeof STOCK.write_offs.reasons[number]; by: string; day: string; state: "waiting" | "approved" | "rejected"; approvedBy: string; value: number }
export interface StPerson { id: string; role: string }

const stWholeQty = (q: number): boolean => Number.isInteger(q) && q > 0;
const stDay = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);
const stBoss = (p: StPerson | undefined): boolean => !!p && ["owner", "manager"].includes(p.role);

export class LiveStock {
  items: Item[] = []; holds: Hold[] = []; moves: Move[] = []; layers: Layer[] = []; warehouses: Warehouse[] = []; flags: Flag[] = [];
  transfers: Transfer[] = []; counts: Count[] = []; writeOffs: WriteOff[] = [];
  /** The business's policy for issues other than counter sales (catalog/stock.v1.json negative). */
  negative: typeof STOCK.negative.policies[number] = STOCK.negative.default;
  /** The people who may approve counts and write-offs (the business's team); empty means anyone other than the asker. */
  people: readonly StPerson[] = [];
  private levels = new Map<string, Level>(); private n = 0; private seq = 0; private nos: Record<string, number> = {};
  private key = (sku: string, wh: string): string => `${sku}@${wh}`;
  private lvl(sku: string, wh: string): Level { const k = this.key(sku, wh); let l = this.levels.get(k); if (!l) { l = { onHand: 0, value: 0, negValue: 0 }; this.levels.set(k, l); } return l; }
  private nextId(p: string): string { this.n++; return `${p}${this.n}`; }
  private nextNo(series: string): string { this.nos[series] = (this.nos[series] ?? 1000) + 1; return `${series}-${this.nos[series]}`; }
  item = (sku: string): Item | undefined => this.items.find((i) => i.sku === sku);

  // ---- items, units and variants (WH-001) --------------------------------------------------------------------------------------
  addItem(sku: string, name: string, o: { unit?: string; tracking?: Tracking; expiry?: boolean; costing?: Costing; parent?: string; attrs?: Record<string, string> } = {}): Res {
    if (!/^[A-Za-z0-9._-]{1,32}$/.test(sku)) return { ok: false, why: "st_why_sku" };
    if (!name.trim()) return { ok: false, why: "st_why_name" };
    if (this.item(sku)) return { ok: true, id: sku };
    const unit = o.unit ?? "each", tracking = o.tracking ?? "none", costing = o.costing ?? STOCK.costing.default;
    if (!(STOCK.units.base as readonly string[]).includes(unit)) return { ok: false, why: "wh_why_unit" };
    if (!(STOCK.tracking.kinds as readonly string[]).includes(tracking) || !(STOCK.costing.methods as readonly string[]).includes(costing)) return { ok: false, why: "wh_why_method" };
    if (costing === "specific" && tracking === "none") return { ok: false, why: "wh_why_specific" };
    if (o.expiry && tracking !== "lot") return { ok: false, why: "wh_why_expiry_lot" };
    const attrs = o.attrs ?? {}, parent = (o.parent ?? "").trim();
    if (parent) {
      const p = this.item(parent);
      if (!p || p.parent) return { ok: false, why: "wh_why_parent" };
      const keys = Object.keys(attrs).filter((k) => k.trim() && (attrs[k] ?? "").trim());
      if (!keys.length || keys.length > STOCK.variants.max_attributes) return { ok: false, why: "wh_why_attrs" };
      if (this.variants(parent).some((v) => keys.every((k) => v.attrs[k] === attrs[k]) && Object.keys(v.attrs).length === keys.length)) return { ok: false, why: "wh_why_variant_twice" };
      if (this.levelsOf(parent).some((l) => l.onHand)) return { ok: false, why: "wh_why_parent_stock" };
    }
    this.items.push({ sku, name: name.trim(), unit, units: [], tracking, expiry: !!o.expiry, costing, parent, attrs: { ...attrs } });
    return { ok: true, id: sku };
  }
  variants = (parent: string): Item[] => this.items.filter((i) => i.parent === parent);
  /** Another unit holding a whole number of base units (a box of 12); fixed once added. */
  addUnit(sku: string, code: string, per: number): Res {
    const it = this.item(sku);
    if (!it) return { ok: false, why: "st_why_sku" };
    if (!code.trim() || code === it.unit || it.units.some((u) => u.code === code.trim())) return { ok: false, why: "wh_why_unit" };
    if (!Number.isInteger(per) || per < 2) return { ok: false, why: "wh_why_per" };
    it.units.push({ code: code.trim(), per }); return { ok: true };
  }
  /** A quantity typed in one of the item's units, as base thousandths. */
  toBase(sku: string, qty: number, unit?: string): number | null {
    const it = this.item(sku); if (!it || !Number.isInteger(qty)) return null;
    if (!unit || unit === it.unit) return qty;
    const u = it.units.find((x) => x.code === unit); return u ? qty * u.per : null;
  }
  /** The costing method changes only while nothing of the item is on hand or in transit (the valuation never jumps). */
  setCosting(sku: string, costing: Costing): Res {
    const it = this.item(sku);
    if (!it) return { ok: false, why: "st_why_sku" };
    if (!(STOCK.costing.methods as readonly string[]).includes(costing) || (costing === "specific" && it.tracking === "none")) return { ok: false, why: "wh_why_specific" };
    if (this.levelsOf(sku).some((l) => l.onHand) || this.inTransit(sku)) return { ok: false, why: "wh_why_method_stock" };
    it.costing = costing; return { ok: true };
  }
  private levelsOf(sku: string): Level[] { return [...this.levels.entries()].filter(([k]) => k.startsWith(`${sku}@`)).map(([, l]) => l); }

  // ---- warehouses, zones and bins ----------------------------------------------------------------------------------------------
  addWarehouse(code: string, name: string, kind: Warehouse["kind"] = "warehouse"): Res {
    if (!/^[A-Z0-9-]{2,12}$/.test(code)) return { ok: false, why: "wh_why_code" };
    if (!name.trim()) return { ok: false, why: "st_why_name" };
    if (!(STOCK.warehouses.kinds as readonly string[]).includes(kind)) return { ok: false, why: "wh_why_kind" };
    if (this.warehouses.some((w) => w.code === code)) return { ok: false, why: "wh_why_twice" };
    this.warehouses.push({ code, name: name.trim(), kind, bins: [] }); return { ok: true, id: code };
  }
  addBin(wh: string, zone: string, bin: string): Res {
    const w = this.warehouses.find((x) => x.code === wh);
    if (!w) return { ok: false, why: "wh_why_wh" };
    if (!/^[A-Za-z0-9-]{1,16}$/.test(bin) || !zone.trim()) return { ok: false, why: "wh_why_bin" };
    if (w.bins.some((b) => b.bin === bin)) return { ok: false, why: "wh_why_twice" };
    w.bins.push({ zone: zone.trim(), bin }); return { ok: true };
  }
  private binOk(wh: string, bin: string): boolean { const w = this.warehouses.find((x) => x.code === wh); return !bin || (!!w && w.bins.some((b) => b.bin === bin)); }

  // ---- levels ----------------------------------------------------------------------------------------------------------------
  onHand = (sku: string, wh: string): number => this.lvl(sku, wh).onHand;
  held = (sku: string, wh: string): number => this.holds.filter((h) => h.sku === sku && h.wh === wh).reduce((s, h) => s + h.held, 0);
  available = (sku: string, wh: string): number => this.onHand(sku, wh) - this.held(sku, wh) - this.blocked(sku, wh);
  // ---- lots on hold for quality (catalog/making.v1.json quality): on hand and in the books, but nothing can use, move or deliver them
  blocks: { sku: string; wh: string; lot: string; why: string }[] = [];
  isBlocked = (sku: string, wh: string, lot: string): boolean => !!lot && this.blocks.some((b) => b.sku === sku && b.wh === wh && b.lot === lot);
  blocked = (sku: string, wh: string): number => (this.blocks.length ? this.layers.filter((x) => x.sku === sku && x.wh === wh && x.qty > 0 && this.isBlocked(sku, wh, x.lot)).reduce((s, x) => s + x.qty, 0) : 0);
  lotQty = (sku: string, wh: string, lot: string): number => this.layers.filter((x) => x.sku === sku && x.wh === wh && x.lot === lot).reduce((s, x) => s + x.qty, 0);
  /** Puts a lot on hold; refused when an order already holds the units (they are freed there first). */
  blockLot(sku: string, wh: string, lot: string, why: string): Res {
    if (!lot.trim() || !this.lotQty(sku, wh, lot)) return { ok: false, why: "wh_why_lot_short" };
    if (this.isBlocked(sku, wh, lot)) return { ok: true };
    if (this.lotQty(sku, wh, lot) > this.available(sku, wh)) return { ok: false, why: "st_why_more_than_held" };
    this.blocks.push({ sku, wh, lot, why }); return { ok: true };
  }
  freeLot(sku: string, wh: string, lot: string): Res { this.blocks = this.blocks.filter((b) => !(b.sku === sku && b.wh === wh && b.lot === lot)); this.fillBackorders(sku, wh); return { ok: true }; }
  /** Part of a lot becomes its own lot (failed units kept apart); no value changes. */
  splitLot(sku: string, wh: string, lot: string, qty: number, to: string): Res {
    if (!stWholeQty(qty) || !to.trim() || to === lot || qty > this.lotQty(sku, wh, lot)) return { ok: false, why: "wh_why_lot_short" };
    let need = qty;
    for (const x of this.layers.filter((y) => y.sku === sku && y.wh === wh && y.lot === lot && y.qty > 0)) {
      if (!need) break;
      const t = Math.min(need, x.qty); need -= t;
      if (t === x.qty) { x.lot = to; continue; }
      const v = mulDiv(x.value, t, x.qty); x.qty -= t; x.value -= v;
      this.layers.push({ ...x, id: this.nextId("y"), lot: to, qty: t, value: v });
    }
    return { ok: true, id: to };
  }
  /** Material leaves for a production order at its cost (posted once by the caller), never more than is free. */
  toProduction(o: { sku: string; wh: string; qty: number; ref: string; day: string; lot?: string; serials?: string[]; kind?: "to_production" | "maintenance" }): Res & { cost?: number } {
    if (!this.item(o.sku)) return { ok: false, why: "st_why_sku" };
    if (!stWholeQty(o.qty) || o.qty > this.available(o.sku, o.wh)) return { ok: false, why: "st_why_qty" };
    const r = this.issue(o.sku, o.wh, o.qty, o.day, { ...(o.serials ? { serials: o.serials } : {}), ...(o.lot ? { lot: o.lot } : {}) });
    if (!r.ok) return r;
    this.moves.push({ id: this.nextId("m"), kind: o.kind ?? "to_production", sku: o.sku, wh: o.wh, qty: o.qty, cost: r.cost, ref: o.ref, day: o.day, picks: r.picks });
    return { ok: true, cost: r.cost };
  }
  /** Average cost in minor units for one whole unit (1,000 thousandths). */
  avgCost(sku: string, wh: string): number { const l = this.lvl(sku, wh); return l.onHand > 0 ? mulDiv(l.value, 1000, l.onHand) : 0; }
  /** The book value of an item in a warehouse: what its layers hold, less what a sale below nothing has already charged. */
  value = (sku: string, wh: string): number => { const l = this.lvl(sku, wh); return l.value - l.negValue; };
  totalValue = (): number => [...this.levels.values()].reduce((s, l) => s + l.value - l.negValue, 0);
  /** What is in transit (value), for one item or all. */
  inTransit = (sku?: string): number => this.transfers.flatMap((t) => t.lines).filter((l) => !sku || l.sku === sku).reduce((s, l) => s + l.value - l.arrived, 0);
  /** Every place an item is kept, with its quantity and value. */
  stockList(): { sku: string; wh: string; onHand: number; value: number }[] {
    return [...this.levels.entries()].filter(([, l]) => l.onHand || l.value || l.negValue).map(([k, l]) => { const [sku, wh] = k.split("@") as [string, string]; return { sku, wh, onHand: l.onHand, value: l.value - l.negValue }; })
      .sort((a, b) => a.sku.localeCompare(b.sku) || a.wh.localeCompare(b.wh));
  }
  /** The layers of an item in a warehouse in the order they leave: an expired lot never; lots by first expiry; else first received. */
  private order(sku: string, wh: string, today: string): Layer[] {
    return this.layers.filter((x) => x.sku === sku && x.wh === wh && x.qty > 0 && !(x.expiry && x.expiry < today) && !this.isBlocked(sku, wh, x.lot))
      .sort((a, b) => (a.expiry && b.expiry ? a.expiry.localeCompare(b.expiry) : a.expiry ? -1 : b.expiry ? 1 : 0) || a.seq - b.seq);
  }
  /** The layers in the order they leave (for picking, ts/src/floorlive.ts). */
  leaving = (sku: string, wh: string, today: string): readonly Layer[] => this.order(sku, wh, today);
  expired = (today: string): Layer[] => this.layers.filter((x) => x.qty > 0 && x.expiry && x.expiry < today);
  expiringBy = (day: string, today: string): Layer[] => this.layers.filter((x) => x.qty > 0 && x.expiry && x.expiry >= today && x.expiry <= day).sort((a, b) => a.expiry.localeCompare(b.expiry));

  // ---- receiving ---------------------------------------------------------------------------------------------------------------
  /** Stock arrives at a unit cost (per whole unit of the unit typed); a lot item names its lot (and expiry), a serial item one serial
   *  per whole unit. A negative balance is settled first; the difference from what was charged comes back as costDiff to post once.
   *  Backorders waiting for it are filled in the order they were placed. */
  receive(o: { sku: string; wh: string; qty: number; unitCost: number; ref: string; day: string; unit?: string; lot?: string; expiry?: string; serials?: string[]; bin?: string }): Res & { costDiff?: number; cost?: number } {
    const it = this.item(o.sku);
    if (!it) return { ok: false, why: "st_why_sku" };
    if (it.parent === "" && this.variants(it.sku).length) return { ok: false, why: "wh_why_parent_stock" };
    if (!stWholeQty(o.qty) || !Number.isInteger(o.unitCost) || o.unitCost < 0) return { ok: false, why: "st_why_qty" };
    const qty = this.toBase(o.sku, o.qty, o.unit);
    if (qty === null) return { ok: false, why: "wh_why_unit" };
    const bad = this.trackProblem(it, qty, o) ?? (this.binOk(o.wh, o.bin ?? "") ? null : "wh_why_bin");
    if (bad) return { ok: false, why: bad };
    const cost = mulDiv(o.qty, o.unitCost, 1000), l = this.lvl(o.sku, o.wh);
    let costDiff = 0, rest = qty, restCost = cost;
    if (l.onHand < 0) {                                   // stock sold below nothing is settled at the cost that arrives
      const settle = Math.min(qty, -l.onHand), arrived = settle === qty ? cost : mulDiv(cost, settle, qty), charged = settle === -l.onHand ? l.negValue : mulDiv(l.negValue, settle, -l.onHand);
      costDiff = arrived - charged; l.onHand += settle; l.negValue -= charged; rest -= settle; restCost -= arrived;   // the settled units were sold: their cost was charged then, the rest of it now
      const f = this.flags.find((x) => x.open && x.sku === o.sku && x.wh === o.wh); if (f && l.onHand >= 0) f.open = false;
    }
    l.onHand += rest; l.value += restCost;
    if (rest > 0) this.addLayers(it, { ...o, qty: rest, value: restCost });
    this.moves.push({ id: this.nextId("m"), kind: "receive", sku: o.sku, wh: o.wh, qty, cost, ref: o.ref, day: o.day, picks: this.picksOf(o) });
    this.fillBackorders(o.sku, o.wh);
    return { ok: true, cost, ...(costDiff ? { costDiff } : {}) };
  }
  private trackProblem(it: Item, qty: number, o: { lot?: string; expiry?: string; serials?: string[] }): string | null {
    if (it.tracking === "lot" && !(o.lot ?? "").trim()) return "wh_why_lot";
    if (it.expiry && !stDay(o.expiry ?? "")) return "wh_why_expiry";
    if (it.tracking === "serial") {
      const s = (o.serials ?? []).map((x) => x.trim());
      if (qty % 1000 || s.length !== qty / 1000 || s.some((x) => !x)) return "wh_why_serials";
      if (new Set(s).size !== s.length || this.layers.some((x) => x.sku === it.sku && x.qty > 0 && s.includes(x.serial)) || this.transfers.some((t) => t.lines.some((l) => l.sku === it.sku && l.layers.some((y) => y.qty > 0 && s.includes(y.serial))))) return "wh_why_serial_twice";
    }
    return null;
  }
  private picksOf(o: { qty: number; lot?: string; serials?: string[] }): Trace[] | undefined {
    if (o.serials?.length) return o.serials.map((s) => ({ lot: o.lot ?? "", serial: s.trim(), qty: 1000 }));
    return o.lot ? [{ lot: o.lot.trim(), serial: "", qty: o.qty }] : undefined;
  }
  private addLayers(it: Item, o: { sku: string; wh: string; qty: number; value: number; ref: string; day: string; lot?: string; expiry?: string; serials?: string[]; bin?: string }): void {
    this.seq++;
    if (it.tracking === "serial") {
      const s = o.serials ?? [], n = s.length;
      s.forEach((serial, i) => { const v = i === n - 1 ? o.value - mulDiv(o.value, n - 1, n) : mulDiv(o.value, 1, n);   // shares that add up exactly
        this.layers.push({ id: this.nextId("y"), sku: o.sku, wh: o.wh, bin: o.bin ?? "", lot: (o.lot ?? "").trim(), serial: serial.trim(), expiry: o.expiry ?? "", qty: 1000, value: v, day: o.day, seq: this.seq, ref: o.ref }); });
      return;
    }
    this.layers.push({ id: this.nextId("y"), sku: o.sku, wh: o.wh, bin: o.bin ?? "", lot: (o.lot ?? "").trim(), serial: "", expiry: o.expiry ?? "", qty: o.qty, value: o.value, day: o.day, seq: this.seq, ref: o.ref });
  }
  private fillBackorders(sku: string, wh: string): void {
    for (const h of this.holds.filter((x) => x.sku === sku && x.wh === wh).sort((a, b) => a.at - b.at)) {
      const want = h.qty - h.delivered - h.held, can = Math.min(want, this.available(sku, wh));
      if (can > 0) h.held += can;
    }
  }

  // ---- issuing: one way for every exit, by the item's costing method ------------------------------------------------------------
  /** Takes qty off hand and gives back its cost and what lots and serials left. Specific identification needs the named lots or
   *  serials; the others leave in their order (an expired lot never). A shortfall below nothing is refused unless allowed. */
  private issue(sku: string, wh: string, qty: number, day: string, pick: { lot?: string; serials?: string[]; ref?: string; bin?: string } = {}, allowNegative = false): { ok: true; cost: number; picks: Trace[]; taken: Layer[] } | { ok: false; why: string } {
    const it = this.item(sku); if (!it) return { ok: false, why: "st_why_sku" };
    const l = this.lvl(sku, wh), named = (pick.serials ?? []).map((s) => s.trim()).filter(Boolean);
    let pool = this.order(sku, wh, day).filter((x) => !pick.bin || x.bin === pick.bin);
    if (named.length) {
      if (named.length !== qty / 1000 || new Set(named).size !== named.length) return { ok: false, why: "wh_why_serials" };
      pool = named.map((s) => pool.find((x) => x.serial === s)).filter((x): x is Layer => !!x);
      if (pool.length !== named.length) return { ok: false, why: "wh_why_serial_missing" };
    } else if (pick.lot) pool = pool.filter((x) => x.lot === pick.lot!.trim());
    else if (pick.ref) pool = [...pool.filter((x) => x.ref === pick.ref), ...pool.filter((x) => x.ref !== pick.ref)];
    if (it.costing === "specific" && !named.length && !pick.lot && !allowNegative) return { ok: false, why: "wh_why_name_lot" };   // a counter sale never waits
    const fromLayers = Math.min(qty, pool.reduce((s, x) => s + x.qty, 0)), short = qty - fromLayers;
    if (short > 0 && (pick.lot || pick.bin || named.length || !allowNegative)) return { ok: false, why: pick.lot || pick.bin || named.length ? "wh_why_lot_short" : "st_why_qty" };
    // cost of what leaves: moving average from the level, else exactly from the layers taken
    const picks: Trace[] = [], taken: Layer[] = []; let layerCost = 0, need = fromLayers;
    for (const x of pool) {
      if (!need) break;
      const take = Math.min(need, x.qty), v = take === x.qty ? x.value : mulDiv(x.value, take, x.qty);
      x.qty -= take; x.value -= v; layerCost += v; need -= take;
      picks.push({ lot: x.lot, serial: x.serial, qty: take }); taken.push({ ...x, qty: take, value: v });
    }
    const avgPart = it.costing === "average" ? (fromLayers === l.onHand ? l.value : mulDiv(l.value, fromLayers, l.onHand)) : layerCost;
    if (it.costing === "average") this.spreadAverage(sku, wh, l.value - avgPart);   // layers keep the average after the issue
    l.onHand -= fromLayers; l.value -= avgPart;
    let shortCost = 0;
    if (short > 0) {                                      // below nothing: at the last known cost per unit, flagged for a person
      const last = taken[taken.length - 1], unit = last && last.qty ? mulDiv(last.value, 1000, last.qty) : this.lastUnitCost(sku, wh); shortCost = mulDiv(short, unit, 1000);
      l.onHand -= short; l.negValue += shortCost;
    }
    if (taken.length && avgPart !== layerCost) taken[taken.length - 1]!.value += avgPart - layerCost;   // what travels on carries exactly what left
    return { ok: true, cost: avgPart + shortCost, picks, taken };
  }
  /** Under moving average every layer carries the average, so a transfer or count of a lot moves the right value. */
  private spreadAverage(sku: string, wh: string, total: number): void {
    const ls = this.layers.filter((x) => x.sku === sku && x.wh === wh && x.qty > 0), q = ls.reduce((s, x) => s + x.qty, 0);
    let left = total; ls.forEach((x, i) => { const v = i === ls.length - 1 ? left : mulDiv(total, x.qty, q); x.value = v; left -= v; });
  }
  private lastUnitCost(sku: string, wh: string): number {
    const l = this.lvl(sku, wh); if (l.onHand > 0) return mulDiv(l.value, 1000, l.onHand);
    const m = [...this.moves].reverse().find((x) => x.sku === sku && x.qty > 0 && x.cost > 0 && (x.kind === "receive" || x.kind === "transfer_in"));
    return m ? mulDiv(m.cost, 1000, m.qty) : 0;
  }
  private flag(sku: string, wh: string, ref: string, day: string): void {
    const l = this.lvl(sku, wh);
    if (l.onHand < 0 && !this.flags.some((f) => f.open && f.sku === sku && f.wh === wh)) this.flags.push({ id: this.nextId("f"), kind: "negative", sku, wh, qty: -l.onHand, ref, day, open: true });
    else { const f = this.flags.find((x) => x.open && x.sku === sku && x.wh === wh); if (f) f.qty = -l.onHand; }
  }

  // ---- order holds, deliveries, counter sales, returns ---------------------------------------------------------------------------
  /** An order line holds what is available now; the rest is a backorder. */
  hold(o: { ref: string; sku: string; wh: string; qty: number }): Res & { held?: number; backorder?: number } {
    if (!this.item(o.sku)) return { ok: false, why: "st_why_sku" };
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
    this.fillBackorders(h.sku, h.wh);
    return { ok: true };
  }
  /** Delivers held units of a line at the item's cost. Returns the cost to post (once, by the delivery's number). */
  deliver(o: { holdId: string; qty: number; ref: string; day: string; serials?: string[]; lot?: string; bin?: string }): Res & { cost?: number } {
    const h = this.holds.find((x) => x.id === o.holdId);
    if (!h) return { ok: false, why: "st_why_hold" };
    if (this.moves.some((m) => m.kind === "deliver" && m.ref === o.ref && m.sku === h.sku)) return { ok: false, why: "st_why_twice" };
    if (!stWholeQty(o.qty) || o.qty > h.held) return { ok: false, why: "st_why_more_than_held" };
    const r = this.issue(h.sku, h.wh, o.qty, o.day, { ...(o.serials?.length ? { serials: o.serials } : {}), ...(o.lot ? { lot: o.lot } : {}), ...(o.bin ? { bin: o.bin } : {}) }, this.negative === "allow_flag");
    if (!r.ok) return r;
    h.held -= o.qty; h.delivered += o.qty; this.flag(h.sku, h.wh, o.ref, o.day);
    this.moves.push({ id: this.nextId("m"), kind: "deliver", sku: h.sku, wh: h.wh, qty: o.qty, cost: r.cost, ref: o.ref, day: o.day, picks: r.picks });
    return { ok: true, cost: r.cost };
  }
  /** A sale at the counter is never blocked: below nothing it is kept and flagged for a person (catalog/stock.v1.json negative). */
  sell(o: { sku: string; wh: string; qty: number; ref: string; day: string; serials?: string[]; lot?: string }): Res & { cost?: number; flagged?: boolean } {
    if (!this.item(o.sku)) return { ok: false, why: "st_why_sku" };
    if (!stWholeQty(o.qty)) return { ok: false, why: "st_why_qty" };
    if (this.moves.some((m) => m.kind === "sale" && m.ref === o.ref && m.sku === o.sku)) return { ok: false, why: "st_why_twice" };
    let r = this.issue(o.sku, o.wh, o.qty, o.day, { ...(o.serials ? { serials: o.serials } : {}), ...(o.lot ? { lot: o.lot } : {}) }, true);
    if (!r.ok) r = this.issue(o.sku, o.wh, o.qty, o.day, {}, true);       // a named lot or serial not found still never blocks the sale
    if (!r.ok) return r;
    this.moves.push({ id: this.nextId("m"), kind: "sale", sku: o.sku, wh: o.wh, qty: o.qty, cost: r.cost, ref: o.ref, day: o.day, picks: r.picks });
    this.flag(o.sku, o.wh, o.ref, o.day);
    return { ok: true, cost: r.cost, flagged: this.onHand(o.sku, o.wh) < 0 };
  }
  /** What a delivery's units cost per whole unit when they left (for returns at the same cost). */
  deliveredUnitCost(ref: string, sku: string): number | null {
    const m = this.moves.find((x) => x.kind === "deliver" && x.ref === ref && x.sku === sku);
    return m ? mulDiv(m.cost, 1000, m.qty) : null;
  }
  /** Goods sent back to the supplier leave stock at the cost they came in at (the order's price), so the books and the stock agree. */
  sendBack(o: { sku: string; wh: string; qty: number; unitCost: number; ref: string; day: string; from?: string; serials?: string[]; lot?: string }): Res & { cost?: number } {
    if (this.moves.some((m) => m.kind === "adjust" && m.ref === o.ref && m.sku === o.sku)) return { ok: false, why: "st_why_twice" };
    if (!stWholeQty(o.qty) || o.qty > this.available(o.sku, o.wh)) return { ok: false, why: "st_why_qty" };
    const it = this.item(o.sku)!, cost = mulDiv(o.qty, o.unitCost, 1000), l = this.lvl(o.sku, o.wh);
    const r = this.issue(o.sku, o.wh, o.qty, o.day, { ...(o.serials ? { serials: o.serials } : {}), ...(o.lot ? { lot: o.lot } : {}), ...(o.from ? { ref: o.from } : {}) });
    if (!r.ok) return r;
    // the order's price is what leaves; under average the level takes the difference so stock and the books keep agreeing
    l.value += r.cost - cost;
    if (it.costing === "average") this.spreadAverage(o.sku, o.wh, l.value);
    else if (r.cost !== cost) { const next = this.order(o.sku, o.wh, o.day)[0]; if (next) next.value += r.cost - cost; }
    this.moves.push({ id: this.nextId("m"), kind: "adjust", sku: o.sku, wh: o.wh, qty: -o.qty, cost: -cost, ref: o.ref, day: o.day, picks: r.picks });
    return { ok: true, cost };
  }
  /** Goods come back. Good condition goes on hand at the cost it left at (returned to post back); damaged stays off hand. */
  returnIn(o: { sku: string; wh: string; qty: number; unitCost: number; condition: "good" | "damaged"; ref: string; day: string; lot?: string; expiry?: string; serials?: string[] }): Res & { cost?: number } {
    if (this.moves.some((m) => m.kind.startsWith("return") && m.ref === o.ref && m.sku === o.sku)) return { ok: false, why: "st_why_twice" };
    if (!stWholeQty(o.qty)) return { ok: false, why: "st_why_qty" };
    const it = this.item(o.sku); if (!it) return { ok: false, why: "st_why_sku" };
    const cost = mulDiv(o.qty, o.unitCost, 1000);
    if (o.condition === "good") {
      const l = this.lvl(o.sku, o.wh); l.onHand += o.qty; l.value += cost;
      this.addLayers(it, { sku: o.sku, wh: o.wh, qty: o.qty, value: cost, ref: o.ref, day: o.day, lot: o.lot ?? (it.tracking === "lot" ? o.ref : ""), ...(o.expiry ? { expiry: o.expiry } : {}), serials: it.tracking === "serial" ? (o.serials ?? []) : [] });
      this.fillBackorders(o.sku, o.wh);
    }
    this.moves.push({ id: this.nextId("m"), kind: o.condition === "good" ? "return_good" : "return_damaged", sku: o.sku, wh: o.wh, qty: o.qty, cost: o.condition === "good" ? cost : 0, ref: o.ref, day: o.day });
    return { ok: true, cost: o.condition === "good" ? cost : 0 };
  }
  /** Moves stock between bins of one warehouse: no value changes. */
  moveBin(o: { sku: string; wh: string; from: string; to: string; qty: number; lot?: string; serial?: string; day: string }): Res {
    if (!this.binOk(o.wh, o.to) || !o.to) return { ok: false, why: "wh_why_bin" };
    if (!stWholeQty(o.qty)) return { ok: false, why: "st_why_qty" };
    let need = o.qty;
    const pool = this.layers.filter((x) => x.sku === o.sku && x.wh === o.wh && x.bin === o.from && x.qty > 0 && (!o.lot || x.lot === o.lot) && (!o.serial || x.serial === o.serial));
    if (pool.reduce((s, x) => s + x.qty, 0) < need) return { ok: false, why: "wh_why_lot_short" };
    for (const x of pool) {
      if (!need) break;
      if (x.qty <= need) { x.bin = o.to; need -= x.qty; continue; }
      const v = mulDiv(x.value, need, x.qty); x.qty -= need; x.value -= v;
      this.layers.push({ ...x, id: this.nextId("y"), bin: o.to, qty: need, value: v }); need = 0;
    }
    this.moves.push({ id: this.nextId("m"), kind: "bin_move", sku: o.sku, wh: o.wh, qty: o.qty, cost: 0, ref: `${o.from}>${o.to}`, day: o.day });
    return { ok: true };
  }

  /** A cost that arrives after the goods (freight, duty; catalog/supply.v1.json landed) joins the receipt it belongs to: the share of
   *  the units still here raises their value, the share of the units already gone is given back to post as cost of goods. */
  addCost(o: { ref: string; sku: string; amount: number; day: string; by: string }): Res & { kept?: number; gone?: number } {
    const got = this.moves.filter((m) => m.kind === "receive" && m.ref === o.ref && m.sku === o.sku).reduce((s, m) => s + m.qty, 0);
    if (!got) return { ok: false, why: "st_why_sku" };
    if (!Number.isInteger(o.amount) || !o.amount) return { ok: false, why: "acl_why_amount" };
    if (this.transfers.some((t) => t.lines.some((l) => l.sku === o.sku && l.layers.some((y) => y.qty > 0 && y.ref === o.ref)))) return { ok: false, why: "sn_why_transit" };
    const here = this.layers.filter((x) => x.sku === o.sku && x.ref === o.ref && x.qty > 0), left = here.reduce((s, x) => s + x.qty, 0), kept = left === got ? o.amount : mulDiv(o.amount, left, got);
    let done = 0, seen = 0; const whs = new Set<string>();
    for (const x of here) { seen += x.qty; const v = mulDiv(kept, seen, left) - done; done += v; x.value += v; this.lvl(x.sku, x.wh).value += v; whs.add(x.wh); }
    if (this.item(o.sku)!.costing === "average") for (const w of whs) this.spreadAverage(o.sku, w, this.lvl(o.sku, w).value);
    this.moves.push({ id: this.nextId("m"), kind: "landed", sku: o.sku, wh: [...whs][0] ?? "", qty: 0, cost: kept, ref: o.ref, day: o.day });
    return { ok: true, kept, gone: o.amount - kept };
  }

  // ---- transfers between warehouses (WH-001) ------------------------------------------------------------------------------------
  /** Ships stock at cost into transit; returns the value to post (stock to stock in transit, once by the transfer's number). */
  ship(o: { from: string; to: string; day: string; lines: { sku: string; qty: number; lot?: string; serials?: string[] }[] }, by: string): Res & { value?: number } {
    if (!o.from || !o.to || o.from === o.to) return { ok: false, why: "wh_why_same" };
    if (!o.lines.length) return { ok: false, why: "so_why_lines" };
    for (const x of o.lines) { if (!this.item(x.sku)) return { ok: false, why: "st_why_sku" }; if (!stWholeQty(x.qty) || x.qty > this.available(x.sku, o.from)) return { ok: false, why: "st_why_qty" }; }
    const lines: TransferLine[] = [];
    for (const x of o.lines) {
      const r = this.issue(x.sku, o.from, x.qty, o.day, { ...(x.lot ? { lot: x.lot } : {}), ...(x.serials ? { serials: x.serials } : {}) });
      if (!r.ok) { this.undoLines(lines, o.from); return r; }
      // the layers that left, with the cost they carried, travel and arrive as they were (lots, serials, expiry and receipt order)
      const gone: Layer[] = r.taken.map((g) => ({ ...g }));
      lines.push({ sku: x.sku, qty: x.qty, value: r.cost, received: 0, arrived: 0, layers: gone });
      this.moves.push({ id: this.nextId("m"), kind: "transfer_out", sku: x.sku, wh: o.from, qty: -x.qty, cost: -r.cost, ref: "", day: o.day, picks: r.picks });
    }
    const no = this.nextNo("TRF");
    this.moves.filter((m) => m.kind === "transfer_out" && m.ref === "").forEach((m) => { m.ref = no; });
    this.transfers.push({ no, from: o.from, to: o.to, day: o.day, by, lines, state: "shipped", receipts: 0 });
    return { ok: true, id: no, value: lines.reduce((s, l) => s + l.value, 0) };
  }
  private undoLines(lines: TransferLine[], wh: string): void {
    for (const l of lines) { const lv = this.lvl(l.sku, wh); lv.onHand += l.qty; lv.value += l.value; for (const y of l.layers) this.layers.push({ ...y, id: this.nextId("y"), wh }); }
    this.moves = this.moves.filter((m) => !(m.kind === "transfer_out" && m.ref === ""));
  }
  transfer = (no: string): Transfer | undefined => this.transfers.find((t) => t.no === no);
  /** Receives (all or part of) a transfer at the cost that left; returns the value to post back from transit (once by its own ref). */
  receiveTransfer(no: string, lines: { line: number; qty: number }[], day: string, bin = ""): Res & { value?: number } {
    const t = this.transfer(no);
    if (!t || t.state === "received" || t.state === "closed") return { ok: false, why: "acl_why_state" };
    if (!this.binOk(t.to, bin)) return { ok: false, why: "wh_why_bin" };
    for (const x of lines) { const l = t.lines[x.line]; if (!l || !stWholeQty(x.qty) || l.received + x.qty > l.qty) return { ok: false, why: "pr_why_more_than_ordered" }; }
    let value = 0;
    for (const x of lines) {
      const l = t.lines[x.line]!, lv = this.lvl(l.sku, t.to), it = this.item(l.sku)!;
      let need = x.qty, v = 0;
      for (const y of l.layers) {
        if (!need || !y.qty) continue;
        const take = Math.min(need, y.qty), part = take === y.qty ? y.value : mulDiv(y.value, take, y.qty);
        y.qty -= take; y.value -= part; need -= take; v += part;
        this.layers.push({ ...y, id: this.nextId("y"), wh: t.to, bin, qty: take, value: part });
      }
      l.received += x.qty; l.arrived += v; lv.onHand += x.qty; lv.value += v; value += v;
      if (it.costing === "average") this.spreadAverage(l.sku, t.to, lv.value);
      this.moves.push({ id: this.nextId("m"), kind: "transfer_in", sku: l.sku, wh: t.to, qty: x.qty, cost: v, ref: no, day });
      this.fillBackorders(l.sku, t.to);
    }
    t.state = t.lines.every((l) => l.received === l.qty) ? "received" : "part_received";
    t.receipts += 1;
    return { ok: true, id: `${no}/${t.receipts}`, value };
  }

  /** What never arrived is settled: a person other than the shipper closes the transfer, and the value still in transit is
   *  returned to post from stock in transit (1210) to stock count differences (5010), once by the transfer's number. */
  closeTransfer(no: string, by: string): Res & { value?: number } {
    const t = this.transfer(no);
    if (!t || !["shipped", "part_received"].includes(t.state)) return { ok: false, why: "acl_why_state" };
    const bad = this.mayApprove(by, t.by); if (bad) return { ok: false, why: bad };
    let value = 0;
    for (const l of t.lines) { value += l.value - l.arrived; l.arrived = l.value; for (const y of l.layers) { y.qty = 0; y.value = 0; } }
    t.state = "closed";
    return { ok: true, id: no, value };
  }

  // ---- counts and write-offs: a second person approves before stock moves -------------------------------------------------------
  private mayApprove(by: string, asker: string): string | null {
    if (by === asker) return "so_why_own";
    if (this.people.length && !stBoss(this.people.find((p) => p.id === by))) return "so_why_role";
    return null;
  }
  /** Starts a count of a warehouse (or some of its items): what the books expect now, by lot, serial and bin. */
  startCount(o: { wh: string; skus?: string[]; blind?: boolean; day: string }, by: string): Res {
    if (this.counts.some((c) => c.wh === o.wh && ["counting", "submitted"].includes(c.state))) return { ok: false, why: "wh_why_count_open" };
    const lines: CountLine[] = [];
    const skus = o.skus?.length ? o.skus : [...new Set(this.layers.filter((x) => x.wh === o.wh && x.qty > 0).map((x) => x.sku))];
    for (const sku of skus) {
      if (!this.item(sku)) return { ok: false, why: "st_why_sku" };
      const ls = this.layers.filter((x) => x.sku === sku && x.wh === o.wh && x.qty > 0), seen = new Map<string, CountLine>();
      for (const x of ls) { const k = `${x.lot}|${x.serial}|${x.bin}`, c = seen.get(k); if (c) c.expected += x.qty; else seen.set(k, { sku, lot: x.lot, serial: x.serial, bin: x.bin, expected: x.qty, counted: null }); }
      if (!seen.size) seen.set("||", { sku, lot: "", serial: "", bin: "", expected: Math.max(0, this.onHand(sku, o.wh)), counted: null });
      lines.push(...seen.values());
    }
    if (!lines.length) return { ok: false, why: "so_why_lines" };
    const no = this.nextNo("CNT");
    this.counts.push({ no, wh: o.wh, blind: !!o.blind, by, day: o.day, lines, state: "counting", approvedBy: "", why: "", value: 0 });
    return { ok: true, id: no };
  }
  count = (no: string): Count | undefined => this.counts.find((c) => c.no === no);
  /** Types what is there for a line of the count, by the person counting. */
  enterCount(no: string, line: number, qty: number, by: string): Res {
    const c = this.count(no), l = c?.lines[line];
    if (!c || !l || c.state !== "counting") return { ok: false, why: "acl_why_state" };
    if (c.by !== by) return { ok: false, why: "wh_why_counter" };
    if (!Number.isInteger(qty) || qty < 0 || (l.serial && qty !== 0 && qty !== 1000)) return { ok: false, why: "st_why_qty" };
    l.counted = qty; return { ok: true };
  }
  /** Something found that the count did not list (another lot, a serial, a bin): added by the person counting. */
  addCountLine(no: string, o: { sku: string; lot?: string; serial?: string; bin?: string; qty: number }, by: string): Res {
    const c = this.count(no), it = this.item(o.sku);
    if (!c || c.state !== "counting") return { ok: false, why: "acl_why_state" };
    if (c.by !== by) return { ok: false, why: "wh_why_counter" };
    if (!it) return { ok: false, why: "st_why_sku" };
    const lot = (o.lot ?? "").trim(), serial = (o.serial ?? "").trim(), bin = (o.bin ?? "").trim();
    if ((it.tracking === "lot" && !lot) || (it.tracking === "serial" && (!serial || o.qty !== 1000)) || !this.binOk(c.wh, bin)) return { ok: false, why: it.tracking === "serial" ? "wh_why_serials" : it.tracking === "lot" ? "wh_why_lot" : "wh_why_bin" };
    if (!Number.isInteger(o.qty) || o.qty < 0) return { ok: false, why: "st_why_qty" };
    if (c.lines.some((l) => l.sku === o.sku && l.lot === lot && l.serial === serial && l.bin === bin)) return { ok: false, why: "wh_why_twice" };
    c.lines.push({ sku: o.sku, lot, serial, bin, expected: 0, counted: o.qty }); return { ok: true };
  }
  submitCount(no: string, by: string): Res {
    const c = this.count(no);
    if (!c || c.state !== "counting" || c.by !== by) return { ok: false, why: "acl_why_state" };
    if (c.lines.some((l) => l.counted === null)) return { ok: false, why: "wh_why_count_missing" };
    c.state = "submitted"; return { ok: true };
  }
  /** What the count found, line by line (counted less expected), and its value at cost. */
  countDiff(no: string): { line: number; sku: string; lot: string; serial: string; bin: string; diff: number; value: number }[] {
    const c = this.count(no); if (!c) return [];
    return c.lines.map((l, i) => { const diff = (l.counted ?? l.expected) - l.expected; return { line: i, sku: l.sku, lot: l.lot, serial: l.serial, bin: l.bin, diff, value: this.costOfDiff(l.sku, c.wh, l, diff) }; }).filter((x) => x.diff);
  }
  private costOfDiff(sku: string, wh: string, l: { lot: string; serial: string; bin: string }, diff: number): number {
    if (!diff) return 0;
    const it = this.item(sku)!, lv = this.lvl(sku, wh);
    if (diff < 0) {
      if (it.costing === "average") return -(lv.onHand > 0 ? mulDiv(lv.value, -diff, lv.onHand) : 0);
      const ls = this.layers.filter((x) => x.sku === sku && x.wh === wh && x.qty > 0 && x.lot === l.lot && x.serial === l.serial && x.bin === l.bin).sort((a, b) => a.seq - b.seq);
      let need = -diff, v = 0; for (const x of ls) { if (!need) break; const t = Math.min(need, x.qty); v += t === x.qty ? x.value : mulDiv(x.value, t, x.qty); need -= t; }
      return -v;
    }
    return mulDiv(diff, this.lastUnitCost(sku, wh), 1000);
  }
  /** A person other than the counter approves: each difference moves stock at cost; returns the total value to post to 5010
   *  (positive for a surplus, negative for a shortage), once by the count's number. */
  approveCount(no: string, by: string): Res & { value?: number } {
    const c = this.count(no);
    if (!c || c.state !== "submitted") return { ok: false, why: "acl_why_state" };
    const bad = this.mayApprove(by, c.by); if (bad) return { ok: false, why: bad };
    let total = 0;
    for (const d of this.countDiff(no)) {
      const it = this.item(d.sku)!, lv = this.lvl(d.sku, c.wh);
      if (d.diff < 0) {
        let need = -d.diff;
        for (const x of this.layers.filter((y) => y.sku === d.sku && y.wh === c.wh && y.qty > 0 && y.lot === d.lot && y.serial === d.serial && y.bin === d.bin).sort((a, b) => a.seq - b.seq)) {
          if (!need) break; const t = Math.min(need, x.qty), v = t === x.qty ? x.value : mulDiv(x.value, t, x.qty); x.qty -= t; x.value -= v; need -= t;
        }
        lv.onHand += d.diff; lv.value += d.value;
        if (it.costing === "average") this.spreadAverage(d.sku, c.wh, lv.value);
      } else {
        lv.onHand += d.diff; lv.value += d.value;
        this.addLayers(it, { sku: d.sku, wh: c.wh, qty: d.diff, value: d.value, ref: no, day: c.day, lot: d.lot, bin: d.bin, serials: d.serial ? [d.serial] : [] });
        this.fillBackorders(d.sku, c.wh);
      }
      total += d.value;
      this.moves.push({ id: this.nextId("m"), kind: "count", sku: d.sku, wh: c.wh, qty: d.diff, cost: d.value, ref: no, day: c.day, ...(d.lot || d.serial ? { picks: [{ lot: d.lot, serial: d.serial, qty: Math.abs(d.diff) }] } : {}) });
    }
    c.state = "approved"; c.approvedBy = by; c.value = total;
    return { ok: true, id: no, value: total };
  }
  rejectCount(no: string, by: string, why: string): Res {
    const c = this.count(no);
    if (!c || c.state !== "submitted") return { ok: false, why: "acl_why_state" };
    const bad = this.mayApprove(by, c.by) ?? (why.trim() ? null : "so_why_reason"); if (bad) return { ok: false, why: bad };
    c.state = "rejected"; c.approvedBy = by; c.why = why.trim(); return { ok: true };
  }
  /** Asks to write stock off (expired, damaged, lost, other); it waits for a second person. */
  askWriteOff(o: { sku: string; wh: string; qty: number; reason: WriteOff["reason"]; lot?: string; serial?: string; day: string }, by: string): Res {
    if (!this.item(o.sku)) return { ok: false, why: "st_why_sku" };
    if (!(STOCK.write_offs.reasons as readonly string[]).includes(o.reason)) return { ok: false, why: "so_why_reason" };
    const have = this.layers.filter((x) => x.sku === o.sku && x.wh === o.wh && x.qty > 0 && (!o.lot || x.lot === o.lot) && (!o.serial || x.serial === o.serial)).reduce((s, x) => s + x.qty, 0);
    if (!stWholeQty(o.qty) || o.qty > have) return { ok: false, why: "st_why_qty" };
    const no = this.nextNo("WO");
    this.writeOffs.push({ no, sku: o.sku, wh: o.wh, lot: o.lot ?? "", serial: o.serial ?? "", qty: o.qty, reason: o.reason, by, day: o.day, state: "waiting", approvedBy: "", value: 0 });
    return { ok: true, id: no };
  }
  /** Approves a write-off: the stock leaves at cost (expired lots included); returns the value to post to 5010 once. */
  approveWriteOff(no: string, by: string): Res & { value?: number } {
    const w = this.writeOffs.find((x) => x.no === no);
    if (!w || w.state !== "waiting") return { ok: false, why: "acl_why_state" };
    const bad = this.mayApprove(by, w.by); if (bad) return { ok: false, why: bad };
    const it = this.item(w.sku)!, lv = this.lvl(w.sku, w.wh);
    const pool = this.layers.filter((x) => x.sku === w.sku && x.wh === w.wh && x.qty > 0 && (!w.lot || x.lot === w.lot) && (!w.serial || x.serial === w.serial)).sort((a, b) => a.seq - b.seq);
    if (pool.reduce((s, x) => s + x.qty, 0) < w.qty) return { ok: false, why: "st_why_qty" };
    let need = w.qty, v = 0;
    const avg = it.costing === "average" ? (w.qty === lv.onHand ? lv.value : mulDiv(lv.value, w.qty, lv.onHand)) : null;
    for (const x of pool) { if (!need) break; const t = Math.min(need, x.qty), part = t === x.qty ? x.value : mulDiv(x.value, t, x.qty); x.qty -= t; x.value -= part; v += part; need -= t; }
    const value = avg ?? v;
    lv.onHand -= w.qty; lv.value -= value;
    if (it.costing === "average") this.spreadAverage(w.sku, w.wh, lv.value);
    w.state = "approved"; w.approvedBy = by; w.value = value;
    this.moves.push({ id: this.nextId("m"), kind: "write_off", sku: w.sku, wh: w.wh, qty: -w.qty, cost: -value, ref: no, day: w.day, ...(w.lot || w.serial ? { picks: [{ lot: w.lot, serial: w.serial, qty: w.qty }] } : {}) });
    return { ok: true, id: no, value };
  }
  rejectWriteOff(no: string, by: string): Res {
    const w = this.writeOffs.find((x) => x.no === no);
    if (!w || w.state !== "waiting") return { ok: false, why: "acl_why_state" };
    const bad = this.mayApprove(by, w.by); if (bad) return { ok: false, why: bad };
    w.state = "rejected"; w.approvedBy = by; return { ok: true };
  }

  // ---- tracing and agreeing with the books (WH-002) -----------------------------------------------------------------------------
  /** Every move that carried a lot or serial, oldest first. */
  trace(code: string): Move[] { const c = code.trim(); return c ? this.moves.filter((m) => m.picks?.some((p) => p.lot === c || p.serial === c)) : []; }
  /** Quantity and value by item and warehouse against the books: stock (1200) and in transit (1210). */
  reconcile(books: { stock: number; transit: number }): { stock: number; transit: number; stockAgrees: boolean; transitAgrees: boolean; layersAgree: boolean } {
    const stock = this.totalValue(), transit = this.inTransit();
    const layersAgree = [...this.levels.entries()].every(([k, l]) => {
      const [sku, wh] = k.split("@") as [string, string];
      const ls = this.layers.filter((x) => x.sku === sku && x.wh === wh && x.qty > 0);
      return l.onHand < 0 || (ls.reduce((s, x) => s + x.qty, 0) === l.onHand && ls.reduce((s, x) => s + x.value, 0) === l.value);
    });
    return { stock, transit, stockAgrees: stock === books.stock, transitAgrees: transit === books.transit, layersAgree };
  }
}
