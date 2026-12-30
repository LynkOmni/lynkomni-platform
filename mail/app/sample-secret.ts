/** Secrecy marks in the made-up mail: the company's rules, and what they ask of an email that is about to leave. The real judge is in the engine. */
import type { Answer, Draft } from "./door.js"; import type { Marked, MarkRules, Secrecy } from "../src/secrecy.js";
const ALL: Secrecy[] = ["public", "internal", "secret"];
export const MARKED: { rules: MarkRules } = { rules: { on: true, start: "public", lower: false, who: ["kofi"], rules: { public: { out: "yes", lock: false, pass: true }, internal: { out: "ask", lock: false, pass: true }, secret: { out: "stop", lock: true, pass: false } } } };
export function sampleMarked(d: Draft, away: string[], old?: Secrecy): Marked | null {
  const r = MARKED.rules, was = d.over ?? old, rank = (m?: string): number => m ? ALL.indexOf(m as Secrecy) : -1; if (!r.on) return null; let mark = d.secrecy || (rank(was) > rank(r.start) ? was! : r.start); if (!r.lower && was && rank(mark) < rank(was)) mark = was; const at = { mark, out: away.length, first: away[0] ?? "" };
  if (d.passes && was && !r.rules[was].pass) return { ...at, mark: was, does: "pass" }; if (!mark) return { ...at, does: "choose" }; if (!away.length) return null; const x = r.rules[mark], does = x.out === "stop" ? "stop" : x.lock && !d.lock && !d.full ? "lock" : x.out === "yes" ? "" : x.out; return does ? { ...at, does } : null;
}
export const sampleSecret = (name: string, a: Record<string, unknown>): Answer | null => { switch (name) { case "secrecy": case "run.secrecy": return { v: structuredClone(MARKED.rules) }; case "run.secrecy.set": MARKED.rules = structuredClone(a["rules"] as MarkRules); return { v: null }; default: return null; } };
