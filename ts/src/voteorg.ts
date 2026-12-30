/** LynkVote on the organiser's own device (VOTE UPDATE 68.14, build section 14): setting a vote up, the look and the test before it opens,
 *  the voters, the trustees' key parts, voting sheets, live turnout, closing, opening the count and the result. The rules are
 *  catalog/vote.v1.json (votedesk.ts, votecrypto.ts, votecount.ts); services/vote_desk.py and services/vote.py are the cloud's side.
 *  Nobody here sees a choice: ballots arrive locked, only their sum is opened, and only by a threshold of trustees. */
import { countOpened } from "./votecheck.js";
import { VC_P, VC_Q, checkBallot, checkPart, checkPartial, combine, encrypt, vcHex, jointKey, lockBallot, multiply, partialOpen, publicBallot, realRng, shareFor, trusteePart } from "./votecrypto.js";
import type { Contest, Ct, LockedContest, Part, Partial, Rng } from "./votecrypto.js";
import { DESK, vgKey, vgLater, vgLook, vgStops, vgTestChoices, vgTestRight } from "./votedesk.js";
import type { VgFound, VgLaw } from "./votedesk.js";
import { VOTE } from "./vote.generated.js";
import { VOTER, vvGroups, vvSeal, vvShareBp, vvSheetPrint } from "./votevoter.js";
import { VBALLOT, vbAsked, vbComment, vbContest, vbNumberProblem, vbOnlyProblem, vbShowProblems, vbUnequal } from "./voteballot.js";
import type { VbQuestion, VbShow } from "./voteballot.js";
import { sha256 } from "./sha256.js";
import { vzPaperProblem } from "./voteroom.js";
import { vrAgree, vrDayOf, vrReason } from "./voterunning.js";
import { wnAllowed, wnAllowedProblem, wnJoinProblem, wnKey, wnSpellings, wnTidy, wnWithNames, type WnJoin } from "./votewritten.js";

export type VgState = "set_up" | "ready" | "open" | "closed" | "counted" | "certified";
export interface VgRow { ref: string; name: string; contact: string; group: string; weight: number }
export interface VgSetup { title: string; method: string; choices: string[]; seats: number; blank: boolean; again: boolean; pressure: boolean; majority: string; quorum_bp: number | null; opens: number; closes: number; phones: boolean; /** voters sign in with the organisation's own sign-in instead of a code */ own_sign_in?: boolean; /** how many may be chosen, the further questions of the same ballot, and what stands beside the questions and names */ least?: number | null; most?: number | null; /** points to share out, the highest number, and what each project costs */ points?: number | null; top?: number | null; costs?: Record<string, number> | null; budget_total?: number | null; /** the groups the first question is for */ only?: string[] | null; /** how many names a voter may write on the first question, and whether one comment may go with the ballot */ written?: number; comment?: boolean; /** also on a tablet in a room, and on paper */ room?: boolean; paper?: boolean; more?: VgAsk[]; show?: VbShow[] }
export type VgAsk = Pick<VbQuestion, "method" | "seats" | "least" | "most" | "blank" | "majority" | "points" | "top" | "costs" | "budget_total" | "only" | "written"> & { candidates: string[] }
export interface VgTrustee { index: number; name: string; part: Part | null; opened: Partial[] | null }
export interface VgPaper { number: string; pins: string[]; paper: { option: number | null; code: string; check: string }[] }
export interface VgSheet { number: string; ref: string | null; stopped: boolean }
export interface VgResult { totals?: Record<string, number>; winners?: string[]; seats?: Record<string, number>; passed?: boolean; reason?: string; blank?: number; spoilt?: number; refused?: number; stepped_back?: Record<string, number>; /** names voters wrote and their votes, places chosen without a name, and names that stood on the ballot already */ written?: Record<string, number>; unnamed?: number; on_ballot?: number; joined?: readonly WnJoin[]; questions?: VgResult[]; /** the two who go on to a second vote, the projects that are paid, and how the votes moved */ second_round?: string[] | null; funded?: string[]; left?: number; counts?: Record<string, number>; medians?: Record<string, number>; rounds?: Record<string, number | [number, number]>[]; method?: string }
export interface VgElection extends VgSetup { id: string; by: string; state: VgState; roll: VgRow[]; trustees: VgTrustee[]; threshold: number; tested: string | null; maker: string | null; giver: string | null; sheets: Map<string, VgSheet>; voted: Set<string>; /** for each question: the running sum, or the ballots of a question that is counted by its order */ sum: Ct[][]; rows: number[][][]; result: VgResult | null; asked: { by: string; closes: number; reason: string } | null; reminded: number; certifiedBy: string | null; closedAt: number | null; /** names that stepped back after the opening, by question, and how many voted on each day of the vote */ gone?: Record<string, string[]>; days?: Record<string, number>; /** SANDBOX: what the mixing gives back in real use: for each question the marks and names that belong together, and the comments */ words?: [number[], string[]][][]; said?: string[]; /** spellings two people joined, or names they set aside, by question, and the one that waits for somebody else */ joined?: Record<string, WnJoin[]>; join?: { by: string; q: string; a: string; b: string; reason: string } | null; /** the opened sums, kept so the result can be counted again */ opened?: number[]; /** people who vote on paper, paper ballots counted and spoilt, and whether the vote stands on the organisation's own page */ onPaper?: Set<string>; paperIn?: number; paperOut?: number; listed?: boolean }
type No = string | null;
const voUtf = (s: string): Uint8Array => new TextEncoder().encode(s);

/** A slow hash (RFC 7914 scrypt, the settings of core/secrethash.py): a sheet's PIN leaves the maker's device only like this. */
export function voScrypt(secret: string, salt: Uint8Array, hmac: (k: Uint8Array, m: Uint8Array) => Uint8Array, N = 16384, r = 8): string {
  const key = voUtf(secret), pbkdf = (s: Uint8Array, len: number): Uint8Array => { const out = new Uint8Array(len); for (let i = 0; i * 32 < len; i++) { const m = new Uint8Array(s.length + 4); m.set(s); m[s.length + 3] = i + 1; m[s.length + 2] = (i + 1) >> 8; out.set(hmac(key, m).subarray(0, Math.min(32, len - i * 32)), i * 32); } return out; };
  const B = pbkdf(salt, 128 * r), n = 32 * r, X = new Uint32Array(n), V = new Uint32Array(n * N), dv = new DataView(B.buffer), T = new Uint32Array(16), Y = new Uint32Array(n); for (let i = 0; i < n; i++) X[i] = dv.getUint32(i * 4, true);
  const rot = (a: number, b: number): number => (a << b) | (a >>> (32 - b)), mix = (): void => {
    T.set(X.subarray(n - 16)); const x = new Uint32Array(16);
    for (let b = 0; b < 2 * r; b++) {
      for (let i = 0; i < 16; i++) { T[i]! ^= X[b * 16 + i]!; } x.set(T);
      for (let k = 0; k < 4; k++) for (const [a, b1, c, d] of VO_QR) { x[b1]! ^= rot((x[a]! + x[d]!) | 0, 7); x[c]! ^= rot((x[b1]! + x[a]!) | 0, 9); x[d]! ^= rot((x[c]! + x[b1]!) | 0, 13); x[a]! ^= rot((x[d]! + x[c]!) | 0, 18); }
      for (let i = 0; i < 16; i++) T[i] = T[i]! + x[i]!; Y.set(T, ((b & 1 ? r : 0) + (b >> 1)) * 16);
    }
    X.set(Y);
  };
  for (let i = 0; i < N; i++) { V.set(X, i * n); mix(); }
  for (let i = 0; i < N; i++) { const j = (X[n - 16]! & (N - 1)) * n; for (let k = 0; k < n; k++) X[k]! ^= V[j + k]!; mix(); }
  for (let i = 0; i < n; i++) dv.setUint32(i * 4, X[i]!, true); return vcHex(pbkdf(B, 64));
}
const VO_QR = [[0, 4, 8, 12], [5, 9, 13, 1], [10, 14, 2, 6], [15, 3, 7, 11], [0, 1, 2, 3], [5, 6, 7, 4], [10, 11, 8, 9], [15, 12, 13, 14]] as const;

/** One voting sheet, made with no internet and no voter named (core/vote_voter.py make_phone_sheet). `pins` of `sent` are hashed by the caller. */
export function voPhoneSheet(h: bigint, voteId: string, con: Contest, number: string, rng: Rng, second: boolean): { made: VgPaper; rows: { print: string; ballot: LockedContest[]; sealed: string }[][] } {
  const F = VOTER.phone, al = F.code_alphabet, S = VOTER.sheet.confirm_digits, pins: string[] = [], codes: [number | null, string, number][] = [], most = con.values[con.values.length - 1]!, pick = (n: number): number => Number(rng() % BigInt(n));
  while (pins.length < (second ? 2 : 1)) { const p = String(pick(10 ** F.pin_digits)).padStart(F.pin_digits, "0"); if (!pins.includes(p)) pins.push(p); }
  for (const i of [...Array.from({ length: con.options }, (_, k) => k as number | null), ...(con.totals.includes(0) ? [null] : [])]) { let c = ""; while (!c || codes.some(([, x]) => x === c)) c = Array.from({ length: F.code_length }, () => al[pick(al.length)]!).join(""); codes.push([i, c, pick(10 ** S)]); }
  const rows = pins.map((pin) => codes.map(([i, c, n]) => ({ print: vvSheetPrint(voteId, `${number}:${pin}`, c), ballot: publicBallot(lockBallot(h, voteId, [con], [Array.from({ length: con.options }, (_, k) => (k === i ? most : 0))], rng)), sealed: vvSeal(voteId, `${number}:${pin}`, c, n) })).sort((a, b) => (a.print < b.print ? -1 : 1)));
  return { made: { number, pins, paper: codes.map(([option, c, n]) => ({ option, code: `${c.slice(0, 4)} ${c.slice(4)}`, check: String(n).padStart(S, "0") })) }, rows };
}

/** Every way of counting, the most used first. A vote by shares is any of them with more than one vote beside a voter's name. */
export const VO_METHODS = ["plurality", "yes_no", "two_round", "approval", "irv", "stv", "cumulative", "score", "star", "majority_judgment", "quadratic", "budget", "borda", "bucklin", "ranked_pairs", "schulze", "dhondt", "sainte_lague", "modified_sainte_lague", "largest_remainder_hare", "largest_remainder_droop", "largest_remainder_imperiali"] as const;
export const voBallot = (method: string): string => (VOTE.methods as Record<string, { ballot: string }>)[method]?.ballot ?? "choose";
export class LiveElections {
  readonly votes = new Map<string, VgElection>(); law: { kind: string; rules: VgLaw } | null = null; private n = 0;
  constructor(private readonly rng: Rng = realRng(), readonly plan: number | null = null) {}
  private static lead(role: string): boolean { return (DESK.roles.organiser as readonly string[]).includes(role); }
  setLaw(kind: string): void { const t = (VOTE.governance.templates as Record<string, VgLaw>)[kind]; this.law = t ? { kind, rules: t } : null; }
  /** The questions of one ballot: the first from the vote itself, then the others. */
  questions(v: Pick<VgElection, "method" | "choices" | "seats" | "blank" | "majority" | "least" | "most" | "points" | "top" | "costs" | "budget_total" | "only" | "written" | "more">): (VbQuestion & { sum: boolean })[] {
    const one = (q: VbQuestion): VbQuestion & { sum: boolean } => ({ ...q, sum: (VOTE.methods as Record<string, { secret_count: string }>)[q.method]?.secret_count === "homomorphic" });
    return [one({ id: "main", method: v.method, candidates: v.choices, seats: v.seats, blank: v.blank, majority: v.majority, least: v.least ?? null, most: v.most ?? null, points: v.points ?? null, top: v.top ?? null, costs: v.costs ?? null, budget_total: v.budget_total ?? null, only: v.only ?? null, written: v.written ?? 0 }), ...(v.more ?? []).map((q, i) => one({ id: `q${i + 2}`, seats: 1, blank: false, majority: "simple", ...q }))];
  }
  /** Some people hold several votes (shares): a choice is then worth what its voter holds. */
  weighted(v: VgElection): boolean { return v.roll.some((x) => x.weight > 1); }
  held(v: VgElection, of: (ref: string) => boolean = () => true): number { return v.roll.reduce((n, x) => n + (of(x.ref) ? x.weight : 0), 0); }
  contests(v: VgElection, ref = ""): Contest[] { const who = v.roll.find((x) => x.ref === ref), w = who?.weight ?? 1; return (who ? vbAsked(this.questions(v), who.group) : this.questions(v)).map((q) => vbContest(q, q.id, voBallot(q.method) === "choose" ? w : 1)).concat(v.comment ? [vbComment()] : []); }
  contest(v: VgElection): Contest { return this.contests(v)[0]!; }

  // ---- setting up
  create(role: string, by: string, s: VgSetup): { id: string } | { why: string } {
    if (!LiveElections.lead(role)) return { why: "role" }; if (s.title.trim().length < 3) return { why: "title" }; const bad = this.showBad(s) ?? this.moreBad(s); if (bad) return { why: bad };
    const id = `v${++this.n}`; this.votes.set(id, { ...s, id, by, state: "set_up", roll: [], trustees: [], threshold: 0, tested: null, maker: null, giver: null, sheets: new Map(), voted: new Set(), sum: [], ...this.tidy(s), rows: [], result: null, asked: null, reminded: 0, certifiedBy: null, closedAt: null }); return { id };
  }
  /** What stands beside the questions and names, looked at before it is kept. */
  private showBad(s: VgSetup): No { if (!s.show?.length) return null; const t = this.tidy(s), p = vbShowProblems(s.show, [{ candidates: t.choices }, ...(t.more ?? [])])[0]; return p ? `show_${p[2] === "title" ? "title" : p[3] === "long" ? "long" : p[2] === "video" ? "video" : "number"}` : null; }
  private moreBad(s: VgSetup): No { return (s.more ?? []).length >= VBALLOT.most_questions ? "many_questions" : [{ method: s.method, candidates: s.choices, written: s.written }, ...(s.more ?? [])].some((q) => wnAllowedProblem(q)) ? "written" : s.paper && vzPaperProblem({ method: s.method }, [{ only: s.only }, ...(s.more ?? [])]) ? "paper_only" : null; }
  change(id: string, role: string, s: VgSetup): No { const v = this.votes.get(id)!; if (!LiveElections.lead(role)) return "role"; if (v.state !== "set_up" && v.state !== "ready") return "locked"; if (s.title.trim().length < 3) return "title"; const bad = this.showBad(s) ?? this.moreBad(s); if (bad) return bad; if (v.sheets.size && this.what(v) !== this.what({ ...s, ...this.tidy(s) })) return "sheets_made"; Object.assign(v, s, this.tidy(s)); return null; }
  private tidy(s: VgSetup): Pick<VgSetup, "choices" | "more"> { const c = (l: readonly string[]): string[] => l.map((x) => x.trim()).filter(Boolean); return { choices: c(s.choices), more: (s.more ?? []).map((q) => ({ ...q, candidates: c(q.candidates) })) }; }
  private what(v: Pick<VgSetup, "method" | "choices" | "written" | "comment" | "more">): string { return [v.method, ...v.choices, `+${v.written ?? 0}`, ...(v.more ?? []).flatMap((q) => [q.method, ...q.candidates, `+${q.written ?? 0}`]), v.comment ? "comment" : ""].join("\n"); }
  isTested(v: VgElection): boolean { return v.tested === this.what(v); }
  look(id: string, now: number): VgFound[] { const v = this.votes.get(id)!; const qs = this.questions(v); return vgLook({ more: qs.slice(1).map((q) => ({ choices: q.candidates })), written: this.writes(v), not_choose: qs.some((q) => voBallot(q.method) !== "choose" || !!q.written), numbers_wrong: qs.filter((q) => vbNumberProblem(q)).length, unequal: v.show?.length ? vbUnequal(v.show, qs) : 0, only: vbOnlyProblem(qs, v.roll.map((x) => x.group)), choices: v.choices, ballot: voBallot(v.method), quorum_bp: v.quorum_bp, majority: v.majority, opens: v.opens, closes: v.closes, ways: v.phones ? ["online_link", ...VOTER.phone.ways] : ["online_link"], trustees: v.trustees.map((t) => t.name), threshold: v.threshold, maker: v.maker, giver: v.giver, tested: this.isTested(v) }, v.roll, this.law?.rules ?? null, now, this.plan); }
  /** Voters may write something: a name on one of the questions, or a comment. */
  writes(v: Pick<VgSetup, "written" | "comment" | "more">): boolean { return !!v.written || !!v.comment || (v.more ?? []).some((q) => !!q.written); }
  /** The real way on a key made for this test only; nothing of it touches the vote. */
  test(id: string, role: string): { right: boolean; totals: number[] } | { why: string } {
    const v = this.votes.get(id)!, qs = this.questions(v), tid = `test-${id}`, k = Math.max(v.threshold, 2), of = Math.max(v.trustees.length, VOTE.trustees.min); if (!LiveElections.lead(role)) return { why: "role" }; if (qs.some((q) => q.candidates.length < 2)) return { why: "few_choices" }; if (v.state !== "set_up" && v.state !== "ready") return { why: "locked" };
    const parts = Array.from({ length: of }, (_, i) => trusteePart(i + 1, k, this.rng, tid)), pubs = parts.map((p) => p.public), h = jointKey(pubs), js = Array.from({ length: k }, (_, i) => i + 1);
    const one = (q: { id: string; candidates: readonly string[]; written?: number | null }): { fit: boolean; totals: number[] } => {
      const n = q.candidates.length, con: Contest = { id: q.id, options: n, values: [0, 1], totals: [1], ...(q.written ? { text: q.written } : {}) }, made = vgTestChoices(n).map((i) => publicBallot(lockBallot(h, tid, [con], [Array.from({ length: n }, (_, c) => (c === i ? 1 : 0))], this.rng)));
      return { fit: checkBallot(h, tid, [con], made[made.length - 1]!) && !checkBallot(h, `${tid}-other`, [con], made[0]!), totals: Array.from({ length: n }, (_, i) => { const ct = multiply(made.map((b) => b[0]!.cts[i]!)); return combine(ct, js.map((j) => partialOpen(j, parts.reduce((a, p) => (a + shareFor(p, j)) % VC_Q, 0n), ct, this.rng, `${tid}:${i}`)), made.length); }) };
    };
    const all = qs.map(one), totals = all[0]!.totals, right = all.every((x) => x.fit && vgTestRight(x.totals)); v.tested = right ? this.what(v) : null; return { right, totals };
  }

  // ---- the voters
  addVoters(id: string, role: string, rows: readonly VgRow[]): { row: number; why: string }[] | string {
    const v = this.votes.get(id)!; if (!LiveElections.lead(role)) return "role"; if (v.state !== "set_up") return "roll_locked"; const seen = new Set(v.roll.map((x) => vgKey(x.ref))), bad: { row: number; why: string }[] = [];
    rows.forEach((r, i) => { const k = vgKey(r.ref); if (!k) bad.push({ row: i, why: "ref" }); else if (seen.has(k)) bad.push({ row: i, why: "same_ref" }); else if (!vgKey(r.name)) bad.push({ row: i, why: "name" }); else if (!Number.isSafeInteger(r.weight) || r.weight < 1) bad.push({ row: i, why: "weight" }); seen.add(k); });
    const no = new Set(bad.map((b) => b.row)); v.roll.push(...rows.filter((_, i) => !no.has(i)).map((r) => ({ ...r, ref: r.ref.trim() }))); return bad;
  }
  dropVoter(id: string, role: string, ref: string): No { const v = this.votes.get(id)!; if (!LiveElections.lead(role)) return "role"; if (v.state !== "set_up") return "roll_locked"; v.roll = v.roll.filter((x) => x.ref !== ref); return null; }
  lockRoll(id: string, role: string): No { const v = this.votes.get(id)!; if (!LiveElections.lead(role)) return "role"; if (v.state !== "set_up") return "roll_locked"; if (!v.roll.length) return "empty_roll"; v.state = "ready"; return null; }

  // ---- the trustees: each makes a part on their own device; only the public side with its proof comes here
  setTrustees(id: string, role: string, names: readonly string[]): No { const v = this.votes.get(id)!, l = names.map((x) => x.trim()).filter(Boolean); if (!LiveElections.lead(role)) return "role"; if (v.trustees.some((t) => t.part)) return "parts_made"; if (l.length > VOTE.trustees.max) return "many_trustees"; v.trustees = l.map((name, i) => ({ index: i + 1, name, part: null, opened: null })); v.threshold = Math.floor(l.length / 2) + 1; return null; }
  makePart(id: string, index: number): No {
    const v = this.votes.get(id)!, t = v.trustees.find((x) => x.index === index); if (!t || v.trustees.length < VOTE.trustees.min) return "few_trustees"; if (t.part) return "parts_made"; if (v.state !== "set_up" && v.state !== "ready") return "locked";
    const p = trusteePart(index, v.threshold, this.rng, id); if (!checkPart(p.public, id)) return "part_wrong"; t.part = p; return null;
  }
  hasKey(v: VgElection): boolean { return v.trustees.length >= VOTE.trustees.min && v.trustees.every((t) => t.part); }
  key(v: VgElection): bigint { return jointKey(v.trustees.map((t) => t.part!.public)); }

  // ---- voting sheets: made by one person, given by another
  makeSheets(id: string, role: string, by: string, n: number): VgPaper[] | string {
    const v = this.votes.get(id)!; if (!LiveElections.lead(role)) return "role"; if (!v.phones) return "no_phones"; if (voBallot(v.method) !== "choose" || (v.more ?? []).length || this.writes(v)) return "phone_one_choice"; if (this.weighted(v)) return "sheet_shares"; if (!this.hasKey(v)) return "key_first"; if (v.state !== "ready" && v.state !== "open") return "roll_first";
    if (v.giver && vgKey(v.giver) === vgKey(by)) return "same_giver"; if (v.maker && vgKey(v.maker) !== vgKey(by)) return "one_maker"; if (!Number.isSafeInteger(n) || n < 1 || n > DESK.sheets_at_once) return "sheets_many"; v.maker = by; const h = this.key(v), con = this.contest(v), out: VgPaper[] = [];
    while (out.length < n) { const number = String(this.rng() % 10n ** BigInt(VOTER.phone.number_digits)).padStart(VOTER.phone.number_digits, "0"); if (v.sheets.has(number)) continue; out.push(voPhoneSheet(h, id, con, number, this.rng, v.pressure).made); v.sheets.set(number, { number, ref: null, stopped: false }); } return out;
  }
  giveSheet(id: string, by: string, number: string, ref: string): No {
    const v = this.votes.get(id)!, s = v.sheets.get(number.replace(/\s/g, "")), who = v.roll.find((x) => vgKey(x.ref) === vgKey(ref)); if (v.state !== "ready" && v.state !== "open") return "locked"; if (vgKey(by) === vgKey(v.maker)) return "same_giver"; if (!s || s.stopped) return "no_sheet"; if (s.ref) return "sheet_given"; if (!who) return "not_on_roll";
    for (const x of v.sheets.values()) if (x.ref === who.ref) x.stopped = true; s.ref = who.ref; v.giver = by; return null;
  }
  stopSheet(id: string, number: string): No { const s = this.votes.get(id)!.sheets.get(number); if (!s) return "no_sheet"; s.stopped = true; return null; }

  // ---- while it is open
  open(id: string, role: string, now: number): No { const v = this.votes.get(id)!; if (!LiveElections.lead(role)) return "role"; if (v.state !== "ready") return "roll_first"; if (!this.hasKey(v)) return "key_first"; if (vgStops(this.look(id, now)).length) return "not_ready"; v.state = "open"; const qs = this.questions(v); v.sum = qs.map((q) => q.candidates.map(() => [1n, 1n] as Ct)); v.rows = qs.map(() => []); v.words = qs.map(() => []); v.said = []; return null; }
  running(v: VgElection, now: number): "soon" | "open" | "over" { return now < v.opens ? "soon" : now < v.closes ? "open" : "over"; }
  /** A locked ballot from the cloud's list. It is checked again here; a voter is only marked as having voted. */
  arrive(id: string, ref: string, ballot: readonly LockedContest[], at?: number): No { const v = this.votes.get(id)!; if (v.state !== "open") return "locked"; if (!v.roll.some((x) => x.ref === ref) || v.voted.has(ref)) return "not_on_roll"; if (!checkBallot(this.key(v), id, this.contests(v, ref), ballot)) return "part_wrong"; this.take(v, ref, this.questions(v).map((q) => ballot.find((c) => c.contest === q.id)?.cts ?? []), at); return null; }
  /** SANDBOX: a sample voter's vote, locked here so the emulator has something to count; a real one comes only through arrive. */
  sampleVote(id: string, ref: string, values: readonly number[] | readonly (readonly number[])[], at?: number, names: readonly (readonly string[])[] = [], comment = ""): void {
    const v = this.votes.get(id)!, h = this.key(v), all = (Array.isArray(values[0]) ? values : [values]) as readonly (readonly number[])[], who = v.roll.find((x) => x.ref === ref), w = who?.weight ?? 1; if (v.voted.has(ref)) return;
    this.take(v, ref, this.questions(v).map((q, k) => { if (!vbAsked([q], who?.group).length) return []; const k2 = wnAllowed(q), mine = (all[k] ?? q.candidates.map(() => 0)).map((n) => (voBallot(q.method) === "choose" ? n * w : n)), n = q.candidates.length; while (mine.length < n + k2) mine.push(0);
      if (k2) (v.words ??= [])[k] = [...(v.words[k] ?? []), [q.sum ? mine.slice(n) : [...mine], Array.from({ length: k2 }, (_, i) => wnTidy(names[k]?.[i]))]]; else if (!q.sum) v.rows[k]!.push([...mine]); return q.sum ? mine.slice(0, n).map((x) => encrypt(h, x, this.rng())) : []; }), at); if (v.comment && comment) (v.said ??= []).push(comment);
  }
  private take(v: VgElection, ref: string, cts: readonly (readonly Ct[])[], at: number = v.opens): void { const d = String(vrDayOf(v.opens, at)); v.days = { ...v.days, [d]: (v.days?.[d] ?? 0) + 1 }; v.sum = v.sum.map((q, k) => q.map((s, i) => { const c = cts[k]![i]; return (c ? [(s[0] * c[0]) % VC_P, (s[1] * c[1]) % VC_P] : s) as Ct; })); v.voted.add(ref); }
  /** A paper ballot that two people typed alike: locked here and added like every other. It is nobody's. */
  paperBallot(id: string, answers: readonly (readonly number[])[], names: readonly (readonly string[])[], comment: string): void {
    const v = this.votes.get(id)!, h = this.key(v), cts = this.questions(v).map((q, k) => { const vals = answers[k]!, n = q.candidates.length, w = wnAllowed(q); if (w) (v.words ??= [])[k] = [...(v.words[k] ?? []), [q.sum ? vals.slice(n) : [...vals], Array.from({ length: w }, (_, i) => wnTidy(names[k]?.[i]))]]; else if (!q.sum) v.rows[k]!.push([...vals]); return q.sum ? vals.slice(0, n).map((x) => encrypt(h, x, this.rng())) : []; });
    v.sum = v.sum.map((q, k) => q.map((s, i) => multiply([s, cts[k]![i] ?? [1n, 1n]]))); if (v.comment && comment) (v.said ??= []).push(comment); v.paperIn = (v.paperIn ?? 0) + 1;
  }
  turnout(id: string): { voters: number; voted: number; bp: number; groups: [string, number, number][]; hidden: number } {
    const v = this.votes.get(id)!, all: Record<string, number> = {}, got: Record<string, number> = {}; for (const x of v.roll) { all[x.group] = (all[x.group] ?? 0) + 1; if (v.voted.has(x.ref)) got[x.group] = (got[x.group] ?? 0) + 1; }
    const g = vvGroups(all); return { voters: v.roll.length, voted: v.voted.size + (v.paperIn ?? 0), bp: vvShareBp(v.voted.size + (v.paperIn ?? 0), v.roll.length), groups: Object.entries(g.shown).map(([k, n]): [string, number, number] => [k, got[k] ?? 0, n]).sort((a, b) => a[0].localeCompare(b[0])), hidden: g.hidden };
  }
  remind(id: string, role: string): number | string { const v = this.votes.get(id)!; if (!LiveElections.lead(role)) return "role"; if (v.state !== "open") return "locked"; v.reminded++; return v.roll.filter((x) => !v.voted.has(x.ref) && !v.onPaper?.has(x.ref) && x.contact).length; }
  askLater(id: string, role: string, by: string, closes: number, reason: string): No { const v = this.votes.get(id)!; if (!LiveElections.lead(role)) return "role"; if (v.state !== "open") return "locked"; const why = vgLater(v.closes, closes, reason, by, "\0"); if (why) return why; v.asked = { by, closes, reason: reason.trim() }; return null; }
  agreeLater(id: string, role: string, by: string): No { const v = this.votes.get(id)!, a = v.asked; if (!LiveElections.lead(role)) return "role"; if (!a) return "locked"; const why = vgLater(v.closes, a.closes, a.reason, a.by, by); if (why) return why; v.closes = a.closes; v.asked = null; return null; }
  close(id: string, role: string, now: number): No { const v = this.votes.get(id)!; if (!LiveElections.lead(role)) return "role"; if (v.state !== "open") return "locked"; if (now < v.closes) return "still_open"; v.state = "closed"; v.closedAt = now; v.sheets.clear(); v.asked = null; return null; }

  // ---- the count: a threshold of trustees opens the sum, each part with its proof
  openPart(id: string, index: number): No {
    const v = this.votes.get(id)!, t = v.trustees.find((x) => x.index === index); if (v.state !== "closed" || !t) return "locked"; if (t.opened) return "parts_made"; const cts = this.sums(v), mine = v.trustees.reduce((a, p) => (a + shareFor(p.part!, index)) % VC_Q, 0n), pubs = v.trustees.map((x) => x.part!.public);
    const parts = cts.map((ct, i) => partialOpen(index, mine, ct, this.rng, `${id}:${i}`)); if (!parts.every((p, i) => checkPartial(pubs, p, cts[i]!, `${id}:${i}`))) return "part_wrong"; t.opened = parts; return null;
  }
  /** What the trustees open together: the sums of the questions that are added up, one after another. */
  private sums(v: VgElection): Ct[] { const qs = this.questions(v); return v.sum.filter((_, k) => qs[k]!.sum).flat(); }
  opened(v: VgElection): number { return v.trustees.filter((t) => t.opened).length; }
  count(id: string): No {
    const v = this.votes.get(id)!, by = v.trustees.filter((t) => t.opened).slice(0, v.threshold); if (v.state !== "closed") return "locked"; if (by.length < v.threshold) return "more_trustees"; const some = v.voted.size + (v.paperIn ?? 0) || 1, most = Math.max(some * Math.max(10, ...this.questions(v).flatMap((q) => [q.points ?? 0, q.top ?? 0])), this.held(v));
    v.opened = this.sums(v).map((ct, i) => combine(ct, by.map((t) => t.opened![i]!), most)); v.result = this.results(v); v.state = "counted"; return null;
  }
  /** Every question counted from what was opened; the same again after spellings are joined. */
  private results(v: VgElection): VgResult {
    const many = this.weighted(v), sums = v.opened ?? []; let at = 0;
    const all = this.questions(v).map((q, k): VgResult => {
      const mine = v.roll.filter((x) => vbAsked([q], x.group).length), add = (l: readonly VgRow[]): number => l.reduce((a, x) => a + (many ? x.weight : 1), 0), members = add(mine), cast = add(mine.filter((x) => v.voted.has(x.ref))) + (v.paperIn ?? 0), quorum = v.quorum_bp === null ? null : Math.ceil((v.quorum_bp * members) / 10000), values = q.sum ? sums.slice(at, (at += q.candidates.length)) : v.rows[k]!.flat(), kind = voBallot(q.method), rows = v.words?.[k] ?? [], joins = v.joined?.[q.id] ?? [];
      const x = wnAllowed(q) ? wnWithNames(q, kind, values, rows, joins) : null, rules = { ...q, candidates: x?.names ?? q.candidates, seats: q.seats ?? 1, seed: vcHex(sha256(voUtf(`${v.id}|${v.title}${k ? `|${q.id}` : ""}`))), majority: q.majority ?? "simple", members, quorum, gone: v.gone ?? null };
      const r = countOpened(rules as unknown as Parameters<typeof countOpened>[0], q.sum ? "totals" : "rows", x?.values ?? values) as VgResult; if (q.blank && q.sum && kind === "choose") r.blank = cast - values.reduce((a, b) => a + b, 0) - rows.reduce((a, [m]) => a + m.reduce((c, d) => c + d, 0), 0);
      return x ? { ...r, written: x.written, unnamed: x.unnamed, on_ballot: x.on_ballot, joined: joins } : r;
    });
    return all.length > 1 ? { ...all[0]!, questions: all } : all[0]!;
  }

  // ---- names voters wrote, and their comments: after the count, before the result is certified
  /** Every spelling as it was written and how many wrote it, by question. */
  written(v: VgElection): { id: string; k: number; listed: readonly string[]; names: [string, number][]; joined: readonly WnJoin[] }[] {
    if (v.state !== "counted" && v.state !== "certified") return [];
    return this.questions(v).flatMap((q, k) => (wnAllowed(q) ? [{ id: q.id, k, listed: q.candidates, names: [...wnSpellings((v.words?.[k] ?? []).flatMap(([, t]) => t)).values()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)), joined: v.joined?.[q.id] ?? [] }] : []));
  }
  /** Two spellings are one person, or (b empty) that person does not stand. Somebody else confirms before anything is counted again. */
  askJoin(id: string, role: string, by: string, q: string, a: string, b: string, reason: string): No {
    const v = this.votes.get(id)!, w = this.written(v).find((x) => x.id === q); if (!LiveElections.lead(role)) return "role"; if (v.state !== "counted" || !w) return "locked"; if (v.join) return "asked"; if (!wnKey(b)) { const no = vrReason(reason); if (no) return no; }
    const bad = wnJoinProblem(w.joined, a, b, w.names.map(([n]) => n), w.listed); if (bad) return `join_${bad}`; v.join = { by, q, a: wnTidy(a), b: wnTidy(b), reason: reason.trim() }; return null;
  }
  answerJoin(id: string, role: string, by: string, yes: boolean): No {
    const v = this.votes.get(id)!, j = v.join; if (!LiveElections.lead(role)) return "role"; if (!j || v.state !== "counted") return "locked"; if (yes && vrAgree(j.by, by)) return "two_people"; v.join = null; if (!yes) return null;
    v.joined = { ...v.joined, [j.q]: [...(v.joined?.[j.q] ?? []), [j.a, j.b]] }; v.result = this.results(v); return null;
  }
  /** Only the organiser reads what voters wrote, once enough people voted, in an order that tells nothing. */
  comments(id: string, role: string): { state: "off" | "waiting" | "few" | "ready"; list: string[] } {
    const v = this.votes.get(id)!; if (!v.comment || !LiveElections.lead(role)) return { state: "off", list: [] }; if (v.state !== "counted" && v.state !== "certified") return { state: "waiting", list: [] }; if (v.voted.size + (v.paperIn ?? 0) < VOTE.small_group_min) return { state: "few", list: [] };
    return { state: "ready", list: (v.said ?? []).map((x, i): [string, string] => [vcHex(sha256(voUtf(`${id}|${i}|${x}`))), x]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([, x]) => x) };
  }
  certify(id: string, role: string, by: string): No { const v = this.votes.get(id)!; if (!(DESK.roles.certify as readonly string[]).includes(role)) return "role"; if (v.state !== "counted") return "locked"; if (vgKey(by) === vgKey(v.by)) return "two_people"; v.state = "certified"; v.certifiedBy = by; return null; }
  /** Half or another least share of the voters took part, by the vote's own rule. */
  enough(v: VgElection): boolean { const w = this.weighted(v); return v.quorum_bp === null || (w ? this.held(v, (x) => v.voted.has(x)) : v.voted.size + (v.paperIn ?? 0)) * 10000 >= v.quorum_bp * (w ? this.held(v) : v.roll.length); }
}
