/** Home visits by community health workers (MED, section 121.12, on top of MED-12's counts in medreach.ts): every home has one named worker;
 *  the day's list says who comes first and why; a check asks every sign; danger is never left without a clinic or a written no; a person sent
 *  to the clinic who does not arrive comes back on the list; vaccines come from the worker's own cool box; and everything is written on the
 *  phone and joined later, once. Rules in catalog/health.v1.json "homes". The signs, dates and waits are the ministry's or the clinical
 *  lead's own and handed in. A home is found by words the worker writes, never by a stored position. */
import { HEALTH_REG } from "./health.generated.js";
import type { LiveMed, MedOp, MedR } from "./medcare.js";
import { medDayOk } from "./medreach.js";

const HM = HEALTH_REG.homes, hmNo = (why: string): { ok: false; why: string } => ({ ok: false, why }), HDAY = 1440;
export type MedHomeWhy = (typeof HM.reasons)[number];
export type MedHomeEnd = (typeof HM.ends)[number];
/** Handed in. `who` says who is asked: everybody, a child (younger than child_days) or a pregnant person. */
export interface MedSign { id: string; who: "all" | "child" | "pregnant" }
export interface MedHomeRule { signs: readonly MedSign[]; child_days: number; visit_days: number; retry: number; look_again: number; back_after: number; vaccines: readonly { vaccine: string; dose: number; day: number }[]; gap_days: number }
export interface MedHome { home: string; place: string; worker: string; people: string[]; last: { at: number; end: MedHomeEnd } | null; gone: boolean }
export interface MedDue { home: MedHome; why: MedHomeWhy[]; since: number }
export type MedMemberState = "to_check" | "checked" | "away" | "danger" | "sent" | "said_no";

export class LiveHomes {
  constructor(readonly M: LiveMed, readonly rule: MedHomeRule) {}
  private hops(kind: string, home: string): MedOp[] { return this.M.kinds(kind).filter((o) => o.d.home === home); }

  // ---- homes and people
  addHome(by: string, place: string): MedR<{ home: string }> { if (!this.M.can(by, "home")) return hmNo("role"); if (!place.trim()) return hmNo("reason"); const o = this.M.put(by, "", "home", { place: place.trim() }); this.M.put(by, "", "home_worker", { home: o.id, to: by }); return { ok: true, home: o.id }; }
  homes(worker?: string): MedHome[] {
    const w = new Map<string, string>(), ends = new Map<string, MedOp>(), ppl = new Map<string, string[]>();
    for (const o of this.M.kinds("home_worker")) w.set(String(o.d.home), String(o.d.to));
    for (const o of this.M.kinds("home_end")) ends.set(String(o.d.home), o);
    for (const p of this.M.patients()) { const h = this.M.of(p, "lives").at(-1)?.d.home; if (h !== undefined) ppl.set(String(h), [...(ppl.get(String(h)) ?? []), p]); }
    return this.M.kinds("home").map((o) => { const e = ends.get(o.id); return { home: o.id, place: String(o.d.place), worker: w.get(o.id) ?? o.by, people: ppl.get(o.id) ?? [], last: e ? { at: e.at, end: e.d.end as MedHomeEnd } : null, gone: e?.d.end === "moved" }; }).filter((h) => worker === undefined || h.worker === worker);
  }
  home(id: string): MedHome | undefined { return this.homes().find((h) => h.home === id); }
  /** The lead moves a home to another worker; everything still open goes with it, because it belongs to the home. */
  assign(by: string, home: string, to: string): MedR { if (!this.M.can(by, "assign")) return hmNo("role"); if (this.M.roleOf(to) !== "community") return hmNo("role"); if (!this.home(home)) return hmNo("unknown"); this.M.put(by, "", "home_worker", { home, to }); return { ok: true }; }
  /** Born is a full day, or only a year when nobody knows more; a year alone never makes a vaccine date. */
  addPerson(by: string, home: string, ref: string, born: string): MedR<{ p: string }> {
    if (!this.M.can(by, "home")) return hmNo("role"); if (!this.home(home)) return hmNo("unknown");
    const b = born.trim(); if (!this.bornOk(b)) return hmNo("born");
    const r = this.M.register(by, { ref }); if (!r.ok) return r; this.M.setField(by, r.p, "born", b); this.M.put(by, r.p, "lives", { home }); return r;
  }
  /** A full day that exists, or only a year, and never later than now. */
  bornOk(b: string): boolean { const year = /^\d{4}$/.test(b); return (year || medDayOk(b)) && this.day(year ? `${b}-01-01` : b) <= this.M.clock(); }
  private day(s: string): number { return Date.parse(`${s}T00:00:00Z`) / 60_000; }
  born(p: string): { at: number; exact: boolean } | null { const v = this.M.field(p, "born").value; return v === null ? null : /^\d{4}$/.test(v) ? { at: this.day(`${v}-01-01`), exact: false } : { at: this.day(v), exact: true }; }
  /** People already known who may be this one: shown, never joined by itself. */
  alike(name: string, born: string, names: Readonly<Record<string, string>>): string[] { const k = (s: string): string => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).sort().join(" "), n = k(name); return n ? this.M.patients().filter((p) => k(names[p] ?? "") === n && (this.M.field(p, "born").value ?? "").slice(0, 4) === born.trim().slice(0, 4)) : []; }
  setPregnant(by: string, p: string, on: boolean): MedR { return this.M.setField(by, p, "pregnant", on ? "yes" : "no"); }
  pregnant(p: string): boolean { return this.M.field(p, "pregnant").value === "yes"; }

  // ---- the check: every sign is asked
  child(p: string): boolean { const b = this.born(p); return !!b && this.M.clock() - b.at < this.rule.child_days * HDAY; }
  signsFor(p: string): MedSign[] { const child = this.child(p); return this.rule.signs.filter((s) => s.who === "all" || (s.who === "child" && child) || (s.who === "pregnant" && this.pregnant(p))); }
  private homeOf(p: string): string { return String(this.M.of(p, "lives").at(-1)?.d.home ?? ""); }
  private since(home: string): number { return this.hops("home_end", home).length; }
  check(by: string, p: string, says: Readonly<Record<string, boolean>>, takes?: boolean): MedR<{ danger: string[] }> {
    if (!this.M.can(by, "home")) return hmNo("role"); const home = this.homeOf(p); if (!home) return hmNo("unknown");
    const ask = this.signsFor(p); if (ask.some((s) => typeof says[s.id] !== "boolean")) return hmNo("ask_all");
    const danger = ask.filter((s) => says[s.id]).map((s) => s.id); this.M.put(by, p, "home_check", { visit: this.since(home), says: Object.fromEntries(ask.map((s) => [s.id, says[s.id]])), danger, takes: takes ?? null }); return { ok: true, danger };
  }
  away(by: string, p: string): MedR { if (!this.M.can(by, "home")) return hmNo("role"); const home = this.homeOf(p); if (!home) return hmNo("unknown"); if (["danger", "sent", "said_no"].includes(this.state(p))) return hmNo("danger_first"); this.M.put(by, p, "home_away", { visit: this.since(home) }); return { ok: true }; }
  private lastCheck(p: string): MedOp | undefined { return this.M.of(p, "home_check").at(-1); }
  private after(p: string, c: MedOp, kind: string): MedOp | undefined { return this.M.of(p, kind).filter((o) => o.d.check === c.id).at(-1); }
  /** Where one person stands in the visit of today; danger stays danger until it has an answer. */
  state(p: string): MedMemberState {
    const c = this.lastCheck(p), v = this.since(this.homeOf(p)), a = this.M.of(p, "home_away").at(-1);
    if (c && (c.d.danger as string[]).length) { if (this.after(p, c, "home_sent")) { if (c.d.visit === v) return "sent"; } else if (this.after(p, c, "home_said_no")) { if (c.d.visit === v) return "said_no"; } else return "danger"; }
    if (c && c.d.visit === v) return "checked"; return a && a.d.visit === v ? "away" : "to_check";
  }
  /** To the clinic, with a number to write down when there is no link; the clinic says when the person has come. */
  send(by: string, p: string, to: string): MedR<{ number: string }> { const c = this.lastCheck(p); if (!c || this.state(p) !== "danger") return hmNo("unknown"); const r = this.M.refer(by, p, to); if (!r.ok) return r; this.M.put(by, p, "home_sent", { check: c.id, referral: r.id }); return { ok: true, number: this.number(r.id) }; }
  number(referral: string): string { return `R-${referral.replace(":", "-").toUpperCase()}`; }
  saidNo(by: string, p: string, why: string): MedR { const c = this.lastCheck(p); if (!this.M.can(by, "home")) return hmNo("role"); if (!c || this.state(p) !== "danger") return hmNo("unknown"); if (!why.trim()) return hmNo("reason"); this.M.put(by, p, "home_said_no", { check: c.id, why: why.trim() }); return { ok: true }; }
  onTheWay(): { id: string; p: string; number: string; at: number; late: boolean }[] { const mine = new Set(this.M.kinds("home_sent").map((o) => o.d.referral)); return this.M.open().filter((o) => o.kind === "referral" && mine.has(o.id)).map((o) => ({ id: o.id, p: this.M.id(o.p), number: this.number(o.id), at: o.at, late: this.M.clock() - o.at > this.rule.back_after })); }
  arrived(by: string, id: string): MedR { return this.M.can(by, "assign") ? this.onTheWay().some((o) => o.id === id) ? this.M.closeReferral(by, id, "arrived") : hmNo("unknown") : hmNo("role"); }

  // ---- the end of a visit
  /** Seen only when everybody was asked or away, and no danger is left without an answer. */
  finish(by: string, home: string, end: MedHomeEnd): MedR | { ok: false; why: "not_finished"; left: string[] } {
    if (!this.M.can(by, "home")) return hmNo("role"); const h = this.home(home); if (!h || h.gone) return hmNo("unknown"); if (h.worker !== by) return hmNo("not_yours");
    const s = h.people.map((p) => [p, this.state(p)] as const), left = s.filter(([, x]) => x === "danger" || (end === "seen" && x === "to_check")).map(([p]) => p);
    if (left.length) return { ok: false, why: "not_finished", left }; if (end === "seen" && !h.people.length) return hmNo("nobody_yet"); if (end !== "seen" && s.some(([, x]) => x !== "to_check" && x !== "away")) return hmNo("already_seen");
    this.M.put(by, "", "home_end", { home, end }); return { ok: true };
  }

  // ---- vaccines from the cool box
  vaccines(p: string): { vaccine: string; dose: number; due: number; done: boolean }[] { const b = this.born(p); return b?.exact ? this.M.vaccineDates(p, b.at, this.rule.vaccines) : []; }
  dueVaccines(p: string): { vaccine: string; dose: number; due: number }[] { const seen = new Set<string>(); return this.vaccines(p).filter((v) => !v.done && v.due <= this.M.clock() && !seen.has(v.vaccine) && !!seen.add(v.vaccine)); }
  vaccinate(by: string, p: string, vaccine: string): MedR<{ batch: string }> {
    if (!this.M.can(by, "vaccine")) return hmNo("role"); const st = this.state(p); if (st === "to_check" || st === "away") return hmNo("check_first"); if (st !== "checked") return hmNo("danger_first");
    if (!this.dueVaccines(p).some((v) => v.vaccine === vaccine)) return hmNo("not_due"); const last = this.M.of(p, "vaccine").filter((o) => o.d.vaccine === vaccine).at(-1); if (last && this.M.clock() - last.at < this.rule.gap_days * HDAY) return hmNo("too_soon");
    if (this.M.check(p, vaccine).warnings.some((w) => w.startsWith("allergy:"))) return hmNo("warning"); return this.M.vaccinate(by, p, vaccine);
  }
  /** The worker may stop the whole box at once; only the pharmacist lets it be used again. */
  tooWarm(by: string): MedR<{ held: number }> { if (!this.M.can(by, "home")) return hmNo("role"); const b = this.M.stock().filter((x) => !x.hold && x.left > 0); for (const x of b) this.M.put(by, "", "hold", { batch: x.batch, why: "cold_chain" }); return { ok: true, held: b.length }; }

  // ---- the day's list
  private reasons(h: MedHome): { why: MedHomeWhy[]; since: number } {
    const now = this.M.clock(), why: MedHomeWhy[] = []; let since = now; const add = (w: MedHomeWhy, at: number): void => { if (!why.includes(w)) why.push(w); since = Math.min(since, at); };
    const way = new Set(this.onTheWay().filter((o) => o.late).map((o) => o.p));
    for (const p of h.people) { const c = this.lastCheck(p); if (c && (c.d.danger as string[]).length) { const no = this.after(p, c, "home_said_no"); if (this.state(p) === "danger" || (no && now - no.at >= this.rule.look_again)) add("danger", c.at); } if (way.has(p)) add("not_arrived", this.lastCheck(p)!.at); }
    if (h.last && h.last.end !== "seen" && now - h.last.at < this.rule.retry) return { why, since };
    const l = this.hops("home_end", h.home).filter((o) => o.d.end === "seen").at(-1), next = l ? l.at + this.rule.visit_days * HDAY : null;
    if (next === null) add("never", this.M.kinds("home").find((o) => o.id === h.home)!.at); else if (next <= now) add("visit", next);
    if (!l || now - l.at >= this.rule.retry) for (const p of h.people) for (const v of this.dueVaccines(p)) add("vaccine", v.due);
    return { why: HM.reasons.filter((r) => why.includes(r)), since };
  }
  /** Danger first, then people who never arrived, then whoever has waited longest. */
  today(worker: string): MedDue[] { const rank = (d: MedDue): number => (d.why.includes("danger") ? 0 : d.why.includes("not_arrived") ? 1 : 2); return this.homes(worker).filter((h) => !h.gone).map((home) => ({ home, ...this.reasons(home) })).filter((d) => d.why.length).sort((a, b) => rank(a) - rank(b) || a.since - b.since || (a.home.home < b.home.home ? -1 : 1)); }

  // ---- for the lead: numbers and what is open, never a list of illnesses
  team(from: number): { worker: string; homes: number; visits: number; danger: number }[] {
    const all = this.homes(), who = [...new Set(all.map((h) => h.worker))].sort();
    return who.map((worker) => { const mine = all.filter((h) => h.worker === worker && !h.gone); return { worker, homes: mine.length, visits: this.M.kinds("home_end").filter((o) => o.by === worker && o.at >= from && o.d.end === "seen").length, danger: this.today(worker).filter((d) => d.why.includes("danger") || d.why.includes("not_arrived")).length }; });
  }
}
