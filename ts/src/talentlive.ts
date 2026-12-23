/** LynkHR's talent parts (section 6 leader gaps of catalog/leaders.v1.json lynkhr: skills_mobility, succession, workforce_planning,
 *  pay_equity, handbook_ids and hr_agents), on LynkHR's working records (ts/src/workforcelive.ts) and pay (ts/src/paylive.ts), with
 *  their rules in catalog/workforce.v1.json talent. Who may do what:
 *  - internal moves, gigs and mentors are suggestions with their reason, never a decision; a person may say they do not want to be
 *    suggested, and only they may offer themself as a mentor or show interest in a gig; a manager (never the person) picks;
 *  - succession, workforce plans and pay equity are seen only by HR and the owner;
 *  - pay equity compares the usual (median) yearly pay of the organisation's own groups within the same job, groups under 5 hidden,
 *    gaps in whole basis points; it never names anyone;
 *  - the handbook keeps every version; each person acknowledges the version in force themself;
 *  - an ID card carries the staff id, name, job and valid-until day, and a check code kept only as its fingerprint;
 *  - LynkAssist only drafts (a job post, a development plan), always labelled, never decides about a person.
 *  Money is whole minor units, shares whole basis points, full time 10,000. */
import { WORKFORCE } from "./workforce.generated.js";
import { wfAddMonths } from "./workforcelive.js";
import type { LiveWorkforce, WfRes } from "./workforcelive.js";
import type { LivePay } from "./paylive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
const sha256Hex = (s: string): string => shaHex(sha256(shaUtf8(s)));

const TALENT = (WORKFORCE as unknown as { talent: { readiness: readonly string[]; match_min_bp: number; min_group: number; top_level: number; card_months: number; gig_states: readonly string[] } }).talent;
export type Readiness = "now" | "one_year" | "two_years";
export interface Need { skill: string; level: number }
export interface Match { person: string; position: string; share: number; missing: string[] }
export interface Gig { id: string; title: string; skill: string; level: number; hours: number; by: string; state: "open" | "filled" | "closed"; interested: string[]; picked: string | null }
export interface Nominee { position: string; person: string; readiness: Readiness; by: string }
export interface PlanLine { unit: string; month: string; fte: number; by: string }
export interface Handbook { id: string; version: number; title: string; from: string; by: string; acks: Record<string, string> }
export interface IdCard { id: string; person: string; from: string; until: string; by: string; revoked: boolean; check: string }
export interface EquityRow { job: string; groups: { group: string; people: number; median: number | null; gapBp: number | null }[]; hidden: number }

const tlDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d);
/** The middle value (the lower of the two middle ones for an even count, so it is always a real pay). */
const median = (xs: number[]): number | null => { if (!xs.length) return null; const s = xs.slice().sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]!; };

export class LiveTalent {
  needs: Record<string, Need[]> = {}; noSuggest = new Set<string>(); mentors = new Set<string>(); gigs: Gig[] = [];
  nominees: Nominee[] = []; keyPositions = new Set<string>(); plan: PlanLine[] = []; groups: Record<string, string> = {};
  handbooks: Handbook[] = []; cards: IdCard[] = [];
  private n: Record<string, number> = {};
  constructor(public w: LiveWorkforce, public pay?: LivePay) {}
  private next(p: string): string { this.n[p] = (this.n[p] ?? 1000) + 1; return `${p}-${this.n[p]}`; }
  private role(id: string): string { return this.w.user(id)?.role ?? "staff"; }
  boss(id: string): boolean { const r = this.role(id); return r === "owner" || r === "hr"; }
  private day(): string { return this.w.today(); }
  private level(person: string, skill: string): number { return this.w.levels.find((l) => l.person === person && l.skill === skill)?.level ?? 0; }

  // ---- internal moves, gigs and mentors (skills_mobility) ---------------------------------------------------------------------
  /** HR or the owner sets the skills a position needs and at what level (1 to the top level). */
  setNeeds(position: string, needs: Need[], by: string): WfRes {
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!this.w.position(position)) return { ok: false, why: "wf_why_position" };
    if (needs.some((x) => !this.w.skills.some((s) => s.id === x.skill) || !Number.isInteger(x.level) || x.level < 1 || x.level > TALENT.top_level)) return { ok: false, why: "wf_why_skill" };
    this.needs[position] = needs.map((x) => ({ ...x })); return { ok: true, id: position };
  }
  /** A person's own choice: not to be suggested for moves and gigs (on by default). */
  setSuggestMe(person: string, yes: boolean, by: string): WfRes { if (by !== person) return { ok: false, why: "wf_why_own_only" }; if (yes) this.noSuggest.delete(person); else this.noSuggest.add(person); return { ok: true }; }
  /** How well a person's confirmed skill levels cover a position's needs, in basis points (each need counts equally, capped at full). */
  share(person: string, position: string): { share: number; missing: string[] } {
    const needs = this.needs[position] ?? []; if (!needs.length) return { share: 0, missing: [] };
    let sum = 0; const missing: string[] = [];
    for (const x of needs) { const l = this.level(person, x.skill); sum += Math.floor((Math.min(l, x.level) * 10000) / x.level); if (l < x.level) missing.push(x.skill); }
    return { share: Math.floor(sum / needs.length), missing };
  }
  /** Open positions with needs, and the people on staff (outside it) who cover at least the register's share: suggestions only,
   *  best first, then in staff order; people who asked not to be suggested never appear; seen by HR, the owner and managers in scope. */
  moves(viewer: string, day = this.day()): Match[] {
    const out: Match[] = [];
    for (const pos of this.w.positions) {
      if (!this.needs[pos.id]?.length || this.w.positionState(pos.id, day) !== "open") continue;
      for (const p of this.w.scope(viewer, day)) {
        if (p.position === pos.id || this.noSuggest.has(p.id)) continue;
        const s = this.share(p.id, pos.id); if (s.share >= TALENT.match_min_bp) out.push({ person: p.id, position: pos.id, share: s.share, missing: s.missing });
      }
    }
    return out.sort((a, b) => b.share - a.share || (a.position < b.position ? -1 : a.position > b.position ? 1 : 0));
  }
  /** Only the person offers themself as a mentor; mentors for a skill are those offering with its top level, never the asker. */
  setMentor(person: string, yes: boolean, by: string): WfRes { if (by !== person) return { ok: false, why: "wf_why_own_only" }; if (yes) this.mentors.add(person); else this.mentors.delete(person); return { ok: true }; }
  mentorsFor(skill: string, asker: string): string[] { return [...this.mentors].filter((p) => p !== asker && this.level(p, skill) >= TALENT.top_level && this.w.placed(p)); }
  postGig(g: { title: string; skill: string; level: number; hours: number }, by: string): WfRes {
    if (!this.boss(by) && !this.w.scope(by).some((p) => p.id !== by && this.w.above(by, p.id))) return { ok: false, why: "wf_why_scope" };
    if (!g.title.trim()) return { ok: false, why: "wf_why_name" };
    if (!this.w.skills.some((s) => s.id === g.skill) || !Number.isInteger(g.level) || g.level < 1 || g.level > TALENT.top_level) return { ok: false, why: "wf_why_skill" };
    if (!Number.isInteger(g.hours) || g.hours < 1 || g.hours > 2000) return { ok: false, why: "wf_why_number" };
    const id = this.next("GIG"); this.gigs.push({ id, title: g.title.trim(), skill: g.skill, level: g.level, hours: g.hours, by, state: "open", interested: [], picked: null }); return { ok: true, id };
  }
  /** Only the person shows their own interest. */
  interest(gig: string, by: string): WfRes {
    const g = this.gigs.find((x) => x.id === gig); if (!g || g.state !== "open") return { ok: false, why: "wf_why_state" };
    if (!this.w.placed(by)) return { ok: false, why: "wf_why_not_on_staff" };
    if (!g.interested.includes(by)) g.interested.push(by); return { ok: true, id: gig };
  }
  /** The poster or HR picks one of the interested (never themself). */
  pickGig(gig: string, person: string, by: string): WfRes {
    const g = this.gigs.find((x) => x.id === gig); if (!g || g.state !== "open") return { ok: false, why: "wf_why_state" };
    if (person === by) return { ok: false, why: "wf_why_own" };
    if (g.by !== by && !this.boss(by)) return { ok: false, why: "wf_why_scope" };
    if (!g.interested.includes(person)) return { ok: false, why: "wf_why_person" };
    g.picked = person; g.state = "filled"; return { ok: true, id: gig };
  }

  // ---- succession (succession) --------------------------------------------------------------------------------------------------
  markKey(position: string, yes: boolean, by: string): WfRes { if (!this.boss(by)) return { ok: false, why: "wf_why_role" }; if (!this.w.position(position)) return { ok: false, why: "wf_why_position" }; if (yes) this.keyPositions.add(position); else this.keyPositions.delete(position); return { ok: true }; }
  nominate(position: string, person: string, readiness: Readiness, by: string): WfRes {
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!this.w.position(position)) return { ok: false, why: "wf_why_position" };
    if (!TALENT.readiness.includes(readiness)) return { ok: false, why: "wf_why_state" };
    const p = this.w.placed(person); if (!p) return { ok: false, why: "wf_why_not_on_staff" };
    if (p.position === position) return { ok: false, why: "tl_why_holder" };
    this.nominees = this.nominees.filter((x) => !(x.position === position && x.person === person));
    this.nominees.push({ position, person, readiness, by }); return { ok: true };
  }
  /** Key positions and their bench, readiest first; "at risk" when nobody is ready now. Only HR and the owner see it. */
  bench(viewer: string): { position: string; nominees: Nominee[]; atRisk: boolean }[] | null {
    if (!this.boss(viewer)) return null;
    return [...this.keyPositions].sort().map((pos) => { const n = this.nominees.filter((x) => x.position === pos && this.w.placed(x.person)).sort((a, b) => TALENT.readiness.indexOf(a.readiness) - TALENT.readiness.indexOf(b.readiness));
      return { position: pos, nominees: n, atRisk: !n.some((x) => x.readiness === "now") }; });
  }

  // ---- workforce plans (workforce_planning) -------------------------------------------------------------------------------------
  /** HR or the owner plans the full-time equivalent of a unit for a month (10,000 is one full-time person). */
  planFte(unit: string, month: string, fte: number, by: string): WfRes {
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!this.w.unit(unit)) return { ok: false, why: "wf_why_unit" };
    if (!/^\d{4}-\d{2}$/.test(month)) return { ok: false, why: "wf_why_day" };
    if (!Number.isInteger(fte) || fte < 0 || fte > 100_000_000) return { ok: false, why: "wf_why_number" };
    this.plan = this.plan.filter((x) => !(x.unit === unit && x.month === month)); this.plan.push({ unit, month, fte, by }); return { ok: true };
  }
  /** Planned against people in place on the first day of the month, and the open positions that could close the gap. */
  planGaps(month: string, viewer: string): { unit: string; planned: number; actual: number; gap: number; open: number }[] | null {
    if (!this.boss(viewer)) return null;
    const day = `${month}-01`, placed = [...this.w.placedOn(day).values()];
    return this.plan.filter((x) => x.month === month).sort((a, b) => (a.unit < b.unit ? -1 : 1)).map((x) => {
      const actual = placed.filter((p) => p.unit === x.unit && !p.away).reduce((t, p) => t + p.fte, 0);
      const open = this.w.positions.filter((p) => p.unit === x.unit && this.w.positionState(p.id, day) === "open").reduce((t, p) => t + p.fte, 0);
      return { unit: x.unit, planned: x.fte, actual, gap: x.fte - actual, open };
    });
  }

  // ---- pay equity (pay_equity) --------------------------------------------------------------------------------------------------
  /** HR records the group a person belongs to for pay equity (the organisation's own lawful categories; country packs say which). */
  setGroup(person: string, group: string, by: string): WfRes { if (!this.boss(by)) return { ok: false, why: "wf_why_role" }; if (!this.w.person(person)) return { ok: false, why: "wf_why_person" }; if (!group.trim()) return { ok: false, why: "wf_why_name" }; this.groups[person] = group.trim(); return { ok: true }; }
  /** For each job title, the usual yearly pay of each group with at least the register's minimum people, full-time equivalent, and
   *  its gap to the best-paid group in basis points; smaller groups are counted as hidden. HR and the owner only. */
  equity(viewer: string, day = this.day()): EquityRow[] | null {
    if (!this.boss(viewer) || !this.pay) return null;
    const byJob = new Map<string, Map<string, number[]>>();
    for (const p of this.w.placedOn(day).values()) {
      const g = this.groups[p.id], rec = this.pay.payOn(p.id, day), title = this.w.position(p.position)?.title;
      if (!g || !rec || !title) continue;
      const m = byJob.get(title) ?? new Map<string, number[]>(); byJob.set(title, m);
      const l = m.get(g) ?? []; l.push(rec.yearly); m.set(g, l);         // a record's yearly pay is the full-time rate
    }
    return [...byJob.keys()].sort().map((job) => {
      const m = byJob.get(job)!; let hidden = 0;
      const shown = [...m.entries()].filter(([, xs]) => { if (xs.length < TALENT.min_group) { hidden += xs.length; return false; } return true; }).map(([g, xs]) => ({ group: g, people: xs.length, median: median(xs) }));
      const top = Math.max(0, ...shown.map((x) => x.median ?? 0));
      return { job, groups: shown.sort((a, b) => (a.group < b.group ? -1 : 1)).map((x) => ({ ...x, gapBp: shown.length > 1 && top ? Math.floor(((top - (x.median ?? 0)) * 10000) / top) : null })), hidden };
    });
  }

  // ---- handbook and ID cards (handbook_ids) -------------------------------------------------------------------------------------
  publishHandbook(title: string, from: string, by: string): WfRes {
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!title.trim()) return { ok: false, why: "wf_why_name" };
    if (!tlDayOk(from)) return { ok: false, why: "wf_why_day" };
    const id = this.next("HBK"); this.handbooks.push({ id, version: this.handbooks.length + 1, title: title.trim(), from, by, acks: {} }); return { ok: true, id };
  }
  /** The version in force on a day: the latest that started on or before it. */
  handbookOn(day = this.day()): Handbook | null { return this.handbooks.filter((h) => h.from <= day).sort((a, b) => a.version - b.version).pop() ?? null; }
  /** Only the person acknowledges, and only the version in force. */
  acknowledge(id: string, by: string): WfRes {
    const h = this.handbookOn(); if (!h || h.id !== id) return { ok: false, why: "wf_why_state" };
    if (!this.w.placed(by)) return { ok: false, why: "wf_why_not_on_staff" };
    h.acks[by] = this.day(); return { ok: true };
  }
  /** People in scope who have not acknowledged the version in force. */
  notAcknowledged(viewer: string): string[] { const h = this.handbookOn(); return h ? this.w.scope(viewer).filter((p) => !h.acks[p.id]).map((p) => p.id) : []; }
  /** HR or the owner issues a card valid for the register's months; the check code is returned once and kept only as a fingerprint. */
  issueCard(person: string, by: string, code: string): WfRes & { code?: string } {
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!this.w.placed(person)) return { ok: false, why: "wf_why_not_on_staff" };
    if (!/^[2-9A-HJ-NP-Z]{6}$/.test(code)) return { ok: false, why: "wf_why_number" };
    for (const c of this.cards) if (c.person === person && !c.revoked) c.revoked = true;      // a new card replaces the old one
    const from = this.day(), until = wfAddMonths(from, TALENT.card_months), id = this.next("CRD");
    this.cards.push({ id, person, from, until, by, revoked: false, check: sha256Hex(`card:${id}:${code}`) }); return { ok: true, id, code };
  }
  revokeCard(id: string, by: string): WfRes { if (!this.boss(by)) return { ok: false, why: "wf_why_role" }; const c = this.cards.find((x) => x.id === id); if (!c || c.revoked) return { ok: false, why: "wf_why_state" }; c.revoked = true; return { ok: true }; }
  /** A guard checks a card by its code: valid, expired or not valid; never shows more than the card does. */
  checkCard(id: string, code: string, day = this.day()): "valid" | "expired" | "not_valid" {
    const c = this.cards.find((x) => x.id === id); if (!c || c.revoked || c.check !== sha256Hex(`card:${id}:${code}`)) return "not_valid";
    return day > c.until || !this.w.placed(c.person, day) ? "expired" : "valid";
  }

  // ---- LynkAssist drafts (hr_agents): labelled, never sent or decided by LynkAssist ---------------------------------------------
  /** A job post draft from the position's own record: title, unit, needs and required courses (word keys and values). */
  draftJobPost(position: string): { key: string; vars: Record<string, string | number> }[] | null {
    const p = this.w.position(position); if (!p) return null;
    const out: { key: string; vars: Record<string, string | number> }[] = [{ key: "tl_draft_job_title", vars: { title: p.title, unit: this.w.unit(p.unit)?.name ?? p.unit } }];
    out.push({ key: "tl_draft_job_fte", vars: { share: Math.floor(p.fte / 100) } });
    for (const n of this.needs[position] ?? []) out.push({ key: "tl_draft_job_skill", vars: { skill: this.w.skills.find((s) => s.id === n.skill)?.name ?? n.skill, level: n.level } });
    for (const c of p.courses ?? []) out.push({ key: "tl_draft_job_course", vars: { course: this.w.courses.find((x) => x.id === c)?.name ?? c } });
    return out;
  }
  /** A development plan draft: the skills a person is below for the position they are suggested for, with a mentor where one offers. */
  draftDevelopment(person: string, position: string): { key: string; vars: Record<string, string | number> }[] | null {
    if (!this.w.position(position) || !this.w.person(person)) return null;
    return (this.needs[position] ?? []).filter((n) => this.level(person, n.skill) < n.level).map((n) => {
      const m = this.mentorsFor(n.skill, person)[0];
      return { key: m ? "tl_draft_dev_mentor" : "tl_draft_dev_skill", vars: { skill: this.w.skills.find((s) => s.id === n.skill)?.name ?? n.skill, from: this.level(person, n.skill), to: n.level, mentor: m ? this.w.person(m)?.name ?? "" : "" } };
    });
  }
}
/** LynkHR's talent parts (section 6 leader gaps of catalog/leaders.v1.json lynkhr: skills_mobility, succession, workforce_planning,
 *  pay_equity, handbook_ids and hr_agents), on LynkHR's working records (ts/src/workforcelive.ts) and pay (ts/src/paylive.ts), with
 *  their rules in catalog/workforce.v1.json talent. Who may do what:
 *  - internal moves, gigs and mentors are suggestions with their reason, never a decision; a person may say they do not want to be
 *    suggested, and only they may offer themself as a mentor or show interest in a gig; a manager (never the person) picks;
 *  - succession, workforce plans and pay equity are seen only by HR and the owner;
 *  - pay equity compares the usual (median) yearly pay of the organisation's own groups within the same job, groups under 5 hidden,
 *    gaps in whole basis points; it never names anyone;
 *  - the handbook keeps every version; each person acknowledges the version in force themself;
 *  - an ID card carries the staff id, name, job and valid-until day, and a check code kept only as its fingerprint;
 *  - LynkAssist only drafts (a job post, a development plan), always labelled, never decides about a person.
 *  Money is whole minor units, shares whole basis points, full time 10,000. */
import { WORKFORCE } from "./workforce.generated.js";
import { wfAddMonths } from "./workforcelive.js";
import type { LiveWorkforce, WfRes } from "./workforcelive.js";
import type { LivePay } from "./paylive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
const sha256Hex = (s: string): string => shaHex(sha256(shaUtf8(s)));

const TL = (WORKFORCE as unknown as { talent: { readiness: readonly string[]; match_min_bp: number; min_group: number; top_level: number; card_months: number; gig_states: readonly string[] } }).talent;
export type Readiness = "now" | "one_year" | "two_years";
export interface Need { skill: string; level: number }
export interface Match { person: string; position: string; share: number; missing: string[] }
export interface Gig { id: string; title: string; skill: string; level: number; hours: number; by: string; state: "open" | "filled" | "closed"; interested: string[]; picked: string | null }
export interface Nominee { position: string; person: string; readiness: Readiness; by: string }
export interface PlanLine { unit: string; month: string; fte: number; by: string }
export interface Handbook { id: string; version: number; title: string; from: string; by: string; acks: Record<string, string> }
export interface IdCard { id: string; person: string; from: string; until: string; by: string; revoked: boolean; check: string }
export interface EquityRow { job: string; groups: { group: string; people: number; median: number | null; gapBp: number | null }[]; hidden: number }

const tlDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d);
/** The middle value (the lower of the two middle ones for an even count, so it is always a real pay). */
const median = (xs: number[]): number | null => { if (!xs.length) return null; const s = xs.slice().sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]!; };

export class LiveTalent {
  needs: Record<string, Need[]> = {}; noSuggest = new Set<string>(); mentors = new Set<string>(); gigs: Gig[] = [];
  nominees: Nominee[] = []; keyPositions = new Set<string>(); plan: PlanLine[] = []; groups: Record<string, string> = {};
  handbooks: Handbook[] = []; cards: IdCard[] = [];
  private n: Record<string, number> = {};
  constructor(public w: LiveWorkforce, public pay?: LivePay) {}
  private next(p: string): string { this.n[p] = (this.n[p] ?? 1000) + 1; return `${p}-${this.n[p]}`; }
  private role(id: string): string { return this.w.user(id)?.role ?? "staff"; }
  boss(id: string): boolean { const r = this.role(id); return r === "owner" || r === "hr"; }
  private day(): string { return this.w.today(); }
  private level(person: string, skill: string): number { return this.w.levels.find((l) => l.person === person && l.skill === skill)?.level ?? 0; }

  // ---- internal moves, gigs and mentors (skills_mobility) ---------------------------------------------------------------------
  /** HR or the owner sets the skills a position needs and at what level (1 to the top level). */
  setNeeds(position: string, needs: Need[], by: string): WfRes {
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!this.w.position(position)) return { ok: false, why: "wf_why_position" };
    if (needs.some((x) => !this.w.skills.some((s) => s.id === x.skill) || !Number.isInteger(x.level) || x.level < 1 || x.level > TL.top_level)) return { ok: false, why: "wf_why_skill" };
    this.needs[position] = needs.map((x) => ({ ...x })); return { ok: true, id: position };
  }
  /** A person's own choice: not to be suggested for moves and gigs (on by default). */
  setSuggestMe(person: string, yes: boolean, by: string): WfRes { if (by !== person) return { ok: false, why: "wf_why_own_only" }; if (yes) this.noSuggest.delete(person); else this.noSuggest.add(person); return { ok: true }; }
  /** How well a person's confirmed skill levels cover a position's needs, in basis points (each need counts equally, capped at full). */
  share(person: string, position: string): { share: number; missing: string[] } {
    const needs = this.needs[position] ?? []; if (!needs.length) return { share: 0, missing: [] };
    let sum = 0; const missing: string[] = [];
    for (const x of needs) { const l = this.level(person, x.skill); sum += Math.floor((Math.min(l, x.level) * 10000) / x.level); if (l < x.level) missing.push(x.skill); }
    return { share: Math.floor(sum / needs.length), missing };
  }
  /** Open positions with needs, and the people on staff (outside it) who cover at least the register's share: suggestions only,
   *  best first, then in staff order; people who asked not to be suggested never appear; seen by HR, the owner and managers in scope. */
  moves(viewer: string, day = this.day()): Match[] {
    const out: Match[] = [];
    for (const pos of this.w.positions) {
      if (!this.needs[pos.id]?.length || this.w.positionState(pos.id, day) !== "open") continue;
      for (const p of this.w.scope(viewer, day)) {
        if (p.position === pos.id || this.noSuggest.has(p.id)) continue;
        const s = this.share(p.id, pos.id); if (s.share >= TL.match_min_bp) out.push({ person: p.id, position: pos.id, share: s.share, missing: s.missing });
      }
    }
    return out.sort((a, b) => b.share - a.share || (a.position < b.position ? -1 : a.position > b.position ? 1 : 0));
  }
  /** Only the person offers themself as a mentor; mentors for a skill are those offering with its top level, never the asker. */
  setMentor(person: string, yes: boolean, by: string): WfRes { if (by !== person) return { ok: false, why: "wf_why_own_only" }; if (yes) this.mentors.add(person); else this.mentors.delete(person); return { ok: true }; }
  mentorsFor(skill: string, asker: string): string[] { return [...this.mentors].filter((p) => p !== asker && this.level(p, skill) >= TL.top_level && this.w.placed(p)); }
  postGig(g: { title: string; skill: string; level: number; hours: number }, by: string): WfRes {
    if (!this.boss(by) && !this.w.scope(by).some((p) => p.id !== by && this.w.above(by, p.id))) return { ok: false, why: "wf_why_scope" };
    if (!g.title.trim()) return { ok: false, why: "wf_why_name" };
    if (!this.w.skills.some((s) => s.id === g.skill) || !Number.isInteger(g.level) || g.level < 1 || g.level > TL.top_level) return { ok: false, why: "wf_why_skill" };
    if (!Number.isInteger(g.hours) || g.hours < 1 || g.hours > 2000) return { ok: false, why: "wf_why_number" };
    const id = this.next("GIG"); this.gigs.push({ id, title: g.title.trim(), skill: g.skill, level: g.level, hours: g.hours, by, state: "open", interested: [], picked: null }); return { ok: true, id };
  }
  /** Only the person shows their own interest. */
  interest(gig: string, by: string): WfRes {
    const g = this.gigs.find((x) => x.id === gig); if (!g || g.state !== "open") return { ok: false, why: "wf_why_state" };
    if (!this.w.placed(by)) return { ok: false, why: "wf_why_not_on_staff" };
    if (!g.interested.includes(by)) g.interested.push(by); return { ok: true, id: gig };
  }
  /** The poster or HR picks one of the interested (never themself). */
  pickGig(gig: string, person: string, by: string): WfRes {
    const g = this.gigs.find((x) => x.id === gig); if (!g || g.state !== "open") return { ok: false, why: "wf_why_state" };
    if (person === by) return { ok: false, why: "wf_why_own" };
    if (g.by !== by && !this.boss(by)) return { ok: false, why: "wf_why_scope" };
    if (!g.interested.includes(person)) return { ok: false, why: "wf_why_person" };
    g.picked = person; g.state = "filled"; return { ok: true, id: gig };
  }

  // ---- succession (succession) --------------------------------------------------------------------------------------------------
  markKey(position: string, yes: boolean, by: string): WfRes { if (!this.boss(by)) return { ok: false, why: "wf_why_role" }; if (!this.w.position(position)) return { ok: false, why: "wf_why_position" }; if (yes) this.keyPositions.add(position); else this.keyPositions.delete(position); return { ok: true }; }
  nominate(position: string, person: string, readiness: Readiness, by: string): WfRes {
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!this.w.position(position)) return { ok: false, why: "wf_why_position" };
    if (!TL.readiness.includes(readiness)) return { ok: false, why: "wf_why_state" };
    const p = this.w.placed(person); if (!p) return { ok: false, why: "wf_why_not_on_staff" };
    if (p.position === position) return { ok: false, why: "tl_why_holder" };
    this.nominees = this.nominees.filter((x) => !(x.position === position && x.person === person));
    this.nominees.push({ position, person, readiness, by }); return { ok: true };
  }
  /** Key positions and their bench, readiest first; "at risk" when nobody is ready now. Only HR and the owner see it. */
  bench(viewer: string): { position: string; nominees: Nominee[]; atRisk: boolean }[] | null {
    if (!this.boss(viewer)) return null;
    return [...this.keyPositions].sort().map((pos) => { const n = this.nominees.filter((x) => x.position === pos && this.w.placed(x.person)).sort((a, b) => TL.readiness.indexOf(a.readiness) - TL.readiness.indexOf(b.readiness));
      return { position: pos, nominees: n, atRisk: !n.some((x) => x.readiness === "now") }; });
  }

  // ---- workforce plans (workforce_planning) -------------------------------------------------------------------------------------
  /** HR or the owner plans the full-time equivalent of a unit for a month (10,000 is one full-time person). */
  planFte(unit: string, month: string, fte: number, by: string): WfRes {
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!this.w.unit(unit)) return { ok: false, why: "wf_why_unit" };
    if (!/^\d{4}-\d{2}$/.test(month)) return { ok: false, why: "wf_why_day" };
    if (!Number.isInteger(fte) || fte < 0 || fte > 100_000_000) return { ok: false, why: "wf_why_number" };
    this.plan = this.plan.filter((x) => !(x.unit === unit && x.month === month)); this.plan.push({ unit, month, fte, by }); return { ok: true };
  }
  /** Planned against people in place on the first day of the month, and the open positions that could close the gap. */
  planGaps(month: string, viewer: string): { unit: string; planned: number; actual: number; gap: number; open: number }[] | null {
    if (!this.boss(viewer)) return null;
    const day = `${month}-01`, placed = [...this.w.placedOn(day).values()];
    return this.plan.filter((x) => x.month === month).sort((a, b) => (a.unit < b.unit ? -1 : 1)).map((x) => {
      const actual = placed.filter((p) => p.unit === x.unit && !p.away).reduce((t, p) => t + p.fte, 0);
      const open = this.w.positions.filter((p) => p.unit === x.unit && this.w.positionState(p.id, day) === "open").reduce((t, p) => t + p.fte, 0);
      return { unit: x.unit, planned: x.fte, actual, gap: x.fte - actual, open };
    });
  }

  // ---- pay equity (pay_equity) --------------------------------------------------------------------------------------------------
  /** HR records the group a person belongs to for pay equity (the organisation's own lawful categories; country packs say which). */
  setGroup(person: string, group: string, by: string): WfRes { if (!this.boss(by)) return { ok: false, why: "wf_why_role" }; if (!this.w.person(person)) return { ok: false, why: "wf_why_person" }; if (!group.trim()) return { ok: false, why: "wf_why_name" }; this.groups[person] = group.trim(); return { ok: true }; }
  /** For each job title, the usual yearly pay of each group with at least the register's minimum people, full-time equivalent, and
   *  its gap to the best-paid group in basis points; smaller groups are counted as hidden. HR and the owner only. */
  equity(viewer: string, day = this.day()): EquityRow[] | null {
    if (!this.boss(viewer) || !this.pay) return null;
    const byJob = new Map<string, Map<string, number[]>>();
    for (const p of this.w.placedOn(day).values()) {
      const g = this.groups[p.id], rec = this.pay.payOn(p.id, day), title = this.w.position(p.position)?.title;
      if (!g || !rec || !title) continue;
      const m = byJob.get(title) ?? new Map<string, number[]>(); byJob.set(title, m);
      const l = m.get(g) ?? []; l.push(rec.yearly); m.set(g, l);         // a record's yearly pay is the full-time rate
    }
    return [...byJob.keys()].sort().map((job) => {
      const m = byJob.get(job)!; let hidden = 0;
      const shown = [...m.entries()].filter(([, xs]) => { if (xs.length < TL.min_group) { hidden += xs.length; return false; } return true; }).map(([g, xs]) => ({ group: g, people: xs.length, median: median(xs) }));
      const top = Math.max(0, ...shown.map((x) => x.median ?? 0));
      return { job, groups: shown.sort((a, b) => (a.group < b.group ? -1 : 1)).map((x) => ({ ...x, gapBp: shown.length > 1 && top ? Math.floor(((top - (x.median ?? 0)) * 10000) / top) : null })), hidden };
    });
  }

  // ---- handbook and ID cards (handbook_ids) -------------------------------------------------------------------------------------
  publishHandbook(title: string, from: string, by: string): WfRes {
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!title.trim()) return { ok: false, why: "wf_why_name" };
    if (!tlDayOk(from)) return { ok: false, why: "wf_why_day" };
    const id = this.next("HBK"); this.handbooks.push({ id, version: this.handbooks.length + 1, title: title.trim(), from, by, acks: {} }); return { ok: true, id };
  }
  /** The version in force on a day: the latest that started on or before it. */
  handbookOn(day = this.day()): Handbook | null { return this.handbooks.filter((h) => h.from <= day).sort((a, b) => a.version - b.version).pop() ?? null; }
  /** Only the person acknowledges, and only the version in force. */
  acknowledge(id: string, by: string): WfRes {
    const h = this.handbookOn(); if (!h || h.id !== id) return { ok: false, why: "wf_why_state" };
    if (!this.w.placed(by)) return { ok: false, why: "wf_why_not_on_staff" };
    h.acks[by] = this.day(); return { ok: true };
  }
  /** People in scope who have not acknowledged the version in force. */
  notAcknowledged(viewer: string): string[] { const h = this.handbookOn(); return h ? this.w.scope(viewer).filter((p) => !h.acks[p.id]).map((p) => p.id) : []; }
  /** HR or the owner issues a card valid for the register's months; the check code is returned once and kept only as a fingerprint. */
  issueCard(person: string, by: string, code: string): WfRes & { code?: string } {
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!this.w.placed(person)) return { ok: false, why: "wf_why_not_on_staff" };
    if (!/^[2-9A-HJ-NP-Z]{6}$/.test(code)) return { ok: false, why: "wf_why_number" };
    for (const c of this.cards) if (c.person === person && !c.revoked) c.revoked = true;      // a new card replaces the old one
    const from = this.day(), until = wfAddMonths(from, TL.card_months), id = this.next("CRD");
    this.cards.push({ id, person, from, until, by, revoked: false, check: sha256Hex(`card:${id}:${code}`) }); return { ok: true, id, code };
  }
  revokeCard(id: string, by: string): WfRes { if (!this.boss(by)) return { ok: false, why: "wf_why_role" }; const c = this.cards.find((x) => x.id === id); if (!c || c.revoked) return { ok: false, why: "wf_why_state" }; c.revoked = true; return { ok: true }; }
  /** A guard checks a card by its code: valid, expired or not valid; never shows more than the card does. */
  checkCard(id: string, code: string, day = this.day()): "valid" | "expired" | "not_valid" {
    const c = this.cards.find((x) => x.id === id); if (!c || c.revoked || c.check !== sha256Hex(`card:${id}:${code}`)) return "not_valid";
    return day > c.until || !this.w.placed(c.person, day) ? "expired" : "valid";
  }

  // ---- LynkAssist drafts (hr_agents): labelled, never sent or decided by LynkAssist ---------------------------------------------
  /** A job post draft from the position's own record: title, unit, needs and required courses (word keys and values). */
  draftJobPost(position: string): { key: string; vars: Record<string, string | number> }[] | null {
    const p = this.w.position(position); if (!p) return null;
    const out: { key: string; vars: Record<string, string | number> }[] = [{ key: "tl_draft_job_title", vars: { title: p.title, unit: this.w.unit(p.unit)?.name ?? p.unit } }];
    out.push({ key: "tl_draft_job_fte", vars: { share: Math.floor(p.fte / 100) } });
    for (const n of this.needs[position] ?? []) out.push({ key: "tl_draft_job_skill", vars: { skill: this.w.skills.find((s) => s.id === n.skill)?.name ?? n.skill, level: n.level } });
    for (const c of p.courses ?? []) out.push({ key: "tl_draft_job_course", vars: { course: this.w.courses.find((x) => x.id === c)?.name ?? c } });
    return out;
  }
  /** A development plan draft: the skills a person is below for the position they are suggested for, with a mentor where one offers. */
  draftDevelopment(person: string, position: string): { key: string; vars: Record<string, string | number> }[] | null {
    if (!this.w.position(position) || !this.w.person(person)) return null;
    return (this.needs[position] ?? []).filter((n) => this.level(person, n.skill) < n.level).map((n) => {
      const m = this.mentorsFor(n.skill, person)[0];
      return { key: m ? "tl_draft_dev_mentor" : "tl_draft_dev_skill", vars: { skill: this.w.skills.find((s) => s.id === n.skill)?.name ?? n.skill, from: this.level(person, n.skill), to: n.level, mentor: m ? this.w.person(m)?.name ?? "" : "" } };
    });
  }
}
