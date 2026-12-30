/** What opens when a person follows a LynkMap link somebody sent them (MAP; the leader's options, 29 December 2026): a place with its
 *  landmark and photo of the gate, a list to vote on, add to and write a note in, or where a person is for as long as they share it. A link
 *  that has ended shows nothing of what was behind it. Whatever the guest does goes to the cloud at once; nothing is shown as done before.
 *  Rules: catalog/map.v1.json opened; the cloud is services/map_cloud.py open_any. Words: web/map (mp_op_). */
import { MAP_REG } from "./map.generated.js";
import type { LocPlace } from "./location.js";
import { pictureHtml } from "./placeholder.js";

export interface MoNote { id: string; by: string; text: string; mine?: boolean }
export interface MoItem { item: string; name: string; at: LocPlace; landmark?: string; by?: string | null; votes: number; /** This person voted for it. */ voted?: boolean; notes?: readonly MoNote[] }
export type MoThing = { kind: "place"; name: string; at: LocPlace; landmark: string; photo?: string } | { kind: "list"; name: string; ends: number; may_add: boolean; /** It is this person's own list. */ own?: boolean; places: readonly MoItem[] } | { kind: "person"; name: string; at: LocPlace | null; t: number; ends: number };
export type MoAsk = { op: "vote"; item: string; on: boolean } | { op: "add"; name: string; at: LocPlace } | { op: "note"; item: string; text: string } | { op: "off"; id: string };
/** Empty when a note may be sent, else why not: a note is for the people of the list, never a way to pass a contact to strangers. */
export function moNote(text: string): "" | "long" | "contact" { const x = text.trim(); return x.length > MAP_REG.opened.note_max ? "long" : /@|https?:|www\.|(?:\d[\s().-]?){7,}/i.test(x.normalize("NFKC")) ? "contact" : ""; }

export interface MoHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number) => string; day: (t: number) => string; ago: (s: number) => string; now: () => number; typed: Record<string, string>;
  btn: (act: string, text: string, o?: { main?: boolean; on?: boolean }) => string; field: (id: string, label: string, hint: string) => string;
  /** What is behind a code; null when it has ended. Throws without internet. */ open: (code: string) => Promise<MoThing | null>; /** Asks the cloud; the thing as it is now, or null when it was refused. */ ask: (code: string, a: MoAsk) => Promise<MoThing | null>;
  show: (pts: readonly LocPlace[]) => void; chosen: () => { name: string; at: LocPlace } | null; keep: (name: string, places: readonly { name: string; at: LocPlace; landmark: string }[]) => boolean; again: () => void;
}
export class MapOpened {
  thing: MoThing | null = null; state: "" | "wait" | "gone" | "offline" | "here" = ""; private code = ""; private said = ""; private note_at = "";
  constructor(private h: MoHost) {}
  private X = (k: string, v?: Record<string, string | number>): string => this.h.esc(this.h.t(k, v));
  static ok(code: string): boolean { return /^[\w-]{16,64}$/.test(code); }
  async start(code: string): Promise<void> {
    this.code = code; this.said = ""; this.state = "wait"; this.thing = null; this.h.again();
    try { this.thing = await this.h.open(code); this.state = this.thing ? "here" : "gone"; } catch { this.state = "offline"; } this.show(); this.h.again();
  }
  close(): void { this.state = ""; this.thing = null; this.code = ""; this.said = ""; }
  private show(): void { const x = this.thing; if (x) this.h.show(this.points()); }
  points(): LocPlace[] { const x = this.thing; return !x ? [] : x.kind === "list" ? x.places.map((p) => p.at) : x.at ? [x.at] : []; }
  html(): string {
    const x = this.thing, back = `<div class="mp-row">${this.h.btn("op-close", this.h.t("mp_v_back"))}</div>`; if (!this.state) return ""; if (this.state === "wait") return `<div id="mpOpened" data-wait-area data-shape="record" role="status">${this.X("loading")}</div>`;
    if (!x) return `<section id="mpOpened"><p role="status" class="mp-said">${this.X(this.state === "gone" ? "mp_op_gone" : "mp_op_offline")}</p>${this.state === "offline" ? `<div class="mp-row">${this.h.btn("op-again", this.h.t("action_retry"), { main: true })}</div>` : ""}${back}</section>`;
    const said = this.said ? `<p role="status" class="mp-said">${this.h.esc(this.said)}</p>` : "";
    if (x.kind === "place") return `<section id="mpOpened"><p class="mp-sub">${this.X("mp_op_place")}</p><h2>${this.h.esc(x.name)}</h2><p>${this.h.esc(x.landmark)}</p>${x.photo ? pictureHtml(x.photo, this.h.t("mp_ph_of", { name: x.name }), "4 / 3") : ""}${said}<div class="mp-row">${this.h.btn("op-go", this.h.t("mp_go_here"), { main: true })}${this.h.btn("op-keep", this.h.t("mp_save"))}</div>${back}</section>`;
    if (x.kind === "person") return `<section id="mpOpened"><h2>${this.X("mp_op_who", { name: x.name })}</h2>${x.at ? `<p role="status">${this.X("mp_op_seen", { time: this.h.ago(Math.max(0, this.h.now() - x.t)) })}</p>` : ""}<p class="mp-sub">${this.X("mp_op_until", { time: this.h.day(x.ends) })}</p>${x.at ? `<div class="mp-row">${this.h.btn("op-go", this.h.t("mp_go_here"), { main: true })}${this.h.btn("op-again", this.h.t("mp_op_look"))}</div>` : ""}${back}</section>`;
    const item = (p: MoItem): string => `<li class="mp-rv"><button type="button" class="mp-opt" data-act="map:op-at:${this.h.esc(p.item)}"><span>${this.h.esc(p.name)}<small>${this.h.esc([p.landmark, p.by].filter(Boolean).join(" · "))}</small></span></button>${(p.notes ?? []).map((n) => `<p class="mp-sub" dir="auto"><b>${this.h.esc(n.by)}</b>: ${this.h.esc(n.text)}</p>${x.own && !n.mine ? `<div class="mp-row">${this.h.btn(`op-off:${n.id}`, this.h.t("mp_k_remove"))}</div>` : ""}`).join("")}${this.note_at === p.item ? `${this.h.field("op-note", this.h.t("mp_op_note"), this.h.t("mp_op_note_x"))}<div class="mp-row">${this.h.btn(`op-say:${p.item}`, this.h.t("mp_ca_send"), { main: true })}${this.h.btn("op-write:", this.h.t("mp_v_back"))}</div>` : `<div class="mp-row"><button type="button" data-act="map:op-vote:${this.h.esc(p.item)}" aria-pressed="${!!p.voted}" aria-label="${this.X("mp_ca_vote")}: ${this.h.esc(p.name)}">♥ ${this.h.num(p.votes)}</button>${this.h.btn(`op-write:${p.item}`, this.h.t("mp_l_note"))}</div>`}</li>`;
    return `<section id="mpOpened"><p class="mp-sub">${this.X("mp_op_list")}</p><h2>${this.h.esc(x.name)}</h2><p class="mp-sub">${this.X("mp_op_until", { time: this.h.day(x.ends) })}</p>${said}<ul class="mp-plain" data-order="fixed" data-why="steps">${x.places.map(item).join("")}</ul>${x.may_add ? `<p class="mp-sub">${this.X("mp_op_tap")}</p>` : ""}<div class="mp-row">${this.h.btn("op-keep", this.h.t("mp_op_keep"), { main: true })}</div>${back}</section>`;
  }
  /** On the card of a place a guest tapped: it can join the open list. */
  addHtml(name: string): string { const x = this.thing; return x?.kind === "list" && x.may_add ? `<section id="mpJoin">${this.said ? `<p role="status" class="mp-said">${this.h.esc(this.said)}</p>` : ""}${/\p{L}/u.test(name) ? "" : this.h.field("op-name", this.h.t("mp_name"), this.h.t("mp_name_x"))}<div class="mp-row">${this.h.btn("op-add", this.h.t("mp_op_addto", { name: x.name }))}</div></section>` : ""; }
  private async ask(a: MoAsk): Promise<void> {
    try { const x = await this.h.ask(this.code, a); if (x) { this.thing = x; this.said = ""; } else this.said = this.h.t("mp_op_no"); } catch { this.said = this.h.t("mp_op_offline"); } this.h.again();
  }
  /** k without its "op-". A place to go to is given back. */
  act(k: string, v: string): { name: string; at: LocPlace } | null {
    const x = this.thing, T = this.h.typed; this.said = "";
    if (k === "close") this.close(); else if (k === "again") void this.start(this.code); else if (k === "write") { this.note_at = v; delete T["op-note"]; }
    else if (k === "go" && x && x.kind !== "list" && x.at) return { name: x.name, at: x.at };
    else if (k === "at" && x?.kind === "list") { const p = x.places.find((q) => q.item === v); if (p) return { name: p.name, at: p.at }; }
    else if (k === "keep" && x && x.kind !== "person") { const ok = this.h.keep(x.kind === "list" ? x.name : "", x.kind === "list" ? x.places.map((p) => ({ name: p.name, at: p.at, landmark: p.landmark ?? "" })) : [{ name: x.name, at: x.at, landmark: x.landmark }]); this.said = this.h.t(ok ? "mp_op_kept" : "mp_name_used"); }
    else if (k === "vote" && x?.kind === "list") { const p = x.places.find((q) => q.item === v); if (p) void this.ask({ op: "vote", item: v, on: !p.voted }); }
    else if (k === "add" && x?.kind === "list" && x.may_add) { const c = this.h.chosen(), n = (T["op-name"] ?? "").trim() || c?.name || ""; if (!c || !n) this.said = this.h.t("mp_k_e_person"); else { delete T["op-name"]; void this.ask({ op: "add", name: n.slice(0, MAP_REG.places.name_max), at: c.at }); } }
    else if (k === "off") void this.ask({ op: "off", id: v });
    else if (k === "say") { const n = (T["op-note"] ?? "").trim(), why = moNote(n); if (why) this.said = this.h.t(why === "long" ? "mp_op_long" : "mp_op_contact"); else { this.note_at = ""; delete T["op-note"]; void this.ask({ op: "note", item: v, text: n }); } }
    return null;
  }
}
