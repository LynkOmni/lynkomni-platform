/** Checks a counted vote from its published record alone (VOTE UPDATE 68.7; build section 11): a stranger runs this on their own computer, with no
 *  account, no key and no word from LynkOmni. Every step is worked out again from the mathematics of votecrypto.ts and the counting rules of
 *  votecount.ts; nothing in the record is believed. What it cannot check it says, never counts as passed. The record: services/vote.py record. */
import { VOTE } from "./vote.generated.js";
import { VC_P, VC_G, checkBallot, checkPart, checkPartial, checkShuffle, combineValue, vcHex, jointKey, modPow, multiply, textNumber, trackingCode, type Contest, type Ct, type LockedContest, type Partial, type PublicPart, type ShuffleProofRound } from "./votecrypto.js";
import { borda, bucklin, budget, cumulative, dhondt, irv, largestRemainder, majorityJudgment, modifiedSainteLague, plurality, quadratic, rankedPairs, sainteLague, schulze, star, stv, twoRound, vcScore, yesNo } from "./votecount.js";
import { sha256 } from "./sha256.js";
import { vrLeaveOut } from "./voterunning.js";
import { vvPartPrints } from "./votevoter.js";
import { wnAllowed, wnReadName, wnWithNames, type WnJoin } from "./votewritten.js";

export type VoteStep = { step: string; ok: boolean | null; say: string };
export type VoteReport = { vote: string; ok: boolean; ballots: number; counted: number; results: unknown; steps: VoteStep[] };
type Rules = { method: string; candidates: string[]; seats: number; seed: string; threshold: number; trustees: number; contests: Contest[]; majority: string; quorum: number | null; top: number | null; costs: Record<string, number> | null; budget_total: number | null; members?: number; blank?: boolean; weights?: boolean; id?: string; only?: string[] | null; gone?: Record<string, string[]> | null; written?: number; comment?: boolean; more?: Asked[] };
type Asked = { [K in Exclude<keyof Rules, "more" | "method" | "candidates">]?: Rules[K] } & { id: string; method: string; candidates: string[] };
type Line = Record<string, unknown> & { line?: string };
const METHODS = VOTE.methods as unknown as Record<string, { ballot: string; secret_count: string }>;

/** The text LynkOmni signs: keys in order, one space after commas and colons, everything outside plain letters written as \\u codes. */
export function voteText(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(voteText).join(", ")}]`;
  if (v && typeof v === "object") return `{${Object.entries(v).sort(([a], [b]) => vkOrder(a, b)).map(([k, x]) => `${voteText(k)}: ${voteText(x)}`).join(", ")}}`;
  return JSON.stringify(v ?? null).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
}
const vkOrder = (a: string, b: string): number => { const x = [...a], y = [...b]; for (let i = 0; i < Math.min(x.length, y.length); i++) { const d = x[i]!.codePointAt(0)! - y[i]!.codePointAt(0)!; if (d) return d; } return x.length - y.length; };
const vkSha = (v: unknown): string => vcHex(sha256(new TextEncoder().encode(voteText(v))));
/** What an opened value must have been locked as, or null when it is neither a number nor words. */
function vkLocked(x: unknown): bigint | null {
  if (typeof x === "number") return Number.isSafeInteger(x) && x >= 0 ? modPow(VC_G, BigInt(x), VC_P) : null; if (typeof x !== "string") return null;
  if (x.startsWith("x:")) return /^x:[0-9a-f]{1,512}$/.test(x) ? BigInt(`0x${x.slice(2)}`) : null; const raw = x.startsWith("t:") ? new TextEncoder().encode(x.slice(2)) : null; return raw && raw.length <= VOTE.written.block_bytes ? textNumber(raw) : null;
}
/** Numbers of the mathematics travel as small hexadecimal text; anything else is not a number of this record. */
function vkBig(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(vkBig);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, vkBig(x)]));
  if (typeof v !== "string" || !/^[0-9a-f]{1,1024}$/.test(v)) throw new Error("a number of the record is not written as a number");
  return BigInt(`0x${v}`);
}

/** The result, counted again from the opened values with the vote's own method (services/vote.py _count). */
export function countOpened(r: Rules, mode: "totals" | "rows", values: readonly number[]): unknown {
  const gone = r.gone?.[r.id ?? "main"] ?? [];
  if (gone.length) { const x = vrLeaveOut(r.candidates, mode, METHODS[r.method]!.ballot === "rank", values, gone); return { ...(countOpened({ ...r, candidates: x.names, gone: null }, mode, x.values) as object), stepped_back: x.had }; }   // names that stepped back after the opening
  const c = r.candidates, seed = r.seed, m = r.method, w = c.length, done = (o: object, more: object = {}): unknown => ({ ...o, ...more, method: m, official: true });
  if (mode === "totals") {
    const totals = Object.fromEntries(c.map((x, i) => [x, values[i]!])), marks = c.flatMap((x) => Array<string>(totals[x]!).fill(x)), one = [totals], top = Math.max(...values, 1), sum = values.reduce((a, b) => a + b, 0);
    const out = m === "yes_no" ? yesNo(marks, r.majority, r.members ?? null, r.quorum) : m === "plurality" || m === "weighted" ? plurality(marks, c, r.seats, seed) : m === "two_round" ? twoRound(marks, c, seed)
      : m === "approval" || m === "score" ? vcScore(one, c, top, r.seats, seed) : m === "cumulative" ? cumulative(one, c, sum, r.seats, seed) : m === "budget" ? budget(one, r.costs!, r.budget_total!, seed)
      : m === "dhondt" ? dhondt(totals, r.seats, 0, seed) : m === "sainte_lague" ? sainteLague(totals, r.seats, 0, seed) : m === "modified_sainte_lague" ? modifiedSainteLague(totals, r.seats, 0, seed)
      : largestRemainder(totals, r.seats, m.split("_").pop()!, 0, seed);
    return done(out, { totals });
  }
  const rows = Array.from({ length: values.length / w }, (_, i) => values.slice(i * w, i * w + w));
  if (METHODS[m]!.ballot !== "rank") {
    const marked = rows.map((row) => Object.fromEntries(c.map((x, i) => [x, row[i]!])));
    return done(m === "star" ? star(marked, c, r.top || 5, seed) : m === "majority_judgment" ? majorityJudgment(marked, c, r.top || 5, seed) : quadratic(marked, c, (r.top || 3) ** 2, seed));
  }
  let spoilt = 0; const ballots: string[][] = [];
  for (const row of rows) {
    const ranks = row.filter((x) => x > 0).sort((a, b) => a - b); if (ranks.some((x, i) => x !== i + 1)) { spoilt++; continue; }
    ballots.push(c.map((x, i) => [x, row[i]!] as const).filter(([, n]) => n > 0).sort((a, b) => a[1] - b[1]).map(([x]) => x));
  }
  const out = m === "stv" ? stv(ballots, c, r.seats, seed) : m === "irv" ? irv(ballots, c, seed) : m === "borda" ? borda(ballots, c, seed) : m === "bucklin" ? bucklin(ballots, c, seed) : m === "ranked_pairs" ? rankedPairs(ballots, c, seed) : schulze(ballots, c, seed);
  return done(out, { spoilt });
}

/** A question on which voters could write a name, counted as if the written names had stood on the ballot (services/vote.py _count_written). */
function vkWritten(q: Rules, sum: boolean, mine: readonly Opened[], cast: number, joins: readonly WnJoin[]): unknown {
  const k = wnAllowed(q), t = sum ? q.candidates.length : 0, w = (sum ? k : q.candidates.length + k) + k, kind = METHODS[q.method]!.ballot, totals = mine.slice(0, t) as number[];
  const rows = Array.from({ length: (mine.length - t) / w }, (_, i) => mine.slice(t + i * w, t + (i + 1) * w)).map((r): [number[], string[]] => [r.slice(0, w - k) as number[], r.slice(w - k).map((x) => (String(x).startsWith("t:") ? wnReadName(textNumber(new TextEncoder().encode(String(x).slice(2)))) : ""))]);
  const x = wnWithNames(q, kind, totals, rows, joins), out = countOpened({ ...q, candidates: x.names }, kind === "rank" ? "rows" : "totals", x.values) as object, marks = totals.reduce((a, b) => a + b, 0) + rows.reduce((a, [r]) => a + r.reduce((c, d) => c + d, 0), 0);
  return { ...out, ...(q.blank && q.method === "plurality" ? { blank: cast - marks } : {}), written: x.written, unnamed: x.unnamed, on_ballot: x.on_ballot, ...(joins.length ? { joined: joins } : {}) };
}

/** The questions of a vote: the first from the vote's own rules, then the others of the same ballot. */
export const vkQuestions = (r: Rules): (Rules & { id: string })[] => [{ ...r, id: "main" }, ...(r.more ?? []).map((q) => ({ ...r, seats: 1, majority: "simple", top: null, costs: null, budget_total: null, only: null, written: 0, ...q }))];
/** An opened value: a number, or the words of a written name after "t:" ("x:" and the bare number where they are no words). */
type Opened = number | string;
type Asking = { q: Rules & { id: string }; sum: boolean; totals: Ct[]; kept: Ct[][]; rows: Ct[][] | null; rounds: ShuffleProofRound[]; cast: number };

export class VoteChecker {
  private head: { id: string; public_id: string; rules: Rules; rules_sha256: string; voters: number; held: number; asked: number[] | null; pubs: PublicPart[]; h: bigint } | null = null;
  private last = "start"; private n = 0; private counted = 0; private odd = 0; private chain = true; private skipped = 0; private codes = new Set<string>(); private asked: Asking[] = [];
  private openings = new Map<number, Partial[]>(); private copies = new Set<string>(); private copied = 0; private end: { opened: Opened[]; results: unknown; certificate_sha256: string } | null = null; private first: string[] = [];
  /** sample: check the proofs of only these ballots (by their place, from 0), for a very large vote; the chain and the totals always cover every ballot. */
  constructor(private sample: ((place: number) => boolean) | null = null) {}

  /** One line of the record; a line that is not understood ends the check with its reason. */
  line(raw: unknown): void {
    const l = raw as Line; if (!l || typeof l !== "object") throw new Error("a line of the record is not understood");
    if (l.line === "vote") {
      if (this.head || l["format"] !== 1) throw new Error("the record has two starts, or a format this tool does not know");
      const rules = l["rules"] as Rules; const qs = vkQuestions(rules); if (qs.some((q) => !Object.hasOwn(METHODS, q.method))) throw new Error("the counting method is not known");
      const pubs = (l["trustees"] as Line[]).map((t) => ({ index: t["index"] as number, commits: vkBig(t["commits"]) as bigint[], proof: vkBig(t["proof"]) as PublicPart["proof"] }));
      this.head = { id: l["id"] as string, public_id: l["public_id"] as string, rules, rules_sha256: l["rules_sha256"] as string, voters: l["voters"] as number, held: (l["held"] ?? l["voters"]) as number, asked: (l["asked"] as number[] | undefined) ?? null, pubs, h: jointKey(pubs) }; this.asked = qs.map((q) => ({ q, sum: METHODS[q.method]!.secret_count === "homomorphic", totals: q.candidates.map((): Ct => [1n, 1n]), kept: [], rows: null, rounds: [], cast: 0 })); return;
    }
    const v = this.head; if (!v) throw new Error("the record does not start with the vote");
    if (l.line === "ballot") {
      const ballot = (l["ballot"] as Line[]).map((c) => ({ contest: c["contest"], cts: vkBig(c["cts"]), proofs: vkBig(c["proofs"]), total_proof: vkBig(c["total_proof"]), ...(c["text"] ? { text: vkBig(c["text"]), text_proofs: vkBig(c["text_proofs"]) } : {}) })) as unknown as LockedContest[];
      const code = trackingCode(this.last, v.id, ballot); if (code !== l["code"] || this.codes.has(code)) this.chain = false; this.last = String(l["code"]); this.codes.add(this.last);
      const mine = this.asked.filter((a) => ballot.some((c) => c.contest === a.q.id)), whole = this.asked.every((a) => a.q.only?.length || mine.includes(a));          // a question for some groups is on their ballots only
      const alike = v.rules.contests.filter((c) => c.id === "comment" || mine.some((a) => a.q.id === c.id)), prints = vvPartPrints(ballot); if (prints.some((x) => this.copies.has(x))) this.copied++; prints.forEach((x) => this.copies.add(x));
      if (v.rules.method === "weighted" || v.rules.weights || (this.sample && !this.sample(this.n))) { this.skipped++; if (!whole || ballot.length !== alike.length || ballot.some((c, i) => c.contest !== alike[i]!.id || c.cts.length !== alike[i]!.options)) this.odd++; }
      else if (!whole || !checkBallot(v.h, v.id, alike, ballot)) { this.odd++; if (this.first.length < 5) this.first.push(this.last); }
      this.n++; if (l["counts"] !== true) return;
      this.counted++; this.asked.forEach((a) => { const c = ballot.find((x) => x.contest === a.q.id), cts = c?.cts, n = a.totals.length; if (!cts) return; a.cast++; if (a.sum) a.totals = a.totals.map((t, i) => multiply([t, cts[i]!])); if (!a.sum || c!.text) a.kept.push([...(a.sum ? cts.slice(n) : cts), ...(c!.text ?? [])]); });
    } else if (l.line === "rows") this.of(l).rows = vkBig(l["rows"]) as Ct[][];
    else if (l.line === "round") this.of(l).rounds.push({ open: l["open"] as "in", perm: l["perm"] as number[], rand: vkBig(l["rand"]) as bigint[][], shadow: vkBig(l["shadow"]) as Ct[][] });
    else if (l.line === "opening") { const j = l["trustee"] as number; if (this.openings.has(j)) throw new Error("a trustee opens twice"); this.openings.set(j, (l["parts"] as Line[]).map((p) => ({ index: j, ...(vkBig(p) as Omit<Partial, "index">) }))); }
    else if (l.line === "result") this.end = l as unknown as typeof this.end;
    else throw new Error("a line of the record is not understood");
  }

  private of(l: Line): Asking { const a = this.asked[(l["question"] as number | undefined) ?? 0]; if (!a) throw new Error("a line of the record belongs to no question"); return a; }

  report(): VoteReport {
    const v = this.head, e = this.end; if (!v || !e) throw new Error("the record is not complete");
    const r = v.rules, steps: VoteStep[] = [], say = (step: string, ok: boolean | null, good: string, bad = good): void => { steps.push({ step, ok, say: ok === false ? bad : good }); }, mixed = this.asked.filter((a) => !a.sum || wnAllowed(a.q) > 0);
    say("rules", vkSha(r) === v.rules_sha256, "The rules are the ones locked before voting opened.", "The rules are not the ones that were locked.");
    const idx = v.pubs.map((p) => p.index);
    say("trustees", v.pubs.length === r.trustees && new Set(idx).size === idx.length && r.threshold > r.trustees / 2 && v.pubs.every((p) => p.index >= 1 && p.commits.length === r.threshold && checkPart(p, v.id)), `All ${r.trustees} trustees proved their part of the key, and ${r.threshold} are needed to open anything.`, "A trustee's part of the key does not check.");
    say("chain", this.chain, `Every one of the ${this.n} ballots on the list is linked to the one before it: none was added, dropped or changed.`, "The list of ballots is broken: a ballot was added, dropped or changed.");
    if (this.skipped < this.n || this.odd) say("ballots", this.odd === 0, this.skipped ? `${this.n - this.skipped} ballots chosen by chance were checked and each holds only a choice the rules allow.` : `Every ballot was checked and holds only a choice the rules allow.`, `${this.odd} ballots do not hold a choice the rules allow${this.first.length ? `: ${this.first.join(", ")}` : ""}.`);
    say("copies", this.copied === 0, "No answer is a copy of another voter's.", `${this.copied} ballots hold a copy of another voter's answer.`);
    if (this.skipped) say("ballots_left", null, r.method === "weighted" || r.weights ? "This vote is weighted. The weight of each ballot is not published, because it could tell who voted, so the size of a ballot cannot be checked here." : `${this.skipped} ballots were not checked one by one. Run the tool without --sample to check them all.`);
    say("voters", this.counted <= v.voters, `${this.counted} ballots count, from ${v.voters} people on the roll.`, `${this.counted} ballots count, but only ${v.voters} people are on the roll.`);
    const values = this.asked.map((a) => ([...(a.sum ? a.totals : []), ...(a.sum && !wnAllowed(a.q) ? [] : (a.rows ?? []).flat())])), cts = values.flat();
    if (mixed.length) {
      const fine = (a: Asking): boolean => (!a.kept.length || a.rounds.length >= VOTE.shuffle.rounds) && a.rounds.every((x) => x.rand.length === a.kept.length && x.shadow.length === a.kept.length) && checkShuffle(v.h, a.kept, { rows: a.rows ?? [], proof: a.rounds }, a === this.asked[0] ? v.id : `${v.id}:${a.q.id}`);
      say("shuffle", mixed.every(fine), "The ballots were mixed before they were read, and none was added, dropped or changed on the way.", "The mixing of the ballots does not check.");
    }
    const who = [...this.openings.keys()].sort((a, b) => a - b), opened = who.length >= r.threshold && who.every((j) => idx.includes(j) && this.openings.get(j)!.length === cts.length && cts.every((ct, i) => checkPartial(v.pubs, this.openings.get(j)![i]!, ct, `${v.id}:${i}`)));
    say("opening", opened, `${who.length} trustees opened the count together, each with a proof.`, "An opening by a trustee does not check, or too few trustees took part.");
    const right = opened && e.opened.length === cts.length && e.opened.every((x, i) => { const is = vkLocked(x); return is !== null && is === combineValue(cts[i]!, who.map((j) => this.openings.get(j)![i]!)); });
    say("values", right, "The published figures are exactly what was locked in the ballots.", "The published figures are not what was locked in the ballots.");
    const ours = e.results as { joined?: WnJoin[]; questions?: { joined?: WnJoin[] }[] }, joins = (k: number): WnJoin[] => (ours.questions ? ours.questions[k]?.joined : ours.joined) ?? [], pairs = this.asked.flatMap((_, k) => joins(k));
    let at = 0; const got = right ? this.asked.map((a, k) => { const all = e.opened.slice(at, at + values[k]!.length); at += all.length; const q = { ...a.q, members: v.asked?.[k] ?? v.held }; if (wnAllowed(a.q)) return vkWritten(q, a.sum, all, a.cast, joins(k)); const mine = all as number[], one = countOpened(q, a.sum ? "totals" : "rows", mine) as Record<string, unknown>; return a.q.blank && !r.weights && a.sum && (a.q.method === "plurality" || a.q.method === "yes_no") ? { ...one, blank: a.cast - mine.reduce((x, y) => x + y, 0) } : one; }) : [], again = !right ? null : got.length === 1 ? got[0] : { questions: got, official: true };
    say("result", again !== null && voteText(again) === voteText(e.results), "Counting again by the vote's own rules gives the published result.", "Counting again does not give the published result.");
    if (pairs.length) say("joined", null, `The organiser joined these written spellings, or set a name aside because that person does not stand: ${pairs.map(([a, b]) => (b ? `${a} = ${b}` : `${a} set aside`)).join("; ")}.`);
    if (v.rules.comment) say("comments", null, "Voters could write a comment. Comments are no part of the result, stay locked in this record and are read only by the organiser.");
    say("certificate", vkSha({ vote: v.public_id, results: e.results, rules: vkSha(r) }) === e.certificate_sha256, "The certificate belongs to this vote and this result.", "The certificate does not belong to this result.");
    return { vote: v.public_id, ok: steps.every((x) => x.ok !== false), ballots: this.n, counted: this.counted, results: e.results, steps };
  }
}
