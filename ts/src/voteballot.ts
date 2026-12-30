/** What one ballot holds (LynkVote, every option on screen, piece 1; catalog/vote.v1.json ballot): several questions under one receipt, how many
 *  may be chosen, and the words, photos and papers beside the names. The port of core/vote_ballot.py, checked against
 *  contract/vectors/vote-voter.v1.json. */
import { VOTE } from "./vote.generated.js";
import type { Contest } from "./votecrypto.js";
import { wnAllowed } from "./votewritten.js";

export const VBALLOT = VOTE.ballot;
const VBL = VBALLOT.longest;
export interface VbQuestion { id: string; method: string; candidates: readonly string[]; seats?: number; least?: number | null; most?: number | null; blank?: boolean; top?: number | null; points?: number | null; majority?: string; costs?: Record<string, number> | null; budget_total?: number | null; /** the groups of the voter list this question is for; none means everybody */ only?: readonly string[] | null; /** how many names a voter may write */ written?: number | null; weights?: boolean }
export interface VbName { about?: string; photo?: string; video?: string; paper?: { name: string; file: string } | null; /** the people of a list or a team, in their own order */ people?: string[] }
export interface VbShow { title?: string; words?: string; photo?: string; note?: string; order?: string; papers?: { name: string; file: string }[]; names?: VbName[] }
export type VbProblem = [number, number | null, string, string];
const vbInt = (x: unknown, lo: number, hi: number): x is number => typeof x === "number" && Number.isInteger(x) && x >= lo && x <= hi;
const vbText = (x: unknown): string => String(x ?? "").split(/\s+/).filter(Boolean).join(" ");
const vbLong = (x: unknown): number => [...String(x ?? "").trim()].length;
/** A web address the leaving notice can open: https, a name with a full stop, nothing odd in it (core/checkout_link.py web_page). */
const vbPage = (t: string): boolean => t.length <= 500 && /^https:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?::443)?(\/[^\s<>"'\\]*)?$/i.test(t) && !/^https:\/\/[\d.]+(?::443)?(\/|$)/.test(t);
const vbRange = (lo: number, hi: number): number[] => Array.from({ length: Math.max(0, hi - lo + 1) }, (_, i) => lo + i);

export const vbKind = (method: string): string => (VOTE.methods as Record<string, { ballot: string }>)[method]?.ballot ?? "choose";
const vbHas = (x: number | null | undefined): x is number => x !== null && x !== undefined;
export function vbNumberProblem(q: Pick<VbQuestion, "method" | "candidates" | "least" | "most" | "written" | "weights">): "kind" | "number" | null {
  const n = q.candidates.length + wnAllowed(q); if (!vbHas(q.least) && !vbHas(q.most)) return null; if (!(VBALLOT.own_number.ballots as readonly string[]).includes(vbKind(q.method))) return "kind";
  if ([q.least, q.most].some((x) => vbHas(x) && !vbInt(x, 1, n))) return "number"; return (q.least || 1) > (q.most || n) ? "number" : null;
}
/** What the ballot's proof holds a voter to: the values each name may have and the sums they may make together. */
export function vbContest(q: Omit<VbQuestion, "id">, id = "main", weight = 1): Contest {
  const w = wnAllowed(q), n = q.candidates.length + w, b = vbKind(q.method), blank = !!q.blank, own = vbHas(q.least) || vbHas(q.most), lo = q.least || 1, hi = q.most || n, nothing = blank || !own ? [0] : [], row = (values: number[], totals: number[]): Contest => ({ id, options: n, values, totals, ...(w ? { text: w } : {}) });      // each name a voter may write has its own place after the others
  if (b === "choose") return row([0, weight], blank ? [0, weight] : [weight]); if (b === "approve") return row([0, 1], [...nothing, ...vbRange(lo, hi)]);
  if (b === "rank") return row(vbRange(0, n), own ? [...nothing, ...vbRange(lo, hi).map((r) => (r * (r + 1)) / 2)] : vbRange(0, (n * (n + 1)) / 2));        // 1 + 2 + 3: the sum tells how many were put in order
  if (b === "points") { const p = q.points || n; return row(vbRange(0, p), [p]); } const top = q.top || (b === "credits" ? 3 : 5); return row(vbRange(0, top), vbRange(0, top * n));
}
/** Room for one comment, on every ballot alike where the organiser asks for it. */
export const vbComment = (): Contest => ({ id: "comment", options: 0, values: [0], totals: [0], text: VOTE.written.comment.blocks });
/** For the voter's page: fewer or more than the organiser allows. Nothing marked is a blank vote where that is allowed. */
export const vbFewOrMany = (q: Pick<VbQuestion, "candidates" | "least" | "most" | "blank"> & Partial<Pick<VbQuestion, "method" | "written">>, marked: number): "fewer" | "more" | null =>
  (!vbHas(q.least) && !vbHas(q.most)) || (!marked && q.blank) ? null : marked < (q.least || 1) ? "fewer" : marked > (q.most || q.candidates.length + (q.method ? wnAllowed({ method: q.method, candidates: q.candidates, written: q.written }) : 0)) ? "more" : null;
export function vbShowProblems(show: readonly VbShow[], qs: readonly Pick<VbQuestion, "candidates">[]): VbProblem[] {
  const out: VbProblem[] = []; if (show.length !== qs.length) return [[0, null, "questions", "number"]];
  show.forEach((x, i) => {
    if (i && !vbText(x.title)) out.push([i, null, "title", "empty"]); if ((x.papers ?? []).length > VBALLOT.most_papers) out.push([i, null, "papers", "number"]); if ((x.papers ?? []).some((p) => !vbText(p.name) || [...vbText(p.name)].length > VBL.paper)) out.push([i, null, "papers", "long"]); for (const k of ["title", "words", "note"] as const) if (vbLong(x[k]) > VBL[k]) out.push([i, null, k, "long"]);
    if (!(VBALLOT.order_ways as readonly string[]).includes(x.order || "each")) out.push([i, null, "order", "kind"]); if ((x.names ?? []).length > qs[i]!.candidates.length) out.push([i, null, "names", "number"]);
    (x.names ?? []).forEach((y, n) => { if (vbLong(y.about) > VBL.about) out.push([i, n, "about", "long"]); if (vbText(y.video) && !vbPage(vbText(y.video))) out.push([i, n, "video", "address"]); if ([...vbText(y.paper?.name)].length > VBL.paper) out.push([i, n, "paper", "long"]); if ((y.people ?? []).length > VBALLOT.most_people || (y.people ?? []).some((z) => [...vbText(z)].length > VBL.person)) out.push([i, n, "people", "long"]); });
  }); return out;
}
const vbKey = (x: unknown): string => vbText(x).toLowerCase();
/** The questions this voter is asked: all of them, or only those for their group. */
export const vbAsked = <T extends { only?: readonly string[] | null }>(qs: readonly T[], group: string | null | undefined): T[] => qs.filter((q) => !q.only?.length || q.only.some((g) => vbKey(g) === vbKey(group)));
/** How many voters have no question at all, and how many questions fewer than five are asked. */
export function vbOnlyProblem(qs: readonly { only?: readonly string[] | null }[], roll: readonly (string | null | undefined)[]): [number, number] { if (!qs.some((q) => q.only?.length)) return [0, 0]; return [roll.filter((g) => !vbAsked(qs, g).length).length, qs.filter((q) => q.only?.length && roll.filter((g) => vbAsked([q], g).length).length < VOTE.small_group_min).length]; }
/** The people of a list who are in, from the top of the list as it stood on the ballot. */
export const vbSeated = (people: readonly string[] | undefined, seats: number): string[] => (people ?? []).map(vbText).filter(Boolean).slice(0, Math.max(0, seats));
/** How many names have less beside them than the others of their question. */
export function vbUnequal(show: readonly VbShow[], qs: readonly Pick<VbQuestion, "candidates">[]): number {
  return show.reduce((sum, x, i) => { const has = (qs[i]?.candidates ?? []).map((_, n) => (VBALLOT.parts as readonly (keyof VbName)[]).filter((p) => !!x.names?.[n]?.[p])), all = new Set(has.flat()); return sum + has.filter((h) => h.length !== all.size).length; }, 0);
}
/** The places of the names on one screen: a different order for each voter, from A to Z, or as the organiser wrote them. */
export const vbStanding = (names: readonly string[], way: string | undefined, seed: string, shuffled: (names: readonly string[], seed: string) => number[]): number[] =>
  way === "fixed" ? names.map((_, i) => i) : way === "alphabet" ? names.map((_, i) => i).sort((a, b) => { const x = names[a]!.toLowerCase(), y = names[b]!.toLowerCase(); return x < y ? -1 : x > y ? 1 : a - b; }) : shuffled(names, seed);
