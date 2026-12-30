/** A school's own public page (build section 9B; blueprint 80.11; shop.lynkomni.com/(username)/school; rules in catalog/school.v1.json
 *  public), on LynkSchool's admissions and fees. Looking needs no account. It never gives out a learner, how many applied or who reported,
 *  and the checked badge is written by the cloud alone. */
import { SCHOOL } from "./school.generated.js";
import type { LiveAdmissions, SaReason } from "./schooladmit.js";
import type { LiveFees, SfItem } from "./schoolfees.js";
import type { LiveSchool, ScRes } from "./schoollive.js";

const SPB = SCHOOL.public;
export type SpReport = (typeof SPB.reports)[number];
export interface SpWords { about: string; kinds: string[]; languages: string[]; phone: string }
export interface SpCost { cls: string; name: string; terms: { term: string; due: string; items: SfItem[]; total: number }[]; year: number }
export interface SpRound { id: string; name: string; cls: string; places: number; from: string; to: string; order: readonly SaReason[] }
export interface SpCode { what: "letter" | "card" | "record"; valid: boolean }
/** One kind of paper a code may belong to: null when no such paper has it. */
export type SpDoor = { what: SpCode["what"]; look: (code: string) => { valid: boolean } | null };

const spNo = (why: string): ScRes => ({ ok: false, why });
const SP_KINDS: readonly string[] = Object.values(SCHOOL.kinds).flat();

export class LiveSchoolPublic {
  draft: (SpWords & { by: string }) | null = null; shown: (SpWords & { by: string; approved: string }) | null = null; badge: { until: string } | null = null;
  reports: { person: string; why: SpReport; day: string }[] = []; private wrong = 0; private waits = 0;
  /** report: hands it to LynkSafety, which gives its own number (LORPT-). */
  constructor(readonly school: LiveSchool, readonly adm: LiveAdmissions, readonly fees: LiveFees, private doors: readonly SpDoor[] = [], private report_: (why: SpReport) => string | null = () => null) {}

  // ---- the school's side ----
  write(by: string, d: SpWords): ScRes { if (!this.school.can(by, SPB.write)) return spNo("not_allowed"); if (!d.about.trim() || d.about.length > SPB.words_max) return spNo("text_missing"); if (!d.kinds.length || d.kinds.some((k) => !SP_KINDS.includes(k))) return spNo("kind"); if (!d.languages.length) return spNo("languages"); this.draft = { about: d.about.trim(), kinds: [...new Set(d.kinds)], languages: [...new Set(d.languages)], phone: d.phone.trim(), by }; return { ok: true }; }
  approve(by: string): ScRes { const d = this.draft; if (!this.school.can(by, SCHOOL.record.lead)) return spNo("not_allowed"); if (!d) return spNo("nothing_waiting"); if (d.by === by) return spNo("own_work"); this.shown = { ...d, approved: by }; this.draft = null; return { ok: true }; }
  takeDown(by: string): ScRes { if (!this.school.can(by, SCHOOL.record.lead)) return spNo("not_allowed"); if (!this.shown) return spNo("state"); this.shown = null; return { ok: true }; }
  /** The answer of the check of the school's papers, written by the cloud alone; it lasts a year. */
  checked(ok: boolean): void { this.badge = ok ? { until: new Date(Date.parse(`${this.school.today()}T00:00:00Z`) + SPB.badge_days * 86_400_000).toISOString().slice(0, 10) } : null; }

  // ---- what anyone sees ----
  page(): (SpWords & { checked: string | null }) | null { const s = this.shown; return s ? { about: s.about, kinds: s.kinds, languages: s.languages, phone: s.phone, checked: this.badge && this.badge.until >= this.school.today() ? this.badge.until : null } : null; }
  /** What each class costs from today's school year on, term by term, with everything that must be paid; never help, which is a family's own matter. */
  costs(): SpCost[] {
    if (!this.shown) return []; const now = this.school.today(), terms = this.school.terms.filter((t) => t.to >= now).sort((a, b) => (a.from < b.from ? -1 : 1)).slice(0, 3);
    return this.school.classes.flatMap((c) => { const T = terms.flatMap((t) => { const p = this.fees.plans.find((x) => x.cls === c.id && x.term === t.id); return p ? [{ term: t.name, due: p.due, items: p.items.map((i) => ({ ...i })), total: p.items.reduce((n, i) => n + i.amount, 0) }] : []; }); return T.length ? [{ cls: c.id, name: c.name, terms: T, year: T.reduce((n, t) => n + t.total, 0) }] : []; });
  }
  /** Rounds open today or later. How many applied is never said. */
  rounds(): SpRound[] { const d = this.school.today(); return this.shown ? this.adm.rounds.filter((r) => r.open && r.to >= d).sort((a, b) => (a.from < b.from ? -1 : 1)).map((r) => ({ id: r.id, name: r.name, cls: this.school.cls(r.cls)?.name ?? "", places: r.places, from: r.from, to: r.to, order: r.order })) : []; }

  // ---- applying ----
  apply(person: string | null, round: string, kids: readonly { name: string; adult?: boolean; sibling?: boolean }[]): ScRes { if (!person) return spNo("sign_in"); if (!this.rounds().some((r) => r.id === round)) return spNo("not_open"); return this.adm.apply(round, person, kids.map((k) => ({ name: k.name, adult: k.adult ?? false, facts: { sibling: k.sibling ?? false } }))); }
  /** A family's own applications: where each stands, its number in the line, and until when an offer holds. */
  mine(person: string): { id: string; name: string; round: string; state: string; number: number | null; until: string | null }[] { this.adm.lapse(); return this.adm.children.filter((c) => c.form === person).map((c) => ({ id: c.id, name: c.name, round: this.adm.round(c.round)?.name ?? "", state: c.state, number: this.adm.number(c.id), until: c.until })); }
  answer(person: string, child: string, yes: boolean): ScRes { return this.adm.answer(person, child, yes); }
  withdraw(person: string, child: string): ScRes { return this.adm.withdraw(person, child); }

  // ---- a code from a letter, a card or a record ----
  /** Seconds until the next code may be tried. */
  waitFor(): number { return Math.max(0, this.waits - this.school.now()); }
  check(code: string): { ok: false; why: "wait" | "code" } | { ok: true; found: SpCode | null } {
    if (this.waitFor()) return { ok: false, why: "wait" }; if (code.replace(/[^0-9A-Za-z]/g, "").length < 6) return { ok: false, why: "code" };
    for (const d of this.doors) { const x = d.look(code); if (x) { this.wrong = 0; return { ok: true, found: { what: d.what, valid: x.valid } }; } }
    if (++this.wrong >= SPB.wrong_codes) { this.wrong = 0; this.waits = this.school.now() + SPB.wait_s; } return { ok: true, found: null };
  }

  report(person: string | null, why: SpReport): ScRes { if (!person) return spNo("sign_in"); if (!(SPB.reports as readonly string[]).includes(why)) return spNo("why"); if (this.reports.some((r) => r.person === person)) return { ok: true }; const no = this.report_(why); this.reports.push({ person, why, day: this.school.today() }); return { ok: true, ...(no ? { id: no } : {}) }; }
}
