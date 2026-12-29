/** LynkKiosk as a voting booth and for the result sheet (build section 13, row 68.14): the pass, the ballot of ts/src/voteview.ts locked on the
 *  kiosk itself, the printed receipt, and the sheet the agents sign. Nothing of a voter stays when the booth is free again. The people, the
 *  names on the ballot and the figures here are samples. */
import { jointKey, publicBallot, seededRng, trackingCode, trusteePart } from "./votecrypto.js";
import type { LockedContest } from "./votecrypto.js";
import { noticeHtml } from "./errorbox.js";
import { vsEnter, vsForm, vsHelperHtml, vsPassHtml, vsSheetAct, vsSheetHtml, vsSignForm } from "./votestationview.js";
import type { VsLook } from "./votestationview.js";
import { LivePollingPlace, LiveSheets } from "./votestation.js";
import { vtBallotHtml, vtReviewHtml, vtSecondHtml } from "./voteview.js";
import type { VtBallotView, VtLook } from "./voteview.js";
import { LivePaperTable } from "./votepaper.js";
import type { PbScan } from "./votepaper.js";
import { pbAct, pbForm, pbInput, pbTableHtml } from "./votepaperview.js";
import { vvLockedWith, vvLook, vvOrder, vvReadTest, vvSeed } from "./votevoter.js";

export type VbView = "pass" | "ballot" | "review" | "read" | "done";
const VB_ID = "sample-vote", VB_PEOPLE = ["Lee", "Mora", "Okoro"], VB_HEAD = "cy";
const vbContest = { id: "main", options: 3, values: [0, 1], totals: [0, 1] };
export interface VbPort { now: () => number; pick: (below: number) => number; draw: () => void; emit: (type: "BallotCast" | "BallotChallenged") => void }

export class VoteBooth {
  view: VbView = "pass"; picked: number[] = []; tried = false; large = false; busy = false; receipt = ""; fresh: { ref: string; pass: string } | null = null;
  P: LivePollingPlace; S: LiveSheets; form = vsForm(); sign = vsSignForm(); agents = ["Blue", "Gold", "Green"].map((party) => ({ id: party.toLowerCase(), party }));
  voters = ["Ana", "Bo", "Cleo", "Dan"].map((name, i) => ({ ref: String(i + 1), name }));
  private key: bigint | null = null; private seed = vvSeed(); private head = ""; private back: number[] | null = null; private n = 0;
  constructor(private p: VbPort, place: string) {
    this.P = new LivePollingPlace(place, this.voters.map((v) => v.ref), { helpers: ["ana", "bo"], head: VB_HEAD }, p.now, p.pick, String(p.pick(2 ** 31))); this.S = new LiveSheets(this.agents, VB_HEAD, p.now);
  }
  private joint(): bigint { return (this.key ??= jointKey([1, 2, 3].map((i) => trusteePart(i, 2, seededRng(`sample-${i}`), VB_ID).public))); }
  /** The booth is free again: the seed, the choice and the receipt are gone. */
  clear(): void { this.n += 1; this.view = "pass"; this.picked = []; this.tried = this.large = this.busy = false; this.receipt = ""; this.back = null; this.seed = vvSeed(); this.form = vsForm(); }
  private ballot(title: string): VtBallotView { return { title, from: this.P.place, ballot: "choose", choices: VB_PEOPLE.map((name) => ({ name })), order: vvOrder(["a", "b", "c"], this.seed), picked: this.picked, given: {}, top: 1, points: 1, look: vvLook("choose", 3, this.picked, { blank: true }), tried: this.tried, large: this.large }; }
  private lock(then: (b: LockedContest[], seed: string) => void): void {
    const values = vvLook("choose", 3, this.picked, { blank: true }).values; if (!values || this.busy) return; this.busy = true; const visit = this.n;
    setTimeout(() => { if (visit !== this.n) return; const seed = vvSeed(), b = publicBallot(vvLockedWith(seed, this.joint(), VB_ID, [vbContest], [values])); this.busy = false; then(b, seed); this.p.draw(); }, 60);
  }
  act(a: string): boolean {
    if (a === "vs:enter") { if (vsEnter(this.P, this.form)) { this.view = "ballot"; this.picked = []; } return true; }
    const m = /^vt:(\w+)(?::(\w+))?$/.exec(a); if (!m || this.view === "pass" || this.busy) return a.startsWith("vt:"); const [, k = "", v = ""] = m;
    if (k === "pick") this.picked = [Number(v)]; else if (k === "large") this.large = !this.large; else if (k === "go" && (v === "review" || v === "ballot")) { this.tried = true; if (v === "ballot" || !vvLook("choose", 3, this.picked, { blank: true }).stop) this.view = v; }
    else if (k === "fresh") { this.view = "ballot"; this.picked = []; this.back = null; }
    else if (k === "cast") this.lock((b) => { this.receipt = trackingCode(this.head, VB_ID, b); this.head = this.receipt; this.P.done("cast"); this.picked = []; this.view = "done"; this.p.emit("BallotCast"); });
    else if (k === "test") this.lock((b, seed) => { this.back = vvReadTest(seed, this.joint(), [vbContest], b)?.[0] ?? null; this.P.done("aside"); this.view = "read"; this.p.emit("BallotChallenged"); });
    return true;
  }
  input(k: string, v: string): boolean { if (k === "vs:pass") this.form.typed = v.slice(0, 12); else if (k === "vs:why") this.sign.reason = v.slice(0, 200); else return false; return true; }
  html(L: VsLook, V: VtLook, title: string): string {
    const { t, esc } = L; if (this.view === "pass") return vsPassHtml(this.P, this.form, L, this.p.now()); const b = this.ballot(title);
    if (this.view === "ballot") return vtBallotHtml(b, V); if (this.view === "review") return vtReviewHtml(b, V, this.busy); if (this.view === "read") return vtSecondHtml({ title, ballot: "choose", choices: b.choices, read: this.back }, V);
    return `<div class="th vs"><h3>${esc(t("vt_voted"))}</h3>${noticeHtml(t, { level: "success", text: t("vt_done") })}<p><strong>${esc(t("vt_receipt"))}</strong></p><p class="vs-receipt"><bdi dir="ltr">${esc(this.receipt.replace(/(.{8})/g, "$1 ").trim())}</bdi></p><p class="note">${esc(t("vt_receipt_note"))}</p></div>`;
  }
  /** What the kiosk prints: the receipt, never the choice. */
  slip(t: VsLook["t"]): string[] | null { return this.view === "done" ? [t("vt_receipt"), this.receipt.replace(/(.{8})/g, "$1 ").trim(), t("vt_receipt_note")] : null; }
  /** A right pass typed in the booth, for the review buttons. */
  sample(k: string): void {
    this.clear(); if (k.startsWith("sheet")) { this.sheet(); if (k === "sheet") return; this.sheetAct("vs:party:blue"); this.sheetAct("vs:sign:blue"); this.sheetAct("vs:party:gold"); if (k === "sheet-no") { this.sheetAct("vs:no:gold"); return; } this.sheetAct("vs:sign:gold"); this.sheetAct("vs:party:green"); this.sheetAct("vs:sign:green"); this.sheetAct("vs:finish"); return; }
    if (k === "booth") return; if (k === "booth-closed") { this.P.close(VB_HEAD); return; } if (k === "booth-wrong" || k === "booth-pause") { for (let i = 0; i < (k === "booth-pause" ? 5 : 1); i++) { this.form.typed = "111111"; vsEnter(this.P, this.form); } return; }
    this.form.typed = this.P.admit("ana", "4").pass ?? ""; this.act("vs:enter"); if (k === "booth-ballot") return; if (k === "booth-none") { this.act("vt:go:review"); return; } this.act("vt:pick:1"); this.act("vt:go:review"); if (k === "booth-read") this.act("vt:test"); if (k === "booth-done") this.act("vt:cast");
  }
  helper(L: VsLook): string { return vsHelperHtml(this.P, this.voters, this.fresh, L); }
  helperAct(a: string): boolean { const m = /^vs:admit:(\w+)$/.exec(a); if (!m) return false; const r = this.P.admit("ana", m[1]!); this.fresh = r.pass ? { ref: m[1]!, pass: r.pass } : null; return true; }
  // ---- the paper table, for the people of this place
  private T: LivePaperTable | null = null; paperForm = pbForm(); private heap: PbScan[] = []; private kept = new Map<string, LockedContest[]>();
  /** Six papers of this place; the third has two marks. */
  private table(): LivePaperTable {
    if (this.T) return this.T; const one = (i: number, sure = 99): PbScan => ({ marks: [i], sure }); this.heap = [one(0), one(1), { marks: [0, 1], sure: 98 }, one(0), one(2), one(1)]; this.paperForm = pbForm();
    this.T = new LivePaperTable("choose", 3, { blank: true }, { scan: () => this.heap.shift() ?? null, lock: (values) => { const seed = vvSeed(); this.kept.set(seed, publicBallot(vvLockedWith(seed, this.joint(), VB_ID, [vbContest], [values]))); return seed; }, opens: (seed) => vvReadTest(seed, this.joint(), [vbContest], this.kept.get(seed) ?? [])?.[0] ?? null }); this.T.given = 7; this.T.back = 1; return this.T;
  }
  paperHtml(L: VsLook): string { return pbTableHtml(this.table(), this.paperForm, VB_PEOPLE, L); }
  paperAct(a: string): boolean { return pbAct(a, this.table(), this.paperForm, 3); }
  paperInput(k: string, v: string): boolean { return pbInput(this.paperForm, k, v); }
  paperSample(k: string): void {
    this.T = null; this.kept.clear(); const T = this.table(), f = this.paperForm, say = (...xs: string[]): void => { for (const x of xs) { this.paperAct(`pb:pick:${x}`); this.paperAct("pb:say"); } }; if (k === "paper") return;
    if (k === "paper-count") { f.count = "0"; this.paperAct("pb:start"); return; } f.count = k === "paper-differs" ? "7" : "6"; this.paperAct("pb:start"); if (k === "paper-run") return; this.paperAct("pb:run"); if (k === "paper-look") return; say("too_many"); if (k === "paper-third") { say("0"); return; } say("too_many"); if (k === "paper-done" || k === "paper-differs") return;
    this.paperAct("pb:check"); if (k === "paper-check") return; f.number = k === "paper-number" ? "123" : "4718 2931"; this.paperAct("pb:draw"); if (k === "paper-number" || k === "paper-read") return;
    const right: Record<string, string> = { "1|1": "0", "1|2": "1", "1|4": "0", "1|5": "2", "1|6": "1" }; for (let id = T.todo()[0], i = 0; id && i < 9; id = T.todo()[0], i++) { const x = k === "paper-wrong" && i === 0 ? "2" : right[id] ?? "0"; say(x, x); if (k === "paper-wrong") return; }
  }
  /** The sample sheet of this place: 412 ballots from 412 voters. */
  sheet(): void { this.S.write(VB_HEAD, { place: this.P.place, letIn: 412, cast: 412, rows: [{ name: "Lee", votes: 187 }, { name: "Mora", votes: 154 }, { name: "Okoro", votes: 61 }], blank: 7, aside: 3 }); }
  sheetHtml(L: VsLook): string { const s = this.S.sheets.at(-1); return s ? vsSheetHtml(this.S, s, this.agents, this.sign, L) : ""; }
  sheetAct(a: string): boolean { const s = this.S.sheets.at(-1); return !!s && vsSheetAct(a, this.S, s, this.sign, VB_HEAD); }
}
