/** The voter's side of LynkVote on the voter's own device (VOTE UPDATE 68.14, build section 7): the port of core/vote_voter.py, checked
 *  against contract/vectors/vote-voter.v1.json. What a voter marks is looked at before anything is locked; a test is read on a second
 *  device; a code sheet's check number is opened here. */
import { sha256 } from "./sha256.js";
import { VOTE } from "./vote.generated.js";
import { VC_G, VC_P, encrypt, vcHex, hmacSha256, lockBallot, publicBallot, seededRng, modPow, textBytes, vcInv, type VcTexts } from "./votecrypto.js";
import type { Contest, LockedContest, Rng } from "./votecrypto.js";

export const VOTER = VOTE.voter;
const vvUtf = (s: string): Uint8Array => new TextEncoder().encode(s);
const vvHash = (...xs: string[]): string => vcHex(sha256(vvUtf(xs.join("|"))));
const vvByText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export type VvBallot = "choose" | "approve" | "rank" | "points" | "scores" | "grades" | "credits";
export type VvMarks = readonly number[] | Readonly<Record<number, number>>;
export interface VvLook { values: number[] | null; stop: string | null; warn: string | null }
export interface VvRules { top?: number | null; points?: number | null; blank?: boolean; least?: number | null; most?: number | null }
/** What a ballot of strong wishes has spent: each number of votes costs its square. The count refuses a ballot over the credits, so the voter is held to them here. */
export const vvCost = (vals: readonly number[]): number => vals.reduce((a, b) => a + b * b, 0);
export function vvLook(ballot: VvBallot, options: number, marks: VvMarks, o: VvRules = {}): VvLook {
  const out = (values: number[] | null, stop: string | null = null, warn: string | null = null): VvLook => ({ values: stop ? null : values, stop, warn }), n = Array.from({ length: options }, (_, i) => i);
  if (ballot === "choose" || ballot === "approve" || ballot === "rank") {
    const m = marks as readonly number[];
    if (m.some((x) => !Number.isInteger(x) || x < 0 || x >= options)) return out(null, "not_allowed");
    if (new Set(m).size !== m.length) return out(null, ballot === "rank" ? "rank_twice" : "not_allowed");
    if ((o.least ?? null) !== null || (o.most ?? null) !== null) { if (m.length && m.length < (o.least || 1)) return out(null, "fewer"); if (m.length > (o.most || options)) return out(null, "more"); if (!m.length && !o.blank) return out(null, "fewer"); }
    if (!m.length) return o.blank || ballot !== "choose" ? out(n.map(() => 0), null, "blank") : out(null, "too_few");
    if (ballot === "choose" && m.length > 1) return out(null, "too_many");
    return ballot === "rank" ? out(n.map((i) => m.indexOf(i) + 1), null, m.length < options ? "only_some" : null) : out(n.map((i) => (m.includes(i) ? 1 : 0)));
  }
  const r = marks as Readonly<Record<number, number>>, vals = n.map((i) => r[i] ?? 0), given = n.filter((i) => i in r).length;
  if (vals.some((v) => !Number.isInteger(v) || v < 0)) return out(null, "not_allowed");
  if (ballot === "points") { const have = o.points || options, used = vals.reduce((a, b) => a + b, 0); return used > have ? out(null, "points_over") : used < have ? out(null, "points_left") : out(vals); }
  if (Math.max(...vals) > (o.top || (ballot === "credits" ? 3 : 5))) return out(null, "not_allowed");
  if (ballot === "credits" && vvCost(vals) > (o.top || 3) ** 2) return out(null, "credits_over");
  return out(vals, null, !given ? "blank" : ballot !== "credits" && given < options ? "only_some" : null);
}
export const vvOrder = (candidates: readonly string[], seed: string): number[] => candidates.map((c, i) => [vvHash("order", seed, c), i] as const).sort((a, b) => vvByText(a[0], b[0]) || a[1] - b[1]).map((x) => x[1]);
export function vvWindow(opens: number | null, closes: number | null, now: number, earlyFrom: number | null = null, earlyGroups: readonly string[] = [], group: string | null = null): "soon" | "early" | "open" | "closed" {
  if (closes !== null && now >= closes) return "closed"; if (opens === null || now >= opens) return "open";
  return earlyFrom !== null && now >= earlyFrom && (!earlyGroups.length || (group !== null && earlyGroups.includes(group))) ? "early" : "soon";
}
/** A seed made on this device: every random number of one ballot comes from it, so a second device can open a test. */
export const vvSeed = (): string => vcHex(globalThis.crypto.getRandomValues(new Uint8Array(32)));
export const vvLockedWith = (seed: string, h: bigint, voteId: string, contests: readonly Contest[], choices: readonly number[][], texts: VcTexts = {}): LockedContest[] => lockBallot(h, voteId, contests, choices, seededRng(seed), texts);
export const vvReadTest = (seed: string, h: bigint, contests: readonly Contest[], ballot: readonly LockedContest[]): number[][] | null => vvRead(seed, h, contests, ballot)?.vals ?? null;
/** The words really locked in a tested ballot: the bytes of each block, by question. */
export const vvReadWords = (seed: string, h: bigint, contests: readonly Contest[], ballot: readonly LockedContest[]): Record<string, Uint8Array[]> | null => vvRead(seed, h, contests, ballot)?.words ?? null;
function vvRead(seed: string, h: bigint, contests: readonly Contest[], ballot: readonly LockedContest[]): { vals: number[][]; words: Record<string, Uint8Array[]> } | null {
  const rng = seededRng(seed), out: number[][] = [], words: Record<string, Uint8Array[]> = {}; if (ballot.length !== contests.length) return null;
  for (const [k, con] of contests.entries()) {
    const c = ballot[k]!, rs = Array.from({ length: con.options }, () => rng()), vals: number[] = []; if (c.contest !== con.id || c.cts.length !== con.options) return null;
    for (const [i, r] of rs.entries()) { const [a, b] = c.cts[i]!, v = con.values.find((x) => { const e = encrypt(h, x, r); return e[0] === a && e[1] === b; }); if (v === undefined) return null; vals.push(v); }
    for (let i = con.options * (2 * con.values.length - 1) + 2 * con.totals.length - 1; i > 0; i--) rng();
    out.push(vals); if (!con.text) continue;
    const ts = Array.from({ length: con.text }, () => rng()), locked = c.text ?? []; if (locked.length !== con.text) return null;
    const mine = ts.map((r, i) => (locked[i]![0] === modPow(VC_G, r, VC_P) ? textBytes((locked[i]![1] * vcInv(modPow(h, r, VC_P))) % VC_P) : null)); if (mine.some((x) => x === null)) return null;
    words[con.id] = mine as Uint8Array[]; ts.forEach(() => rng());
  }
  return { vals: out, words };
}
export const vvPrint = (ballot: readonly LockedContest[]): string => vvHash("ballot", ...ballot.flatMap((c) => c.cts.flatMap((ct) => ct.map((x) => x.toString(16)))));

// ---- code sheets
export const vvTidy = (typed: string): string => [...typed.toUpperCase()].filter((ch) => VOTER.sheet.alphabet.includes(ch)).join("");
export const vvSheetPrint = (voteId: string, sheet: string, code: string): string => vvHash("sheet", voteId, sheet, vvTidy(code));
const vvMod = 10 ** VOTER.sheet.confirm_digits, vvPad = (n: number): string => String(n).padStart(VOTER.sheet.confirm_digits, "0");
const vvNumber = (voteId: string, sheet: string, code: string): number => parseInt(vcHex(hmacSha256(vvUtf(vvTidy(code)), vvUtf(`check|${voteId}|${sheet}`))).slice(0, 12), 16) % vvMod;
export const vvSeal = (voteId: string, sheet: string, code: string, number: number): string => vvPad((number + vvNumber(voteId, sheet, code)) % vvMod);
export const vvOpenNumber = (voteId: string, sheet: string, code: string, sealed: string): string => vvPad((Number(sealed) - vvNumber(voteId, sheet, code) + vvMod) % vvMod);
export interface VvSheet { sheet: string; paper: { option: number; code: string; check: string }[]; rows: { print: string; ballot: LockedContest[]; sealed: string }[]; spare: { print: string; ballot: LockedContest[]; sealed: string }[] }
/** One fingerprint for the answer to each question: an answer that is on the list already is a copy of another voter's. */
export const vvPartPrints = (ballot: readonly LockedContest[]): string[] => ballot.map((c) => vvHash("part", c.contest, ...[...c.cts, ...(c.text ?? [])].flatMap((ct) => ct.map((x) => x.toString(16)))));
/** The spare set holds other locked ballots under the same codes, for a pressure code only (core/vote_voter.py make_sheet). */
export function vvMakeSheet(h: bigint, voteId: string, contest: Contest, sheet: string, rng: Rng): VvSheet {
  const al = VOTER.sheet.alphabet, paper: VvSheet["paper"] = [], rows: VvSheet["rows"] = [], most = contest.values[contest.values.length - 1]!;
  if (contest.values[0] !== 0 || contest.totals.length > 2 || Math.max(...contest.totals) !== most) throw new Error("code sheets are for ballots with one choice");
  const locked = (i: number): LockedContest[] => publicBallot(lockBallot(h, voteId, [contest], [Array.from({ length: contest.options }, (_, k) => (k === i ? most : 0))], rng));
  for (let i = 0; i < contest.options; i++) {
    const code = Array.from({ length: VOTER.sheet.code_length }, () => al[Number(rng() % BigInt(al.length))]!).join(""), number = Number(rng() % BigInt(vvMod));
    rows.push({ print: vvSheetPrint(voteId, sheet, code), ballot: locked(i), sealed: vvSeal(voteId, sheet, code, number) });
    paper.push({ option: i, code: `${code.slice(0, 4)}-${code.slice(4)}`, check: vvPad(number) });
  }
  const spare = rows.map((r, i) => ({ ...r, ballot: locked(i) })), order = (l: VvSheet["rows"]): VvSheet["rows"] => l.sort((a, b) => vvByText(a.print, b.print));
  return { sheet, paper, rows: order(rows), spare: order(spare) };
}

// ---- groups, sides and shares
export function vvGroups(counts: Readonly<Record<string, number>>, least: number = VOTE.small_group_min): { shown: Record<string, number>; hidden: number } {
  const all = Object.entries(counts), hide = new Set(all.filter(([, n]) => n > 0 && n < least).map(([g]) => g));
  if (hide.size === 1 && all.length > 1) { const rest = all.filter(([g, n]) => !hide.has(g) && n > 0).sort((a, b) => a[1] - b[1] || vvByText(a[0], b[0])); if (rest[0]) hide.add(rest[0][0]); }
  return { shown: Object.fromEntries(all.filter(([g]) => !hide.has(g))), hidden: hide.size };
}
export function vvEqual(sides: Readonly<Record<string, readonly string[]>>, seed: string, most = 5): Record<string, string[]> {
  const n = Math.min(most, ...Object.values(sides).map((v) => v.length));
  return Object.fromEntries(Object.entries(sides).map(([k, v]) => [k, [...v].map((i) => [vvHash("talk", seed, i), i] as const).sort((a, b) => vvByText(a[0], b[0])).slice(0, n).map((x) => x[1])]));
}
export const vvShareBp = (count: number, total: number): number => (total ? Math.floor((count * 20000 + total) / (2 * total)) : 0);
