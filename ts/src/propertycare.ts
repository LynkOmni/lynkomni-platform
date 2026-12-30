/** LynkProperty's upkeep (section 9B; rules in catalog/property.v1.json upkeep): problems reported and followed to the end, outside
 *  workers, planned upkeep and papers that end, looks round a home, meters, keys and getting a unit ready. On LiveProperty, with or
 *  without internet; photos stay in LynkFiles and only their references come here. */
import { PROPERTY } from "./property.generated.js";
import { letAdd, letDayOk, letDays, letMonths, letRound } from "./propertylive.js";
import type { LetRes, LiveProperty } from "./propertylive.js";

const LU = PROPERTY.upkeep;
export type LcKind = (typeof LU.kinds)[number];
export type LcHaste = keyof typeof LU.hours;
export interface LcWorker { id: string; name: string; does: LcKind[]; insured_to: string | null; licence_to: string | null }
export interface LcJob { id: string; place: string; unit: string | null; kind: LcKind; what: string; photos: string[]; by: string; t: number; haste: LcHaste; hastes: { from: LcHaste; to: LcHaste; by: string; reason: string }[]; worker: string | null; visit: { from: number; to: number; yes: string | null } | null; quote: { amount: number; by: string; ok: string | null } | null; done: { by: string; t: number; note: string; photos: string[]; cost: number } | null; state: (typeof LU.states)[number]; again: { t: number; note: string }[]; stars: number | null; /** What whoever comes should know, for example a dog; gone when the job closes. */ entry?: string }
export interface LcPlan { id: string; place: string; unit: string | null; kind: LcKind; what: string; months: number; next: string; law: boolean; jobs: { due: string; job: string }[] }
export interface LcPaper { id: string; place: string; unit: string | null; what: string; ref: string; ends: string }
export interface LcItem { room: string; item: string; found: (typeof LU.found)[number]; note: string; photos: string[] }
export interface LcCheck { id: string; unit: string; lease: string | null; kind: (typeof LU.checks)[number]; day: string; by: string; items: LcItem[]; signed: { by: string; note: string } | null }
export interface LcMeter { id: string; place: string; units: string[]; kind: (typeof LU.meters)[number]; digits: number; reads: { day: string; value: number; by: string; new_meter: boolean; photo: string }[] }
export interface LcKey { id: string; unit: string; what: string; out: { to: string; day: string; back: string | null }[] }
export interface LcReady { unit: string; from: string; steps: Partial<Record<(typeof LU.steps)[number], { by: string; day: string }>> }

const lcNo = (why: string): LetRes => ({ ok: false, why }), lcWhole = (n: number, min = 0): boolean => Number.isSafeInteger(n) && n >= min, LC_RANK: Record<LcHaste, number> = { urgent: 2, soon: 1, normal: 0 };

export class LiveUpkeep {
  workers: LcWorker[] = []; jobs: LcJob[] = []; plans: LcPlan[] = []; papers: LcPaper[] = []; checks: LcCheck[] = []; meters: LcMeter[] = []; keys: LcKey[] = []; ready: LcReady[] = [];
  private n = 0;
  constructor(public h: LiveProperty, public now: () => number) {}
  private id(p: string): string { return `${p}${++this.n}`; }
  private staff(by: string): boolean { return this.h.can(by, LU.set); }
  /** The agreement a person has for a unit today, or for anything in this place. */
  private lives(person: string, place: string, unit: string | null): boolean { return this.h.leases.some((l) => l.tenants.includes(person) && this.h.state(l) === "running" && (unit ? l.unit === unit || this.h.unit(l.unit)!.inside === unit : this.h.unit(l.unit)!.place === place)); }

  // ---- problems ----
  /** A tenant's report from their own home or a shared area. Danger is urgent at once, whatever else was said. */
  report(by: string, d: { place: string; unit?: string; kind: LcKind; what: string; photos?: string[]; t?: number; entry?: string }): LetRes {
    const unit = d.unit ?? null; if (!this.h.place(d.place) || (unit && this.h.unit(unit)?.place !== d.place)) return lcNo("place"); if (!this.staff(by) && !this.lives(by, d.place, unit)) return lcNo("not_allowed"); if (!(LU.kinds as readonly string[]).includes(d.kind) || !d.what.trim()) return lcNo("what");
    const id = this.id("j"); this.jobs.push({ id, place: d.place, unit, kind: d.kind, what: d.what.trim(), photos: d.photos ?? [], by, t: d.t ?? this.now(), haste: (LU.urgent as readonly string[]).includes(d.kind) ? "urgent" : "normal", hastes: [], worker: null, visit: null, quote: null, done: null, state: "new", again: [], stars: null, ...(d.entry?.trim() ? { entry: d.entry.trim().slice(0, PROPERTY.desk.entry_most) } : {}) }); return { ok: true, id };
  }
  private job(id: string): LcJob | undefined { return this.jobs.find((j) => j.id === id); }
  setHaste(id: string, by: string, to: LcHaste, reason = ""): LetRes { const j = this.job(id); if (!this.staff(by)) return lcNo("not_allowed"); if (!j || j.state === "closed") return lcNo("closed"); if (LC_RANK[to] < LC_RANK[j.haste] && !reason.trim()) return lcNo("reason"); if (to !== j.haste) { j.hastes.push({ from: j.haste, to, by, reason: reason.trim() }); j.haste = to; } return { ok: true }; }
  addWorker(by: string, d: Omit<LcWorker, "id">): LetRes { if (!this.staff(by)) return lcNo("not_allowed"); if (!d.name.trim() || !d.does.length || [d.insured_to, d.licence_to].some((x) => x !== null && !letDayOk(x))) return lcNo("name"); const id = this.id("w"); this.workers.push({ ...d, name: d.name.trim(), id }); return { ok: true, id }; }
  /** Given to a member of staff or an outside worker whose papers are in date. */
  give(id: string, by: string, to: string): LetRes {
    const j = this.job(id), w = this.workers.find((x) => x.id === to), day = this.h.today(); if (!this.staff(by)) return lcNo("not_allowed"); if (!j || j.state === "closed" || j.state === "done") return lcNo("closed"); if (!w && !this.h.staff.some((s) => s.id === to)) return lcNo("worker");
    if (w) { if (w.insured_to === null || w.insured_to < day) return lcNo("insurance_ended"); if (w.licence_to !== null && w.licence_to < day) return lcNo("licence_ended"); if (!w.does.includes(j.kind)) return lcNo("not_their_work"); }
    j.worker = to; j.state = "given"; return { ok: true };
  }
  /** A time to come in. An urgent job may go in at once; any other waits for the tenant's yes. */
  visit(id: string, by: string, from: number, to: number): LetRes { const j = this.job(id); if (!this.staff(by) && j?.worker !== by) return lcNo("not_allowed"); if (!j || j.state !== "given") return lcNo("closed"); if (to <= from || from < this.now()) return lcNo("days"); j.visit = { from, to, yes: null }; return { ok: true }; }
  sayYes(id: string, tenant: string): LetRes { const j = this.job(id); if (!j?.visit) return lcNo("nothing_waiting"); if (!this.lives(tenant, j.place, j.unit)) return lcNo("not_allowed"); j.visit.yes = tenant; return { ok: true }; }
  mayEnter(id: string): boolean { const j = this.job(id); return !!j && j.state === "given" && (!j.unit || j.haste === "urgent" || !!j.visit?.yes || !this.h.holding(j.unit, this.h.today(), this.h.today()).length); }
  quote(id: string, by: string, amount: number): LetRes { const j = this.job(id); if (!this.staff(by) && j?.worker !== by) return lcNo("not_allowed"); if (!j || j.state !== "given") return lcNo("closed"); if (!lcWhole(amount, 1)) return lcNo("amount"); j.quote = { amount, by, ok: amount <= this.h.place(j.place)!.cost_limit ? by : null }; return { ok: true }; }
  okQuote(id: string, by: string): LetRes { const q = this.job(id)?.quote; if (!this.h.can(by, LU.approve)) return lcNo("not_allowed"); if (!q || q.ok) return lcNo("nothing_waiting"); if (q.by === by) return lcNo("own_work"); q.ok = by; return { ok: true }; }
  /** Done, with what it really cost. Above what was agreed it waits for a yes in the costs, and the work still counts as done. */
  finish(id: string, by: string, d: { note: string; photos?: string[]; cost?: number }): LetRes {
    const j = this.job(id), cost = d.cost ?? 0; if (!j || j.state !== "given") return lcNo("closed"); if (!this.staff(by) && j.worker !== by) return lcNo("not_allowed"); if (!this.mayEnter(id)) return lcNo("no_yes_to_enter"); if (j.quote && !j.quote.ok) return lcNo("quote_waiting"); if (!d.note.trim()) return lcNo("what"); if (!lcWhole(cost)) return lcNo("amount");
    j.done = { by, t: this.now(), note: d.note.trim(), photos: d.photos ?? [], cost }; j.state = "done"; return { ok: true };
  }
  /** The person who reported it says it is fixed, or that it is not: then it opens again and keeps its history. */
  fixed(id: string, by: string, yes: boolean, d: { stars?: number; note?: string } = {}): LetRes {
    const j = this.job(id); if (!j || j.state !== "done") return lcNo("nothing_waiting"); if (by !== j.by && !this.lives(by, j.place, j.unit)) return lcNo("not_allowed"); if (d.stars !== undefined && (!lcWhole(d.stars, 1) || d.stars > 5)) return lcNo("amount");
    if (yes) { j.state = "closed"; delete j.entry; j.stars = d.stars ?? null; return { ok: true }; } if (!d.note?.trim()) return lcNo("what"); j.again.push({ t: this.now(), note: d.note.trim() }); j.state = "given"; j.visit = null; j.done = null; return { ok: true };
  }
  /** Closes what was done and not answered in the days kept, once the tenant was told. */
  closeQuiet(told: (job: string) => boolean): string[] { const out: string[] = []; for (const j of this.jobs) if (j.state === "done" && this.now() - j.done!.t >= LU.confirm_days * 86_400 && told(j.id)) { j.state = "closed"; delete j.entry; out.push(j.id); } return out; }
  /** Jobs past their hours, the most urgent and the oldest first. */
  late(t = this.now()): { id: string; haste: LcHaste; over: number }[] { return this.jobs.filter((j) => j.state === "new" || j.state === "given").map((j) => ({ id: j.id, haste: j.haste, over: t - (j.again.at(-1)?.t ?? j.t) - LU.hours[j.haste] * 3600 })).filter((x) => x.over > 0).sort((a, b) => LC_RANK[b.haste] - LC_RANK[a.haste] || b.over - a.over); }
  /** What a done job cost goes to the place's owners, once. */
  toCosts(id: string, by: string): LetRes { const j = this.job(id); if (!j?.done || !j.done.cost) return lcNo("nothing_waiting"); const what = `${j.id}: ${j.what}`; if (this.h.costs.some((c) => c.what === what)) return lcNo("already"); return this.h.cost(by, { place: j.place, ...(j.unit ? { unit: j.unit } : {}), kind: "repair", what, amount: j.done.cost, day: this.h.today() }); }
  tenantJobs(person: string): LcJob[] { return this.jobs.filter((j) => j.by === person || (j.unit !== null && this.lives(person, j.place, j.unit))); }

  // ---- upkeep that comes round, and papers that end ----
  plan(by: string, d: { place: string; unit?: string; kind: LcKind; what: string; months: number; first: string; law?: boolean }): LetRes { if (!this.staff(by)) return lcNo("not_allowed"); if (!this.h.place(d.place) || (d.unit && this.h.unit(d.unit)?.place !== d.place)) return lcNo("place"); if (!d.what.trim() || !lcWhole(d.months, 1) || d.months > 240) return lcNo("what"); if (!letDayOk(d.first)) return lcNo("days"); const id = this.id("m"); this.plans.push({ id, place: d.place, unit: d.unit ?? null, kind: d.kind, what: d.what.trim(), months: d.months, next: d.first, law: d.law ?? false, jobs: [] }); return { ok: true, id }; }
  /** Opens a job for all that is due within some days, once for each time it is due. The next time counts from the day it was due. */
  bringUp(by: string, ahead = 14): string[] { const out: string[] = [], to = letAdd(this.h.today(), ahead); if (!this.staff(by)) return out; for (const p of this.plans) while (p.next <= to) { const j = this.report(by, { place: p.place, ...(p.unit ? { unit: p.unit } : {}), kind: p.kind, what: p.what }).id!; if (p.law) this.job(j)!.haste = "soon"; p.jobs.push({ due: p.next, job: j }); out.push(j); p.next = letMonths(p.next, p.months); } return out; }
  paper(by: string, d: Omit<LcPaper, "id">): LetRes { if (!this.staff(by)) return lcNo("not_allowed"); if (!this.h.place(d.place) || !d.what.trim() || !d.ref.trim()) return lcNo("what"); if (!letDayOk(d.ends)) return lcNo("days"); const id = this.id("d"); this.papers.push({ ...d, id }); return { ok: true, id }; }
  /** Papers ended or ending soon; only the newest of each kind for a unit or place counts. */
  papersDue(ahead = 60): { id: string; left: number }[] { const last = new Map<string, LcPaper>(); for (const p of this.papers) { const k = `${p.place}|${p.unit}|${p.what}`, o = last.get(k); if (!o || p.ends > o.ends) last.set(k, p); } return [...last.values()].map((p) => ({ id: p.id, left: letDays(this.h.today(), p.ends) })).filter((x) => x.left <= ahead).sort((a, b) => a.left - b.left); }

  // ---- looking round a home ----
  look(by: string, d: { unit: string; kind: LcCheck["kind"]; items: LcItem[] }): LetRes { const day = this.h.today(); if (!this.staff(by)) return lcNo("not_allowed"); if (!this.h.unit(d.unit)) return lcNo("place"); if (!d.items.length || d.items.some((i) => !i.room.trim() || !i.item.trim() || (i.found !== "good" && !i.note.trim()))) return lcNo("what"); const l = this.h.leases.filter((x) => x.unit === d.unit && x.ok && x.from <= letAdd(day, 14)).at(-1); const id = this.id("k"); this.checks.push({ id, unit: d.unit, lease: l?.id ?? null, kind: d.kind, day, by, items: structuredClone(d.items), signed: null }); return { ok: true, id }; }
  /** The tenant signs what was written, with their own words beside it when they see it differently. */
  signLook(id: string, tenant: string, note = ""): LetRes { const c = this.checks.find((x) => x.id === id), l = c?.lease ? this.h.lease(c.lease) : undefined; if (!c || !l?.tenants.includes(tenant)) return lcNo("not_allowed"); if (c.signed) return lcNo("already"); c.signed = { by: tenant, note: note.trim() }; return { ok: true }; }
  /** Moving out beside moving in: only what was damaged or is missing and was not so before. Wear is shown apart and never charged. */
  compare(lease: string): { room: string; item: string; was: string; is: string; wear: boolean }[] | null {
    const of = (k: LcCheck["kind"]): LcCheck | undefined => this.checks.filter((c) => c.lease === lease && c.kind === k).at(-1), a = of("move_in"), b = of("move_out"); if (!a || !b) return null; const order = LU.found as readonly string[];
    return b.items.flatMap((i) => { const w = a.items.find((x) => x.room === i.room && x.item === i.item); return !w || order.indexOf(i.found) <= order.indexOf(w.found) ? [] : [{ room: i.room, item: i.item, was: w.note || w.found, is: i.note || i.found, wear: i.found === "worn" }]; });
  }

  // ---- meters ----
  addMeter(by: string, d: { place: string; units: string[]; kind: LcMeter["kind"]; digits?: number }): LetRes { if (!this.staff(by)) return lcNo("not_allowed"); if (!d.units.length || d.units.some((u) => this.h.unit(u)?.place !== d.place) || new Set(d.units).size !== d.units.length) return lcNo("place"); const id = this.id("e"); this.meters.push({ id, place: d.place, units: [...d.units], kind: d.kind, digits: d.digits ?? 6, reads: [] }); return { ok: true, id }; }
  /** A reading in thousandths. Lower than the last one is refused unless the meter is new or went round. */
  read(id: string, by: string, day: string, value: number, d: { new_meter?: boolean; round?: boolean; photo?: string } = {}): LetRes {
    const m = this.meters.find((x) => x.id === id), last = m?.reads.at(-1); if (!m) return lcNo("meter"); if (!this.staff(by) && !m.units.some((u) => this.lives(by, m.place, u))) return lcNo("not_allowed"); if (!lcWhole(value) || value >= 10 ** m.digits * 1000) return lcNo("amount"); if (!letDayOk(day) || day > this.h.today() || (last && day <= last.day)) return lcNo("days");
    if (last && !d.new_meter && value < last.value && !d.round) return lcNo("lower_than_last"); m.reads.push({ day, value, by, new_meter: d.new_meter ?? false, photo: d.photo ?? "" }); return { ok: true };
  }
  /** What was used between two readings, in thousandths. Across a new meter nothing is guessed. */
  used(id: string, from: string, to: string): number | null { const m = this.meters.find((x) => x.id === id), a = m?.reads.findIndex((r) => r.day === from) ?? -1, b = m?.reads.findIndex((r) => r.day === to) ?? -1; if (!m || a < 0 || b <= a) return null; let n = 0; for (let i = a + 1; i <= b; i++) { if (m.reads[i]!.new_meter) return null; const x = m.reads[i]!.value - m.reads[i - 1]!.value; n += x < 0 ? x + 10 ** m.digits * 1000 : x; } return n; }
  /** Charges what was used at a price for one whole unit of it, shared between the homes on the meter so that it adds up exactly. What an empty home would pay stays with the landlord. */
  chargeUse(id: string, by: string, d: { from: string; to: string; price: number; share: (typeof LU.share_by)[number]; people?: Record<string, number>; due: string }): LetRes & { total: number; rows: { unit: string; amount: number; bill: string | null }[] } {
    const m = this.meters.find((x) => x.id === id), use = this.used(id, d.from, d.to), out = { total: 0, rows: [] as { unit: string; amount: number; bill: string | null }[] }; if (!this.h.can(by, PROPERTY.rent.set)) return { ...lcNo("not_allowed"), ...out }; if (!m || use === null) return { ...lcNo("reading"), ...out }; if (!lcWhole(d.price, 1)) return { ...lcNo("amount"), ...out };
    const w = m.units.map((u) => (d.share === "area" ? this.h.unit(u)!.area : d.share === "people" ? d.people?.[u] ?? 0 : 1)), all = w.reduce((n, x) => n + x, 0); if (!all || w.some((x) => !lcWhole(x))) return { ...lcNo("share"), ...out }; out.total = letRound(BigInt(use) * BigInt(d.price), 1000n);
    const t = BigInt(out.total), raw = w.map((x, i) => ({ i, q: Number((t * BigInt(x)) / BigInt(all)), r: Number((t * BigInt(x)) % BigInt(all)) })); let more = out.total - raw.reduce((n, x) => n + x.q, 0); for (const x of [...raw].sort((a, b) => b.r - a.r || a.i - b.i)) { if (more-- <= 0) break; x.q++; }
    for (const x of raw) { const unit = m.units[x.i]!, l = this.h.holding(unit, d.to, d.to).find((y) => y.unit === unit && this.h.signedAll(y)); const r = l && x.q ? this.h.charge(by, l.id, { kind: "utility", name: m.kind, amount: x.q, due: d.due, ref: `${id}:${d.to}` }) : null; out.rows.push({ unit, amount: x.q, bill: r?.ok ? r.id! : null }); }
    return { ok: true, ...out };
  }

  // ---- keys and getting a unit ready ----
  addKey(by: string, unit: string, what: string): LetRes { if (!this.staff(by)) return lcNo("not_allowed"); if (!this.h.unit(unit) || !what.trim()) return lcNo("what"); const id = this.id("q"); this.keys.push({ id, unit, what: what.trim(), out: [] }); return { ok: true, id }; }
  keyOut(id: string, by: string, to: string): LetRes { const k = this.keys.find((x) => x.id === id); if (!this.staff(by)) return lcNo("not_allowed"); if (!k || !to.trim()) return lcNo("what"); if (k.out.at(-1)?.back === null) return lcNo("already_out"); k.out.push({ to, day: this.h.today(), back: null }); return { ok: true }; }
  keyBack(id: string, by: string): LetRes { const o = this.keys.find((x) => x.id === id)?.out.at(-1); if (!this.staff(by)) return lcNo("not_allowed"); if (!o || o.back !== null) return lcNo("nothing_waiting"); o.back = this.h.today(); return { ok: true }; }
  keysWith(person: string): string[] { return this.keys.filter((k) => k.out.at(-1)?.back === null && k.out.at(-1)!.to === person).map((k) => k.id); }
  startReady(by: string, unit: string): LetRes { const day = this.h.today(); if (this.ready.some((r) => r.unit === unit && !r.steps.checked)) return lcNo("already"); const r = this.h.offUse(by, unit, "not_ready", day); if (!r.ok) return r; this.ready.push({ unit, from: day, steps: {} }); return { ok: true }; }
  /** Steps in their order; whoever cleaned or repaired never makes the last check. The last one opens the unit again. */
  step(by: string, unit: string, step: (typeof LU.steps)[number]): LetRes { const r = this.ready.find((x) => x.unit === unit && !x.steps.checked), at = LU.steps.indexOf(step); if (!this.staff(by)) return lcNo("not_allowed"); if (!r) return lcNo("nothing_waiting"); if (LU.steps.slice(0, at).some((s) => !r.steps[s])) return lcNo("step_before"); if (r.steps[step]) return lcNo("already"); if (step === "checked" && (r.steps.cleaned!.by === by || r.steps.repaired!.by === by)) return lcNo("own_work"); r.steps[step] = { by, day: this.h.today() }; if (step === "checked") this.h.backInUse(by, unit, this.h.today()); return { ok: true }; }
}

export interface LcMotion { id: string; what: string; kind: "ordinary" | "special"; closes: string; quorum_bp: number; votes: Record<string, { yes: boolean | null; by: string }>; secret: boolean; result: { yes: number; no: number; carried: boolean; why: "carried" | "not_enough" | "no_quorum" } | null }
export interface LcBooking { id: string; space: string; unit: string; from: number; to: number }

/** An owners' or residents' association (rules together): budget by weight, votes by weight, a reserve and shared spaces. */
export class LiveTogether {
  weights: Record<string, number> = {}; speaks: Record<string, string> = {}; motions: LcMotion[] = []; budgets: { id: string; name: string; amount: number; parts: { unit: string; amount: number }[]; motion: string | null }[] = []; spaces: { id: string; name: string; most_hours: number; most_ahead: number }[] = []; booked: LcBooking[] = [];
  private n = 0;
  constructor(public h: LiveProperty, public place: string, public now: () => number) {}
  /** Every unit's weight, such as its share in the title; and who speaks for it. */
  setWeights(by: string, w: Record<string, number>, speaks: Record<string, string>): LetRes { if (!this.h.can(by, PROPERTY.together.set)) return lcNo("not_allowed"); if (!Object.keys(w).length || Object.entries(w).some(([u, x]) => this.h.unit(u)?.place !== this.place || !lcWhole(x, 1))) return lcNo("amount"); if (this.motions.some((m) => !m.result)) return lcNo("vote_open"); this.weights = { ...w }; this.speaks = { ...speaks }; return { ok: true }; }
  private all(): number { return Object.values(this.weights).reduce((n, x) => n + x, 0); }
  /** A budget shared by weight, adding up exactly. It is asked for only once a vote carried it, when there is one. */
  budget(by: string, name: string, amount: number, motion: string | null = null): LetRes {
    if (!this.h.can(by, PROPERTY.together.set)) return lcNo("not_allowed"); if (!lcWhole(amount, 1) || !name.trim() || !this.all()) return lcNo("amount"); if (motion && !this.motions.find((m) => m.id === motion)?.result?.carried) return lcNo("not_carried");
    const all = BigInt(this.all()), rows = Object.entries(this.weights).map(([unit, w], i) => ({ unit, i, q: Number((BigInt(amount) * BigInt(w)) / all), r: (BigInt(amount) * BigInt(w)) % all })); let more = amount - rows.reduce((n, x) => n + x.q, 0); for (const x of [...rows].sort((a, b) => (b.r > a.r ? 1 : b.r < a.r ? -1 : a.i - b.i))) { if (more-- <= 0) break; x.q++; }
    const id = `g${++this.n}`; this.budgets.push({ id, name: name.trim(), amount, parts: rows.map((r) => ({ unit: r.unit, amount: r.q })), motion }); return { ok: true, id };
  }
  propose(by: string, d: { what: string; kind: LcMotion["kind"]; closes: string; quorum_bp: number; secret?: boolean }): LetRes { if (!this.h.can(by, PROPERTY.together.set) && !Object.values(this.speaks).includes(by)) return lcNo("not_allowed"); if (!d.what.trim() || !lcWhole(d.quorum_bp) || d.quorum_bp > 10_000 || !letDayOk(d.closes) || d.closes < this.h.today()) return lcNo("what"); const id = `t${++this.n}`; this.motions.push({ id, what: d.what.trim(), kind: d.kind, closes: d.closes, quorum_bp: d.quorum_bp, votes: {}, secret: d.secret ?? false, result: null }); return { ok: true, id }; }
  /** One vote for a unit by whoever speaks for it; it may be changed until the vote closes. A secret one goes through LynkVote. */
  vote(id: string, unit: string, by: string, yes: boolean | null): LetRes { const m = this.motions.find((x) => x.id === id); if (!m || m.result || this.h.today() > m.closes) return lcNo("closed"); if (m.secret) return lcNo("lynkvote"); if (this.speaks[unit] !== by || !this.weights[unit]) return lcNo("not_allowed"); m.votes[unit] = { yes, by }; return { ok: true }; }
  close(id: string, fromLynkVote?: { yes: number; no: number; here: number }): LetRes {
    const m = this.motions.find((x) => x.id === id); if (!m || m.result) return lcNo("closed"); if (this.h.today() <= m.closes) return lcNo("not_ended"); if (m.secret && !fromLynkVote) return lcNo("lynkvote"); const w = (f: (v: boolean | null) => boolean): number => Object.entries(m.votes).filter(([, v]) => f(v.yes)).reduce((n, [u]) => n + this.weights[u]!, 0), yes = fromLynkVote?.yes ?? w((v) => v === true), nay = fromLynkVote?.no ?? w((v) => v === false), here = fromLynkVote?.here ?? w(() => true), all = this.all();
    const quorum = here * 10_000 >= m.quorum_bp * all, carried = quorum && (m.kind === "ordinary" ? yes > nay : yes * 10_000 >= PROPERTY.together.special_bp * all); m.result = { yes, no: nay, carried, why: carried ? "carried" : quorum ? "not_enough" : "no_quorum" }; return { ok: true };
  }
  addSpace(by: string, name: string, most_hours: number, most_ahead: number): LetRes { if (!this.h.can(by, PROPERTY.together.set)) return lcNo("not_allowed"); if (!name.trim() || !lcWhole(most_hours, 1) || !lcWhole(most_ahead, 1)) return lcNo("amount"); const id = `h${++this.n}`; this.spaces.push({ id, name: name.trim(), most_hours, most_ahead }); return { ok: true, id }; }
  book(space: string, unit: string, by: string, from: number, to: number): LetRes {
    const s = this.spaces.find((x) => x.id === space); if (!s) return lcNo("place"); if (this.speaks[unit] !== by && !this.h.leases.some((l) => l.unit === unit && l.tenants.includes(by) && this.h.state(l) === "running")) return lcNo("not_allowed"); if (to <= from || from < this.now()) return lcNo("days"); if (to - from > s.most_hours * 3600) return lcNo("too_long");
    if (this.booked.some((b) => b.space === space && b.from < to && b.to > from)) return lcNo("taken"); if (this.booked.filter((b) => b.space === space && b.unit === unit && b.to > this.now()).length >= s.most_ahead) return lcNo("limit"); const id = `x${++this.n}`; this.booked.push({ id, space, unit, from, to }); return { ok: true, id };
  }
}
