/** The organiser's side of LynkVote (VOTE UPDATE 68.14, build section 14): what is looked at before a vote opens, the port of
 *  core/vote_desk.py, checked against contract/vectors/vote-desk.v1.json. */
import { VOTE } from "./vote.generated.js";

export const DESK = VOTE.desk;
export interface VgVote { choices: readonly string[]; ballot: string; quorum_bp: number | null; majority: string; opens: number; closes: number; ways: readonly string[]; trustees: readonly string[]; threshold: number; maker?: string | null; giver?: string | null; tested?: boolean; /** voters may write a name or a comment */ written?: boolean; /** further questions, how many have a wrong number to choose, and how many names have less beside them */ more?: readonly { choices: readonly string[] }[]; numbers_wrong?: number; unequal?: number; /** voters with no question at all, and questions fewer than five are asked */ only?: readonly [number, number]; /** a question where more than one choice is marked, put in order or given numbers */ not_choose?: boolean }
export interface VgVoter { ref: string; contact?: string | null; group?: string | null; weight?: number }
export interface VgLaw { quorum_bp: number; majority: string; notice_days: number }
export interface VgFound { what: string; n: number }
export const vgKey = (x: unknown): string => String(x ?? "").toLowerCase().split(/\s+/).filter(Boolean).join(" ");
const vgSame = (names: readonly unknown[]): number => { const seen = new Set<string>(); let n = 0; for (const x of names) { const k = vgKey(x); if (!k) continue; if (seen.has(k)) n++; seen.add(k); } return n; };
const vgCount = <T>(l: readonly T[]): Map<T, number> => l.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<T, number>());

export function vgLook(v: VgVote, roll: readonly VgVoter[], law: VgLaw | null, now: number, plan: number | null = null): VgFound[] {
  const out = new Map<string, number>(), say = (w: string, n = 0): void => { out.set(w, n); }, named = v.choices.filter((x) => vgKey(x)), tr = v.trustees.map(vgKey).filter(Boolean), half = Math.floor(tr.length / 2), order = DESK.majority_order as readonly string[];
  if (named.length < 2) say("few_choices", named.length);
  if (vgSame(named)) say("same_choice", vgSame(named));
  for (const q of v.more ?? []) { const mine = q.choices.filter((x) => vgKey(x)); if (mine.length < 2) say("few_choices", mine.length); if (vgSame(mine)) say("same_choice", (out.get("same_choice") ?? 0) + vgSame(mine)); }
  if (v.numbers_wrong) say("number_wrong", v.numbers_wrong); const held = roll.filter((x) => (x.weight || 1) > 1).length; if (held && v.not_choose) say("weight_choose", held); if (v.unequal) say("unequal_words", v.unequal);
  if (v.closes <= v.opens) say("closes_first"); else if (v.closes - v.opens < DESK.short_window_hours * 3600) say("short_window", Math.floor((v.closes - v.opens) / 3600));
  if (v.closes <= now && !out.has("closes_first")) say("opened_late");
  if (!roll.length) say("empty_roll"); if (v.only?.[0]) say("no_question", v.only[0]); if (v.only?.[1]) say("few_asked", v.only[1]);
  const refs = vgSame(roll.map((x) => x.ref)); if (refs) say("same_ref", refs);
  if (tr.length < VOTE.trustees.min) say("few_trustees", VOTE.trustees.min - tr.length);
  if (vgSame(tr)) say("same_trustee", vgSame(tr));
  if (!(half < v.threshold && v.threshold <= tr.length)) say("threshold", half + 1);
  const ch = new Set([...v.choices, ...(v.more ?? []).flatMap((q) => q.choices)].map(vgKey)), both = [...new Set(tr)].filter((x) => ch.has(x)).length; if (both) say("candidate_trustee", both);
  const phone = v.ways.some((w) => (VOTE.voter.phone.ways as readonly string[]).includes(w));
  if (phone && vgKey(v.maker) && vgKey(v.maker) === vgKey(v.giver)) say("same_giver");
  if (phone && (v.more?.length || v.written || !(VOTE.voter.phone.methods as readonly string[]).includes(v.ballot))) say("phone_one_choice");
  if (plan !== null && roll.length > plan) say("over_plan", roll.length - plan);
  if (law) {
    if (Math.floor(Math.max(0, v.opens - now) / 86400) < law.notice_days) say("short_notice", law.notice_days);
    if ((v.quorum_bp ?? 0) < law.quorum_bp) say("low_quorum", law.quorum_bp);
    if (order.indexOf(v.majority) < order.indexOf(law.majority)) say("weak_majority", order.indexOf(law.majority));
  }
  const none = roll.filter((x) => !vgKey(x.contact)).length; if (none) say("no_contact", none);
  const twice = vgSame(roll.map((x) => x.contact)); if (twice) say("same_contact", twice);
  const small = [...vgCount(roll.flatMap((x) => (x.group ? [x.group] : []))).values()].filter((n) => n < VOTE.small_group_min).length; if (small) say("small_group", small);
  const weights = vgCount(roll.map((x) => x.weight || 1)), alone = [...weights.values()].filter((n) => n === 1).length; if (weights.size > 1 && alone) say("share_shows", alone);
  if (!v.tested) say("not_tested");
  return [...DESK.errors, ...DESK.warnings].flatMap((w) => (out.has(w) ? [{ what: w, n: out.get(w)! }] : []));
}
export const vgStops = (f: readonly VgFound[]): VgFound[] => f.filter((x) => (DESK.errors as readonly string[]).includes(x.what));
export const vgTestChoices = (options: number): number[] => [0, ...Array.from({ length: options }, (_, i) => i)];
export const vgTestRight = (totals: readonly number[]): boolean => totals.length > 1 && totals[0] === 2 && totals.slice(1).every((n) => n === 1);
export function vgLater(closes: number, now: number, reason: string, asked: string, agreed: string): string | null {
  return now <= closes ? "earlier" : reason.trim().length < 3 ? "reason" : !agreed || vgKey(asked) === vgKey(agreed) ? "two_people" : null;
}
