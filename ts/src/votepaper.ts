/** The table where paper ballots are scanned and later checked by hand (LynkVote, build section 13; rules in catalog/vote.v1.json paper): the port
 *  of core/vote_paper.py, checked against contract/vectors/vote-paper.v1.json. Every reading is locked here before it leaves; the table keeps with
 *  which number a paper was locked, so the check by hand can open that one paper again. It never shows what was voted. */
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { VOTE } from "./vote.generated.js";
import { vvLook } from "./votevoter.js";
import type { VvBallot, VvMarks, VvRules } from "./votevoter.js";

export const PAPER = VOTE.paper;
export interface PbRead { state: "counts" | "blank" | "person"; values: number[] | null }
export interface PbSay { who: string; values: number[] | null; aside: string | null }
export interface PbSettled { done: boolean; need: "second" | "third" | "someone_else" | null; values: number[] | null; aside: string | null }
export interface PbFigures { given: number; back: number; counted: number; aside: number; missing: number }

/** What the scanner may do with one paper by itself. Anything it is not sure of, or that the rules do not allow, goes to people. */
export function pbRead(ballot: VvBallot, options: number, marks: VvMarks, sure: number, o: VvRules = {}): PbRead {
  const person: PbRead = { state: "person", values: null }; if (!Number.isInteger(sure) || sure < PAPER.sure || sure > 100) return person;
  const x = vvLook(ballot, options, marks, ballot === "choose" ? { ...o, blank: true } : o); if (x.stop || x.warn === "points_left") return person;
  return x.values!.some((v) => v) ? { state: "counts", values: x.values } : o.blank ? { state: "blank", values: x.values } : person;
}
const pbSame = (a: PbSay, b: PbSay): boolean => a.aside === b.aside && JSON.stringify(a.values) === JSON.stringify(b.values);
/** Two people who agree, or a third who agrees with one of them; a paper no two read alike is set aside as not clear. */
export function pbSettle(says: readonly PbSay[]): PbSettled {
  const open = (need: PbSettled["need"]): PbSettled => ({ done: false, need, values: null, aside: null }); if (new Set(says.map((x) => x.who)).size !== says.length) return open("someone_else");
  for (const [i, a] of says.entries()) for (const b of says.slice(i + 1)) if (pbSame(a, b)) return { done: true, need: null, values: a.values, aside: a.aside };
  return says.length < 3 ? open(says.length < 2 ? "second" : "third") : { done: true, need: null, values: null, aside: "unclear" };
}
export const pbFigures = (given: number, back: number, counted: number, aside: number): PbFigures => ({ given, back, counted, aside, missing: given - back - counted - aside });
/** The papers to read by hand: the same public number draws the same papers for everyone. */
export function pbDraw(seed: string, papers: readonly string[]): string[] {
  const n = Math.min(papers.length, Math.max(PAPER.audit_least, Math.ceil((papers.length * PAPER.audit_bp) / 10000))), by = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  return papers.map((x) => [shaHex(sha256(shaUtf8(`${seed}|${x}`))), x] as const).sort((a, b) => by(a[0], b[0])).slice(0, n).map((x) => x[1]).sort(by);
}
export function pbNumber(text: string): string | null { const d = text.replace(/[\s.-]/g, ""); return /^\d+$/.test(d) && d.length >= PAPER.draw_least ? d : null; }

// ---- the table ----
export interface PbPaper { id: string; n: number; lock: string; aside: string | null }
export interface PbPile { name: string; count: number; papers: PbPaper[]; state: "open" | "done" | "differs" }
/** The paper under the scanner. The table hands its picture to nobody. */
export interface PbScan { marks: VvMarks; sure: number }
export interface PbPort { scan: () => PbScan | null; lock: (values: number[]) => string; opens: (lock: string) => number[] | null }
export class LivePaperTable {
  piles: PbPile[] = []; says: PbSay[] = []; given = 0; back = 0; seed = ""; drawn: string[] = []; read = new Map<string, boolean>(); again = new Set<string>();
  constructor(private ballot: VvBallot, private options: number, private rules: VvRules, private port: PbPort) {}
  pile(): PbPile | null { return this.piles.at(-1) ?? null; }
  start(count: number): string | null {
    if (this.pile()?.state === "open") return "open"; if (!Number.isInteger(count) || count < 1 || count > PAPER.batch_most) return "count";
    this.piles.push({ name: String(this.piles.length + 1), count, papers: [], state: "open" }); return null;
  }
  private put(p: PbPile, values: number[] | null, aside: string | null): void { const n = p.papers.length + 1; p.papers.push({ id: `${p.name}|${n}`, n, lock: values ? this.port.lock(values) : "", aside }); }
  waiting = false;
  /** Reads on until a paper needs people, or the scanner is empty. */
  run(most = 1): void {
    const p = this.pile(); if (!p || p.state !== "open" || this.waiting) return;
    for (let i = 0; i < most; i++) {
      const s = this.port.scan(); if (!s) { p.state = p.papers.length === p.count ? "done" : "differs"; return; }
      const r = pbRead(this.ballot, this.options, s.marks, s.sure, this.rules); if (r.state === "person") { this.waiting = true; this.says = []; return; } this.put(p, r.values, null);
    }
  }
  /** One person's word about the paper the scanner is not sure of. */
  say(who: string, values: number[] | null, aside: string | null): PbSettled {
    const p = this.pile(); if (!p || !this.waiting || (values === null) === (aside === null) || (aside !== null && !(PAPER.aside as readonly string[]).includes(aside))) return { done: false, need: null, values: null, aside: null };
    const r = pbSettle([...this.says, { who, values, aside }]); if (r.need !== "someone_else") this.says.push({ who, values, aside }); if (r.done) { this.waiting = false; this.says = []; this.put(p, r.values, r.aside); } return r;
  }
  /** The pile did not have as many papers as were counted: it is counted and scanned again from the start. */
  redo(): void { if (this.pile()?.state === "differs") this.piles.pop(); }
  figures(): PbFigures { const all = this.piles.filter((p) => p.state === "done").flatMap((p) => p.papers); return pbFigures(this.given, this.back, all.filter((x) => x.aside === null).length, all.filter((x) => x.aside !== null).length); }
  // ---- the check by hand, after the count
  throwNumber(text: string): boolean { const d = pbNumber(text); if (!d || this.seed) return false; this.seed = d; this.drawn = pbDraw(d, this.piles.flatMap((p) => p.papers.filter((x) => x.aside === null).map((x) => x.id))); return true; }
  todo(): string[] { const more = this.piles.filter((p) => this.again.has(p.name)).flatMap((p) => p.papers.filter((x) => x.aside === null).map((x) => x.id)); return [...new Set([...this.drawn, ...more])].filter((id) => !this.read.has(id)); }
  /** Two people read a drawn paper; what was really locked is opened and compared. One difference: the whole pile is read. */
  hand(id: string, says: readonly PbSay[]): boolean | null {
    const r = pbSettle(says), p = this.piles.find((x) => x.name === id.split("|")[0]), x = p?.papers.find((y) => y.id === id); if (!r.done || !r.values || !x || !this.todo().includes(id)) return null;
    const same = JSON.stringify(this.port.opens(x.lock)) === JSON.stringify(r.values); this.read.set(id, same); if (!same) this.again.add(p!.name); return same;
  }
}
