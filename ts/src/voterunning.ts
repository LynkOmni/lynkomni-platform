/** Running a vote (LynkVote, every option on screen, piece 3; catalog/vote.v1.json running): own words and days for messages, who gets them,
 *  voters corrected after the start, a name that steps back, the vote's own book, and who may do what. The port of core/vote_running.py,
 *  checked against contract/vectors/vote-running.v1.json. The engine on the organiser's device is ts/src/voterun.ts. */
import { VOTE } from "./vote.generated.js";
import { sha256, shaHex } from "./sha256.js";
import { vvGroups } from "./votevoter.js";

export const VRUN = VOTE.running;
export type VrRight = keyof typeof VRUN.rights;
export type VrTask = "setup" | "voters" | "messages" | "run" | "results" | "people" | "book" | "turnout";
const VR_DAY = 86400, VR_ADDRESS = /:\/\/|\bwww\.|[^\s@.]\.[a-z]{2,}\/|@[^\s@]+\.[a-z]{2,}|[a-z0-9-]\.(?:com|org|net|info|io|app|link|ly|me|co|xyz|online|site|page|web)\b/i;
const vrTidy = (x: unknown): string => String(x ?? "").split(/\s+/).filter(Boolean).join(" "), vrKey = (x: unknown): string => vrTidy(x).toLowerCase(), vrLong = (x: string): number => [...x].length;
export const vrMay = (right: string, what: VrTask): boolean => ((VRUN.rights as Record<string, readonly string[]>)[right] ?? []).includes(what);

/** Why own words cannot go like this, or null. Empty words mean: ours, in each voter's language. */
export function vrWordsProblem(subject: string, words: string): string | null {
  const M = VRUN.messages, s = vrTidy(subject), w = words.trim(); if (!s && !w) return null; if (!s || vrLong(s) > M.subject_most) return "subject"; if (vrLong(w) < M.words.least || vrLong(w) > M.words.most) return "words";
  if (VR_ADDRESS.test(s) || VR_ADDRESS.test(w)) return "address"; return [...`${s} ${w}`.matchAll(/\{([^{}]*)\}/g)].some((f) => !(M.fields as readonly string[]).includes(f[1]!)) ? "field" : null;
}
/** Own words with the voter's own name, the vote's title and its end in their places. */
export const vrFill = (words: string, v: Record<string, string>): string => words.replace(/\{(name|vote|ends)\}/g, (_, k: string) => v[k] ?? "");
export function vrDayProblem(kind: string, at: number, now: number, opens: number, closes: number, others: readonly number[] = []): string | null {
  const M = VRUN.messages; if (!(M.kinds as readonly string[]).includes(kind)) return "kind"; if (kind === "results") return null; if (!(at >= now) || !(at < closes && (kind === "invitation" || at > opens))) return "dates";
  if (kind !== "reminder") return null; if (others.length >= M.most_reminders) return "most"; return others.some((x) => Math.abs(at - x) < M.gap_hours * 3600) ? "too_close" : null;
}
export interface VrPerson { ref: string; group?: string | null; voted: boolean; contact?: string | null; failed?: boolean }
/** Who gets a message: never by what somebody voted. */
export function vrToWhom(kind: string, to: string, group: string, people: readonly VrPerson[]): { send: string[]; no_address: number } {
  const want = people.filter((x) => (to !== "group" || vrKey(x.group) === vrKey(group)) && !(kind === "reminder" && x.voted)), good = want.filter((x) => vrTidy(x.contact) && !x.failed); return { send: good.map((x) => x.ref), no_address: want.length - good.length };
}
export const vrDayOf = (opens: number, now: number): number => Math.max(0, Math.floor((now - opens) / VR_DAY)) + 1;
/** How many voted on each day; a day with fewer than five is not shown, nor the one that would give it away. */
export function vrDays(days: Record<string, number>): { days: [number, number][]; hidden: number } { const g = vvGroups(days); return { days: Object.entries(g.shown).filter(([, n]) => n).map(([k, n]): [number, number] => [Number(k), n]).sort((a, b) => a[0] - b[0]), hidden: g.hidden }; }
export function vrReason(reason: string): string | null { const n = vrLong(vrTidy(reason)); return n >= VRUN.changes.reason.least && n <= VRUN.changes.reason.most ? null : "reason"; }
export interface VrChange { kind: "add" | "contact" | "name"; ref: string; name?: string; contact?: string; group?: string; reason: string }
export function vrChangeProblem(c: { kind: string; ref?: string; name?: string; contact?: string; reason?: string }, refs: readonly string[]): string | null {
  if (!(VRUN.changes.kinds as readonly string[]).includes(c.kind)) return "kind"; if (!vrKey(c.ref)) return "ref"; const on = refs.some((r) => vrKey(r) === vrKey(c.ref)); if (on === (c.kind === "add")) return on ? "same_ref" : "not_on_roll";
  if (c.kind !== "contact" && !vrKey(c.name)) return "name"; if (c.kind === "contact" && !vrKey(c.contact)) return "contact"; return vrReason(c.reason ?? "");
}
export const vrAgree = (asked: string, agreed: string): string | null => (!vrKey(agreed) || vrKey(asked) === vrKey(agreed) ? "two_people" : null);
export function vrGoneProblem(method: string, candidates: readonly string[], gone: readonly string[], name: string, reason: string): string | null {
  if ((VRUN.steps_back.never as readonly string[]).includes(method)) return "no_people"; if (!candidates.includes(name) || gone.includes(name)) return "state"; return candidates.length - gone.length < 2 ? "last_name" : vrReason(reason);
}
/** The names and the opened values without those who stepped back, and what they had been given. In an order the next name moves up; a wrong order stays wrong. */
export function vrLeaveOut(candidates: readonly string[], mode: "totals" | "rows", rank: boolean, values: readonly number[], gone: readonly string[]): { names: string[]; values: number[]; had: Record<string, number> } {
  const w = candidates.length, keep = candidates.map((_, i) => i).filter((i) => !gone.includes(candidates[i]!)), names = keep.map((i) => candidates[i]!), had: Record<string, number> = {}; if (keep.length === w) return { names, values: [...values], had }; candidates.forEach((c) => { if (gone.includes(c)) had[c] = 0; });
  if (mode === "totals") { candidates.forEach((c, i) => { if (c in had) had[c] = values[i]!; }); return { names, values: keep.map((i) => values[i]!), had }; } const out: number[] = [];
  for (let at = 0; at < values.length; at += w) {
    let row = values.slice(at, at + w); const order = row.filter(Boolean).sort((a, b) => a - b), right = !rank || order.every((x, i) => x === i + 1); if (right) candidates.forEach((c, i) => { if (c in had) had[c]! += rank ? Number(row[i] === 1) : row[i]!; });
    if (rank) { const was = row; row = right ? was.map((x) => x && x - was.filter((y, i) => !keep.includes(i) && y > 0 && y < x).length) : was.map((_, i) => (i === keep[0] ? 2 : 0)); } out.push(...keep.map((i) => row[i]!));
  }
  return { names, values: out, had };
}
export interface VrLine { n: number; at: number; by: string; kind: string; words: string; print: string }
export const vrPrint = (before: string, n: number, at: number, by: string, kind: string, words: string): string => shaHex(sha256(new TextEncoder().encode([before, n, Math.trunc(at), vrTidy(by), kind, vrTidy(words)].join("\n"))));
/** The number of the first line that does not fit the one before it, or 0. */
export function vrBookWrong(lines: readonly VrLine[]): number { let before = ""; for (const [i, x] of lines.entries()) { if (x.n !== i + 1 || x.print !== vrPrint(before, i + 1, x.at, x.by, x.kind, x.words)) return i + 1; before = x.print; } return 0; }
export function vrShowProblem(state: string, shown: boolean, on: boolean, reason: string): string | null { if (state !== "certified") return "confirm_first"; if (on === shown) return "state"; return on ? null : vrReason(reason); }
export function vrPeopleProblem(name: string, right: string, have: readonly string[]): string | null { if (!(VRUN.extra as readonly string[]).includes(right)) return "kind"; if (!vrKey(name)) return "name"; if (have.some((x) => vrKey(x) === vrKey(name))) return "twice"; return have.length >= VRUN.most_people ? "most" : null; }
