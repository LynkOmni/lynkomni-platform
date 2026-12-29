/** LynkVote on a big screen (build section 13, row 68.14; ts/src/votestation.ts): a chamber that votes from its seats, results night and the
 *  key ceremony, with samples a person can play. Members' names, parties and figures are samples; the title is what the chair typed. */
import { LiveChamber, LiveSheets, vsKeys, vsNight } from "./votestation.js";
import type { VsSay } from "./votestation.js";
import { vsChamberHtml, vsKeysHtml, vsNightHtml } from "./votestationview.js";
import type { VsLook } from "./votestationview.js";

export type VwView = "chamber" | "night" | "keys";
const VW_NAMES = ["Ana", "Bo", "Cleo", "Dan", "Eve", "Finn", "Gita", "Hugo", "Ines"], VW_HEAD = "cy";
export class VoteWall {
  chamber: LiveChamber; sheets: LiveSheets; given = 0; private next = 0;
  constructor(private now: () => number) { this.chamber = new LiveChamber(VW_NAMES.map((name, i) => ({ id: String(i), name })), "0", 5, now); this.sheets = new LiveSheets([], VW_HEAD, now); }
  open(title: string, named: boolean): void { this.next = 0; for (let i = 0; i < 8; i++) this.chamber.seat(String(i), true); this.chamber.open("0", title, "simple", 60, named); }
  say(what: VsSay): void { if (this.chamber.say(String(this.next), what).ok) this.next = Math.min(7, this.next + 1); }
  close(): void { this.chamber.close("0"); }
  /** One more place finished its sheet; the third one has too few ballots to be shown alone. */
  arrive(): void {
    const n = this.sheets.sheets.length; if (n >= 6) return; const small = n === 2, rows = small ? [1, 1, 0] : [187 + n * 13, 154 + n * 9, 61 + n * 4], cast = rows.reduce((a, b) => a + b, small ? 0 : 9);
    const r = this.sheets.write(VW_HEAD, { place: `P${n + 1}`, letIn: cast, cast, rows: ["Lee", "Mora", "Okoro"].map((name, i) => ({ name, votes: rows[i]! })), blank: small ? 0 : 7, aside: small ? 0 : 2 }); if (r.id) this.sheets.finish(VW_HEAD, r.id);
  }
  part(): void { this.given = Math.min(5, this.given + 1); }
  html(v: VwView, title: string, L: VsLook): string { return v === "chamber" ? vsChamberHtml(this.chamber, L, this.now()) : v === "night" ? vsNightHtml(vsNight(this.sheets.sheets, 6), title, L) : vsKeysHtml(vsKeys(VW_NAMES.slice(0, 5).map((name, i) => ({ name, checks: i < this.given ? true : null })), 3), L); }
  /** The people beside the screen in this demo: the seats, a place that finishes, a trustee. */
  side(v: VwView, L: VsLook): string {
    const b = (act: string, word: string): string => `<button type="button" data-act="vw:${act}">${L.esc(L.t(word))}</button>`, m = this.chamber.live();
    return `<div class="tbtns">${v === "chamber" ? (m && !m.closed ? b("yes", "vs_yes") + b("no", "vs_no") + b("abstain", "vs_abstain") + b("close", "vs_end") : "") : v === "night" ? (this.sheets.sheets.length < 6 ? b("arrive", "vs_sheet") : "") : this.given < 5 ? b("part", "vs_part") : ""}</div>`;
  }
  act(a: string): boolean { if (!a.startsWith("vw:")) return false; const k = a.slice(3); if (k === "yes" || k === "no" || k === "abstain") this.say(k); else if (k === "close") this.close(); else if (k === "arrive") this.arrive(); else if (k === "part") this.part(); return true; }
  /** The review buttons. */
  sample(k: string, title: string): void {
    if (k.startsWith("chamber")) { this.open(title, k === "chamber-names"); const n = k === "chamber" ? 5 : 8; for (let i = 0; i < n; i++) this.say(i % 4 === 1 ? "no" : i === 6 ? "abstain" : "yes"); if (k !== "chamber") this.close(); }
    if (k.startsWith("night")) for (let i = 0; i < (k === "night-start" ? 0 : k === "night" ? 3 : 6); i++) this.arrive(); if (k.startsWith("keys")) this.given = k === "keys" ? 2 : 5;
  }
}
