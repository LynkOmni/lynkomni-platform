/** The website's demo vote (VOTE UPDATE, blueprint 68.14, build section 5): a practice vote that runs LynkVote's real security core
 *  (ts/src/votecrypto.ts) on the visitor's own device. Trustees make the key together, every choice is locked before it is cast, the
 *  public list is a chain, two of three trustees open only the total, and every step can be checked again on the Verify page.
 *  Nothing is sent or kept: it lives on the page until it is closed. Work is cut into small steps so the page never freezes. */
import { checkBallot, checkPart, checkPartial, challengeDevice, combine, jointKey, lockBallot, multiply, partialOpen, publicBallot, realRng, shareFor, trackingCode, trusteePart, VC_Q } from "./votecrypto.js";
import type { Contest, Ct, LockedContest, Part, Partial as OpenedPart, PublicPart, Rng } from "./votecrypto.js";

export const DEMO_OPTIONS = 3, DEMO_TRUSTEES = 3, DEMO_THRESHOLD = 2;
/** What the sample voters chose; every page that shows them says they are samples. */
export const DEMO_SAMPLES: readonly number[] = [0, 2, 0, 1];
const VOTE_ID = "demo", CONTESTS: Contest[] = [{ id: "q1", options: DEMO_OPTIONS, values: [0, 1], totals: [1] }];
/** Everything the public can see of a finished vote: no voter, no choice, no key. */
export interface VoteRecord { pubs: PublicPart[]; ballots: LockedContest[][]; codes: string[]; opened: OpenedPart[][]; totals: number[] }
export type DemoStage = "choose" | "locked" | "checked" | "cast" | "done";
export interface VoteView { stage: DemoStage; busy: boolean; choice: number | null; ask: boolean; code: string; codes: string[]; totals: number[]; deviceOk: boolean; checks: boolean[]; changed: boolean }
const row = (c: number): number[] => Array.from({ length: DEMO_OPTIONS }, (_, i) => (i === c ? 1 : 0));

/** The five checks anyone can make on a public record, in order. A record that was changed fails at least one and never throws. */
export const checkRecord = function* (r: VoteRecord): Generator<void, boolean[]> {
  const h = jointKey(r.pubs), out: boolean[] = [];
  let ok = r.pubs.length > 0; for (const p of r.pubs) { ok = checkPart(p, VOTE_ID) && ok; yield; } out.push(ok);
  ok = r.ballots.length > 0; for (const b of r.ballots) { ok = checkBallot(h, VOTE_ID, CONTESTS, b) && ok; yield; } out.push(ok);
  let prev = ""; ok = r.codes.length === r.ballots.length; r.ballots.forEach((b, i) => { prev = trackingCode(prev, VOTE_ID, b); ok = ok && prev === r.codes[i]; }); out.push(ok); yield;
  const sums = Array.from({ length: DEMO_OPTIONS }, (_, k): Ct => multiply(r.ballots.map((b) => b[0]!.cts[k]!)));
  ok = r.opened.length === DEMO_OPTIONS;
  for (let k = 0; k < r.opened.length; k++) for (const part of r.opened[k]!) { ok = ok && new Set(r.opened[k]!.map((x) => x.index)).size >= DEMO_THRESHOLD && checkPartial(r.pubs, part, sums[k]!, `${VOTE_ID}:q1:${k}`); yield; }
  out.push(ok);
  ok = r.totals.reduce((a, b) => a + b, 0) === r.ballots.length;
  for (let k = 0; k < DEMO_OPTIONS; k++) { try { ok = ok && combine(sums[k]!, r.opened[k]!, r.ballots.length) === r.totals[k]; } catch { ok = false; } yield; }
  out.push(ok);
  return out;
};
/** The same record with one ballot changed after it was cast: its first two locked choices swap places. */
export function changeOne(r: VoteRecord): VoteRecord {
  const last = r.ballots.length - 1, b = r.ballots[last]![0]!, cts = [b.cts[1]!, b.cts[0]!, ...b.cts.slice(2)];
  return { ...r, ballots: r.ballots.map((x, i) => (i === last ? [{ ...b, cts }] : x)) };
}

export class DemoVote {
  private parts: Part[] = []; private h = 0n; private ballots: LockedContest[][] = []; private codes: string[] = []; private mine: LockedContest[] | null = null;
  record: VoteRecord | null = null;
  view: VoteView = DemoVote.fresh();
  constructor(private rng: Rng = realRng()) {}
  static fresh(): VoteView { return { stage: "choose", busy: false, choice: null, ask: false, code: "", codes: [], totals: [], deviceOk: false, checks: [], changed: false }; }
  pick(i: number): void { if (!this.view.busy && this.view.stage === "choose" && i >= 0 && i < DEMO_OPTIONS) { this.view.choice = i; this.view.ask = false; } }
  again(): void { if (this.view.busy) return; this.view = DemoVote.fresh(); this.parts = []; this.ballots = []; this.codes = []; this.mine = null; this.record = null; }
  /** After a device check the ballot is spoiled: the person chooses and locks once more. */
  relock(): void { if (!this.view.busy && this.view.stage === "checked") { this.mine = null; Object.assign(this.view, { stage: "choose", code: "" }); } }
  private *open(): Generator<void> {
    if (this.parts.length) return;
    for (let i = 1; i <= DEMO_TRUSTEES; i++) { this.parts.push(trusteePart(i, DEMO_THRESHOLD, this.rng, VOTE_ID)); yield; }
    this.h = jointKey(this.parts.map((p) => p.public));
    for (const c of DEMO_SAMPLES) { this.add(publicBallot(lockBallot(this.h, VOTE_ID, CONTESTS, [row(c)], this.rng))); yield; }
  }
  private add(b: LockedContest[]): void { this.ballots.push(b); this.codes.push(trackingCode(this.codes[this.codes.length - 1] ?? "", VOTE_ID, b)); }
  *lock(): Generator<void> {
    if (this.view.stage !== "choose") return;
    if (this.view.choice === null) { this.view.ask = true; return; }
    yield* this.open();
    this.mine = lockBallot(this.h, VOTE_ID, CONTESTS, [row(this.view.choice)], this.rng);
    this.view.code = trackingCode(this.codes[this.codes.length - 1]!, VOTE_ID, this.mine); this.view.stage = "locked";
  }
  *device(): Generator<void> {
    if (this.view.stage !== "locked" || !this.mine) return;
    this.view.deviceOk = challengeDevice(this.h, this.mine, [row(this.view.choice!)]); this.view.stage = "checked";
  }
  *cast(): Generator<void> {
    if (this.view.stage !== "locked" || !this.mine) return;
    const b = publicBallot(this.mine); this.mine = null;                              // the random numbers that locked it are forgotten here
    if (!checkBallot(this.h, VOTE_ID, CONTESTS, b)) return;
    this.add(b); this.view.codes = [...this.codes]; this.view.stage = "cast";
  }
  *count(): Generator<void> {
    if (this.view.stage === "done" || !this.ballots.length) return;
    const pubs = this.parts.map((p) => p.public), opened: OpenedPart[][] = [], totals: number[] = [];
    const keys = this.parts.slice(0, DEMO_THRESHOLD).map((p) => ({ j: p.index, x: this.parts.reduce((s, q) => (s + shareFor(q, p.index)) % VC_Q, 0n) }));
    for (let k = 0; k < DEMO_OPTIONS; k++) {
      const sum = multiply(this.ballots.map((b) => b[0]!.cts[k]!)), parts = keys.map((s) => partialOpen(s.j, s.x, sum, this.rng, `${VOTE_ID}:q1:${k}`));
      opened.push(parts); totals.push(combine(sum, parts, this.ballots.length)); yield;
    }
    this.record = { pubs, ballots: [...this.ballots], codes: [...this.codes], opened, totals };
    Object.assign(this.view, { codes: [...this.codes], totals, stage: "done" });
  }
  /** The Verify page: checks the visitor's own practice vote, or one with the sample voters only when they made none. */
  *verify(change: boolean): Generator<void> {
    this.view.checks = [];
    if (!this.record) { yield* this.open(); yield* this.count(); }
    const r = this.record!; this.view.checks = yield* checkRecord(change ? changeOne(r) : r); this.view.changed = change;
  }
  /** Runs one piece of work in small steps, drawing before it starts and when it is done. One piece at a time. */
  run(work: Generator<void>, draw: () => void): void {
    if (this.view.busy) return;
    const mine = this.view; mine.busy = true; draw();
    const step = (): void => { let end = false; try { end = !!work.next().done; } catch { end = true; } if (!end) { setTimeout(step, 0); return; } mine.busy = false; draw(); };
    setTimeout(step, 30);
  }
}
