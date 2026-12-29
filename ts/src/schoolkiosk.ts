/** LynkKiosk at a school's gate and in its library (build section 13, row 80.15; rules in catalog/school.v1.json kiosk), on LiveSchoolCare's gate
 *  and loans and the learners' own cards. The kiosk asks; a person decides who leaves. No event carries a name, a code or a title. */
import { SCHOOL } from "./school.generated.js";
import type { LiveSchoolCare } from "./schoolcare.js";
import type { LiveFamilies } from "./schoolfamilies.js";
import type { ScRes } from "./schoollive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const SKK = SCHOOL.kiosk;
export type KsMode = "gate" | "library";
export type KsState = "waiting" | "yes" | "no";
export interface KsAsk { id: string; kind: "collect" | "late" | "help"; learner: string; person: string; day: string; t: number; state: KsState }
export interface KsBook { code: string; title: string }
interface KsPass { digest: string; learner: string; person: string; by: string; day: string; used: boolean }
const ksNo = (why: string): ScRes => ({ ok: false, why });
export const ksBook = (s: string): string => s.normalize("NFKC").trim().toUpperCase().replace(/\s+/g, "");
export const ksDue = (day: string, days: number = SKK.loan_days): string => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export class LiveSchoolKiosk {
  asks: KsAsk[] = []; books: KsBook[] = [];
  private passes: KsPass[] = []; private open_ = new Map<KsMode, { by: string; day: string }>(); private wrong = { n: 0, until: 0 }; private n = 0;
  /** pick: a whole number below its argument, never guessable (the page's randomBelow). salt: this school's own secret. */
  constructor(public care: LiveSchoolCare, private fam: LiveFamilies, private now: () => number, private pick: (below: number) => number, private salt: string,
    public emit: (type: "SchoolGateAsked" | "SchoolGateAnswered", payload: { ask_id: string; kind: KsAsk["kind"]; state: KsState }) => void = () => undefined) {}
  private get school(): LiveSchoolCare["school"] { return this.care.school; }
  private print(code: string): string { return shaHex(sha256(shaUtf8(`${this.salt}|${code}`))); }

  // ---- a member of staff opens it, for the day ----
  open(by: string, mode: KsMode): ScRes { if (!this.school.can(by, SKK[mode])) return ksNo("not_allowed"); this.open_.set(mode, { by, day: this.school.today() }); return { ok: true }; }
  close(by: string, mode: KsMode): ScRes { if (!this.school.can(by, SKK[mode])) return ksNo("not_allowed"); this.open_.delete(mode); return { ok: true }; }
  who(mode: KsMode): string | null { const o = this.open_.get(mode); return o && o.day === this.school.today() && this.school.can(o.by, SKK[mode]) ? o.by : null; }
  /** Seconds until it listens again after too many wrong codes. */
  waits(): number { return this.wrong.until > this.now() ? Math.ceil((this.wrong.until - this.now()) / 1000) : 0; }
  private bad(): ScRes { const n = this.wrong.until ? 1 : this.wrong.n + 1; this.wrong = { n, until: n >= SKK.tries ? this.now() + SKK.wait_seconds * 1000 : 0 }; return ksNo(n >= SKK.tries ? "wait" : "code"); }
  private ready(mode: KsMode): string | null { return !this.who(mode) ? "closed" : this.waits() ? "wait" : null; }

  // ---- the gate ----
  /** The guardian's own code for whoever collects their learner today: shown once, used once. A new one for the same person ends the old one. */
  pass(guardian: string, learner: string, person: string): ScRes & { code?: string } {
    if (!this.school.guardians.some((g) => g.learner === learner && g.person === guardian && g.limit === "none")) return ksNo("not_allowed");
    if (!this.care.mayCollect(learner, person)) return ksNo("name"); const day = this.school.today(), top = 10 ** SKK.pass_digits; let code = "";
    this.passes = this.passes.filter((p) => p.day === day && !(p.learner === learner && p.person === person));
    do code = String(this.pick(top)).padStart(SKK.pass_digits, "0"); while (/^(\d)\1+$/.test(code) || this.passes.some((p) => p.digest === this.print(code)));
    this.passes.push({ digest: this.print(code), learner, person, by: guardian, day, used: false }); return { ok: true, code };
  }
  private ask(kind: KsAsk["kind"], learner: string, person: string): ScRes {
    const day = this.school.today(), had = this.asks.find((a) => a.kind === kind && a.learner === learner && a.person === person && a.day === day && a.state === "waiting" && kind !== "help"); if (had) return { ok: true, id: had.id };
    const a: KsAsk = { id: `q${++this.n}`, kind, learner, person, day, t: this.now(), state: "waiting" }; this.asks.push(a); this.emit("SchoolGateAsked", { ask_id: a.id, kind, state: "waiting" }); return { ok: true, id: a.id };
  }
  /** Somebody comes for a learner. The answer is the same whoever they are: please wait. */
  collect(code: string): ScRes {
    const no = this.ready("gate"); if (no) return ksNo(no); const p = this.passes.find((x) => x.digest === this.print(code.replace(/\D/g, "")) && x.day === this.school.today() && !x.used); if (!p) return this.bad();
    this.wrong = { n: 0, until: 0 }; p.used = true; return this.ask("collect", p.learner, p.person);
  }
  /** No code, or anything else: the office is told that somebody is at the gate. */
  help(): ScRes { const no = !this.who("gate") ? "closed" : null; if (no) return ksNo(no); const had = this.asks.find((a) => a.kind === "help" && a.state === "waiting" && a.day === this.school.today()); return had ? { ok: true, id: had.id } : this.ask("help", "", ""); }
  /** A learner who comes late shows their own card. */
  late(card: string): ScRes { const no = this.ready("gate"); if (no) return ksNo(no); const l = this.fam.whose(this.who("gate")!, card); if (!l) return this.bad(); this.wrong = { n: 0, until: 0 }; return this.ask("late", l, l); }
  /** What waits for the office, the longest first. may: the gate's own yes or no, asked now; never why. */
  waiting(by: string): (KsAsk & { may: boolean })[] { return !this.school.can(by, SKK.gate) ? [] : this.asks.filter((a) => a.state === "waiting" && a.day === this.school.today()).map((a) => ({ ...a, may: a.kind !== "collect" || this.care.mayCollect(a.learner, a.person) })); }
  /** The office has looked at the person. A yes to collect is the learner leaving; a yes to a late learner is their mark in the register. */
  answer(by: string, id: string, yes: boolean): ScRes {
    const a = this.asks.find((x) => x.id === id); if (!this.school.can(by, SKK.gate)) return ksNo("not_allowed"); if (!a || a.state !== "waiting" || a.day !== this.school.today()) return ksNo("state");
    if (yes && a.kind === "collect") { const r = this.care.goHome(by, a.learner, a.person); if (!r.ok) return r; }
    if (yes && a.kind === "late") { const l = this.school.learner(a.learner); if (!l?.cls) return ksNo("no_learner"); const had = this.school.session(l.cls, a.day)?.ticks[l.id]?.at(-1)?.mark; if (had !== "present" && had !== "late") { const r = this.school.tick(by, l.cls, a.day, l.id, "late", had ? "gate" : ""); if (!r.ok) return r; } }
    a.state = yes ? "yes" : "no"; this.emit("SchoolGateAnswered", { ask_id: a.id, kind: a.kind, state: a.state }); return { ok: true, id };
  }
  state(id: string): KsState | null { return this.asks.find((a) => a.id === id && a.day === this.school.today())?.state ?? null; }

  // ---- the library ----
  addBook(by: string, code: string, title: string): ScRes {
    const c = ksBook(code), name = title.trim(); if (!this.school.can(by, SKK.library)) return ksNo("not_allowed"); if (!c || !name || c.length > SKK.text_max) return ksNo("name");
    if (this.books.some((b) => b.code === c)) return ksNo("already"); this.books.push({ code: c, title: name }); return { ok: true, id: c };
  }
  book(code: string): KsBook | null { return this.books.find((b) => b.code === ksBook(code)) ?? null; }
  private loan(code: string): LiveSchoolCare["loans"][number] | undefined { return this.care.loans.find((l) => l.item === code && !l.back); }
  /** The learner behind a card, at the library's kiosk only. */
  reader(card: string): ScRes { const no = this.ready("library"); if (no) return ksNo(no); const l = this.fam.whose(this.who("library")!, card); if (!l) return this.bad(); this.wrong = { n: 0, until: 0 }; return { ok: true, id: l }; }
  has(learner: string): { code: string; title: string; due: string; late: boolean }[] { const d = this.school.today(); return this.care.loans.filter((l) => l.learner === learner && !l.back && !l.lost && this.book(l.item)).map((l) => ({ code: l.item, title: this.book(l.item)!.title, due: l.due, late: l.due < d })).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.title < b.title ? -1 : 1)); }
  borrow(learner: string, code: string): ScRes & { due?: string } {
    const by = this.who("library"), b = this.book(code); if (!by) return ksNo("closed"); if (!b) return ksNo("no_book"); const mine = this.loan(b.code); if (mine?.learner === learner && !mine.lost) return { ok: true, id: b.code, due: mine.due };
    if (mine) return ksNo("already_out"); if (this.has(learner).length >= SKK.most_books) return ksNo("most"); const due = ksDue(this.school.today()), r = this.care.lend(by, b.code, learner, due); return r.ok ? { ok: true, id: b.code, due } : r;
  }
  /** Bringing a book back needs no card, and says nothing about who had it. */
  back(code: string): ScRes { const by = this.who("library"), b = this.book(code); if (!by) return ksNo("closed"); if (!b) return ksNo("no_book"); const l = this.loan(b.code); if (!l) return ksNo("not_out"); const r = this.care.giveBack(by, l.id); return r.ok ? { ok: true, id: b.code } : r; }
}
