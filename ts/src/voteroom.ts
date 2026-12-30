/** Voting in a room, on paper and in a meeting, and the organisation's own page (LynkVote, every option on screen, piece 5). The port of
 *  core/vote_room.py, checked against contract/vectors/vote-room.v1.json. */
import { VOTE } from "./vote.generated.js";
import { vbContest, vbKind } from "./voteballot.js";
import type { VbQuestion } from "./voteballot.js";

export const VROOM = VOTE.room;
const vzAlphabet: string = VOTE.voter.sheet.alphabet;
const vzKey = (x: unknown): string => String(x ?? "").split(/\s+/).filter(Boolean).join(" ").toLowerCase();
export const vzTidy = (typed: unknown): string => [...String(typed ?? "").toUpperCase()].filter((c) => vzAlphabet.includes(c)).join("");
export const vzNewCode = (rng: () => bigint, length: number = VROOM.code.length): string => Array.from({ length }, () => vzAlphabet[Number(rng() % BigInt(vzAlphabet.length))]!).join("");
export const vzShow = (code: string): string => `${code.slice(0, Math.floor(code.length / 2))} ${code.slice(Math.floor(code.length / 2))}`;
export type VzUsed = boolean | "proxy" | "paper";

/** Why nobody can be let in now. */
export const vzRoomProblem = (state: string, ways: readonly string[], when: string): string | null => (!ways.includes(VROOM.way.room) ? "off" : state !== "open" ? "state" : when === "soon" || when === "closed" ? when : null);
export const vzLetInProblem = (used: VzUsed, again: boolean): string | null => (used === "paper" ? "paper" : used === true && !again ? "voted" : null);
/** How long this tablet waits after too many wrong codes. */
export const vzWait = (wrong: number, last: number, now: number): number => { const n = Math.floor(wrong / VROOM.code.wrong); return !n || wrong % VROOM.code.wrong ? 0 : Math.max(0, Math.floor(last) + VROOM.code.wait_seconds * Math.min(n, 10) - Math.floor(now)); };

export const vzPaperProblem = (r: { weights?: boolean; method: string }, qs: readonly { only?: readonly string[] | null }[]): "weights" | "only" | null => (r.weights || r.method === "weighted" ? "weights" : qs.some((q) => q.only?.length) ? "only" : null);
export const vzToPaperProblem = (used: VzUsed, state: string): string | null => (state !== "roll_ready" && state !== "ready" && state !== "open" ? "state" : used === "paper" ? "asked" : used === true ? "voted" : null);
/** One paper ballot as somebody typed it, or null where it is spoilt. */
export type VzPaper = { answers: number[][]; names?: string[][]; comment?: string } | null;
export function vzBallotProblem(qs: readonly VbQuestion[], answers: readonly (readonly number[])[]): "questions" | "marks" | null {
  if (answers.length !== qs.length) return "questions";
  return qs.some((q, k) => { const vals = answers[k]!, con = vbContest(q, q.id), given = vals.filter((v) => v).sort((a, b) => a - b), kind = vbKind(q.method); return vals.length !== con.options || vals.some((v) => !con.values.includes(v)) || !con.totals.includes(vals.reduce((a, b) => a + b, 0)) || (kind === "rank" && given.some((v, i) => v !== i + 1)) || (kind === "credits" && vals.reduce((a, b) => a + b * b, 0) > (q.top || 3) ** 2); }) ? "marks" : null;
}
export const vzPileProblem = (asked: number, joined: number, typed: number): "empty" | "long" | "many" | null => (typed < 1 ? "empty" : typed > VROOM.paper.most_in_pile ? "long" : joined + typed > asked ? "many" : null);
/** The numbers of the ballots, from 1, that two people typed differently. */
export function vzPileDiffers(a: readonly VzPaper[], b: readonly VzPaper[]): number[] {
  const flat = (x: VzPaper): string => (x === null ? "spoilt" : JSON.stringify([x.answers, (x.names ?? []).map((q) => q.map(vzKey)), vzKey(x.comment)])); return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => i).filter((i) => i >= a.length || i >= b.length || flat(a[i]!) !== flat(b[i]!)).map((i) => i + 1);
}
export const vzMeetingProblem = (minutes: number): "minutes" | null => (Number.isInteger(minutes) && minutes >= VROOM.meeting.minutes.least && minutes <= VROOM.meeting.minutes.most ? null : "minutes");
export interface VzListed { id: string; title: string; state: string; opens: number; closes: number; listed?: boolean; shown?: boolean }
/** The votes on the organisation's own page: open, coming, then results. */
export function vzHome(votes: readonly VzListed[], now: number): [string, "open" | "soon" | "results"][] {
  const out: [number, number, string, "open" | "soon" | "results"][] = [];
  for (const v of votes) { if (!v.listed) continue; if (v.state === "open" && v.opens <= now && now < v.closes) out.push([0, v.closes, v.id, "open"]); else if (["set_up", "ready", "open"].includes(v.state) && now < v.opens) out.push([1, v.opens, v.id, "soon"]); else if (v.state === "certified" && v.shown) out.push([2, -v.closes, v.id, "results"]); }
  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0)).map(([, , i, w]) => [i, w]);
}
const vzDigits = (s: string): string => s.replace(/\p{Nd}/gu, (d) => { let c = d.codePointAt(0)!; while (/\p{Nd}/u.test(String.fromCodePoint(c - 1)) && (d.codePointAt(0)! - c) < 9) c--; return String(d.codePointAt(0)! - c); });
/** One question of a paper ballot as it is typed: the numbers of the marked names, in an order the first choice first, or one number for each
 *  name where numbers were given. Empty or 0 is blank. Null where it says something else. */
export function vzTyped(q: VbQuestion, text: string): number[] | null {
  const n = vbContest(q, q.id).options, kind = vbKind(q.method), l = vzDigits(text).split(/[\s,;.]+/).filter(Boolean); if (l.some((x) => !/^\d{1,4}$/.test(x))) return null; const nums = l.map(Number), out = Array<number>(n).fill(0);
  if (!nums.length || nums.every((x) => x === 0)) return out; if (!["choose", "approve", "rank"].includes(kind)) return nums.length === n ? nums : null;
  if (nums.some((x) => x < 1 || x > n) || new Set(nums).size !== nums.length) return null; nums.forEach((x, i) => { out[x - 1] = kind === "rank" ? i + 1 : 1; }); return out;
}
/** The word somebody types for a ballot that cannot be counted. */
export const vzSpoilt = (text: string): boolean => /^\s*x\s*$/i.test(text);
