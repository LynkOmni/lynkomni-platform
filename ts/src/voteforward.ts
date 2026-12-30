/** Putting people forward before a vote (LynkVote, every option on screen, piece 2; catalog/vote.v1.json forward): who may put whom forward,
 *  the person's own yes, the organiser's look, and the names that become the ballot. The port of core/vote_forward.py, checked against
 *  contract/vectors/vote-forward.v1.json, and the engine both sides work on (LiveForward). */
import { VOTE } from "./vote.generated.js";
import { vbShowProblems } from "./voteballot.js";
import type { VbName, VbShow } from "./voteballot.js";
import { DESK } from "./votedesk.js";
import { sha256, shaHex } from "./sha256.js";
import type { LiveElections, VgElection } from "./voteorg.js";

export const VFORWARD = VOTE.forward;
export type VfState = (typeof VFORWARD.states)[number];
export interface VfPlan { starts: number; ends: number; answer_by: number; asks_for: string[]; each: number; needs: number; own: boolean; asks: string[] }
const vfText = (x: unknown): string => String(x ?? "").split(/\s+/).filter(Boolean).join(" ");
/** Digits of any script as plain digits. */
export const vfDigits = (s: string): string => s.replace(/\p{Nd}/gu, (d) => { const c = d.codePointAt(0)!; let z = c; while (c - z < 9 && /\p{Nd}/u.test(String.fromCodePoint(z - 1))) z--; return String((c - z) % 10); });
export const vfKey = (x: unknown): string => vfText(x).toLowerCase();

export function vfPlanProblem(s: VfPlan, questions: readonly string[], opens: number): string | null {
  if (!s.asks_for.length || s.asks_for.some((q) => !questions.includes(q))) return "questions"; if (!(s.starts < s.ends && s.ends <= s.answer_by && s.answer_by < opens)) return "dates";
  for (const k of ["each", "needs"] as const) if (!Number.isInteger(s[k]) || s[k] < VFORWARD[k].least || s[k] > VFORWARD[k].most) return k;
  return s.asks.some((a) => !(VFORWARD.asks as readonly string[]).includes(a)) ? "asks" : null;
}
/** The one person meant, or null. A number wins; a name alone must belong to one person only. */
export function vfFind(roll: readonly (readonly [string, string])[], name: string, ref = ""): string | null {
  const hit = vfText(ref) ? roll.filter(([r]) => vfKey(r) === vfKey(ref)) : roll.filter(([, n]) => vfText(name) && vfKey(n) === vfKey(name)); return hit.length === 1 ? hit[0]![0] : null;
}
export const vfWhen = (s: Pick<VfPlan, "starts" | "ends" | "answer_by">, now: number): "early" | "open" | "answers" | "over" => (now < s.starts ? "early" : now < s.ends ? "open" : now < s.answer_by ? "answers" : "over");
export interface VfStand { supporters: number; said?: "yes" | "no" | null; back?: boolean; kept?: "listed" | "refused" | null }
export function vfState(x: VfStand, needs: number, over: boolean): VfState {
  if (x.back) return "withdrawn"; if (x.kept) return x.kept; if (x.said) return x.said; if (x.supporters < needs) return over ? "silent" : "gathering"; return over ? "silent" : "asked";
}
export function vfPutProblem(s: VfPlan, now: number, question: string, own: boolean, mine: number, same: boolean): string | null {
  const w = vfWhen(s, now); if (w !== "open") return w; if (!s.asks_for.includes(question)) return "questions"; if (own && !s.own) return "own"; if (same) return "twice"; return mine >= s.each ? "most" : null;
}
export function vfShownProblem(shown: VbName | null): string | null { const b = shown && Object.keys(shown).length ? vbShowProblems([{ names: [shown] }], [{ candidates: ["x"] }])[0] : null; return b ? `${b[2]}_${b[3]}` : null; }
export function vfAnswerProblem(s: VfPlan, now: number, st: VfState, yes: boolean, shown: VbName | null): string | null {
  if (vfWhen(s, now) === "over" && yes) return "over"; if (!["asked", "yes", "no", "listed"].includes(st) || (yes && st === "listed")) return "state"; return yes ? vfShownProblem(shown) : null;
}
export function vfDecideProblem(st: VfState, ok: boolean, reason: string): string | null {
  if (!["yes", "listed", "refused"].includes(st)) return "state"; const n = [...vfText(reason)].length; return ok || (n >= VFORWARD.reason.least && n <= VFORWARD.reason.most) ? null : "reason";
}
/** The names of one question from A to Z with what stands beside each; two people of one name get their number beside it. */
export function vfBallot<T extends VbName & { name: string; ref: string }>(listed: readonly T[]): (VbName & { name: string })[] {
  const names = listed.map((x) => vfKey(x.name)), same = (n: string): number => names.filter((x) => x === n).length, cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  return listed.map((x) => ({ ...(x.about ? { about: x.about } : {}), ...(x.photo ? { photo: x.photo } : {}), ...(x.video ? { video: x.video } : {}), ...(x.paper ? { paper: x.paper } : {}), name: same(vfKey(x.name)) > 1 ? `${vfText(x.name)} (${x.ref})` : vfText(x.name) })).sort((a, b) => cmp(vfKey(a.name), vfKey(b.name)) || cmp(a.name, b.name));
}
export const vfReady = (listed: number, seats: number): "too_few" | "as_many" | null => (listed < 2 ? "too_few" : listed <= seats ? "as_many" : null);

export interface VfName { id: number; q: string; ref: string; name: string; /** only fingerprints of who supports it, and gone once the ballot is made */ by: Set<string>; supporters: number; said: "yes" | "no" | null; back: boolean; kept: "listed" | "refused" | null; reason: string; shown: VbName; asked: boolean }
export interface VfLost { id: number; q: string; name: string; ref: string }
export interface VfRound { plan: VfPlan; names: VfName[]; /** typed names that are nobody on the list: told to the organiser alone */ lost: VfLost[]; made: boolean }
/** Collecting names for the votes of one organisation. Where a voter is told nothing (a name that is on no list), nothing is told here either. */
export class LiveForward {
  readonly rounds = new Map<string, VfRound>(); private n = 0;
  constructor(private readonly E: LiveElections) {}
  private static lead(role: string): boolean { return (DESK.roles.organiser as readonly string[]).includes(role); }
  private print(id: string, ref: string): string { return shaHex(sha256(new TextEncoder().encode(`forward|${id}|${ref}`))).slice(0, 24); }
  private free(v: VgElection): boolean { return v.state === "set_up" || v.state === "ready"; }
  plan(id: string, role: string, s: VfPlan): string | null {
    const v = this.E.votes.get(id)!; if (!LiveForward.lead(role)) return "role"; if (!this.free(v)) return "locked"; const open = this.E.questions(v).filter((q) => q.method !== "yes_no").map((q) => q.id), bad = vfPlanProblem(s, open, v.opens), was = this.rounds.get(id); if (bad) return bad;
    if (was?.made) return "made"; if (was?.names.some((x) => !s.asks_for.includes(x.q))) return "has_names"; this.rounds.set(id, { plan: { ...s, asks_for: [...s.asks_for], asks: [...s.asks] }, names: was?.names ?? [], lost: was?.lost ?? [], made: false }); return null;
  }
  stop(id: string, role: string): string | null { if (!LiveForward.lead(role)) return "role"; const r = this.rounds.get(id); if (r?.names.length) return "has_names"; this.rounds.delete(id); return null; }
  state(id: string, x: VfName, now: number): VfState { const r = this.rounds.get(id)!; return vfState(x, r.plan.needs, vfWhen(r.plan, now) === "over"); }
  /** A voter puts somebody forward. A name that is nobody on the list is answered the same way: the voter only learns that it arrived. */
  put(id: string, voter: string, q: string, name: string, ref: string, now: number): string | null {
    const r = this.rounds.get(id), v = this.E.votes.get(id)!; if (!r || r.made) return "over"; if (!vfText(name) && !vfText(ref)) return "name"; if ([...vfText(name)].length > VFORWARD.name_most) return "name";
    const who = vfFind(v.roll.map((x) => [x.ref, x.name]), name, ref), me = this.print(id, voter), mine = r.names.filter((x) => x.q === q && x.by.has(me)), bad = vfPutProblem(r.plan, now, q, who === voter, mine.length, !!who && mine.some((x) => x.ref === who)); if (bad) return bad;
    if (!who) { if (!r.lost.some((x) => x.q === q && vfKey(x.name) === vfKey(name) && vfKey(x.ref) === vfKey(ref)) && r.lost.length < VFORWARD.most_waiting) r.lost.push({ id: ++this.n, q, name: vfText(name), ref: vfText(ref) }); return null; }
    this.support(v, r, q, who, me); return null;
  }
  private support(v: VgElection, r: VfRound, q: string, ref: string, me: string | null): VfName {
    let x = r.names.find((y) => y.q === q && y.ref === ref); if (!x) { x = { id: ++this.n, q, ref, name: v.roll.find((y) => y.ref === ref)!.name, by: new Set(), supporters: 0, said: null, back: false, kept: null, reason: "", shown: {}, asked: false }; r.names.push(x); }
    if (me) x.by.add(me); else x.supporters = r.plan.needs; x.supporters = Math.max(x.supporters, x.by.size); if (x.supporters >= r.plan.needs) x.asked = true; return x;
  }
  /** The voter takes their own support back while names are collected. */
  unput(id: string, voter: string, name: number, now: number): string | null { const r = this.rounds.get(id), x = r?.names.find((y) => y.id === name), me = this.print(id, voter); if (!r || !x?.by.has(me)) return "state"; if (vfWhen(r.plan, now) !== "open" || x.asked) return "over"; x.by.delete(me); x.supporters = x.by.size; if (!x.supporters) r.names = r.names.filter((y) => y !== x); return null; }
  put_by(id: string, voter: string): VfName[] { const me = this.print(id, voter); return this.rounds.get(id)?.names.filter((x) => x.by.has(me)) ?? []; }
  /** The organiser adds somebody of the list, or says who a typed name was. They are asked at once. */
  add(id: string, role: string, q: string, ref: string, lost = 0): string | null {
    const r = this.rounds.get(id), v = this.E.votes.get(id)!; if (!LiveForward.lead(role)) return "role"; if (!r || r.made) return "made"; if (!r.plan.asks_for.includes(q)) return "questions"; const who = vfFind(v.roll.map((x) => [x.ref, x.name]), ref, "") ?? vfFind(v.roll.map((x) => [x.ref, x.name]), "", ref); if (!who) return "not_on_list";
    this.support(v, r, q, who, null); if (lost) r.lost = r.lost.filter((x) => x.id !== lost); return null;
  }
  forget(id: string, role: string, lost: number): string | null { const r = this.rounds.get(id); if (!LiveForward.lead(role)) return "role"; if (r) r.lost = r.lost.filter((x) => x.id !== lost); return null; }
  /** What waits for one person's own yes or no, and what they said. */
  asked(id: string, ref: string, now: number): VfName[] { const r = this.rounds.get(id); return r && !r.made ? r.names.filter((x) => x.ref === ref && x.asked && !["silent", "refused"].includes(this.state(id, x, now))) : []; }
  answer(id: string, ref: string, name: number, yes: boolean, shown: VbName, now: number): string | null {
    const r = this.rounds.get(id), x = r?.names.find((y) => y.id === name && y.ref === ref); if (!r || !x || r.made) return "state"; const st = this.state(id, x, now), bad = vfAnswerProblem(r.plan, now, st, yes, shown); if (bad) return bad;
    if (st === "listed" && !yes) { x.back = true; x.kept = null; } else x.said = yes ? "yes" : "no"; x.shown = yes ? Object.fromEntries(Object.entries(shown).filter(([k, v]) => v && r.plan.asks.includes(k))) as VbName : {}; return null;
  }
  decide(id: string, role: string, name: number, ok: boolean, reason: string, now: number): string | null {
    const r = this.rounds.get(id), x = r?.names.find((y) => y.id === name); if (!LiveForward.lead(role)) return "role"; if (!r || !x || r.made) return "state"; const bad = vfDecideProblem(this.state(id, x, now), ok, reason); if (bad) return bad; x.kept = ok ? "listed" : "refused"; x.reason = ok ? "" : vfText(reason); return null;
  }
  listed(id: string, q: string): VfName[] { return this.rounds.get(id)?.names.filter((x) => x.q === q && x.kept === "listed" && !x.back) ?? []; }
  /** Everybody who is listed becomes the ballot, from A to Z, with their own words, photo, video and paper. The fingerprints of who supported whom go. */
  ballot(id: string, role: string, now: number): string | null {
    const r = this.rounds.get(id), v = this.E.votes.get(id)!; if (!LiveForward.lead(role)) return "role"; if (!r || r.made) return "made"; if (!this.free(v)) return "locked"; if (vfWhen(r.plan, now) === "early" || vfWhen(r.plan, now) === "open") return "still_open"; if (r.names.some((x) => this.state(id, x, now) === "yes")) return "undecided";
    const qs = this.E.questions(v), show: VbShow[] = qs.map((_, i) => ({ ...(v.show?.[i] ?? {}) })), more = (v.more ?? []).map((q) => ({ ...q })); let choices = v.choices;
    for (const [i, q] of qs.entries()) { if (!r.plan.asks_for.includes(q.id)) continue; const b = vfBallot(this.listed(id, q.id).map((x) => ({ ...x.shown, name: x.name, ref: x.ref }))); if (b.length < 2) return "too_few"; if (i) more[i - 1]!.candidates = b.map((x) => x.name); else choices = b.map((x) => x.name); show[i]!.names = b.map(({ name: _n, ...x }) => x); }
    const bad = this.E.change(id, role, { ...v, choices, more, show }); if (bad) return bad; r.made = true; for (const x of r.names) x.by.clear(); r.lost = []; return null;
  }
}
