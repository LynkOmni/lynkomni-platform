/** The school's own things (build section 9B; catalog/school.v1.json own): its own fields, reports it makes itself, its shop for its own
 *  families, and lockers. On LiveSchool; fees are a door handed in. Nobody is ranked, and everybody sees only what they may see. */
import { SCHOOL } from "./school.generated.js";
import type { LiveFees } from "./schoolfees.js";
import { scDayOk } from "./schoollive.js";
import type { LiveSchool, ScRes, ScRole } from "./schoollive.js";

const SWN = SCHOOL.own, swnNo = (why: string): ScRes => ({ ok: false, why });
export type SwnKind = (typeof SWN.fields.kinds)[number];
export interface SwnField { id: string; name: string; kind: SwnKind; choices: string[]; see: ScRole[]; fill: ScRole[] }
export interface SwnValue { value: string; by: string; day: string }
/** `columns` are the register's words, or "own:" and the id of a field. `cls` empty: every class. */
export interface SwnReport { id: string; name: string; by: string; cls: string; where: { field: string; value: string } | null; columns: string[]; weekday: number | null }
export interface SwnItem { id: string; name: string; price: number; used: boolean; sizes: { size: string; stock: number }[]; on: boolean }
export interface SwnOrder { id: string; item: string; size: string; n: number; each: number; learner: string; who: string; day: string; state: "asked" | "ready" | "given" | "off"; given: string | null; swapped: string | null }
export interface SwnLocker { id: string; no: string; place: string; broken: boolean; learner: string | null; until: string | null }

/** 13 to 19 digits that pass a card's own check. */
export const swnCard = (s: string): boolean => (s.match(/(?:\d[ -]?){13,19}/g) ?? []).some((x) => { const d = x.replace(/\D/g, ""); let sum = 0; for (let i = 0; i < d.length; i++) { let n = Number(d[d.length - 1 - i]); if (i % 2) { n *= 2; if (n > 9) n -= 9; } sum += n; } return sum % 10 === 0; });
const swnWhole = (n: number, lo: number, hi: number): boolean => Number.isSafeInteger(n) && n >= lo && n <= hi;
const swnBy = (a: string, b: string): number => a.localeCompare(b, "en", { numeric: true });

export class LiveSchoolOwn {
  fields: SwnField[] = []; values = new Map<string, SwnValue>(); reports: SwnReport[] = []; items: SwnItem[] = []; orders: SwnOrder[] = []; lockers: SwnLocker[] = []; private n = 0;
  constructor(readonly school: LiveSchool, private fees: LiveFees | null = null) {}
  private id(k: string): string { return `${k}${++this.n}`; }
  /** Whether this person may look at this learner at all: a teacher only at those they teach. */
  mine(who: string, learner: string): boolean {
    const l = this.school.learner(learner), r = this.school.role(who); if (!l || l.state !== "enrolled" || !r) return false; if (r !== "teacher") return r !== "driver";
    const c = this.school.cls(l.cls ?? ""); return !!c && (c.teacher === who || c.subjects.some((s) => s.teacher === who));
  }

  // ---- own fields ----
  addField(by: string, d: { name: string; kind: SwnKind; choices: readonly string[]; see: readonly ScRole[]; fill: readonly ScRole[] }): ScRes {
    const F = SWN.fields, name = d.name.trim(), choices = [...new Set(d.choices.map((x) => x.trim()).filter(Boolean))]; if (!this.school.can(by, F.write)) return swnNo("not_allowed");
    if (!name || name.length > 60 || this.fields.some((f) => f.name.toLowerCase() === name.toLowerCase())) return swnNo("name"); if (!(F.kinds as readonly string[]).includes(d.kind)) return swnNo("state"); if (d.kind === "choice" && (choices.length < 2 || choices.length > F.choices_most)) return swnNo("own_choices"); if (!d.see.length) return swnNo("own_see"); if (this.fields.length >= F.most) return swnNo("own_many");
    const id = this.id("f"), see = [...new Set([...d.see, ...d.fill])]; this.fields.push({ id, name, kind: d.kind, choices: d.kind === "choice" ? choices : [], see, fill: [...new Set(d.fill)] }); return { ok: true, id };
  }
  /** A field taken away takes everything written in it along, and reports lose that column. */
  dropField(by: string, id: string): ScRes {
    if (!this.school.can(by, SWN.fields.write)) return swnNo("not_allowed"); if (!this.fields.some((f) => f.id === id)) return swnNo("state"); this.fields = this.fields.filter((f) => f.id !== id); for (const k of [...this.values.keys()]) if (k.startsWith(`${id}|`)) this.values.delete(k);
    for (const r of this.reports) { r.columns = r.columns.filter((c) => c !== `own:${id}`); if (r.where?.field === id) r.where = null; } return { ok: true };
  }
  fieldsFor(who: string): SwnField[] { const r = this.school.role(who); return r ? this.fields.filter((f) => f.see.includes(r)) : []; }
  mayFill(who: string, field: string): boolean { const f = this.fields.find((x) => x.id === field), r = this.school.role(who); return !!f && !!r && f.fill.includes(r); }
  value(who: string, field: string, learner: string): SwnValue | null { return this.fieldsFor(who).some((f) => f.id === field) && this.mine(who, learner) ? this.values.get(`${field}|${learner}`) ?? null : null; }
  /** An empty value takes the old one away. */
  fill(by: string, field: string, learner: string, value: string): ScRes {
    const f = this.fields.find((x) => x.id === field), v = value.trim(); if (!f || !this.mayFill(by, field) || !this.mine(by, learner)) return swnNo("not_allowed"); if (!v) { this.values.delete(`${field}|${learner}`); return { ok: true }; }
    if (swnCard(v)) return swnNo("own_card"); if (v.length > SWN.fields.text_max || (f.kind === "number" && !/^-?\d{1,12}$/.test(v)) || (f.kind === "day" && !scDayOk(v)) || (f.kind === "yes_no" && v !== "yes" && v !== "no") || (f.kind === "choice" && !f.choices.includes(v))) return swnNo("figure");
    this.values.set(`${field}|${learner}`, { value: v, by, day: this.school.today() }); return { ok: true };
  }

  // ---- own reports ----
  private column(who: string, c: string): boolean { return c.startsWith("own:") ? this.fieldsFor(who).some((f) => f.id === c.slice(4)) : c === "owed" ? !!this.fees && this.school.can(who, SWN.reports.money) : (SWN.reports.columns as readonly string[]).includes(c); }
  /** The columns this person may choose from. */
  columns(who: string): string[] { return [...SWN.reports.columns, ...this.fields.map((f) => `own:${f.id}`)].filter((c) => this.column(who, c)); }
  addReport(by: string, d: Omit<SwnReport, "id" | "by">): ScRes {
    if (!this.school.can(by, SWN.reports.write)) return swnNo("not_allowed"); const name = d.name.trim(); if (!name || this.reports.some((r) => r.by === by && r.name === name)) return swnNo("name"); if (!d.columns.length || d.columns.some((c) => !this.column(by, c))) return swnNo("own_columns"); if (d.cls && !this.school.cls(d.cls)) return swnNo("class");
    if (d.where && !this.fieldsFor(by).some((f) => f.id === d.where!.field)) return swnNo("own_columns"); if (d.weekday !== null && !swnWhole(d.weekday, 0, 6)) return swnNo("days"); if (this.reports.length >= SWN.reports.most) return swnNo("own_many"); const id = this.id("r"); this.reports.push({ ...d, name, columns: [...new Set(d.columns)], id, by }); return { ok: true, id };
  }
  dropReport(by: string, id: string): ScRes { const r = this.reports.find((x) => x.id === id); if (!r || (r.by !== by && !this.school.can(by, SCHOOL.record.lead))) return swnNo("not_allowed"); this.reports = this.reports.filter((x) => x !== r); return { ok: true }; }
  /** The report as this person may see it: fewer learners or columns than its maker saw, never more. `left` counts the columns kept back. */
  run(who: string, id: string): { columns: string[]; rows: { learner: string; cells: (string | number | null)[] }[]; left: number } | null {
    const r = this.reports.find((x) => x.id === id); if (!r || !this.school.can(who, SWN.reports.write)) return null; const columns = r.columns.filter((c) => this.column(who, c)), E = this.school, day = E.today(), term = E.terms.find((t) => t.from <= day && day <= t.to) ?? E.terms.at(-1);
    if (r.where && !this.fieldsFor(who).some((f) => f.id === r.where!.field)) return { columns, rows: [], left: r.columns.length - columns.length + 1 };   // who may not see the field may not learn it from who is on the list
    const rows = E.learners.filter((l) => this.mine(who, l.id) && (!r.cls || l.cls === r.cls) && (!r.where || this.values.get(`${r.where.field}|${l.id}`)?.value === r.where.value)).sort((a, b) => swnBy(a.name, b.name));
    const cell = (l: string, cls: string, c: string): string | number | null => c === "class" ? E.cls(cls)?.name ?? "" : c === "here" ? (term ? E.here(l, term.from, term.to).bp : null) : c === "missing" ? (term ? E.cls(cls)?.subjects.reduce((n, s) => n + E.subject(l, cls, s.subject, term.id).missing.length, 0) ?? 0 : null) : c === "owed" ? this.fees!.bills.filter((b) => b.learner === l).reduce((n, b) => n + this.fees!.owed(b.id), 0) : c === "locker" ? this.lockerOf(l)?.no ?? null : this.value(who, c.slice(4), l)?.value ?? null;
    return { columns, rows: rows.map((l) => ({ learner: l.id, cells: columns.map((c) => cell(l.id, l.cls ?? "", c)) })), left: r.columns.length - columns.length };
  }
  /** The reports this person set for today's day of the week (0 is Monday). */
  ready(who: string): SwnReport[] { const w = (new Date(`${this.school.today()}T00:00:00Z`).getUTCDay() + 6) % 7; return this.reports.filter((r) => r.by === who && r.weekday === w); }

  // ---- the school's shop ----
  addItem(by: string, d: { name: string; price: number; used: boolean; sizes: readonly { size: string; stock: number }[] }): ScRes {
    const S = SWN.shop, name = d.name.trim(), sizes = d.sizes.map((s) => ({ size: s.size.trim(), stock: s.stock })); if (!this.school.can(by, S.write)) return swnNo("not_allowed"); if (!name || this.items.some((i) => i.on && i.used === d.used && i.name.toLowerCase() === name.toLowerCase())) return swnNo("name");
    if (!swnWhole(d.price, 0, 1e12) || !sizes.length || sizes.length > S.sizes_most || sizes.some((s, i) => !swnWhole(s.stock, 0, 100_000) || sizes.findIndex((x) => x.size === s.size) !== i)) return swnNo("figure"); const id = this.id("i"); this.items.push({ id, name, price: d.price, used: d.used, sizes, on: true }); return { ok: true, id };
  }
  stock(by: string, item: string, size: string, add: number): ScRes { const s = this.items.find((i) => i.id === item)?.sizes.find((x) => x.size === size); if (!this.school.can(by, SWN.shop.write)) return swnNo("not_allowed"); if (!s || !swnWhole(s.stock + add, 0, 100_000) || !add) return swnNo("figure"); s.stock += add; return { ok: true }; }
  /** Off the shelf for families; what was asked for already stays. */
  shelf(by: string, item: string, on: boolean): ScRes { const i = this.items.find((x) => x.id === item); if (!this.school.can(by, SWN.shop.write)) return swnNo("not_allowed"); if (!i) return swnNo("state"); i.on = on; return { ok: true }; }
  speaks(who: string, learner: string): boolean { const l = this.school.learner(learner); return l?.state === "enrolled" && ((l.adult && l.id === who) || this.school.guardians.some((g) => g.learner === learner && g.person === who && g.limit === "none")); }
  private free(item: string, size: string): { size: string; stock: number } | undefined { return this.items.find((i) => i.id === item)?.sizes.find((s) => s.size === size); }
  ask(who: string, learner: string, item: string, size: string, n: number): ScRes {
    const i = this.items.find((x) => x.id === item && x.on), s = this.free(item, size), [lo, hi] = SWN.shop.each; if (!this.speaks(who, learner)) return swnNo("not_allowed"); if (!i || !s) return swnNo("state"); if (!swnWhole(n, lo, hi)) return swnNo("figure"); if (s.stock < n) return swnNo("own_none");
    s.stock -= n; const id = this.id("o"); this.orders.push({ id, item, size, n, each: i.price, learner, who, day: this.school.today(), state: "asked", given: null, swapped: null }); return { ok: true, id };
  }
  ordersOf(who: string, learner: string): SwnOrder[] { return this.speaks(who, learner) ? this.orders.filter((o) => o.learner === learner && o.who === who) : []; }
  /** Called off by the family or the school, only while nothing is on the bill. */
  callOff(by: string, id: string): ScRes { const o = this.orders.find((x) => x.id === id); if (!o || (o.who !== by && !this.school.can(by, SWN.shop.write))) return swnNo("not_allowed"); if (o.state !== "asked") return swnNo("own_ready"); o.state = "off"; this.free(o.item, o.size)!.stock += o.n; return { ok: true }; }
  /** Laid ready: now, and not before, it goes on the family's bill at the price the family saw. */
  lay(by: string, id: string): ScRes {
    const o = this.orders.find((x) => x.id === id), i = this.items.find((x) => x.id === o?.item); if (!this.school.can(by, SWN.shop.write)) return swnNo("not_allowed"); if (!o || !i || o.state !== "asked") return swnNo("state"); const cost = o.each * o.n;
    if (cost && this.fees) { const d = this.school.today(), pays = this.school.staff.find((s) => this.school.can(s.id, SCHOOL.fees.set)), term = this.school.terms.find((t) => t.from <= d && d <= t.to) ?? this.school.terms.at(-1); if (!pays || !term) return swnNo("state"); const r = this.fees.charge(pays.id, { learner: o.learner, term: term.id, name: [i.name, o.size, o.n > 1 ? `${o.n}×` : ""].filter(Boolean).join(" "), amount: cost, due: d }); if (!r.ok) return r; }
    o.state = "ready"; return { ok: true };
  }
  hand(by: string, id: string): ScRes { const o = this.orders.find((x) => x.id === id); if (!this.school.can(by, SWN.shop.write)) return swnNo("not_allowed"); if (!o || o.state !== "ready") return swnNo("state"); o.state = "given"; o.given = this.school.today(); return { ok: true }; }
  /** Another size of the same thing, for as long as the register says after it was handed over. */
  swap(by: string, id: string, size: string): ScRes {
    const o = this.orders.find((x) => x.id === id), to = o && this.free(o.item, size); if (!this.school.can(by, SWN.shop.write)) return swnNo("not_allowed"); if (!o || !to || o.size === size || o.state === "off") return swnNo("state"); if (o.given && Date.parse(this.school.today()) - Date.parse(o.given) > SWN.shop.swap_days * 86_400_000) return swnNo("own_late"); if (to.stock < o.n) return swnNo("own_none");
    to.stock -= o.n; this.free(o.item, o.size)!.stock += o.n; o.size = size; o.swapped = this.school.today(); return { ok: true };
  }

  // ---- lockers ----
  /** A row of lockers at once: from one number to another. Numbers already there are left alone. */
  addLockers(by: string, place: string, from: number, to: number): ScRes & { made: number } {
    if (!this.school.can(by, SWN.lockers.write)) return { ...swnNo("not_allowed"), made: 0 }; if (!place.trim()) return { ...swnNo("name"), made: 0 }; if (!swnWhole(from, 1, 99_999) || !swnWhole(to, from, 99_999) || to - from >= 500 || this.lockers.length + to - from + 1 > SWN.lockers.most) return { ...swnNo("figure"), made: 0 }; let made = 0;
    for (let i = from; i <= to; i++) if (!this.lockers.some((l) => l.no === String(i))) { this.lockers.push({ id: this.id("l"), no: String(i), place: place.trim(), broken: false, learner: null, until: null }); made++; } this.lockers.sort((a, b) => swnBy(a.no, b.no)); return { ok: true, made };
  }
  lockerOf(learner: string): SwnLocker | undefined { return this.lockers.find((l) => l.learner === learner && !this.over(l)); }
  /** The last day has passed, or the learner has left: somebody should empty it. */
  over(l: SwnLocker): boolean { return l.learner !== null && (this.school.learner(l.learner)?.state !== "enrolled" || (l.until !== null && l.until < this.school.today())); }
  give(by: string, locker: string, learner: string, until: string): ScRes {
    const l = this.lockers.find((x) => x.id === locker); if (!this.school.can(by, SWN.lockers.write)) return swnNo("not_allowed"); if (this.school.learner(learner)?.state !== "enrolled") return swnNo("no_learner"); if (!l || l.learner || l.broken) return swnNo("own_locker"); if (this.lockerOf(learner)) return swnNo("own_has"); if (!scDayOk(until) || until < this.school.today()) return swnNo("days"); l.learner = learner; l.until = until; return { ok: true };
  }
  /** Everybody of a class who has none, in the order of their names; `left` are those for whom no locker was free. */
  giveClass(by: string, cls: string, until: string): ScRes & { given: number; left: string[] } {
    const out = { given: 0, left: [] as string[] }; if (!this.school.can(by, SWN.lockers.write)) return { ...swnNo("not_allowed"), ...out }; if (!this.school.cls(cls)) return { ...swnNo("class"), ...out }; if (!scDayOk(until) || until < this.school.today()) return { ...swnNo("days"), ...out };
    for (const x of this.school.roll(cls).filter((y) => !this.lockerOf(y.id)).sort((a, b) => swnBy(a.name, b.name))) { const l = this.lockers.find((y) => !y.learner && !y.broken); if (!l) { out.left.push(x.id); continue; } l.learner = x.id; l.until = until; out.given++; } return { ok: true, ...out };
  }
  back(by: string, locker: string): ScRes { const l = this.lockers.find((x) => x.id === locker); if (!this.school.can(by, SWN.lockers.write)) return swnNo("not_allowed"); if (!l?.learner) return swnNo("state"); l.learner = null; l.until = null; return { ok: true }; }
  mend(by: string, locker: string, broken: boolean): ScRes { const l = this.lockers.find((x) => x.id === locker); if (!this.school.can(by, SWN.lockers.write)) return swnNo("not_allowed"); if (!l) return swnNo("state"); l.broken = broken; return { ok: true }; }
}
