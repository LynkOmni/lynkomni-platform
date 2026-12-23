/** LynkStock's supply planning and landed cost (enterprise step 11, Johnny's STK-02; PLN-001 and PLN-002; rules in
 *  catalog/supply.v1.json planning and landed). One run nets every item at every warehouse, products before their parts, into planned
 *  orders and messages; it orders nothing until an owner or manager releases a line. Freight, duty and other import costs are agreed,
 *  compared with the bill and, once the bill is approved, shared over the receipts they belong to. Works on LynkStock's own stock;
 *  orders, buying, making and LynkAcc's books are doors handed in. */
import { SUPPLY } from "./supply.generated.js";
import { mulDiv } from "./books.js";
import type { LiveStock } from "./stocklive.js";
import type { LiveProcure } from "./p2plive.js";
import type { LiveMaking } from "./makinglive.js";
import type { LiveSales } from "./saleslive.js";
import type { LiveBooks } from "./acclive.js";

const SN_PL = SUPPLY.planning, SN_LN = SUPPLY.landed;
export type PlRule = (typeof SN_PL.lot_rules)[number];
export type PlMsg = (typeof SN_PL.messages)[number];
export type LnKind = (typeof SN_LN.kinds)[number];
export type LnBasis = (typeof SN_LN.bases)[number];
export interface PlRes { ok: boolean; why?: string; id?: string; value?: number }
export interface PlPerson { id: string; role: string }
/** How an item is supplied at a warehouse. size: the fixed quantity, or the multiple; days: how far one order looks ahead. */
export interface PlSetting { sku: string; wh: string; source: "buy" | "make"; lead: number; safety: number; rule: PlRule; size: number; days: number; supplier: string; price: number }
export interface PlNeed { sku: string; wh: string; day: string; qty: number; ref: string }
export interface PlSupply { ref: string; sku: string; wh: string; day: string; qty: number }
export interface PlForecast { sku: string; wh: string; month: string; qty: number; from: "history" | "typed"; reason: string; by: string }
export interface PlLine { id: string; sku: string; wh: string; source: "buy" | "make"; qty: number; need: string; start: string; short: number; late: boolean; pegs: string[]; order: string }
export interface PlNote { kind: PlMsg; sku: string; wh: string; ref: string; day: string; to: string }
export interface PlRun { id: string; day: string; by: string; lines: PlLine[]; notes: PlNote[]; print: string }
/** Where the plan reads what is open. */
export interface PlDoors { needs(): PlNeed[]; supplies(): PlSupply[]; parts?(product: string, qty: number, day: string): { sku: string; qty: number }[] | null; buy?(l: PlLine, s: PlSetting, by: string): PlRes; make?(l: PlLine, by: string): PlRes }

const plDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);
export const plAdd = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const plQty = (n: number): boolean => Number.isSafeInteger(n) && n > 0;
const plZero = (n: number): boolean => Number.isSafeInteger(n) && n >= 0;
const plUp = (n: number, m: number): number => Math.ceil(n / m) * m;

/** One item at one warehouse: what is on hand and coming against what is needed, day by day. */
export function plNet(s: { onHand: number; safety: number; lead: number; rule: PlRule; size: number; days: number }, needs: readonly { day: string; qty: number; ref: string }[], supplies: readonly PlSupply[], today: string): { planned: { qty: number; need: string; start: string; short: number; late: boolean; pegs: string[] }[]; sooner: { ref: string; day: string; to: string }[]; spare: string[] } {
  const at = new Map<string, { qty: number; refs: string[] }>([[today, { qty: 0, refs: [] }]]);
  for (const n of needs) { const d = n.day < today ? today : n.day, x = at.get(d) ?? { qty: 0, refs: [] }; x.qty += n.qty; x.refs.push(n.ref); at.set(d, x); }
  const days = [...at.keys()].sort(), coming = [...supplies].sort((a, b) => a.day.localeCompare(b.day) || a.ref.localeCompare(b.ref)), planned: ReturnType<typeof plNet>["planned"] = [], sooner: ReturnType<typeof plNet>["sooner"] = [], line: { day: string; bal: number }[] = [];
  let bal = s.onHand;
  for (const d of days) {
    while (coming.length && coming[0]!.day <= d) bal += coming.shift()!.qty;
    bal -= at.get(d)!.qty;
    while (bal < s.safety && coming.length) { const c = coming.shift()!; sooner.push({ ref: c.ref, day: c.day, to: d }); bal += c.qty; }   // asked for sooner before anything new is planned
    if (bal < s.safety) {
      const short = s.safety - bal, ahead = s.rule === "period" ? days.filter((x) => x > d && x < plAdd(d, s.days)).reduce((n, x) => n + at.get(x)!.qty, 0) : 0;
      const qty = s.rule === "fixed" ? Math.max(short, s.size) : s.rule === "multiple" ? plUp(short, s.size) : short + ahead, start = plAdd(d, -s.lead);
      planned.push({ qty, need: d, start: start < today ? today : start, short, late: start < today, pegs: [...new Set(at.get(d)!.refs)] }); bal += qty;
    }
    line.push({ day: d, bal });
  }
  // an order is not needed when every later day keeps its safety stock without it
  const spare: string[] = []; let cut = 0;
  for (const c of [...supplies].sort((a, b) => b.day.localeCompare(a.day) || b.ref.localeCompare(a.ref))) {
    if (planned.length || sooner.some((x) => x.ref === c.ref)) continue;
    const later = line.filter((x) => x.day >= c.day).map((x) => x.bal), low = later.length ? Math.min(...later) : bal + coming.reduce((n, x) => n + x.qty, 0);
    if (low - cut - c.qty >= s.safety) { spare.push(c.ref); cut += c.qty; }
  }
  return { planned, sooner, spare };
}

export class LivePlanning {
  settings: PlSetting[] = []; forecasts: PlForecast[] = []; runs: PlRun[] = []; released: PlSupply[] = []; private n = 0;
  constructor(public people: readonly PlPerson[], public stock: LiveStock, public doors: PlDoors, public today: () => string) {}
  private may(who: string, roles: readonly string[]): boolean { return roles.includes(this.people.find((p) => p.id === who)?.role ?? ""); }
  setting = (sku: string, wh: string): PlSetting | undefined => this.settings.find((s) => s.sku === sku && s.wh === wh);
  set(o: Partial<PlSetting> & { sku: string; wh: string }, by: string): PlRes {
    const s: PlSetting = { source: "buy", lead: 0, safety: 0, rule: "exact", size: 0, days: 0, supplier: "", price: 0, ...o };
    if (!this.may(by, SN_PL.plan)) return { ok: false, why: "fa_why_role" };
    if (!this.stock.item(s.sku)) return { ok: false, why: "st_why_sku" };
    if (!s.wh.trim()) return { ok: false, why: "wh_why_wh" };
    if (!plZero(s.lead) || s.lead > 365 || !plZero(s.safety) || !plZero(s.price) || !(SN_PL.lot_rules as readonly string[]).includes(s.rule) || !(SN_PL.sources as readonly string[]).includes(s.source)) return { ok: false, why: "sn_why_setting" };
    if ((s.rule === "fixed" || s.rule === "multiple") && !plQty(s.size)) return { ok: false, why: "sn_why_setting" };
    if (s.rule === "period" && (!plQty(s.days) || s.days > 92)) return { ok: false, why: "sn_why_setting" };
    this.settings = this.settings.filter((x) => !(x.sku === s.sku && x.wh === s.wh)); this.settings.push(s); return { ok: true, id: s.sku };
  }
  /** What left in each of the last full months, and their average: the forecast from history (none without a full set). */
  history(sku: string, wh: string): { months: { month: string; qty: number }[]; mean: number | null } {
    const months: { month: string; qty: number }[] = []; let m = this.today().slice(0, 7);
    for (let i = 0; i < SN_PL.forecast_months; i++) { m = plAdd(`${m}-01`, -1).slice(0, 7); months.unshift({ month: m, qty: this.stock.moves.filter((x) => x.sku === sku && x.wh === wh && ["sale", "deliver", "to_production", "maintenance"].includes(x.kind) && x.day.startsWith(m)).reduce((s, x) => s + Math.abs(x.qty), 0) }); }
    const first = this.stock.moves.filter((x) => x.sku === sku && x.wh === wh).map((x) => x.day).sort()[0];
    return { months, mean: first && first.slice(0, 7) <= months[0]!.month ? Math.round(months.reduce((s, x) => s + x.qty, 0) / months.length) : null };
  }
  /** A month's forecast: from history as it stands, or typed with a reason. */
  forecast(o: { sku: string; wh: string; month: string; qty?: number; reason?: string }, by: string): PlRes {
    if (!this.may(by, SN_PL.plan)) return { ok: false, why: "fa_why_role" };
    if (!this.stock.item(o.sku)) return { ok: false, why: "st_why_sku" };
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(o.month) || o.month < this.today().slice(0, 7)) return { ok: false, why: "fa_why_date" };
    const typed = o.qty !== undefined, qty = typed ? o.qty! : this.history(o.sku, o.wh).mean;
    if (qty === null) return { ok: false, why: "sn_why_history" };
    if (!plZero(qty)) return { ok: false, why: "st_why_qty" };
    if (typed && !(o.reason ?? "").trim()) return { ok: false, why: "ct_why_reason" };
    this.forecasts = this.forecasts.filter((f) => !(f.sku === o.sku && f.wh === o.wh && f.month === o.month));
    this.forecasts.push({ sku: o.sku, wh: o.wh, month: o.month, qty, from: typed ? "typed" : "history", reason: (o.reason ?? "").trim(), by }); return { ok: true, value: qty };
  }
  /** Products before their parts, to any depth the register allows. */
  private levels(day: string): Map<string, number> {
    const lv = new Map<string, number>(), walk = (sku: string, d: number): void => { if (d > SN_PL.max_depth || (lv.get(sku) ?? -1) >= d) return; lv.set(sku, d); for (const p of this.doors.parts?.(sku, 1_000_000, day) ?? []) walk(p.sku, d + 1); };
    for (const s of this.settings) walk(s.sku, 0); return lv;
  }
  run(by: string): PlRes {
    if (!this.may(by, SN_PL.plan)) return { ok: false, why: "fa_why_role" };
    if (!this.settings.length) return { ok: false, why: "sn_why_none" };
    const today = this.today(), end = plAdd(today, SN_PL.horizon_days), open = this.doors.needs().filter((n) => n.day <= end), id = `MRP-${1000 + ++this.n}`, needs = new Map<string, PlNeed[]>(), key = (s: string, w: string): string => `${s}@${w}`;
    const need = (n: PlNeed): void => { const k = key(n.sku, n.wh); needs.set(k, [...(needs.get(k) ?? []), n]); };
    open.forEach(need);
    for (const f of this.forecasts) {                                                             // the forecast less what customers already ordered for that month
      const day = f.month === today.slice(0, 7) ? today : `${f.month}-01`, had = open.filter((n) => n.sku === f.sku && n.wh === f.wh && n.day.startsWith(f.month)).reduce((s, n) => s + n.qty, 0);
      if (f.month >= today.slice(0, 7) && day <= end && f.qty > had) need({ sku: f.sku, wh: f.wh, day, qty: f.qty - had, ref: `F:${f.month}` });
    }
    const known = this.doors.supplies().map((s) => ({ ...s, day: s.day || this.released.find((r) => r.ref === s.ref && r.sku === s.sku)?.day || plAdd(today, this.setting(s.sku, s.wh)?.lead ?? 0) }));
    const lv = this.levels(today), lines: PlLine[] = [], notes: PlNote[] = [];
    for (const s of [...this.settings].sort((a, b) => lv.get(a.sku)! - lv.get(b.sku)! || a.sku.localeCompare(b.sku) || a.wh.localeCompare(b.wh))) {
      const k = key(s.sku, s.wh), r = plNet({ ...s, onHand: this.stock.onHand(s.sku, s.wh) - this.stock.blocked(s.sku, s.wh) - this.stock.expired(today).filter((x) => x.sku === s.sku && x.wh === s.wh).reduce((n, x) => n + x.qty, 0) }, needs.get(k) ?? [], known.filter((x) => key(x.sku, x.wh) === k), today);
      for (const p of r.planned) {
        const l: PlLine = { id: `${id}/${lines.length + 1}`, sku: s.sku, wh: s.wh, source: s.source, ...p, order: "" }; lines.push(l);
        if (l.late) notes.push({ kind: "late", sku: s.sku, wh: s.wh, ref: l.id, day: l.need, to: plAdd(today, s.lead) });
        if (s.source === "make") for (const c of this.doors.parts?.(s.sku, p.qty, p.start) ?? []) need({ sku: c.sku, wh: s.wh, day: p.start, qty: c.qty, ref: l.id });
      }
      for (const x of r.sooner) notes.push({ kind: "expedite", sku: s.sku, wh: s.wh, ref: x.ref, day: x.day, to: x.to });
      for (const x of r.spare) notes.push({ kind: "not_needed", sku: s.sku, wh: s.wh, ref: x, day: "", to: "" });
    }
    for (const [k, l] of needs) { const [sku, wh] = k.split("@") as [string, string]; if (!this.setting(sku, wh)) notes.push({ kind: "no_settings", sku, wh, ref: l[0]!.ref, day: l[0]!.day, to: "" }); }
    this.runs.push({ id, day: today, by, lines, notes, print: JSON.stringify(lines.map((l) => [l.sku, l.wh, l.qty, l.need, l.start])) }); return { ok: true, id, value: lines.length };
  }
  latest = (): PlRun | undefined => this.runs[this.runs.length - 1];
  /** Only the latest run's lines become a purchase request or a production order, once each. */
  release(line: string, by: string): PlRes {
    const run = this.latest(), l = run?.lines.find((x) => x.id === line);
    if (!run || !l || l.order) return { ok: false, why: "acl_why_state" };
    if (!this.may(by, SN_PL.release)) return { ok: false, why: "so_why_role" };
    if (run.day !== this.today()) return { ok: false, why: "sn_why_old_run" };
    const s = this.setting(l.sku, l.wh)!, r = l.source === "buy" ? this.doors.buy?.(l, s, by) : this.doors.make?.(l, by);
    if (!r?.ok || !r.id) return { ok: false, why: r?.why ?? "acl_why_state" };
    l.order = r.id; this.released.push({ ref: r.id, sku: l.sku, wh: l.wh, day: l.late ? plAdd(this.today(), s.lead) : l.need, qty: l.qty }); return { ok: true, id: r.id };
  }
}
/** LynkStock's own orders, buying and making as the plan's doors. A sales line not yet delivered is needed on its day (today when it
 *  has none); a purchase request or order and an open production order are supplies; open production orders still need their parts. */
export const plDoors = (o: { stock: LiveStock; sales?: LiveSales | null; procure?: LiveProcure | null; making?: LiveMaking | null; parts?: PlDoors["parts"]; today: () => string; promised?: (order: string) => string }): PlDoors => ({
  needs: () => [
    ...(o.sales?.orders ?? []).filter((s) => !["cancelled", "draft"].includes(s.state)).flatMap((s) => s.lines.filter((l) => l.holdId && l.qty > l.delivered).map((l) => ({ sku: l.sku, wh: o.stock.holds.find((h) => h.id === l.holdId)?.wh ?? "", day: o.promised?.(s.no) || o.today(), qty: l.qty - l.delivered, ref: s.no }))),
    ...(o.making?.orders ?? []).filter((m) => ["planned", "released"].includes(m.state)).flatMap((m) => o.making!.needs(m.no).filter((x) => x.need > x.issued).map((x) => ({ sku: x.sku, wh: m.wh, day: o.today(), qty: x.need - x.issued, ref: m.no }))),
  ],
  supplies: () => [
    ...(o.procure?.reqs ?? []).filter((r) => !r.po && !["rejected"].includes(r.state)).flatMap((r) => r.lines.filter((l) => l.sku).map((l) => ({ ref: r.no, sku: l.sku, wh: l.wh, day: "", qty: l.qty }))),
    ...(o.procure?.orders ?? []).filter((p) => !["cancelled", "closed", "received"].includes(p.state)).flatMap((p) => p.lines.filter((l) => l.sku && l.qty > l.received - l.returned).map((l) => ({ ref: p.req, sku: l.sku, wh: l.wh, day: "", qty: l.qty - l.received + l.returned }))),
    ...(o.making?.orders ?? []).filter((m) => ["planned", "released"].includes(m.state)).map((m) => ({ ref: m.no, sku: m.product, wh: m.wh, day: m.due, qty: m.qty - m.outputs.reduce((s, x) => s + x.good + x.scrap, 0) })).filter((x) => x.qty > 0),
  ],
  ...(o.parts ? { parts: o.parts } : o.making ? { parts: (p: string, q: number) => { const b = o.making!.bomOf(p); return b ? o.making!.explode(p, q).filter((x) => x.depth === 1).map((x) => ({ sku: x.sku, qty: x.qty })) : null; } } : {}),
  ...(o.procure ? { buy: (l: PlLine, s: PlSetting, by: string) => { const r = o.procure!.request({ supplier: s.supplier, lines: [{ sku: l.sku, text: l.sku, account: "1200", qty: l.qty, price: s.price, wh: l.wh }] }, by); return r.ok ? o.procure!.submit(r.id!).ok ? r : { ok: false, why: "acl_why_state" } : r; } } : {}),
  ...(o.making ? { make: (l: PlLine, by: string) => o.making!.plan({ product: l.sku, qty: l.qty, wh: l.wh, due: l.need }, by) } : {}),
});

// ---- landed cost and carriers' bills (PLN-002) ----------------------------------------------------------------------------------------
export interface LnLine { receipt: string; sku: string; qty: number; value: number; grams: number }
export interface LnCharge { kind: LnKind; carrier: string; agreed: number; billed: number; number: string; bill: string; by: string; over: number; state: "agreed" | "held" | "billed" | "shared"; accepted: string; reason: string; kept: number; gone: number; shares: number[] }
export interface LnShipment { no: string; name: string; basis: LnBasis; lines: LnLine[]; charges: LnCharge[]; by: string; day: string }
export class LiveLanded {
  shipments: LnShipment[] = []; private n = 0;
  constructor(public people: readonly PlPerson[], public stock: LiveStock, public books: () => LiveBooks, public today: () => string) {}
  private may(who: string, roles: readonly string[]): boolean { return roles.includes(this.people.find((p) => p.id === who)?.role ?? ""); }
  shipment = (no: string): LnShipment | undefined => this.shipments.find((s) => s.no === no);
  /** The receipts an import brought, and what each extra cost was agreed at. */
  open(o: { name: string; basis: LnBasis; receipts: string[]; grams?: Record<string, number>; charges: { kind: LnKind; carrier: string; agreed: number }[] }, by: string): PlRes {
    if (!this.may(by, SN_LN.prepare)) return { ok: false, why: "fa_why_role" };
    const got = this.stock.moves.filter((m) => m.kind === "receive" && o.receipts.includes(m.ref)), lines: LnLine[] = got.map((m) => ({ receipt: m.ref, sku: m.sku, qty: m.qty, value: m.cost, grams: mulDiv(m.qty, o.grams?.[m.sku] ?? 0, 1000) }));
    if (!o.name.trim()) return { ok: false, why: "crl_why_name" };
    if (!lines.length || o.receipts.some((r) => !lines.some((l) => l.receipt === r)) || new Set(lines.map((l) => `${l.receipt}|${l.sku}`)).size !== lines.length) return { ok: false, why: "sn_why_receipts" };
    if (!(SN_LN.bases as readonly string[]).includes(o.basis) || lines.some((l) => !this.base(o.basis, l))) return { ok: false, why: "sn_why_basis" };
    if (!o.charges.length || o.charges.some((c) => !(SN_LN.kinds as readonly string[]).includes(c.kind) || !c.carrier.trim() || !plQty(c.agreed))) return { ok: false, why: "sn_why_charge" };
    const no = `IMP-${1000 + ++this.n}`;
    this.shipments.push({ no, name: o.name.trim(), basis: o.basis, lines, by, day: this.today(), charges: o.charges.map((c) => ({ kind: c.kind, carrier: c.carrier.trim(), agreed: c.agreed, billed: 0, number: "", bill: "", by: "", over: 0, state: "agreed", accepted: "", reason: "", kept: 0, gone: 0, shares: [] })) });
    return { ok: true, id: no };
  }
  private base = (b: LnBasis, l: LnLine): number => (b === "value" ? l.value : b === "quantity" ? l.qty : l.grams);
  /** The carrier's bill against what was agreed. Over by more than the tolerance it waits; else it goes to LynkAcc for approval. */
  bill(no: string, i: number, o: { number: string; amount: number }, by: string): PlRes {
    const s = this.shipment(no), c = s?.charges[i]; if (!s || !c || c.state !== "agreed") return { ok: false, why: "acl_why_state" };
    if (!this.may(by, SN_LN.prepare)) return { ok: false, why: "fa_why_role" };
    if (!o.number.trim()) return { ok: false, why: "acl_why_invoice_no" };
    if (!plQty(o.amount)) return { ok: false, why: "acl_why_amount" };
    const over = Math.max(0, o.amount - c.agreed), held = over > mulDiv(c.agreed, SN_LN.tolerance_bp, 10000);
    c.billed = o.amount; c.number = o.number.trim(); c.by = by; c.over = over;
    if (held) { c.state = "held"; return { ok: true, value: over }; }
    return this.enter(s, c);
  }
  private enter(s: LnShipment, c: LnCharge): PlRes {
    const r = this.books().enterBill({ date: this.today(), supplier: c.carrier, number: c.number, account: "1200", net: c.billed, taxBp: 0, by: c.by });
    if (!r.ok) return { ok: false, why: r.why ?? "acl_why_state" };
    c.bill = r.id ?? ""; c.state = "billed"; void s; return { ok: true, id: c.bill };
  }
  /** Too much is accepted by someone else with a reason, or sent back: the charge waits for a right bill. */
  accept(no: string, i: number, who: string, reason: string): PlRes {
    const s = this.shipment(no), c = s?.charges[i]; if (!s || !c || c.state !== "held") return { ok: false, why: "acl_why_state" };
    if (who === c.by) return { ok: false, why: "acl_why_own" }; if (!this.may(who, SN_LN.accept)) return { ok: false, why: "so_why_role" };
    if (!reason.trim()) return { ok: false, why: "ct_why_reason" };
    c.accepted = who; c.reason = reason.trim(); return this.enter(s, c);
  }
  sendBack(no: string, i: number, who: string, reason: string): PlRes {
    const c = this.shipment(no)?.charges[i]; if (!c || c.state !== "held") return { ok: false, why: "acl_why_state" };
    if (!this.may(who, SN_LN.prepare)) return { ok: false, why: "fa_why_role" }; if (!reason.trim()) return { ok: false, why: "ct_why_reason" };
    c.state = "agreed"; c.billed = 0; c.over = 0; c.number = ""; c.reason = reason.trim(); return { ok: true };
  }
  /** An approved bill is shared over the shipment's lines, once: what is still here is worth more, what is gone cost more. */
  share(no: string, i: number, by: string): PlRes {
    const s = this.shipment(no), c = s?.charges[i]; if (!s || !c || c.state !== "billed") return { ok: false, why: "acl_why_state" };
    if (!this.may(by, SN_LN.prepare)) return { ok: false, why: "fa_why_role" };
    if (!this.books().bills.some((b) => b.id === c.bill && b.approvedBy)) return { ok: false, why: "sn_why_bill" };
    if (s.lines.some((l) => this.stock.transfers.some((t) => t.lines.some((x) => x.sku === l.sku && x.layers.some((y) => y.qty > 0 && y.ref === l.receipt))))) return { ok: false, why: "sn_why_transit" };
    const total = s.lines.reduce((n, l) => n + this.base(s.basis, l), 0); let seen = 0, done = 0;
    c.shares = s.lines.map((l) => { seen += this.base(s.basis, l); const v = mulDiv(c.billed, seen, total) - done; done += v; return v; });
    s.lines.forEach((l, k) => { const v = c.shares[k]!; if (!v) return; const r = this.stock.addCost({ ref: l.receipt, sku: l.sku, amount: v, day: this.today(), by }); c.kept += r.kept ?? 0; c.gone += r.gone ?? 0; });
    if (c.gone) this.books().stockCost({ date: this.today(), ref: `${no}/${i + 1}`, amount: c.gone, by });
    c.state = "shared"; return { ok: true, value: c.kept };
  }
}
