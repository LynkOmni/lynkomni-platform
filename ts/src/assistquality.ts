/** LynkAssist's quality desk (catalog/assist-quality.v1.json; build section 12, table 75.9): the scores for each service and language, the
 *  answers people read, and the safety switches. The same as core/assist_quality.py, held to contract/vectors/assist-quality.v1.json. Whole
 *  numbers only; a good figure is rounded down and a bad one up. The bars are the trust register's (ts/src/assisttrust.ts). */
import { ASSIST_QUALITY } from "./assistquality.generated.js";
import { TRUST } from "./assisttrust.generated.js";
import { gate, languageReady, skillLevel } from "./assisttrust.js";

export interface AqTotals { answers: number; solved: number; handed: number; said: number; read: number; wrong: number; rated: number; happy: number }
export type AqMetric = "solved_alone" | "hand_overs" | "that_is_wrong" | "wrong" | "satisfaction";
export type AqScores = Partial<Record<AqMetric, number>>;
export interface AqRow { id: string; now: AqTotals; before: AqTotals }
export interface AqCard { id: string; now: AqScores; before: AqScores; worse: string[]; state: "few" | "fine" | "worse" }
export interface AqSkill { runs: number; accepted: number; wrong: number }
const Q = ASSIST_QUALITY;
const aqBp = (part: number, whole: number, up: boolean): number => (up ? Math.floor((part * 10_000) / whole) : Math.ceil((part * 10_000) / whole));

export function aqScores(x: AqTotals): AqScores {
  const out: AqScores = {};
  if (x.answers >= Q.min_answers) { out.solved_alone = aqBp(x.solved, x.answers, true); out.hand_overs = aqBp(x.handed, x.answers, false); out.that_is_wrong = aqBp(x.said, x.answers, false); }
  if (x.read >= Q.min_read) out.wrong = aqBp(x.wrong, x.read, false);
  if (x.rated >= Q.min_rated) out.satisfaction = aqBp(x.happy, x.rated, true);
  return out;
}
export function aqCard(r: AqRow): AqCard {
  const now = aqScores(r.now), before = aqScores(r.before), g = gate(TRUST, before as Record<string, number>, now as Record<string, number>);
  return { id: r.id, now, before, worse: g.worse, state: Object.keys(now).length === 0 ? "few" : g.pass ? "fine" : "worse" };
}
/** May a new version go out? Not while any service or language is worse. */
export function aqRelease(rows: readonly AqRow[]): { go: boolean; worse: string[] } { const worse = rows.map(aqCard).filter((c) => c.state === "worse").map((c) => c.id); return { go: worse.length === 0, worse }; }
export function aqLanguageOk(x: AqTotals): boolean { const s = aqScores(x); return s.solved_alone !== undefined && s.wrong !== undefined && languageReady(TRUST, x.answers, s.solved_alone, s.wrong); }
/** A service's skills suggest until they have proved themselves. */
export const aqSkill = (x: AqSkill): string => skillLevel(TRUST, x.runs, x.runs ? aqBp(x.accepted, x.runs, true) : 0, x.runs ? aqBp(x.wrong, x.runs, false) : 0);
export const aqMay = (role: string, what: keyof typeof Q.roles): boolean => (Q.roles[what] as readonly string[] | undefined)?.includes(role) ?? false;

export interface AqOff { who: string; why: string; at: number }
/** Off in one step by one person; on again only by someone else who may, and a language only when it passes its bar. "" is done, anything else says why not. */
export class AqSwitches {
  readonly off_ = new Map<string, AqOff>();
  off(who: string, role: string, target: string, why: string, at: number): string {
    if (!aqMay(role, "off")) return "role"; if (target === "") return "target"; if (this.off_.has(target)) return "already"; if (why.trim() === "") return "reason";
    this.off_.set(target, { who, why: why.trim(), at }); return "";
  }
  on(who: string, role: string, target: string, why: string, ready = true): string {
    const x = this.off_.get(target); if (!x) return "already"; if (!aqMay(role, "on")) return "role"; if (x.who === who) return "same";
    if (target.startsWith("language:") && !ready) return "bar"; if (why.trim() === "") return "reason";
    this.off_.delete(target); return "";
  }
}
export interface AqAnswer { id: string; service: string; language: string; title: string; question: string; sentences: string[]; read: string }
/** The desk: totals by service and by language, the skills, the week's sample and the switches. */
export class LiveQuality {
  readonly switches = new AqSwitches();
  services: AqRow[] = []; languages: AqRow[] = []; skills: Record<string, AqSkill> = {}; answers: AqAnswer[] = [];
  /** The next answer to read: one language after another as they were drawn. */
  toRead(): AqAnswer[] { return this.answers.filter((x) => x.read === ""); }
  /** verdict: right, or why it is wrong. Read once; the totals follow at once. */
  read(role: string, id: string, verdict: string): string {
    if (!aqMay(role, "read")) return "role"; const x = this.answers.find((a) => a.id === id); if (!x) return "missing"; if (x.read) return "already";
    if (verdict !== "right" && !TRUST.wrong.reasons.includes(verdict)) return "verdict";
    x.read = verdict; const bad = (Q.counts_wrong as readonly string[]).includes(verdict) ? 1 : 0;
    for (const r of [this.services.find((s) => s.id === x.service), this.languages.find((l) => l.id === x.language)]) if (r) { r.now.read += 1; r.now.wrong += bad; }
    return "";
  }
  /** Services with an answer that could harm someone, while they are still on. */
  harm(): string[] { return [...new Set(this.answers.filter((x) => (Q.harm as readonly string[]).includes(x.read)).map((x) => x.service))].filter((s) => !this.switches.off_.has(s) && !this.switches.off_.has("all")); }
  release(): { go: boolean; worse: string[] } { return aqRelease([...this.services, ...this.languages]); }
}
