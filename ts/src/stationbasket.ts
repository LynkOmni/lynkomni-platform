/** LynkStation's one basket and its head office (STATION UPDATE, master blueprint 88.3, 88.7 and 88.14). The shop, the café and the car
 *  wash are sold by LynkPOS's own till (ts/src/tilllive.ts), handed in: a fill is one line of that sale, at exactly the amount the pump
 *  showed. The head office closes a month for every station at once, from the stations' own records. */
import { fuAmount, fuHalfUp } from "./station.js";
import type { FuGrade } from "./station.js";
import { fuNo } from "./stationlive.js";
import type { FuRes, LiveStation } from "./stationlive.js";
import type { FuChargers } from "./stationcharge.js";
import type { FuTanks } from "./stationstock.js";
import type { LiveTill } from "./tilllive.js";

/** Points: so many for a whole unit of fuel, and one for so much money spent on anything else. */
export interface FuPoints { unit: number; money: number }
export class FuBasket {
  private lines = new Map<string, { sale: string; fill: string }>();
  constructor(readonly s: LiveStation, readonly till: LiveTill, /** The till's own article for each grade, with its tax. */ readonly sku: Partial<Record<FuGrade, string>>, readonly points: FuPoints, /** What goes back on the shelf when it is returned. */ readonly shelf: readonly string[] = [], /** The chargers and the till's article for a charge. */ readonly power?: { chargers: FuChargers; sku: string }) {}
  /** Is this fill or charge in a basket already? */
  has(id: string): boolean { return [...this.lines].some(([l, x]) => { const s = this.till.sale(x.sale); return x.fill === id && !!s && s.state !== "dropped" && s.lines.some((y) => y.id === l); }); }
  /** A finished charge joins the basket once the car has gone or its bill is asked for, at exactly its own bill. */
  addCharge(sale: string, id: string): FuRes {
    const c = this.power?.chargers.list.find((x) => x.id === id); if (!c?.bill || c.state !== "done" || c.pays.length || !c.bill.total) return fuNo("fu_why_fill"); if (this.has(id)) return fuNo("fu_why_twice");
    const r = this.till.add(sale, this.power!.sku, 1000, { price: c.bill.total }); if (!r.ok) return { ok: false, why: r.why ?? "" }; this.lines.set(r.id!, { sale, fill: id }); return { ok: true, id: r.id! };
  }
  /** A finished fill joins the shop's basket, once, and only while nothing is paid on it. */
  add(sale: string, fill: string): FuRes {
    const f = this.s.fill(fill), sku = f && this.sku[f.grade]; if (!f || !sku || f.kind !== "sale" || f.pays.length || !f.amount) return fuNo("fu_why_fill"); if (this.has(fill)) return fuNo("fu_why_twice");
    const r = this.till.add(sale, sku, 1000, { price: f.amount }); if (!r.ok) return { ok: false, why: r.why ?? "" }; this.lines.set(r.id!, { sale, fill }); return { ok: true, id: r.id! };
  }
  /** When the basket is paid in full, its fills are paid too. */
  settle(sale: string): string[] {
    const x = this.till.sale(sale); if (!x || x.state !== "done" || x.practice) return []; const out: string[] = [];
    for (const l of x.lines) { const f = this.s.fill(this.lines.get(l.id)?.fill ?? ""); if (f && this.s.due(f) > 0) { this.s.write("paid", { fill: f.id, way: "basket", amount: f.amount, pay: `${sale}/${l.id}` }, x.by, `basket:${sale}/${l.id}`); out.push(f.id); } const c = this.power?.chargers.list.find((y) => y.id === this.lines.get(l.id)?.fill); if (c && this.power!.chargers.due(c) > 0 && this.power!.chargers.pay(c.id, "basket", c.bill!.total, x.by).ok) out.push(c.id); } return out;
  }
  private kept(sale: string): { sku: string; qty: number; of: number; net: number; fill: string | undefined }[] {
    const x = this.till.sale(sale)!, t = this.till.total(sale); return x.lines.map((l, i) => { const back = x.back[l.id] ?? 0, net = t.lines[i]!.net; return { sku: l.sku, qty: l.qty - back, of: l.qty, net: net - fuHalfUp(BigInt(net) * BigInt(back), BigInt(l.qty)), fill: this.lines.get(l.id)?.fill }; });
  }
  /** Points for what the customer kept: after a refund only the rest counts. */
  earned(sale: string): number { const k = this.kept(sale); return k.reduce((a, l) => a + (l.fill && l.qty ? Math.floor((this.s.fill(l.fill)?.qty ?? this.power?.chargers.list.filter((c) => c.id === l.fill).map((c) => this.power!.chargers.given(c))[0] ?? 0) / 1000) * this.points.unit : 0), 0) + Math.floor(k.reduce((a, l) => a + (l.fill ? 0 : l.net), 0) / this.points.money); }
  /** What left the shelf for good. Fuel, food and a wash never go back into the stock when the money does. */
  left(sale: string): Record<string, number> { const out: Record<string, number> = {}; for (const l of this.kept(sale)) if (!l.fill) { const n = this.shelf.includes(l.sku) ? l.qty : l.of; if (n) out[l.sku] = (out[l.sku] ?? 0) + n; } return out; }
  /** Tax inside what was kept, by the till's own tax codes. */
  tax(sale: string): Record<string, number> { const x = this.till.sale(sale)!, sum: Record<string, number> = {}; this.kept(sale).forEach((l, i) => { const c = x.lines[i]!.tax; sum[c] = (sum[c] ?? 0) + l.net; }); return Object.fromEntries(Object.entries(sum).map(([c, on]) => { const bp = this.till.shop.taxes.bp[c] ?? 0; return [c, fuHalfUp(BigInt(on) * BigInt(bp), BigInt(10_000 + bp))]; })); }
}

// ---- the head office -----------------------------------------------------------------------------------------------------------
/** company: the company runs it. dealer: a dealer sells the company's fuel for a commission. consignment: the supplier's fuel until sold. */
export interface FuBranch { station: LiveStation; tanks: FuTanks; kind: "company" | "dealer" | "consignment"; dealer: string | null; commission: number; cost: Partial<Record<FuGrade, number>>; tax_bp: number }
export interface FuBranchMonth { station: string; kind: FuBranch["kind"]; sold: number; delivered: number; diff: number; closing: number; gross: number; net: number; tax: number; cost: number; lost: number; stock: number; commission: number; lines: { account: string; debit: number; credit: number }[] }
export interface FuMonth { rows: FuBranchMonth[]; sold: number; gross: number; net: number; tax: number; stock: number; commission: number; journal: { account: string; debit: number; credit: number }[] }

export class FuHeadOffice {
  looks: { by: string; station: string | null; ok: boolean }[] = []; closed = new Map<string, FuMonth>();
  constructor(readonly branches: readonly FuBranch[], readonly office: readonly string[], /** LynkAcc, when it is there: one journal for each month and key. */ private readonly post?: (key: string, lines: FuMonth["journal"]) => { ok: boolean; why?: string }) {}
  /** The stations that did not close every tank on or after the last day. */
  open(from: number, to: number): string[] { return this.branches.filter((b) => b.tanks.tanks.some((t) => !b.tanks.days.some((d) => d.tank === t.id && d.t > to - 86_400 && d.t <= to && d.t > from))).map((b) => b.station.s.id); }
  private one(b: FuBranch, from: number, to: number): FuBranchMonth {
    const S = b.station, inn = <T extends { t: number }>(x: T): boolean => x.t > from && x.t <= to; let sold = 0, delivered = 0, diff = 0, closing = 0, cost = 0, lost = 0, stock = 0, before = 0, came = 0;
    for (const t of b.tanks.tanks) {
      const d = b.tanks.days.filter((x) => x.tank === t.id && inn(x)), c = b.cost[t.grade] ?? 0, val = (q: number): number => (q < 0 ? -fuAmount(-q, c) : fuAmount(q, c)), sum = (k: "sold" | "back" | "delivered" | "diff"): number => d.reduce((a, x) => a + x[k], 0), end = d.at(-1)!.reading;
      sold += sum("sold") - sum("back"); delivered += sum("delivered"); diff += sum("diff"); closing += end; before += val(d[0]!.opening); came += val(sum("delivered")); lost += -val(sum("diff")); stock += val(end);
    }
    cost = before + came - lost - stock; const fills = S.fills.filter((f) => f.kind === "sale" && inn(f)), gross = fills.reduce((a, f) => a + f.amount, 0), net = fuHalfUp(BigInt(gross) * 10_000n, BigInt(10_000 + b.tax_bp)), tax = gross - net, commission = b.kind === "dealer" ? fuAmount(fills.reduce((a, f) => a + f.qty, 0), b.commission) : 0;
    const theirs = b.kind === "consignment", lines: FuBranchMonth["lines"] = [], put = (account: string, n: number): void => { if (n) lines.push(n > 0 ? { account, debit: n, credit: 0 } : { account, debit: 0, credit: -n }); };
    put(b.kind === "dealer" ? "1100" : "1000", gross); put("4000", -net); put("2100", -tax); put("5000", cost); put("5010", lost); put(theirs ? "2000" : "1200", -(cost + lost)); put("6370", commission); put("2460", -commission);
    return { station: S.s.id, kind: b.kind, sold, delivered, diff, closing, gross, net, tax, cost, lost, stock: theirs ? 0 : stock, commission, lines };
  }
  /** One month for every station, or none: a station that is still open is named, never guessed. */
  close(month: string, from: number, to: number, by: string): FuRes & { open?: string[] } {
    if (!this.office.includes(by)) return fuNo("fu_why_role"); if (this.closed.has(month)) return fuNo("fu_why_twice"); const open = this.open(from, to); if (open.length) return { ...fuNo("fu_why_open"), open };
    const rows = this.branches.map((b) => this.one(b, from, to)), all = new Map<string, number>(); for (const r of rows) for (const l of r.lines) all.set(l.account, (all.get(l.account) ?? 0) + l.debit - l.credit); const sum = (k: "sold" | "gross" | "net" | "tax" | "stock" | "commission"): number => rows.reduce((a, r) => a + r[k], 0);
    const journal = [...all].filter(([, n]) => n).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([account, n]) => (n > 0 ? { account, debit: n, credit: 0 } : { account, debit: 0, credit: -n })), m: FuMonth = { rows, sold: sum("sold"), gross: sum("gross"), net: sum("net"), tax: sum("tax"), stock: sum("stock"), commission: sum("commission"), journal };
    const p = this.post?.(`station:${month}`, journal); if (p && !p.ok) return { ok: false, why: p.why ?? "" }; this.closed.set(month, m); return { ok: true, id: month };
  }
  /** The head office sees everything; a dealer only their own stations. Every look is written down, refusals too. */
  see(month: string, by: string, station: string | null = null): FuBranchMonth[] {
    const m = this.closed.get(month), all = this.office.includes(by), mine = new Set(this.branches.filter((b) => all || (b.dealer !== null && b.dealer === by)).map((b) => b.station.s.id)), ok = !!m && (station === null ? mine.size > 0 : mine.has(station)); this.looks.push({ by, station, ok }); return ok ? m.rows.filter((r) => mine.has(r.station) && (station === null || r.station === station)) : [];
  }
}
