/** LynkGate for an operator who sells to the public (GATE UPDATE, master blueprint section 90; catalog/gate.v1.json desk): passes,
 *  season permits and valet sold at a desk, money given back, and a month's income shared between the landlord, the operator and
 *  anyone else. It stands on LiveGate, which keeps the money and the passes, and LiveGatePlace, which keeps permits and valet. */
import { GATE_RULES } from "./gate.generated.js";
import type { GtPayParts, GtRes, GtWay, LiveGate } from "./gatelive.js";
import type { LiveGatePlace } from "./gateplacelive.js";

export type GkKind = (typeof GATE_RULES.desk.kinds)[number];
/** Something the operator sells: a pass for some days, or valet parking for one car. */
export interface GkItem { id: string; site: string; kind: GkKind; name: string; days: number; entries: number | null; price: number; on: boolean }
export interface GkSale { id: string; site: string; kind: GkKind | "permit"; ref: string; name: string; plate: string; way: GtWay; amount: number; pay: string; state: (typeof GATE_RULES.desk.sale_states)[number]; pass: string | null; t: number; by: string; back: { t: number; by: string; reason: string; way: "cash" | "provider" } | null }
export interface GkPart { who: string; bp: number }
export interface GkMonth { id: string; site: string; from: number; until: number; gates: number; sales: number; back: number; carried: number; total: number; parts: { who: string; bp: number; amount: number }[]; carry: number; by: string; approved: string | null }

const gkNo = (why: string): GtRes => ({ ok: false, why });
const gkOk = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;

export class LiveGateDesk {
  items: GkItem[] = [];
  sales: GkSale[] = [];
  shares: Record<string, GkPart[]> = {};
  months: GkMonth[] = [];
  /** What else was sold for a site in a time, such as a shop's parking hours (ts/src/gateshoplive.ts). */
  also: (site: string, from: number, until: number) => number = () => 0;
  private n = 0;
  constructor(public g: LiveGate, public h: LiveGatePlace) {}
  private id(p: string): string { return `${p}${++this.n}`; }
  private may(who: string, what: keyof typeof GATE_RULES.roles): boolean { const r = this.g.people.find((p) => p.id === who)?.role; return !!r && (GATE_RULES.roles[what] as readonly string[]).includes(r); }
  private boss(): string { return this.g.people.find((p) => p.role === "owner" || p.role === "manager")!.id; }

  // ---- what is sold
  addItem(x: Omit<GkItem, "id" | "on">, by: string): GtRes {
    if (!this.may(by, "manage")) return gkNo("not_allowed"); if (this.g.plan === "Free") return gkNo("higher_plan"); if (!this.g.site(x.site)) return gkNo("no_site"); if (!x.name.trim()) return gkNo("name_missing");
    if (![x.price, x.days].every(gkOk) || !x.price || (x.entries !== null && (!gkOk(x.entries) || !x.entries))) return gkNo("not_whole"); if (x.kind === "pass" && (!x.days || x.days > GATE_RULES.desk.max_days)) return gkNo("too_long");
    const id = this.id("gki"); this.items.push({ ...x, name: x.name.trim(), id, on: true }); return { ok: true, id };
  }
  /** On sale or not. A changed price is a new item, so what somebody paid never changes. */
  offer(item: string, on: boolean, by: string): GtRes { const i = this.items.find((x) => x.id === item); if (!i) return gkNo("no_item"); if (!this.may(by, "manage")) return gkNo("not_allowed"); i.on = on; return { ok: true, id: item }; }

  // ---- selling: cash counts at once, every other way only when its provider says so; nothing is handed over before that
  private sale(x: Pick<GkSale, "site" | "kind" | "ref" | "name" | "plate" | "way" | "amount" | "by">, given: number): GtRes & GtPayParts {
    const id = this.id("gks"), r = this.g.payFor(id, x.way, x.amount, x.by, given); if (!r.ok) return r;
    const s: GkSale = { ...x, id, pay: r.id!, state: "waiting", pass: null, t: this.g.now(), back: null }; this.sales.push(s); if (x.way === "cash") this.handOver(s);
    return { ok: true, id, ...(r.change === undefined ? {} : { change: r.change }) };
  }
  sell(item: string, x: { name: string; plate?: string; ticket?: string }, way: GtWay, by: string, given = 0): GtRes & GtPayParts {
    const i = this.items.find((q) => q.id === item); if (!i || !i.on) return gkNo("no_item"); if (!this.may(by, "booth")) return gkNo("not_allowed");
    if (i.kind === "valet") {
      const v = this.car(i.site, x.ticket ?? ""); if (!v) return gkNo("ticket_unknown"); if (this.paid(v)) return gkNo("already");
      return this.sale({ site: i.site, kind: "valet", ref: v, name: i.name, plate: "", way, amount: i.price, by }, given);
    }
    if (!x.name.trim()) return gkNo("name_missing"); if (x.plate?.trim() && !this.g.codeOf(x.plate)) return gkNo("plate"); if (!this.g.passRoom()) return gkNo("month_full");
    return this.sale({ site: i.site, kind: "pass", ref: i.id, name: x.name.trim(), plate: (x.plate ?? "").trim(), way, amount: i.price, by }, given);
  }
  /** The season permit somebody was offered, paid at the desk. */
  permit(id: string, way: GtWay, by: string, given = 0): GtRes & GtPayParts {
    this.h.tick(); const p = this.h.permits.find((q) => q.id === id); if (!p) return gkNo("no_permit"); if (!this.may(by, "booth")) return gkNo("not_allowed"); if (p.state !== "offered") return gkNo(p.state === "waiting" ? "not_yet" : "offer_over"); if (this.paid(id)) return gkNo("already");
    const a = this.h.areas.find((q) => q.id === p.area)!; return this.sale({ site: a.site, kind: "permit", ref: id, name: p.who, plate: "", way, amount: this.h.due(p), by }, given);
  }
  private car(site: string, ticket: string): string { const c = this.g.codeOf(`VALET${ticket}`); return ticket.trim() && c ? this.h.valet.find((v) => v.site === site && v.code === c && v.state !== "given")?.id ?? "" : ""; }
  /** Paid, or being paid, for a permit or a valet car. */
  paid(ref: string): GkSale | undefined { return this.sales.find((s) => s.ref === ref && s.kind !== "pass" && (s.state === "waiting" || s.state === "sold")); }
  /** What was paid for is made now. When it cannot be made any more, the money is due back: a sale never stays paid with nothing. */
  private handOver(s: GkSale): void {
    let ok = true;
    if (s.kind === "pass") { const i = this.items.find((q) => q.id === s.ref)!, t = this.g.now(), r = this.g.invite({ kind: i.days === 1 ? "day" : "season", site: s.site, name: s.name, from: t, until: t + i.days * 86_400, entries: i.entries, ...(s.plate ? { plate: s.plate } : {}) }, this.boss()); ok = r.ok; s.pass = r.id ?? null; }
    else if (s.kind === "permit") ok = this.h.take(s.ref, s.amount, this.boss()).ok;
    s.state = ok ? "sold" : "refund_due";
  }
  /** The provider's answer to a sale, once; the same answer again changes nothing. */
  answered(pay: string, ok: boolean): GtRes {
    const s = this.sales.find((q) => q.pay === pay); if (!s) return gkNo("no_payment"); this.g.answered(pay, ok); if (s.state !== "waiting") return { ok: true, id: s.id };
    if (ok) this.handOver(s); else s.state = "failed"; return { ok: true, id: s.id };
  }
  /** Money given back by a manager who did not sell it (an owner who works alone may), with a reason: cash from their own drawer, anything else through its provider.
   *  A pass somebody already came in with, a permit in use and a car already given back are not undone here. */
  giveBack(sale: string, reason: string, by: string): GtRes {
    const s = this.sales.find((q) => q.id === sale); if (!s) return gkNo("no_sale"); if (s.state !== "sold" && s.state !== "refund_due") return gkNo("already"); if (!this.may(by, "decide")) return gkNo("needs_manager"); if (s.by === by && this.g.people.some((p) => p.id !== by && this.may(p.id, "decide"))) return gkNo("needs_second"); if (!reason.trim()) return gkNo("reason_missing");
    const p = s.pass ? this.g.passes.find((q) => q.id === s.pass) : undefined;
    if (s.state === "sold" && (p?.used.length || s.kind === "permit" || (s.kind === "valet" && this.h.valet.find((v) => v.id === s.ref)?.state === "given"))) return gkNo("used");
    if (s.way === "cash") { const r = this.g.cashBack(s.amount, by); if (!r.ok) return r; } if (p && !p.cancelled) this.g.cancelPass(p.id, by);
    s.back = { t: this.g.now(), by, reason: reason.trim(), way: s.way === "cash" ? "cash" : "provider" }; s.state = s.way === "cash" ? "given_back" : "going_back"; return { ok: true, id: sale };
  }
  /** The provider sent the money back. */
  sentBack(sale: string): GtRes { const s = this.sales.find((q) => q.id === sale); if (!s?.back) return gkNo("no_sale"); s.state = "given_back"; return { ok: true, id: sale }; }

  // ---- a month's income, shared
  setShares(site: string, parts: readonly GkPart[], by: string): GtRes {
    if (!this.may(by, "manage")) return gkNo("not_allowed"); if (!this.g.has("fleet")) return gkNo("higher_plan"); if (!this.g.site(site)) return gkNo("no_site"); if (!parts.length || parts.some((p) => !p.who.trim())) return gkNo("name_missing");
    if (parts.some((p) => !gkOk(p.bp)) || parts.reduce((n, p) => n + p.bp, 0) !== 10_000) return gkNo("shares"); this.shares[site] = parts.map((p) => ({ who: p.who.trim(), bp: p.bp })); return { ok: true };
  }
  /** What really came in during a month that is over: paid at the gates and at the desk, less what was given back in it. A month that
   *  comes out below nothing shares nothing and is carried into the next one. */
  prepare(site: string, from: number, until: number, by: string): GtRes {
    if (!this.may(by, "money")) return gkNo("not_allowed"); const parts = this.shares[site]; if (!parts) return gkNo("shares"); if (![from, until].every(gkOk) || until <= from) return gkNo("times"); if (until > this.g.now()) return gkNo("not_over");
    const mine = this.months.filter((m) => m.site === site); if (mine.some((m) => m.from < until && from < m.until)) return gkNo("already"); if (mine.some((m) => m.from > from) || mine.some((m) => !m.approved)) return gkNo("order");
    const inside = (t: number): boolean => t >= from && t < until, S = this.sales.filter((s) => s.site === site), gates = this.g.income(site, from, until, by).taken!;
    const sales = S.filter((s) => !["waiting", "failed"].includes(s.state) && inside(this.g.paidAt(s.pay) ?? s.t)).reduce((n, s) => n + s.amount, 0) + this.also(site, from, until);
    const back = S.filter((s) => s.back && inside(s.back.t)).reduce((n, s) => n + s.amount, 0) + this.g.settledBack(site, from, until), carried = mine.at(-1)?.carry ?? 0, total = gates + sales - back + carried, share = this.g.share(Math.max(0, total), parts);
    const id = this.id("gkm"); this.months.push({ id, site, from, until, gates, sales, back, carried, total, parts: parts.map((p, i) => ({ ...p, amount: share[i]!.amount })), carry: Math.min(0, total), by, approved: null }); return { ok: true, id };
  }
  approve(month: string, by: string): GtRes { const m = this.months.find((x) => x.id === month); if (!m) return gkNo("no_month"); if (m.approved) return gkNo("already"); if (!this.may(by, "decide")) return gkNo("needs_manager"); if (m.by === by) return gkNo("needs_second"); m.approved = by; return { ok: true, id: month }; }
}
