/** "That is wrong" and its review (build section 6; ASSIST UPDATE 75.7; rules in catalog/assist-trust.v1.json `wrong`). Anyone may say an
 *  answer is wrong, once per answer version, with a reason. Reports about the same answer (its source, version and language) are one item,
 *  checked by a person: never by LynkAssist, never by whoever reported it. An answer that could harm someone comes first and needs two
 *  different people who agree; when they disagree the check starts again. "Corrected" counts only when a newer version of the source is
 *  really published. The checker never sees who reported it, and long numbers and email addresses are hidden before a question is kept.
 *  Times are minutes since 1970. A refusal's why is a short code. */
import { TRUST } from "./assisttrust.generated.js";

export interface WrRes { ok: boolean; why?: string; id?: string }
export interface WrAnswer { source: string; version: number; lang: string; title: string; sentences: string[] }
export interface WrItem extends WrAnswer { id: string; first: number; reasons: Record<string, number>; questions: string[]; urgent: boolean; due: number;
  agreed: { who: string; outcome: string; why: string }[]; outcome: string; why: string; closed: number | null }

/** A question as it is kept: a run of four digits or more (spaces and dashes inside count) and any email address are hidden. */
export const wrHide = (q: string): string => q.replace(/\S+@\S+/gu, "••••").replace(/\p{Nd}(?:[\s-]?\p{Nd}){3,}/gu, "••••").trim();

export class LiveWrongs {
  readonly items: WrItem[] = [];
  private who = new Map<string, Set<string>>();          // item id: the accounts that reported it; never handed out
  private told_ = new Set<string>();                      // account|item
  private n = 0;
  /** checkers: the people who may check. */
  constructor(private readonly checkers: readonly string[]) {}

  private open(a: WrAnswer): WrItem | undefined { return this.items.find((x) => x.closed === null && x.source === a.source && x.version === a.version && x.lang === a.lang); }
  private same(a: Pick<WrAnswer, "source" | "version" | "lang">, account: string): WrItem | undefined {
    return account === "" ? undefined : this.items.find((x) => x.source === a.source && x.version === a.version && x.lang === a.lang && this.who.get(x.id)!.has(account)); }
  /** Has this person already said this answer is wrong? A visitor has no account, so the page itself remembers. */
  said(a: Pick<WrAnswer, "source" | "version" | "lang">, account: string): WrItem | null { return this.same(a, account) ?? null; }

  report(account: string, a: WrAnswer, reason: string, question: string, at: number): WrRes {
    const R = TRUST.wrong;
    if (!R.reasons.includes(reason)) return { ok: false, why: "reason" };
    if (a.source === "" || a.sentences.length === 0) return { ok: false, why: "answer" };
    if (this.same(a, account)) return { ok: false, why: "twice" };
    let x = this.open(a);
    if (!x) { x = { ...a, sentences: [...a.sentences], id: `w${(this.n += 1)}`, first: at, reasons: {}, questions: [], urgent: false, due: at + R.hours.normal * 60, agreed: [], outcome: "", why: "", closed: null }; this.items.push(x); this.who.set(x.id, new Set()); }
    x.reasons[reason] = (x.reasons[reason] ?? 0) + 1;
    if (account) this.who.get(x.id)!.add(account);
    const q = wrHide(question); if (q && !x.questions.includes(q) && x.questions.length < R.max_questions) x.questions.push(q);
    // once one person says it could harm someone, the whole item is urgent, counted from that moment and never later than before
    if (R.urgent.includes(reason) && !x.urgent) { x.urgent = true; x.due = Math.min(x.due, at + R.hours.urgent * 60); x.agreed = []; }
    return { ok: true, id: x.id };
  }
  count(x: WrItem): number { return Object.values(x.reasons).reduce((n, v) => n + v, 0); }
  /** What waits for a person: what could harm someone first, then the soonest due. */
  waiting(): WrItem[] { return this.items.filter((x) => x.closed === null).sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.due - b.due || a.first - b.first); }
  late(now: number): WrItem[] { return this.waiting().filter((x) => now > x.due); }

  /** A person's decision. newest: the version of the source readers have now. */
  decide(who: string, id: string, outcome: string, why: string, newest: number, at: number): WrRes {
    const R = TRUST.wrong, x = this.items.find((i) => i.id === id);
    if (!x || x.closed !== null) return { ok: false, why: "missing" };
    if (!this.checkers.includes(who)) return { ok: false, why: "role" };
    if (!R.outcomes.includes(outcome)) return { ok: false, why: "outcome" };
    if (this.who.get(id)!.has(who)) return { ok: false, why: "own" };
    if (why.trim() === "") return { ok: false, why: "reason" };
    if (outcome === "fixed" && newest <= x.version) return { ok: false, why: "not_published" };
    if (x.agreed.some((a) => a.who === who)) return { ok: false, why: "second" };
    if (x.agreed.length > 0 && x.agreed[0]!.outcome !== outcome) { x.agreed = [{ who, outcome, why: why.trim() }]; return { ok: true, id, why: "differ" }; }
    x.agreed.push({ who, outcome, why: why.trim() });
    const twice = Object.keys(x.reasons).some((r) => R.two_people.includes(r));
    if (twice && x.agreed.length < 2) return { ok: true, id, why: "second" };
    x.outcome = outcome; x.why = why.trim(); x.closed = at; return { ok: true, id };
  }
  /** The outcomes this person has not been told yet; each is told once. */
  tell(account: string): WrItem[] {
    const out = account === "" ? [] : this.items.filter((x) => x.closed !== null && this.who.get(x.id)!.has(account) && !this.told_.has(`${account}|${x.id}`));
    for (const x of out) this.told_.add(`${account}|${x.id}`);
    return out;
  }
  /** The scorecard's figure, in basis points, rounded down: answers found wrong for each answer given. Nothing without answers. */
  share(given: number): number | null { return Number.isInteger(given) && given > 0 ? Math.floor((this.items.filter((x) => x.outcome === "fixed").length * 10_000) / given) : null; }
}
