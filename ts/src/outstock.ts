/** Outside warehouses (SERVICES UPDATE 67.3, build section 7B; rules in catalog/stock.v1.json outside): the business's goods kept by
 *  another company, on LynkStock's own stock (ts/src/stocklive.ts), so every unit has one owner, one cost and one place. The business
 *  asks; only the partner's answer, handed in by the cloud, connects a warehouse, books what arrived or left, or reports what is
 *  there. A report never moves stock: a difference opens a count that a second person approves. It posts nothing itself: the caller
 *  posts the cost it is given, once, by the record's own number. */
import { STOCK } from "./stock.generated.js";
import type { LiveStock, Res } from "./stocklive.js";

const OU = STOCK.outside;
export interface OuRates { currency: string; in_each: number; out_each: number; /** for a thousand units kept one day */ keep_day: number }
export interface OuSite { wh: string; operator: string; state: (typeof OU.states)[number]; rates: OuRates | null; ref: string; since: string; until: string; why: string }
export interface OuOrder { no: string; wh: string; hold: string; sku: string; qty: number; sent: number; state: (typeof OU.orders)[number]; by: string; day: string; why: string }
export interface OuReport { ref: string; wh: string; t: number; lines: { sku: string; qty: number; lot?: string }[] }
export interface OuGap { sku: string; lot: string; ours: number; theirs: number }
export interface OuOdd { wh: string; ref: string; what: "more_than_sent" | "more_than_ordered" | "unknown_item"; sku: string; qty: number; done: string }
export interface OuBill { wh: string; from: string; to: string; ins: number; outs: number; kept: number; should: number; billed: number; currency: string; state: "agrees" | "ask" }

const ouNo = (why: string): Res => ({ ok: false, why });
const ouWhole = (n: number): boolean => Number.isSafeInteger(n) && n >= 0;
const ouDay = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
const ouNext = (s: string): string => new Date(Date.parse(`${s}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

export class LiveOutside {
  sites: OuSite[] = []; orders: OuOrder[] = []; reports: OuReport[] = []; odd: OuOdd[] = [];
  private seen = new Set<string>(); private n = 1000;
  constructor(public stock: LiveStock, private now: () => number) {}
  site = (wh: string): OuSite | undefined => this.sites.find((s) => s.wh === wh);
  private boss(by: string): boolean { const P = this.stock.people; return !P.length || P.some((p) => p.id === by && ["owner", "manager"].includes(p.role)); }

  // ---- connecting: the business asks, the partner answers
  ask(o: { code: string; name: string; operator: string }, by: string): Res {
    if (!this.boss(by)) return ouNo("so_why_role");
    if (!o.operator.trim()) return ouNo("st_why_name");
    const old = this.site(o.code); if (old && ["asked", "live"].includes(old.state)) return ouNo("wh_why_twice");
    if (!old) { const r = this.stock.addWarehouse(o.code, o.name); if (!r.ok) return r; this.sites.push({ wh: o.code, operator: o.operator.trim(), state: "asked", rates: null, ref: "", since: "", until: "", why: "" }); }
    else Object.assign(old, { operator: o.operator.trim(), state: "asked", rates: null, ref: "", until: "", why: "" });
    return { ok: true, id: o.code };
  }
  /** The partner's answer, written by the cloud alone. The prices are the ones in the agreement both signed. */
  answered(wh: string, a: { ok: boolean; ref: string; day: string; rates?: OuRates; why?: string }): Res {
    const s = this.site(wh); if (!s || s.state !== "asked") return ouNo("acl_why_state");
    if (!a.ok) { s.state = "refused"; s.why = a.why ?? ""; return { ok: true, id: wh }; }
    const r = a.rates; if (!a.ref.trim() || !ouDay(a.day) || !r || !/^[A-Z]{3}$/.test(r.currency) || ![r.in_each, r.out_each, r.keep_day].every(ouWhole)) return ouNo("st_why_qty");
    s.state = "live"; s.ref = a.ref; s.since = a.day; s.rates = { ...r }; return { ok: true, id: wh };
  }
  /** Ended by the business. Goods still there stay ours and stay in view until they are brought back. */
  end(wh: string, day: string, why: string, by: string): Res & { left?: number } {
    const s = this.site(wh); if (!s || s.state !== "live") return ouNo("acl_why_state");
    if (!this.boss(by)) return ouNo("so_why_role"); if (!why.trim()) return ouNo("so_why_reason");
    s.state = "ended"; s.until = day; s.why = why.trim(); return { ok: true, id: wh, left: this.here(wh).reduce((n, x) => n + x.qty, 0) };
  }

  // ---- goods in and out
  sendIn(o: { from: string; to: string; day: string; lines: { sku: string; qty: number; lot?: string; serials?: string[] }[] }, by: string): Res & { value?: number } {
    return this.site(o.to)?.state === "live" ? this.stock.ship(o, by) : ouNo("ou_why_not_live");
  }
  /** What the partner took in from one transfer. More than was sent is never booked: it waits for a person. */
  arrived(wh: string, a: { ref: string; transfer: string; day: string; lines: { sku: string; qty: number }[] }): Res & { value?: number; costDiff?: number } {
    const s = this.site(wh), t = this.stock.transfer(a.transfer);
    if (!s || !["live", "ended"].includes(s.state) || !t || t.to !== wh || !ouDay(a.day)) return ouNo("acl_why_state");
    if (a.lines.some((l) => !ouWhole(l.qty) || !l.qty)) return ouNo("st_why_qty");
    if (this.seen.has(`in|${wh}|${a.ref}`)) return { ok: true, id: a.transfer, value: 0 };
    const take: { line: number; qty: number }[] = [], got = t.lines.map((l) => l.received), odd: OuOdd[] = [];
    for (const x of a.lines) {
      let need = x.qty; if (!t.lines.some((l) => l.sku === x.sku)) { odd.push({ wh, ref: a.ref, what: "unknown_item", sku: x.sku, qty: x.qty, done: "" }); continue; }
      t.lines.forEach((l, i) => { if (!need || l.sku !== x.sku) return; const q = Math.min(need, l.qty - got[i]!); if (q > 0) { take.push({ line: i, qty: q }); got[i]! += q; need -= q; } });
      if (need) odd.push({ wh, ref: a.ref, what: "more_than_sent", sku: x.sku, qty: need, done: "" });
    }
    const r = take.length ? this.stock.receiveTransfer(a.transfer, take, a.day) : { ok: true, id: a.transfer, value: 0 };
    if (r.ok) { this.seen.add(`in|${wh}|${a.ref}`); this.odd.push(...odd); }
    return r;
  }
  /** Asks the partner to send an order's goods out: never more than the order holds there. */
  sendOut(o: { hold: string; qty: number; day: string }, by: string): Res {
    const h = this.stock.holds.find((x) => x.id === o.hold), s = h && this.site(h.wh); if (!h || s?.state !== "live") return ouNo("ou_why_not_live");
    const open = this.orders.filter((x) => x.hold === h.id && ["asked", "part_sent"].includes(x.state)).reduce((n, x) => n + x.qty - x.sent, 0);
    if (!ouWhole(o.qty) || !o.qty) return ouNo("st_why_qty"); if (o.qty > h.held - open) return ouNo("st_why_short");
    const no = `OUT-${++this.n}`; this.orders.push({ no, wh: h.wh, hold: h.id, sku: h.sku, qty: o.qty, sent: 0, state: "asked", by, day: o.day, why: "" }); return { ok: true, id: no };
  }
  /** What the partner sent, with the lot or serial numbers it read. The cost comes back once, to be posted by the caller. */
  sent(no: string, a: { ref: string; qty: number; day: string; lot?: string; serials?: string[] }): Res & { cost?: number } {
    const x = this.orders.find((y) => y.no === no); if (!x) return ouNo("acl_why_state");
    if (this.seen.has(`out|${x.wh}|${a.ref}`)) return { ok: true, id: no, cost: 0 };
    if (!["asked", "part_sent"].includes(x.state)) return ouNo("acl_why_state");
    if (!ouWhole(a.qty) || !a.qty || !ouDay(a.day)) return ouNo("st_why_qty");
    const q = Math.min(a.qty, x.qty - x.sent), r = this.stock.deliver({ holdId: x.hold, qty: q, ref: `${no}/${a.ref}`, day: a.day, ...(a.lot ? { lot: a.lot } : {}), ...(a.serials ? { serials: a.serials } : {}) });
    if (!r.ok) return r;
    this.seen.add(`out|${x.wh}|${a.ref}`); x.sent += q; x.state = x.sent === x.qty ? "sent" : "part_sent"; x.day = a.day;
    if (a.qty > q) this.odd.push({ wh: x.wh, ref: a.ref, what: "more_than_ordered", sku: x.sku, qty: a.qty - q, done: "" });
    return r;
  }
  /** The partner cannot send what is left: the goods stay held for the order, and the reason is kept. */
  cannot(no: string, why: string): Res { const x = this.orders.find((y) => y.no === no); if (!x || !["asked", "part_sent"].includes(x.state)) return ouNo("acl_why_state"); x.state = "refused"; x.why = why; return { ok: true, id: no }; }
  settleOdd(i: number, how: string, by: string): Res { const x = this.odd[i]; if (!x || x.done) return ouNo("acl_why_state"); if (!this.boss(by)) return ouNo("so_why_role"); if (!how.trim()) return ouNo("so_why_reason"); x.done = how.trim(); return { ok: true }; }

  // ---- what the partner says is there, beside what we have
  here(wh: string): { sku: string; lot: string; qty: number }[] {
    const m = new Map<string, { sku: string; lot: string; qty: number }>();
    for (const y of this.stock.layers) if (y.wh === wh && y.qty > 0) { const k = `${y.sku}|${y.lot}`, g = m.get(k); if (g) g.qty += y.qty; else m.set(k, { sku: y.sku, lot: y.lot, qty: y.qty }); }
    return [...m.values()].sort((a, b) => (a.sku + a.lot < b.sku + b.lot ? -1 : 1));
  }
  /** Takes a report once. An older one than the newest is kept for the record and never shown as the present. */
  report(r: OuReport): Res {
    if (this.site(r.wh)?.state !== "live") return ouNo("ou_why_not_live");
    if (!ouWhole(r.t) || r.t > this.now() + 300 || r.lines.some((l) => !ouWhole(l.qty))) return ouNo("st_why_qty");
    if (this.reports.some((x) => x.wh === r.wh && x.ref === r.ref)) return { ok: true, id: r.ref };
    this.reports.push({ ...r, lines: r.lines.map((l) => ({ ...l })) }); return { ok: true, id: r.ref };
  }
  newest(wh: string): OuReport | null { return this.reports.filter((r) => r.wh === wh).reduce<OuReport | null>((a, r) => (!a || r.t > a.t ? r : a), null); }
  old(wh: string): boolean { const r = this.newest(wh); return !r || this.now() - r.t > OU.old_after_s; }
  /** Every item where the two do not say the same. With no report yet there is nothing to compare, and that is not "all agrees". */
  gaps(wh: string): OuGap[] | null {
    const r = this.newest(wh); if (!r) return null;
    const m = new Map<string, OuGap>(), g = (sku: string, lot: string): OuGap => { const k = `${sku}|${lot}`; let x = m.get(k); if (!x) { x = { sku, lot, ours: 0, theirs: 0 }; m.set(k, x); } return x; };
    for (const y of this.here(wh)) g(y.sku, y.lot).ours += y.qty; for (const l of r.lines) g(l.sku, l.lot ?? "").theirs += l.qty;
    return [...m.values()].filter((x) => x.ours !== x.theirs).sort((a, b) => (a.sku + a.lot < b.sku + b.lot ? -1 : 1));
  }
  /** Opens a count of the items that differ, filled in with the partner's figures. Stock moves only when someone else approves it. */
  countIt(wh: string, day: string, by: string): Res {
    const gaps = this.gaps(wh); if (!gaps) return ouNo("ou_why_no_report"); if (this.old(wh)) return ouNo("ou_why_old");
    const known = gaps.filter((g) => this.stock.item(g.sku)); if (!known.length) return ouNo("so_why_lines");
    if (known.some((g) => this.stock.item(g.sku)!.tracking === "serial")) return ouNo("wh_why_serials");
    const skus = [...new Set(known.map((g) => g.sku))], r = this.stock.startCount({ wh, skus, day }, by); if (!r.ok) return r;
    const c = this.stock.count(r.id!)!, left = new Map<string, number>(); for (const l of this.newest(wh)!.lines) left.set(`${l.sku}|${l.lot ?? ""}`, (left.get(`${l.sku}|${l.lot ?? ""}`) ?? 0) + l.qty);
    c.lines.forEach((l, i) => { const k = `${l.sku}|${l.lot}`, have = left.get(k) ?? 0, last = !c.lines.slice(i + 1).some((x) => x.sku === l.sku && x.lot === l.lot), q = last ? have : Math.min(have, l.expected); left.set(k, have - q); this.stock.enterCount(c.no, i, q, by); });
    for (const [k, q] of left) { const [sku, lot] = k.split("|") as [string, string]; if (q && skus.includes(sku)) { const a = this.stock.addCountLine(c.no, { sku, lot, qty: q }, by); if (!a.ok) { c.state = "rejected"; c.why = a.why ?? ""; return a; } } }
    const done = this.stock.submitCount(c.no, by); return done.ok ? { ok: true, id: c.no } : done;
  }

  // ---- the operator's bill
  /** What the agreement makes it: each unit in and out, and every unit kept at the end of each day. Worked once, rounded once. */
  bill(wh: string, from: string, to: string, billed: number): OuBill | null {
    const s = this.site(wh); if (!s?.rates || !ouDay(from) || !ouDay(to) || to < from || !ouWhole(billed)) return null;
    let ins = 0, outs = 0, level = 0, kept = 0n; const moves = this.stock.moves.filter((m) => m.wh === wh && m.day <= to && m.qty && !["bin_move", "landed", "return_damaged"].includes(m.kind)).map((m) => ({ day: m.day, kind: m.kind, qty: ["deliver", "sale", "to_production", "maintenance"].includes(m.kind) ? -Math.abs(m.qty) : m.qty }));
    for (const m of moves) { if (m.day < from) level += m.qty; else if (m.kind === "transfer_in") ins += m.qty; else if (["deliver", "transfer_out"].includes(m.kind)) outs -= m.qty; }
    for (let d = from; d <= to; d = ouNext(d)) { for (const m of moves) if (m.day === d) level += m.qty; kept += BigInt(Math.max(0, level)); }
    const sum = BigInt(ins) * BigInt(s.rates.in_each) * 1000n + BigInt(outs) * BigInt(s.rates.out_each) * 1000n + kept * BigInt(s.rates.keep_day), should = Number((sum + 500_000n) / 1_000_000n);
    return { wh, from, to, ins, outs, kept: Number(kept), should, billed, currency: s.rates.currency, state: Math.abs(billed - should) * 10_000 <= should * OU.bill_tolerance_bp ? "agrees" : "ask" };
  }
}
