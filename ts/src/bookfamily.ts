/** A layout that its maker sent to the family (section 8; LL piece 2, F5 and E12; blueprint 64.12.12): whoever has the link sees one or two layouts without an account and
 *  without a guest's name, chooses one and may change it while the link lasts. Under a layout of the Free tier stands "Made with LynkLayout" with Make Yours, a copy without
 *  guests. The cloud's side is services/saved_layouts.py look() and vote(). Words bc_y_ (web/bookcust). */
import { MpPart } from "./bookmore.js";
import type { MpAsked, MpHost } from "./bookmore.js";
import { pdMini } from "./plandraw.js";
import { skeletonHtml } from "./placeholder.js";
import { PlacePlan, ppShared } from "./placeplan.js";

interface FyState { at: "list"; id: string; why: string; did: string; open: string }
/** What the cloud gives for a link: the layouts as everybody may see them, the votes so far and when it ends. */
export interface FyLook { layouts: PlacePlan[]; votes: number[]; until: number; made_with: boolean }
export class FamilyPart extends MpPart<FyState> {
  S: FyState = { at: "list", id: "", why: "", did: "", open: "" }; look: FyLook | null = null; mine: number | null = null; copy = false;
  constructor(h: MpHost) { super(h, ["layout"]); }
  /** The sample: one garden party with round tables and the same party with long ones. */
  private party(name: string, per: number, long: boolean): PlacePlan {
    const P = new PlacePlan(); P.add("thing", 0, 0, { what: "stage", w: 320, h: 80 }); P.add("thing", 0, 160, { what: "dance", w: 260, h: 160 }); const across = long ? 3 : 4, n = Math.ceil(96 / per);
    for (let i = 0; i < n; i++) { const c = i % across, r = Math.floor(i / across); P.add("table", (c - (across - 1) / 2) * (long ? 360 : 240), 380 + r * 230, { name: this.num(i + 1), chairs: per, shape: long ? "long" : "round" }); } P.title_all(name); return PlacePlan.from(ppShared(JSON.stringify(P.b)));
  }
  private asking = false;
  private get door() { return this.h.family ?? null; }
  /** The cloud's answer; without a connection the page keeps what it has and says so. */
  private async ask(op: "look" | "vote", a: Record<string, unknown> = {}): Promise<boolean> {
    const D = this.door!; this.asking = true; try { const r = await D.ask(op, { code: D.code, ...a }); this.look = r.ok ? { layouts: (r["layouts"] as object[]).map((b) => PlacePlan.from(JSON.stringify(b))), votes: r["votes"] as number[], until: r["until"] as number, made_with: r["made_with"] === true } : null; return r.ok; } catch { return false; } finally { this.asking = false; D.after(); }
  }
  start(): void { if (this.door) { this.S = { at: "list", id: "", why: "", did: "", open: "" }; void this.ask("look"); return; } this.S = { at: "list", id: "", why: "", did: "", open: "" }; this.mine = null; this.copy = false; this.look = { layouts: [this.party("Garden Party A", 8, false), this.party("Garden Party B", 12, true)], votes: [2, 1], until: this.h.now() + 21 * 86400, made_with: true }; }
  html(): string {
    const L = this.look; if (!L && this.asking) return `${this.head(this.t("bc_y_h"))}<div data-wait-area>${skeletonHtml("cards", this.t("loading"))}</div>`; if (!L && !this.h.online()) return `${this.head(this.t("bc_y_h"))}${this.info(this.t("bc_offline"))}`; if (!L || this.h.now() >= L.until) return `${this.head(this.t("bc_y_h"))}${this.info(this.t("bc_y_over"), "warning", { how: this.t("bc_y_over_how") })}`;
    const two = L.layouts.length > 1, one = (P: PlacePlan, i: number): string => { const on = this.mine === i; return `<div><div class="pp-pic pp-large">${pdMini(P, { t: this.t, esc: (s) => this.e(s), num: (n) => this.num(n) })}</div><div><strong data-names="off">${this.e(P.name || this.num(i + 1))}</strong><p class="bc-sub">${this.e(this.t("pp_n_places", { n: this.num(P.totals().places) }))}${two ? `<br>${this.e(this.t("bc_m_votes", { n: this.num(L.votes[i]! + (on && !this.door ? 1 : 0)) }))}` : ""}</p>${two ? `<button type="button" class="${on ? "primary" : "secondary"}" data-act="mp:like:${i}" aria-pressed="${on}"${this.h.online() ? "" : ` disabled data-why="${this.e(this.t("bc_offline"))}"`}>${on ? this.k.icon("ui-check") : ""}<span>${this.e(this.t(on ? "bc_y_mine" : "bc_y_pick"))}</span></button>` : ""}</div></div>`; };
    return `${this.head(this.t("bc_y_h"))}${this.sub(this.t("bc_y_how"))}<div class="pp-cards pp-two">${L.layouts.map(one).join("")}</div>${this.mine === null ? "" : this.info(this.t("bc_y_change", { day: this.date(new Date(L.until * 1000).toISOString().slice(0, 10)) }), "success")}${!L.made_with ? "" : `<section class="bc-ask">${this.h2(this.t("bc_y_made"))}${this.copy ? this.info(this.t("bc_y_make_how"), "success") : this.acts(this.btn("make", this.t("bc_y_make"), "secondary", false))}</section>`}`;
  }
  act(a: string): MpAsked { const L = this.look; if (a === "back") return { do: "home" }; if (a.startsWith("like:") && L && this.h.online() && this.h.now() < L.until) { const n = Number(a.slice(5)); if (this.door) { if (!this.asking) void this.ask("vote", { who: this.door.who, n }).then((ok) => { if (ok) { this.mine = n; this.door!.after(); } }); return null; } this.mine = n; } if (a === "make") this.copy = true; return null; }
  input(): void { /* nothing is typed here */ }
  protected booked(): boolean { return false; }
  sample(k: string): MpAsked { this.start(); if (k === "layout_mine") this.mine = 1; if (k === "layout_make") { this.mine = 0; this.copy = true; } if (k === "layout_one") this.look!.layouts.length = 1; if (k === "layout_over") this.look!.until = 0; return null; }
}
