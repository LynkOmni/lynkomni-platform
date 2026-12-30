/** What a tenant does for themself (build section 9B; catalog/property.v1.json tenant): paying a part, paying by itself under their own
 *  instruction, parts between people who share a home, receipts, the papers of the home, the list for moving in and out, times that suit
 *  them for a visit, photos on a report, notices to a building and its shared spaces. Works on LiveProperty and LiveUpkeep only. Money
 *  counts only on the provider's answer, and nothing here decides about a person. */
import { PROPERTY } from "./property.generated.js";
import { letAdd, letDayOk, letDays, letShare } from "./propertylive.js";
import type { LetBill, LetLease, LetPay, LetRes, LiveProperty } from "./propertylive.js";
import type { LiveTogether, LiveUpkeep } from "./propertycare.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const TNL = PROPERTY.tenant;
export interface TnSplit { lease: string; from: string; parts: { person: string; bp: number }[]; yes: string[] }
export interface TnStanding { lease: string; person: string; most: number; state: "asked" | "on" | "refused" | "ended"; told: { bill: string; amount: number; day: string; state: "told" | "asked" | "held" | "left_out"; pay: string | null }[] }
export interface TnNotice { id: string; place: string; kind: (typeof TNL.notices.kinds)[number]; title: string; text: string; day: string; until: string; by: string; ok: string | null; read: string[] }
export interface TnEvent { id: string; place: string; title: string; text: string; from: number; to: number; by: string; ok: string | null; coming: Record<string, number> }
export interface TnProof { person: string; lease: string; insurer: string; until: string; day: string }
export interface TnReceipt { pay: string; code: string; day: string; amount: number; way: LetPay["way"]; home: string; place: string; by: string; put: { bill: string; amount: number }[] }
export interface TnPaper { kind: "agreement" | "change" | "receipt" | "written" | "deposit" | "year"; id: string; at: number; day: string }
export interface TnTell { what: "soon" | "held"; person: string; lease: string; bill: string; amount: number; day: string }
const tnNo = (why: string): LetRes => ({ ok: false, why });
const tnWhole = (n: number, least = 1): boolean => Number.isSafeInteger(n) && n >= least;

export class LiveTenant {
  splits: TnSplit[] = []; standing: TnStanding[] = []; notices: TnNotice[] = []; events: TnEvent[] = []; proofs: TnProof[] = []; times: Record<string, { by: string; list: { from: number; to: number }[] }> = {}; private n = 0;
  constructor(public h: LiveProperty, public care: LiveUpkeep, public now: () => number) {}
  private mine(person: string, lease: string): LetLease | undefined { const l = this.h.lease(lease); return l?.tenants.includes(person) && l.ok ? l : undefined; }
  private lives(person: string, place: string): LetLease | undefined { return this.h.leases.find((l) => l.tenants.includes(person) && this.h.state(l) === "running" && this.h.unit(l.unit)!.place === place); }

  // ---- parts between people who share a home ----
  /** One of the tenants says how they share the rent. It counts once every tenant said yes; a new one replaces the old only then. */
  split(by: string, lease: string, parts: { person: string; bp: number }[]): LetRes {
    const l = this.mine(by, lease); if (!l) return tnNo("not_allowed"); if (l.tenants.length < 2) return tnNo("alone");
    if (parts.length !== l.tenants.length || l.tenants.some((t) => parts.filter((p) => p.person === t).length !== 1) || parts.some((p) => !tnWhole(p.bp, 0)) || parts.reduce((n, p) => n + p.bp, 0) !== 10_000) return tnNo("not_100");
    this.splits = this.splits.filter((s) => s.lease !== lease || this.agreed(s)); this.splits.push({ lease, from: this.h.today(), parts: parts.map((p) => ({ ...p })), yes: [by] }); return { ok: true };
  }
  private agreed(s: TnSplit): boolean { return s.parts.every((p) => s.yes.includes(p.person)); }
  waiting(lease: string): TnSplit | undefined { return this.splits.find((s) => s.lease === lease && !this.agreed(s)); }
  splitYes(by: string, lease: string, yes: boolean): LetRes {
    const s = this.waiting(lease); if (!s || !s.parts.some((p) => p.person === by)) return tnNo("nothing_waiting"); if (!yes) { this.splits = this.splits.filter((x) => x !== s); return { ok: true }; }
    if (!s.yes.includes(by)) s.yes.push(by); if (this.agreed(s)) { s.from = this.h.today(); this.splits = this.splits.filter((x) => x.lease !== lease || x === s); } return { ok: true };
  }
  /** Everything still open on an agreement, whoever pays it. */
  open(lease: string): number { return this.h.bills.filter((b) => b.lease === lease).reduce((n, b) => n + this.h.open(b), 0); }
  /** One person's own part of what is billed since the parts were agreed, less what they paid themselves; never more than is really open. */
  part(person: string, lease: string): number {
    const all = this.open(lease), s = this.splits.find((x) => x.lease === lease && this.agreed(x)); if (!s || !s.parts.some((p) => p.person === person)) return all;
    const list = s.parts.map((p) => ({ owner: p.person, bp: p.bp })), bills = this.h.bills.filter((b) => b.lease === lease && (b.due >= s.from || this.h.open(b) > 0));
    let left = 0; for (const b of bills) { const part = letShare(b.amount - b.off, list).find((x) => x.owner === person)!.amount, paid = this.h.pays.filter((p) => p.by === person && p.state === "confirmed").reduce((n, p) => n + p.put.filter((y) => y.bill === b.id).reduce((m, y) => m + y.amount, 0), 0); left += Math.max(0, Math.min(part - paid, this.h.open(b))); }
    return Math.min(left, all);
  }
  /** Any part of what is open, by a link the provider answers. Never more than is open: money paid too much only has to come back. */
  pay(person: string, lease: string, amount: number): LetRes {
    if (!this.mine(person, lease)) return tnNo("not_allowed"); if (!tnWhole(amount)) return tnNo("amount"); if (amount > this.open(lease)) return tnNo("more_than_open"); if (this.h.pays.some((p) => p.lease === lease && p.by === person && p.state === "sent")) return tnNo("pay_waiting"); return this.h.pay(person, lease, amount, "link");
  }

  // ---- paying by itself, under the tenant's own instruction ----
  order(person: string, lease: string): TnStanding | undefined { return this.standing.find((s) => s.lease === lease && s.person === person && (s.state === "asked" || s.state === "on")); }
  askStanding(person: string, lease: string, most: number): LetRes { const l = this.mine(person, lease); if (!l || this.h.state(l) === "ended") return tnNo("not_allowed"); if (!tnWhole(most)) return tnNo("amount"); if (this.order(person, lease)) return tnNo("already"); this.standing.push({ lease, person, most, state: "asked", told: [] }); return { ok: true }; }
  /** The provider's answer, written by the cloud alone. */
  standingAnswer(person: string, lease: string, yes: boolean): LetRes { const s = this.order(person, lease); if (!s || s.state !== "asked") return tnNo("nothing_waiting"); s.state = yes ? "on" : "refused"; return { ok: true }; }
  endStanding(person: string, lease: string): LetRes { const s = this.order(person, lease); if (!s) return tnNo("nothing_waiting"); s.state = "ended"; return { ok: true }; }
  leaveOut(person: string, lease: string, bill: string): LetRes { const x = this.order(person, lease)?.told.find((y) => y.bill === bill && y.state === "told"); if (!x) return tnNo("nothing_waiting"); x.state = "left_out"; return { ok: true }; }
  /** Each day: tells the tenant the days ahead, and asks the provider on the day told. Above the most nothing is taken and the tenant hears why. */
  runStanding(day = this.h.today()): TnTell[] {
    const out: TnTell[] = [];
    for (const s of this.standing.filter((x) => x.state === "on")) {
      const l = this.h.lease(s.lease)!, of = (bill: string): number => { const b = this.h.bills.find((x) => x.id === bill)!, open = this.h.open(b); if (open <= 0) return 0; const sp = this.splits.find((x) => x.lease === l.id && this.agreed(x)); if (!sp) return open; const mine = letShare(b.amount - b.off, sp.parts.map((p) => ({ owner: p.person, bp: p.bp }))).find((x) => x.owner === s.person)?.amount ?? 0, paid = this.h.pays.filter((p) => p.by === s.person && p.state === "confirmed").reduce((n, p) => n + p.put.filter((y) => y.bill === bill).reduce((m, y) => m + y.amount, 0), 0); return Math.max(0, Math.min(open, mine - paid)); };
      for (const b of this.h.bills.filter((x) => x.lease === l.id && letDays(day, x.due) <= TNL.standing.told_days && !s.told.some((y) => y.bill === x.id))) { const amount = of(b.id); if (amount <= 0) continue; const early = letAdd(day, TNL.standing.told_days), on = b.due > early ? b.due : early, held = amount > s.most; s.told.push({ bill: b.id, amount, day: on, state: held ? "held" : "told", pay: null }); out.push({ what: held ? "held" : "soon", person: s.person, lease: l.id, bill: b.id, amount, day: on }); }
      for (const x of s.told.filter((y) => y.state === "told" && y.day <= day)) { const amount = Math.min(of(x.bill), x.amount); if (amount <= 0) { x.state = "left_out"; continue; } const r = this.h.pay(s.person, l.id, amount, "standing", x.bill); if (r.ok) { x.state = "asked"; x.pay = r.id!; } }
    }
    return out;
  }

  // ---- receipts and papers ----
  private codeOf(p: LetPay): string { return shaHex(sha256(shaUtf8(JSON.stringify(["receipt", p.id, p.lease, p.amount, p.day, p.by])))).slice(0, TNL.receipt_code).toUpperCase().match(/.{4}/g)!.join("-"); }
  receipt(person: string, pay: string): TnReceipt | null {
    const p = this.h.pays.find((x) => x.id === pay), l = p && this.mine(person, p.lease); if (!p || !l || p.state !== "confirmed") return null; const u = this.h.unit(l.unit)!, put = new Map<string, number>(); for (const x of p.put) put.set(x.bill, (put.get(x.bill) ?? 0) + x.amount);
    return { pay: p.id, code: this.codeOf(p), day: p.day, amount: p.amount, way: p.way, home: u.name, place: this.h.place(u.place)!.name, by: l.tenants.includes(p.by) ? p.by : l.tenants[0]!, put: [...put].filter(([, a]) => a > 0).map(([bill, amount]) => ({ bill, amount })) };
  }
  /** Anybody with the code hears whether it is real, the day and the amount: never who or where. */
  checkReceipt(code: string): { real: boolean; day?: string; amount?: number; currency?: string } { const c = code.replace(/[^0-9a-f]/gi, "").toUpperCase(), p = c.length === TNL.receipt_code ? this.h.pays.find((x) => x.state === "confirmed" && this.codeOf(x).replace(/-/g, "") === c) : undefined; return p ? { real: true, day: p.day, amount: p.amount, currency: this.h.placeOf(this.h.lease(p.lease)!).currency } : { real: false }; }
  papers(person: string): TnPaper[] {
    const out: TnPaper[] = [];
    for (const l of this.h.tenantSees(person).leases) {
      out.push({ kind: "agreement", id: l.id, at: 0, day: l.from }); l.pages.forEach((p, i) => { if (l.tenants.every((t) => p.signed[t])) out.push({ kind: "change", id: l.id, at: i, day: p.from }); });
      for (const c of this.care.checks.filter((x) => x.lease === l.id)) out.push({ kind: "written", id: c.id, at: 0, day: c.day }); const d = this.h.deposits.find((x) => x.lease === l.id); if (d) out.push({ kind: "deposit", id: l.id, at: 0, day: d.day });
      for (const p of this.h.pays.filter((x) => x.lease === l.id && x.state === "confirmed")) out.push({ kind: "receipt", id: p.id, at: 0, day: p.day });
      for (const y of new Set(this.h.pays.filter((x) => x.lease === l.id && x.state === "confirmed").map((x) => x.day.slice(0, 4)))) out.push({ kind: "year", id: l.id, at: Number(y), day: y === this.h.today().slice(0, 4) ? this.h.today() : `${y}-12-31` });
    }
    return out.sort((a, b) => b.day.localeCompare(a.day));
  }

  /** Everything confirmed on one agreement in one year, by what it was paid for; money not yet put to a bill stands apart. */
  year(person: string, lease: string, year: number): { rows: { kind: LetBill["kind"]; amount: number }[]; ahead: number; total: number } | null {
    if (!this.mine(person, lease)) return null; const y = String(year), kinds = new Map<LetBill["kind"], number>(), pays = this.h.pays.filter((p) => p.lease === lease && p.state === "confirmed" && p.day.startsWith(y)), total = pays.reduce((n, p) => n + p.amount, 0); let put = 0;
    for (const p of pays) for (const x of p.put) { const k = this.h.bills.find((b) => b.id === x.bill)!.kind; kinds.set(k, (kinds.get(k) ?? 0) + x.amount); put += x.amount; } return { rows: [...kinds].filter(([, a]) => a !== 0).map(([kind, amount]) => ({ kind, amount })), ahead: total - put, total };
  }

  // ---- moving in and out: read from what really happened ----
  private meterRead(l: LetLease, from: string): boolean | null { const m = this.care.meters.filter((x) => x.units.includes(l.unit)); return m.length ? m.every((x) => x.reads.some((r) => r.day >= from)) : null; }
  /** A step that the home does not have (no deposit, no meter, no key written down) is left out, never shown as missing. */
  begin(lease: string): { step: (typeof TNL.begin)[number]; done: boolean }[] {
    const l = this.h.lease(lease)!, keys = this.care.keys.filter((k) => k.unit === l.unit), rent = this.h.bills.filter((b) => b.lease === lease && b.kind === "rent")[0], m = this.meterRead(l, letAdd(l.from, -7));
    const has: Record<(typeof TNL.begin)[number], boolean | null> = { signed: this.h.signedAll(l), deposit: l.deposit > 0 ? this.h.deposits.some((d) => d.lease === lease) : null, first_rent: rent ? this.h.open(rent) <= 0 : false, written: this.care.checks.some((c) => c.lease === lease && c.kind === "move_in" && !!c.signed), keys: keys.length ? keys.some((k) => k.out.some((o) => l.tenants.includes(o.to))) : null, meters: m };
    return TNL.begin.filter((s) => has[s] !== null).map((step) => ({ step, done: !!has[step] }));
  }
  leaving(lease: string): { step: (typeof TNL.leave)[number]; done: boolean }[] {
    const l = this.h.lease(lease)!, end = this.h.ends(l), out = this.care.checks.some((c) => c.lease === lease && c.kind === "move_out"), dep = this.h.deposits.find((d) => d.lease === lease), had = this.care.keys.filter((k) => k.out.some((o) => l.tenants.includes(o.to)));
    const has: Record<(typeof TNL.leave)[number], boolean | null> = { notice: end !== null, looked: out, keys: had.length ? l.tenants.every((t) => !this.care.keysWith(t).some((k) => had.some((x) => x.id === k))) : null, meters: end ? this.meterRead(l, letAdd(end, -3)) : null, deposit_back: dep ? this.h.state(l) === "ended" && this.h.toGiveBack(lease) === 0 : null };
    return TNL.leave.filter((s) => has[s] !== null).map((step) => ({ step, done: !!has[step] }));
  }

  // ---- a report: photos and times that suit ----
  addPhotos(job: string, person: string, photos: readonly string[]): LetRes { const j = this.care.jobs.find((x) => x.id === job); if (!j || j.state === "closed") return tnNo("closed"); if (j.by !== person && !this.care.tenantJobs(person).includes(j)) return tnNo("not_allowed"); if (!photos.length || j.photos.length + photos.length > TNL.photos.most) return tnNo("photos"); j.photos.push(...photos); return { ok: true }; }
  /** Times when somebody may come in. They stand until the office takes one or the tenant takes them back. */
  offerTimes(job: string, person: string, list: { from: number; to: number }[]): LetRes {
    const j = this.care.tenantJobs(person).find((x) => x.id === job); if (!j || (j.state !== "new" && j.state !== "given")) return tnNo("closed"); if (!list.length) { delete this.times[job]; return { ok: true }; }
    const [lo, hi] = TNL.times.hours; if (list.length > TNL.times.most) return tnNo("limit"); if (list.some((x) => x.from <= this.now() || x.from > this.now() + TNL.times.ahead_days * 86_400 || x.to - x.from < lo * 3600 || x.to - x.from > hi * 3600)) return tnNo("days"); if (list.some((x, i) => list.some((y, k) => k > i && x.from < y.to && y.from < x.to))) return tnNo("days");
    this.times[job] = { by: person, list: list.map((x) => ({ ...x })).sort((a, b) => a.from - b.from) }; return { ok: true };
  }
  /** The office or the worker takes one: it is booked with the tenant's yes, for that time only. */
  takeTime(job: string, by: string, at: number): LetRes { const o = this.times[job], x = o?.list[at]; if (!o || !x || x.from <= this.now()) return tnNo("nothing_waiting"); const r = this.care.visit(job, by, x.from, x.to); if (!r.ok) return r; delete this.times[job]; return this.care.sayYes(job, o.by); }

  // ---- notices to a building ----
  post(by: string, d: { place: string; kind: TnNotice["kind"]; title: string; text: string; until: string }): LetRes {
    const c = TNL.notices, day = this.h.today(); if (!this.h.can(by, c.set)) return tnNo("not_allowed"); if (!this.h.place(d.place)) return tnNo("place"); if (!d.title.trim() || !d.text.trim() || d.title.length > c.title_most || d.text.length > c.most) return tnNo("what"); if (!letDayOk(d.until) || letDays(day, d.until) < c.days[0]! || letDays(day, d.until) > c.days[1]!) return tnNo("days");
    const id = `n${++this.n}`; this.notices.push({ id, place: d.place, kind: d.kind, title: d.title.trim(), text: d.text.trim(), day, until: d.until, by, ok: d.kind === "urgent" ? by : null, read: [] }); return { ok: true, id };
  }
  okNotice(id: string, by: string): LetRes { const x = this.notices.find((y) => y.id === id); if (!this.h.can(by, TNL.notices.approve)) return tnNo("not_allowed"); if (!x || x.ok) return tnNo("nothing_waiting"); if (x.by === by) return tnNo("own_work"); x.ok = by; x.day = this.h.today(); return { ok: true }; }
  endNotice(id: string, by: string): LetRes { const x = this.notices.find((y) => y.id === id); if (!this.h.can(by, TNL.notices.approve)) return tnNo("not_allowed"); if (!x || x.until < this.h.today()) return tnNo("nothing_waiting"); if (!x.ok) this.notices = this.notices.filter((y) => y !== x); else x.until = letAdd(this.h.today(), -1); return { ok: true }; }
  /** What a person living there reads now, danger first and then the newest. */
  noticesFor(person: string): (Omit<TnNotice, "read" | "by" | "ok"> & { seen: boolean })[] { const d = this.h.today(); return this.notices.filter((x) => x.ok && x.until >= d && this.lives(person, x.place)).sort((a, b) => Number(b.kind === "urgent") - Number(a.kind === "urgent") || b.day.localeCompare(a.day)).map(({ read, by: _b, ok: _o, ...x }) => ({ ...x, seen: read.includes(person) })); }
  sawNotice(id: string, person: string): LetRes { const x = this.notices.find((y) => y.id === id && y.ok); if (!x || !this.lives(person, x.place)) return tnNo("not_allowed"); if (!x.read.includes(person)) x.read.push(person); return { ok: true }; }
  /** For the office: how many homes read it, of how many. Never which. */
  readBy(id: string): { homes: number; of: number } { const x = this.notices.find((y) => y.id === id)!, on = this.h.leases.filter((l) => this.h.state(l) === "running" && this.h.unit(l.unit)!.place === x.place); return { homes: on.filter((l) => l.tenants.some((t) => x.read.includes(t))).length, of: on.length }; }

  // ---- events of the building ----
  addEvent(by: string, d: { place: string; title: string; text: string; from: number; to: number }): LetRes { const e = TNL.events; if (!this.h.can(by, e.set)) return tnNo("not_allowed"); if (!this.h.place(d.place)) return tnNo("place"); if (!d.title.trim() || !d.text.trim() || d.title.length > TNL.notices.title_most || d.text.length > TNL.notices.most) return tnNo("what"); if (!(d.from > this.now()) || !(d.to > d.from) || d.from > this.now() + e.ahead_days * 86_400) return tnNo("days"); const id = `e${++this.n}`; this.events.push({ id, place: d.place, title: d.title.trim(), text: d.text.trim(), from: d.from, to: d.to, by, ok: null, coming: {} }); return { ok: true, id }; }
  okEvent(id: string, by: string): LetRes { const x = this.events.find((y) => y.id === id); if (!this.h.can(by, TNL.events.approve)) return tnNo("not_allowed"); if (!x || x.ok) return tnNo("nothing_waiting"); if (x.by === by) return tnNo("own_work"); x.ok = by; return { ok: true }; }
  dropEvent(id: string, by: string): LetRes { const x = this.events.find((y) => y.id === id); if (!this.h.can(by, TNL.events.approve)) return tnNo("not_allowed"); if (!x) return tnNo("nothing_waiting"); this.events = this.events.filter((y) => y !== x); return { ok: true }; }
  /** How many come, counted by people. Nobody sees who. */
  people(id: string): number { return Object.values(this.events.find((x) => x.id === id)?.coming ?? {}).reduce((n, x) => n + x, 0); }
  eventsFor(person: string): (Omit<TnEvent, "by" | "ok" | "coming"> & { people: number; mine: number | null })[] { return this.events.filter((x) => x.ok && x.to > this.now() && this.lives(person, x.place)).sort((a, b) => a.from - b.from).map(({ by: _b, ok: _o, coming, ...x }) => ({ ...x, people: this.people(x.id), mine: coming[person] ?? null })); }
  /** None takes it back. */
  come(person: string, id: string, n: number): LetRes { const x = this.events.find((y) => y.id === id && y.ok && y.from > this.now()); if (!x || !this.lives(person, x.place)) return tnNo("not_allowed"); if (!tnWhole(n, 0) || n > TNL.events.people_most) return tnNo("limit"); if (n) x.coming[person] = n; else delete x.coming[person]; return { ok: true }; }

  // ---- a tenant's own insurance ----
  showProof(person: string, lease: string, insurer: string, until: string): LetRes { if (!this.mine(person, lease)) return tnNo("not_allowed"); if (!insurer.trim() || !letDayOk(until) || until < this.h.today()) return tnNo("days"); this.proofs = this.proofs.filter((p) => !(p.person === person && p.lease === lease)); this.proofs.push({ person, lease, insurer: insurer.trim().slice(0, 80), until, day: this.h.today() }); return { ok: true }; }
  dropProof(person: string, lease: string): LetRes { const n = this.proofs.length; this.proofs = this.proofs.filter((p) => !(p.person === person && p.lease === lease)); return n === this.proofs.length ? tnNo("nothing_waiting") : { ok: true }; }

  // ---- shared spaces ----
  /** The spaces of the building a person lives in, with the times taken: a time is taken, never by whom. */
  spaces(person: string, g: LiveTogether): { id: string; name: string; most_hours: number; taken: { from: number; to: number; mine: string | null }[] }[] { const l = this.lives(person, g.place); return !l ? [] : g.spaces.map((s) => ({ id: s.id, name: s.name, most_hours: s.most_hours, taken: g.booked.filter((b) => b.space === s.id && b.to > this.now()).sort((a, b) => a.from - b.from).map((b) => ({ from: b.from, to: b.to, mine: b.unit === l.unit ? b.id : null })) })); }
  book(person: string, g: LiveTogether, space: string, from: number, to: number): LetRes { const l = this.lives(person, g.place); return l ? g.book(space, l.unit, person, from, to) : tnNo("not_allowed"); }
  unbook(person: string, g: LiveTogether, id: string): LetRes { const l = this.lives(person, g.place), b = g.booked.find((x) => x.id === id); if (!l || !b || b.unit !== l.unit) return tnNo("not_allowed"); if (b.from <= this.now()) return tnNo("closed"); g.booked = g.booked.filter((x) => x !== b); return { ok: true }; }
}
