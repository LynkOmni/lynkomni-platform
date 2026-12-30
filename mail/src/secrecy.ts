/** Secrecy marks: every email is public, internal or secret, and the company says what each mark means: whether it may go outside, whether somebody looks first, whether it needs a lock, and whether colleagues may pass it on. An answer keeps the mark of the email it answers. */
import { mustBe as need } from "./deeds.js";
import { domainOf } from "./address.js"; import { addressesIn, type Letter } from "./letter.js";
export const MARKS = ["public", "internal", "secret"] as const; export type Secrecy = (typeof MARKS)[number];
/** To somebody outside: it goes, the writer is asked, somebody looks first, or it stays here. */
export const MARK_OUT = ["yes", "ask", "check", "stop"] as const; export type MarkOut = (typeof MARK_OUT)[number];
export interface MarkRule { out: MarkOut; /** Outside only with a lock: a code, a password or the full lock. */ lock: boolean; /** Whoever gets it here may pass it on. */ pass: boolean }
export interface MarkRules { on: boolean; /** What a new email starts with; empty: the writer has to choose. */ start: Secrecy | ""; /** An answer may get a lower mark than the email it answers. */ lower: boolean; rules: Record<Secrecy, MarkRule>; /** Whoever of these people looks first; nobody: the owners of the mail. */ who: string[] }
export const MARK_START: MarkRules = { on: false, start: "public", lower: false, who: [], rules: { public: { out: "yes", lock: false, pass: true }, internal: { out: "ask", lock: false, pass: true }, secret: { out: "stop", lock: true, pass: false } } };
/** The line in the head of an email that carries the mark between colleagues. Other mail programs know the old word for it. */
export const MARK_HEAD = "X-Mail-Mark"; export const markHeads = (m: Secrecy | undefined): [string, string][] => !m || m === "public" ? [] : [[MARK_HEAD, m], ["Sensitivity", "Company-Confidential"]];
export const isMark = (x: unknown): x is Secrecy => MARKS.includes(x as Secrecy);
const rank = (m: Secrecy | "" | undefined): number => m ? MARKS.indexOf(m) : -1; export const higher = (a: Secrecy | "" | undefined, b: Secrecy | "" | undefined): Secrecy | "" => (rank(a) >= rank(b) ? a : b) || "";
export function markRules(x: MarkRules, now: MarkRules = MARK_START): MarkRules {
  const rules = structuredClone(now.rules); for (const m of MARKS) { const r = x.rules?.[m]; if (!r) continue; need(MARK_OUT.includes(r.out), "asked_wrong", "out"); rules[m] = { out: r.out, lock: r.lock === true && r.out !== "stop", pass: r.pass !== false }; }
  need(x.start === "" || isMark(x.start), "asked_wrong", "start"); need(Array.isArray(x.who), "asked_wrong", "who"); return { on: x.on === true, start: x.start, lower: x.lower === true, rules, who: [...new Set(x.who.map(String))].slice(0, 20) };
}
export interface Marked { mark: Secrecy | ""; /** How many people outside get it, and the first of them. */ out: number; first: string; does: Exclude<MarkOut, "yes"> | "choose" | "lock" | "pass" | ""; /** The mark of the email it answers, when this one is lower. */ from?: Secrecy }
/** What the rules say about one letter. `old`: the mark of the email it answers or passes on. */
export function markOn(r: MarkRules, l: Letter, old: Secrecy | "" | undefined, ours: string[]): Marked {
  if (!r.on) return { mark: "", out: 0, first: "", does: "" }; const own = new Set(ours), away = addressesIn(l).filter((a) => !own.has(domainOf(a))), mark = l.secrecy ? l.secrecy : higher(r.start, old), low = !!l.secrecy && rank(l.secrecy) < rank(old), at = { mark, out: away.length, first: away[0] ?? "", ...(low ? { from: old as Secrecy } : {}) };
  if (l.passes && old && !r.rules[old].pass) return { ...at, mark: old, does: "pass" }; if (!mark) return { ...at, does: "choose" }; if (low && !r.lower) return { ...at, mark: old as Secrecy, does: away.length ? outside(r.rules[old as Secrecy], l) : "" }; return { ...at, does: away.length ? outside(r.rules[mark], l) : "" };
}
const outside = (r: MarkRule, l: Letter): Marked["does"] => r.out === "stop" ? "stop" : r.lock && !l.lock && !l.full ? "lock" : r.out === "yes" ? "" : r.out;
/** An email with this mark never climbs by itself to an address outside. */
export const markStays = (r: MarkRules, m: Secrecy | undefined): boolean => r.on && !!m && (r.rules[m].out !== "yes" || r.rules[m].lock || !r.rules[m].pass);
export const MARK_STEP = ["CREATE TABLE secrecy (one INTEGER PRIMARY KEY CHECK (one = 1), data TEXT NOT NULL)"];
