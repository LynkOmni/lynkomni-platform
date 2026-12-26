/** LynkMotion's fleet at a glance (section 7B; catalog/motion.v1.json fleet): fuel use and costs for each unit in a period, each
 *  cost sent to LynkAcc once, and questions answered only from the fleet's own records. It reads LiveMotion and works on its own;
 *  LynkAcc is a door handed in (flBooksDoor). Money is whole minor units, fuel whole millilitres or watt-hours. */
import { MOTION } from "./motion.generated.js";
import type { LiveBooks } from "./acclive.js";
import type { LiveMotion, MoCost, MoCostKind, MoDocKind, MoFill, MoRes, MoUnit } from "./motionlive.js";

const FLEET = MOTION.fleet;
export type FlAsk = (typeof FLEET.questions)[number];
export interface FlSpan { from: string; to: string }
export interface FlMoney { currency: string; total: number; kinds: Partial<Record<MoCostKind, number>>; per_km: number | null }
export interface FlRow { unit: string; name: string; metres: number; costs: FlMoney[]; use: number | null; usual: number | null; check: number }
export interface FlBooks { currency(): string; send(o: { day: string; amount: number; ref: string; key: string; by: string }): MoRes; state(key: string): "posted" | "waiting" | "gone" }
export interface FlBatch { key: string; month: string; amount: number; costs: string[]; by: string }
/** One line of an answer: the unit it is about, its figure with what the figure is, and how many records stand behind it. */
export interface FlLine { unit: string; name: string; value: number; of: "money" | "money_km" | "use" | "fill" | "days_left" | "metres_left" | "fault" | "still" | "metres"; currency?: string; note?: string; doc?: MoDocKind; records: number }
export type FlAnswer = { ok: true; ask: FlAsk; about: string | null; lines: FlLine[] } | { ok: false; why: "about_a_driver" | "not_understood" | "not_allowed"; near: FlAsk[] };

const flDay = (t: number): string => new Date(t * 1000).toISOString().slice(0, 10);
const flSec = (d: string): number => Math.round(Date.parse(`${d}T00:00:00Z`) / 1000);
/** a x b / c, rounded half up, exact for any whole numbers. */
const flShare = (a: number, b: number, c: number): number => Number((2n * BigInt(a) * BigInt(b) + BigInt(c)) / (2n * BigInt(c)));
const flFold = (s: string): string => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** Pairs of letters inside each word, so word endings and languages without spaces between words match too. */
const flPairs = (s: string): Set<string> => { const out = new Set<string>(); for (const w of flFold(s).split(" ")) { const c = [...w]; if (c.length === 1) out.add(w); for (let i = 0; i + 1 < c.length; i++) out.add(c[i]! + c[i + 1]!); } return out; };
/** A typed amount such as 42.5 or 42,5 as whole thousandths, or null. Never a guess. */
export function flMilli(text: string): number | null { const m = /^(\d{1,6})(?:[.,](\d{1,3}))?$/.exec(text.trim()); return m ? Number(m[1]) * 1000 + Number((m[2] ?? "").padEnd(3, "0")) : null; }
/** A typed amount as whole minor units of a currency with this many decimals, or null. */
export function flMinor(text: string, decimals: number): number | null { const m = /^(\d{1,12})(?:[.,](\d+))?$/.exec(text.trim()); return m && (m[2] ?? "").length <= decimals ? Number(`${m[1]}${(m[2] ?? "").padEnd(decimals, "0")}`) : null; }

export class LiveFleet {
  batches: FlBatch[] = [];
  there: Record<string, string> = {};                                                          // costs already in LynkAcc, with their reference there
  constructor(private motion: () => LiveMotion, private books: () => FlBooks | null, private offset_s: () => number = () => 0) {}

  private may(who: string, what: "manage" | "read_costs"): boolean { const r = this.motion().people.find((p) => p.id === who)?.role; return !!r && (MOTION.roles[what] as readonly string[]).includes(r); }
  /** The first and last day of a period in the business's own time. */
  span(p: (typeof FLEET.periods)[number]): FlSpan {
    const today = flDay(this.motion().now() + this.offset_s()), first = `${today.slice(0, 7)}-01`;
    if (p === "this_month") return { from: first, to: today };
    const end = flDay(flSec(first) - 86_400);
    return { from: `${end.slice(0, 7)}-01`, to: end };
  }
  private day(t: number): string { return flDay(t + this.offset_s()); }

  /** Fuel for 100 km between full fills whose last one is in the period; the fills between them count, a first fill alone never. */
  private use(u: MoUnit, s: FlSpan): number | null {
    let used = 0, metres = 0, run = 0, last: MoFill | null = null;
    for (const f of this.motion().fills.filter((x) => x.unit === u.id)) {
      if (last) run += f.amount;
      if (!f.full) continue;
      const d = this.day(f.t);
      if (last && d >= s.from && d <= s.to && f.odometer_m > last.odometer_m) { used += run; metres += f.odometer_m - last.odometer_m; }
      last = f; run = 0;
    }
    return metres ? flShare(used, 100_000, metres) : null;
  }

  /** Every unit's distance, costs, fuel use and fills to check in a period, for those who may read costs. */
  table(s: FlSpan, by: string): FlRow[] | null {
    if (!this.may(by, "read_costs")) return null;
    const M = this.motion();
    return M.units.map((u) => {
      const metres = M.trips.filter((t) => t.unit === u.id && this.day(t.start) >= s.from && this.day(t.start) <= s.to).reduce((n, t) => n + t.distance_m, 0), by_cur = new Map<string, FlMoney>();
      for (const c of M.costs) {
        if (c.unit !== u.id || c.day < s.from || c.day > s.to) continue;
        const r = by_cur.get(c.currency) ?? { currency: c.currency, total: 0, kinds: {}, per_km: null };
        r.total += c.amount; r.kinds[c.kind] = (r.kinds[c.kind] ?? 0) + c.amount; by_cur.set(c.currency, r);
      }
      const costs = [...by_cur.values()].map((r) => ({ ...r, per_km: metres ? flShare(r.total, 1000, metres) : null })).sort((a, b) => (a.currency < b.currency ? -1 : 1));
      return { unit: u.id, name: u.name, metres, costs, use: this.use(u, s), usual: this.use(u, { from: "0000-01-01", to: "9999-12-31" }), check: M.fills.filter((f) => f.unit === u.id && f.check.length && this.day(f.t) >= s.from && this.day(f.t) <= s.to).length };
    });
  }

  // ---- each cost to LynkAcc once
  /** Where a cost stands: waiting here, waiting there for a second person, in the books, already there, or in another currency. */
  stateOf(c: MoCost): "here" | "waiting" | "posted" | "there" | "other_currency" {
    if (this.there[c.id]) return "there";
    const B = this.books(), b = this.batches.filter((x) => x.costs.includes(c.id)).at(-1), s = b && B ? B.state(b.key) : "gone";
    return s !== "gone" ? s : B && c.currency !== B.currency() ? "other_currency" : "here";
  }
  /** The costs of one month still to go, in the books' own currency. */
  toSend(month: string, by: string): MoCost[] { return this.may(by, "read_costs") ? this.motion().costs.filter((c) => c.day.startsWith(`${month}-`) && c.amount > 0 && this.stateOf(c) === "here") : []; }
  send(month: string, by: string): MoRes & { amount?: number } {
    const B = this.books(), costs = this.toSend(month, by);
    if (!this.may(by, "read_costs")) return { ok: false, why: "not_allowed" };
    if (!B) return { ok: false, why: "no_books" };
    if (!costs.length) return { ok: false, why: "nothing_to_send" };
    const key = `fleet:${month}:${this.batches.filter((b) => b.month === month).length + 1}`, amount = costs.reduce((n, c) => n + c.amount, 0);
    const r = B.send({ day: costs.map((c) => c.day).sort().at(-1)!, amount, ref: key, key, by });
    if (!r.ok) return r;
    this.batches.push({ key, month, amount, costs: costs.map((c) => c.id), by });
    return { ok: true, id: key, amount };
  }
  /** A cost LynkAcc already has, for example from the garage's own bill: it keeps that reference and is never sent again. */
  alreadyThere(cost: string, ref: string, by: string): MoRes {
    const c = this.motion().costs.find((x) => x.id === cost);
    if (!this.may(by, "read_costs")) return { ok: false, why: "not_allowed" };
    if (!c || !["here", "other_currency"].includes(this.stateOf(c))) return { ok: false, why: "state" };
    if (!ref.trim()) return { ok: false, why: "ref_missing" };
    this.there[cost] = ref.trim();
    return { ok: true };
  }

  // ---- questions about the fleet
  /** Which question a person typed, in their own language: the listed question that shares most of its letter pairs, or none. */
  read(text: string, words: (q: FlAsk) => string): { ask: FlAsk | null; near: FlAsk[]; about: string | null; driver: boolean } {
    const M = this.motion(), said = flFold(text), has = (name: string): boolean => !!flFold(name) && ` ${said} `.includes(` ${flFold(name)} `);
    const unit = [...M.units].sort((a, b) => b.name.length - a.name.length).find((u) => has(u.name)), driver = M.people.some((p) => p.role === "driver" && has(p.id));
    const mine = flPairs(unit ? said.replace(flFold(unit.name), " ") : said), lists = FLEET.questions.map((q) => ({ q, p: flPairs(words(q)) }));
    const weight = (x: string): number => 1 / lists.filter((l) => l.p.has(x)).length;           // pairs every question has say little
    const score = lists.map(({ q, p }) => {
      const both = [...p].filter((x) => mine.has(x)).reduce((n, x) => n + weight(x), 0), all = [...p].reduce((n, x) => n + weight(x), 0);
      const known = [...mine].filter((x) => lists.some((l) => l.p.has(x))), ours = known.reduce((n, x) => n + weight(x), 0);
      return { q, s: all && ours ? (both / all + (both / ours) * (known.length / mine.size)) / 2 : 0 };   // how much of the question was said, and how much of what was said is the question
    }).sort((a, b) => b.s - a.s);
    const sure = score[0]!.s * 10_000 >= FLEET.min_match_bp && score[0]!.s > score[1]!.s;
    return { ask: sure ? score[0]!.q : null, near: score.slice(0, 3).map((x) => x.q), about: unit?.id ?? null, driver };
  }
  ask(text: string, words: (q: FlAsk) => string, s: FlSpan, by: string): FlAnswer {
    const r = this.read(text, words);
    if (r.driver) return { ok: false, why: "about_a_driver", near: r.near };
    return r.ask ? this.answer(r.ask, s, by, r.about) : { ok: false, why: "not_understood", near: r.near };
  }
  /** The answer to one listed question, the most pressing or the largest first, for the whole fleet or one unit. */
  answer(ask: FlAsk, s: FlSpan, by: string, about: string | null = null): FlAnswer {
    const M = this.motion(), money = ask === "cost_most" || ask === "cost_km" || ask === "fuel_high" || ask === "check_fills";
    if (!this.may(by, money ? "read_costs" : "manage")) return { ok: false, why: "not_allowed", near: [] };
    const inS = (d: string): boolean => d >= s.from && d <= s.to, units = M.units.filter((u) => !about || u.id === about), at = (u: MoUnit): { unit: string; name: string } => ({ unit: u.id, name: u.name });
    const rows = money ? this.table(s, by)! : [], row = (u: MoUnit): FlRow => rows.find((r) => r.unit === u.id)!;
    let lines: FlLine[] = [];
    if (ask === "cost_most" || ask === "cost_km") {
      lines = units.flatMap((u) => row(u).costs.map((c): FlLine => ({ ...at(u), value: ask === "cost_most" ? c.total : c.per_km ?? -1, of: ask === "cost_most" ? "money" : "money_km", currency: c.currency, records: M.costs.filter((x) => x.unit === u.id && x.currency === c.currency && inS(x.day)).length }))).filter((l) => l.value >= 0);
      const size = new Map<string, number>(); for (const l of lines) size.set(l.currency!, (size.get(l.currency!) ?? 0) + 1);
      lines.sort((a, b) => a.currency === b.currency ? b.value - a.value : size.get(b.currency!)! - size.get(a.currency!)! || (a.currency! < b.currency! ? -1 : 1));   // currencies are never compared
    } else if (ask === "fuel_high") lines = units.filter((u) => row(u).use !== null).map((u): FlLine => ({ ...at(u), value: row(u).use!, of: "use", note: u.energy, records: M.fills.filter((f) => f.unit === u.id && inS(this.day(f.t))).length })).sort((a, b) => (a.note === b.note ? b.value - a.value : a.note === "liquid" ? -1 : 1));
    else if (ask === "check_fills") lines = M.fills.filter((f) => f.check.length && inS(this.day(f.t)) && units.some((u) => u.id === f.unit)).map((f): FlLine => ({ ...at(M.unit(f.unit)!), value: f.amount, of: "fill", note: `${this.day(f.t)}|${M.unit(f.unit)!.energy}|${f.check.join(",")}`, records: 1 })).reverse();
    else if (ask === "service") lines = M.due().filter((d) => d.state !== "ok" && units.some((u) => u.id === d.unit)).map((d): FlLine => ({ ...at(M.unit(d.unit)!), value: d.left_days !== null && (d.left_m === null || d.left_days <= 14) ? d.left_days : d.left_m ?? 0, of: d.left_days !== null && (d.left_m === null || d.left_days <= 14) ? "days_left" : "metres_left", note: d.name, records: 1 }));
    else if (ask === "papers") {
      const today = flSec(this.day(M.now()));
      lines = M.docs.filter((d) => units.some((u) => u.id === d.of) && !M.docs.some((n) => n !== d && n.of === d.of && n.kind === d.kind && n.ends > d.ends)).map((d): FlLine => ({ ...at(M.unit(d.of)!), value: (flSec(d.ends) - today) / 86_400, of: "days_left", doc: d.kind, records: 1 })).filter((l) => l.value <= MOTION.documents.remind_days[0]).sort((a, b) => a.value - b.value);
    } else if (ask === "unsafe") lines = units.flatMap((u) => M.checks.filter((c) => c.unit === u.id).flatMap((c) => c.faults.filter((f) => f.fault === "unsafe" && !f.cleared_by).map((f): FlLine => ({ ...at(u), value: c.t, of: "fault", note: f.note, records: 1 }))));
    else {
      const days = (flSec(s.to) - flSec(s.from)) / 86_400 + 1;
      lines = units.map((u): FlLine => { const t = M.trips.filter((x) => x.unit === u.id && inS(this.day(x.start))), moved = new Set(t.map((x) => this.day(x.start))).size; return ask === "stood_still" ? { ...at(u), value: days - moved, of: "still", records: t.length } : { ...at(u), value: t.reduce((n, x) => n + x.distance_m, 0), of: "metres", records: t.length }; }).filter((l) => ask === "stood_still" || l.value > 0).sort((a, b) => b.value - a.value);
    }
    return { ok: true, ask, about, lines: lines.slice(0, FLEET.rows) };
  }
}

/** LynkAcc as a door: one journal, vehicle costs against costs owed and not yet billed, for a second person to approve. */
export function flBooksDoor(books: () => LiveBooks): FlBooks {
  return {
    currency: () => books().gl.entity.currency,
    send: (o) => { const r = books().sendKeyed({ date: o.day, lines: [[FLEET.books.debit, o.amount, 0], [FLEET.books.credit, 0, o.amount]], ref: o.ref, by: o.by, key: o.key, src: "fleet" }); return r.ok ? { ok: true } : { ok: false, why: r.why ?? "books" }; },
    state: (key) => { const b = books(); return b.gl.posted(key) ? "posted" : b.drafts.some((d) => d.env.key === key) ? "waiting" : "gone"; },
  };
}
