/** What an owner reads about a site (GATE UPDATE, master blueprint 90; catalog/gate.v1.json "reports"; the owner's rule of 29 December 2026,
 *  claude/lynkomni-options-lynkgate.md piece 4): every passage searched, money by day, lane and way of paying, how full and how long,
 *  and the report of each week. It stands on LiveGate and changes nothing in it. */
import { GATE_RULES } from "./gate.generated.js";
import type { GtPassed, GtRes, GtWay, LiveGate } from "./gatelive.js";

const GQR = GATE_RULES.reports, GQ_DAY = 86_400, gqNo = (why: string): GtRes => ({ ok: false, why }), gqName = (s: string): string => s.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase().trim();
export interface GrAsk { site: string; from: number; until: number; text?: string; lane?: string; how?: GtPassed["how"]; dir?: "in" | "out" }
export interface GrRow { p: GtPassed; who: string; mark: string }
export interface GrMoney { days: { day: number; openings: number; charged: number; paid: number; back: number }[]; lanes: { lane: string; openings: number; charged: number; paid: number }[]; ways: { way: GtWay; n: number; paid: number }[]; charged: number; paid: number; back: number; /** Paid for something that belongs to no site of its own, when there are several sites. */ apart: number }
export interface GrFull { hours: { hour: number; tenths: number; most: number }[]; days: { day: number; came: number; most: number }[]; stays: number[]; middle_s: number | null; most: number }
export interface GrWeek { id: string; site: string; from: number; until: number; t: number; money: GrMoney; full: GrFull }

export class LiveGateReports {
  looked: { t: number; by: string; what: "passages" | "money" | "full" | "week" }[] = [];
  weekly: Record<string, { since: number; to: string[]; by: string }> = {};
  weeks: GrWeek[] = [];
  private n = 0;
  /** `placed`: the site of something sold at a desk, which the gate itself does not know. */
  constructor(public g: LiveGate, public placed: (ref: string) => string | null = () => null) {}
  private may(by: string, what: "manage" | "money"): boolean { const r = this.g.people.find((p) => p.id === by)?.role; return !!r && (GATE_RULES.roles[what] as readonly string[]).includes(r); }
  dayStart(t: number): number { const o = this.g.offset; return Math.floor((t + o) / GQ_DAY) * GQ_DAY - o; }
  private span(from: number, until: number): GtRes { return Number.isSafeInteger(from) && Number.isSafeInteger(until) && until > from && until - from <= GQR.days_max * GQ_DAY ? { ok: true } : gqNo("times"); }

  /** Who it was, as far as the gate may still say: a visitor is no longer named some days after the pass ended. */
  who(p: GtPassed): { who: string; mark: string } {
    const a = p.who ? this.g.account(p.who) : undefined; if (a) return { who: a.closed ? "" : a.name, mark: Object.values(a.marks ?? {})[0] ?? "" };
    const v = this.g.passes.find((q) => q.id === p.who), end = v ? (v.used.at(-1) && v.entries === 1 ? v.used.at(-1)! : v.until) : 0; return { who: v && this.g.now() < end + GQR.forget_days * GQ_DAY ? v.name : "", mark: "" };
  }
  /** Every passage of a time, newest first. A name is found by a part of it, a plate only as a whole: only its code is kept. */
  passages(x: GrAsk, by: string): GtRes & { rows?: GrRow[]; all?: number } {
    if (!this.may(by, "manage")) return gqNo("not_allowed"); const s = this.span(x.from, x.until); if (!s.ok) return s; this.looked.push({ t: this.g.now(), by, what: "passages" });
    const q = gqName(x.text ?? ""), c = q ? this.g.codeOf(x.text!) : null, plate = (p: GtPassed): string | null => this.g.stays.find((y) => y.id === p.who)?.plate ?? this.g.passes.find((y) => y.id === p.who)?.plate ?? null;
    const rows = this.g.passed.filter((p) => p.site === x.site && p.t >= x.from && p.t < x.until && (!x.lane || p.lane === x.lane) && (!x.how || p.how === x.how) && (!x.dir || p.dir === x.dir)).map((p) => ({ p, ...this.who(p) })).filter((r) => !q || gqName(r.who).includes(q) || (!!c && (plate(r.p) === c || !!this.g.account(r.p.who ?? "")?.plates.includes(c) || !!this.g.account(r.p.who ?? "")?.tags.includes(c))));
    return { ok: true, all: rows.length, rows: rows.sort((a, b) => b.p.t - a.p.t).slice(0, GQR.rows_most) };
  }
  private siteOf(ref: string): string | null { return this.g.stays.find((s) => s.id === ref)?.site ?? this.g.lane(ref)?.site ?? this.g.account(ref)?.site ?? this.placed(ref) ?? (this.g.sites.length === 1 ? this.g.sites[0]!.id : null); }
  private worked(site: string, from: number, until: number): GrMoney {
    const G = this.g, P = G.passed.filter((p) => p.site === site && p.t >= from && p.t < until), paid = G.pays.filter((p) => p.state === "paid").map((p) => ({ p, t: G.paidAt(p.id) ?? p.t, at: this.siteOf(p.for) })).filter((x) => x.t >= from && x.t < until), here = paid.filter((x) => x.at === site), sum = (l: readonly number[]): number => l.reduce((a, b) => a + b, 0);
    const days: GrMoney["days"] = []; for (let d = this.dayStart(from); d < until; d += GQ_DAY) { const a = Math.max(d, from), z = Math.min(d + GQ_DAY, until), r = P.filter((p) => p.t >= a && p.t < z); days.push({ day: d, openings: r.length, charged: sum(r.map((p) => p.price)), paid: sum(here.filter((x) => x.t >= a && x.t < z).map((x) => x.p.amount)), back: G.settledBack(site, a, z) }); }
    const lanes = G.lanes.filter((l) => l.site === site || P.some((p) => p.lane === l.id)).map((l) => { const r = P.filter((p) => p.lane === l.id); return { lane: l.id, openings: r.length, charged: sum(r.map((p) => p.price)), paid: sum(r.map((p) => p.paid)) }; });
    const ways = (GATE_RULES.pay.ways as readonly GtWay[]).map((way) => { const r = here.filter((x) => x.p.way === way); return { way, n: r.length, paid: sum(r.map((x) => x.p.amount)) }; }).filter((w) => w.n);
    return { days, lanes, ways, charged: sum(days.map((d) => d.charged)), paid: sum(days.map((d) => d.paid)), back: sum(days.map((d) => d.back)), apart: sum(paid.filter((x) => x.at === null).map((x) => x.p.amount)) };
  }
  money(site: string, from: number, until: number, by: string): GtRes & { money?: GrMoney } { if (!this.may(by, "money")) return gqNo("not_allowed"); const s = this.span(from, until); if (!s.ok) return s; this.looked.push({ t: this.g.now(), by, what: "money" }); return { ok: true, money: this.worked(site, from, until) }; }

  /** Counts only: how many were inside through the day, and how long cars stayed. */
  private counted(site: string, from: number, until: number): GrFull {
    const G = this.g, end = Math.min(until, G.now()), E = G.passed.filter((p) => p.site === site && p.how !== "emergency" && p.t < end).sort((a, b) => a.t - b.t), step = (p: GtPassed): number => (p.dir === "in" ? 1 : -1) * (1 + p.again); let inside = Math.max(0, E.filter((p) => p.t < from).reduce((n, p) => n + step(p), 0)), at = from;
    const secs = new Array<number>(24).fill(0), area = new Array<number>(24).fill(0), top = new Array<number>(24).fill(0), days = new Map<number, { came: number; most: number }>(), dayOf = (d: number): { came: number; most: number } => { let x = days.get(d); if (!x) { x = { came: 0, most: 0 }; days.set(d, x); } return x; };
    const until_ = (t: number): void => { while (at < t) { const o = at + G.offset, h = Math.floor((((o % GQ_DAY) + GQ_DAY) % GQ_DAY) / 3_600), z = Math.min(t, (Math.floor(o / 3_600) + 1) * 3_600 - G.offset), x = dayOf(this.dayStart(at)); secs[h]! += z - at; area[h]! += inside * (z - at); top[h] = Math.max(top[h]!, inside); x.most = Math.max(x.most, inside); at = z; } };
    for (const p of E) if (p.t >= from) { until_(p.t); inside = Math.max(0, inside + step(p)); if (p.dir === "in") dayOf(this.dayStart(p.t)).came += 1 + p.again; } until_(end);
    const L = G.stays.filter((s) => s.site === site && s.left !== null && s.left >= from && s.left < until).map((s) => s.left! - s.came).sort((a, b) => a - b), stays = [...GQR.stay_min, Infinity].map((m, i) => L.filter((s) => s < m * 60 && s >= (i ? GQR.stay_min[i - 1]! : 0) * 60).length);
    return { hours: secs.map((s, hour) => ({ hour, tenths: s ? Math.floor((area[hour]! * 20 + s) / (2 * s)) : 0, most: top[hour]! })), days: [...days].map(([day, x]) => ({ day, ...x })), stays, middle_s: L.length ? L[Math.floor((L.length - 1) / 2)]! : null, most: Math.max(0, ...top) };
  }
  full(site: string, from: number, until: number, by: string): GtRes & { full?: GrFull } { if (!this.may(by, "manage")) return gqNo("not_allowed"); const s = this.span(from, until); if (!s.ok) return s; this.looked.push({ t: this.g.now(), by, what: "full" }); return { ok: true, full: this.counted(site, from, until) }; }

  // ---- the report of every week
  setWeekly(site: string, on: boolean, to: readonly string[], by: string): GtRes { if (!this.may(by, "manage")) return gqNo("not_allowed"); if (!on) { delete this.weekly[site]; return { ok: true }; } const L = [...new Set(to)].filter((p) => this.may(p, "manage")); if (!L.length) return gqNo("somebody"); this.weekly[site] = { since: this.weekly[site]?.since ?? this.g.now(), to: L, by }; return { ok: true }; }
  /** Monday to Sunday at the site, once, after the week has ended. */
  tick(): GrWeek[] {
    const made: GrWeek[] = [], today = this.dayStart(this.g.now()), day = ((Math.floor((today + this.g.offset) / GQ_DAY) + 3) % 7 + 7) % 7, until = today - day * GQ_DAY, from = until - 7 * GQ_DAY;
    for (const [site, w] of Object.entries(this.weekly)) if (w.since < until && !this.weeks.some((x) => x.site === site && x.from === from)) { const x: GrWeek = { id: `gr${++this.n}`, site, from, until, t: this.g.now(), money: this.worked(site, from, until), full: this.counted(site, from, until) }; this.weeks.push(x); made.push(x); }
    this.weeks = this.weeks.slice(-GQR.weeks_kept * Math.max(1, Object.keys(this.weekly).length)); return made;
  }
  read(site: string, by: string): GrWeek[] { return this.may(by, "manage") ? this.weeks.filter((w) => w.site === site).reverse() : []; }
}
