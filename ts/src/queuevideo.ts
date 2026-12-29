/** Being served by video in LynkQueue (core/queue_video.py is the reference, contract/vectors/queuevideo.v1.json the cases). A person who joined
 *  on their own phone may ask for it where the section offers it; the ticket, the line and the place in it stay the same. At the call a room
 *  opens for exactly two, each with a code of their own that one device uses at a time. Never recorded, no word kept, over with the visit.
 *  Real video runs only through the partner signed for the country (ledger live_video); until then it is "Coming to your country soon." and a
 *  practice room here shows the steps and sends nothing. The two parts below are drawn into LynkQueue's own pages (ts/src/queuedesk.ts). */
import { noticeHtml } from "./errorbox.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export const QV_WAIT_S = 180, QV_BACK_S = 120, QV_WAYS: readonly string[] = ["smartphone"];
export type QvSide = "person" | "counter";
export type QvSays = "open" | "waiting" | "call_again" | "dropped" | "lost" | "over";
const qvEsc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export class QvRoom {
  over: number | null = null; private on = new Map<QvSide, string>(); private gone = new Map<QvSide, number>(); private seen = new Set<QvSide>(); private together: number | null = null; private s = 0;
  constructor(readonly ticket: string, private codes: ReadonlyMap<string, QvSide>, public opened: number) {}
  enter(code: string, device: string, now: number): "in" | "no" | "over" | "other_device" {
    const side = this.codes.get(code); if (!side) return "no"; if (this.over !== null) return "over"; if ((this.on.get(side) ?? device) !== device) return "other_device";
    if (!this.on.has(side)) { this.on.set(side, device); this.gone.delete(side); this.seen.add(side); if (this.on.size === 2) this.together = now; } return "in";
  }
  drop(side: QvSide, now: number): boolean {
    if (!this.on.has(side) || this.over !== null) return false; if (this.together !== null) { this.s += now - this.together; this.together = null; } this.on.delete(side); this.gone.set(side, now); return true;
  }
  has(side: QvSide): boolean { return this.on.has(side); }
  says(now: number): QvSays {
    if (this.over !== null) return "over"; if (this.on.has("person")) return "open"; if (this.seen.has("person")) return now - this.gone.get("person")! >= QV_BACK_S ? "lost" : "dropped"; return now - this.opened >= QV_WAIT_S ? "call_again" : "waiting";
  }
  /** Whole minutes both were there; a started one counts. */
  end(now: number): number { if (this.over === null) { for (const side of [...this.on.keys()]) this.drop(side, now); this.over = now; } return Math.ceil(this.s / 60); }
}
export class QvPlace {
  readonly sections = new Set<string>(); readonly asked = new Set<string>(); readonly rooms = new Map<string, QvRoom>();
  switch(section: string, on: boolean): null { if (on) this.sections.add(section); else this.sections.delete(section); return null; }
  ask(ticket: string, section: string, via: string, state: string, on = true): "video" | "in_person" | "too_late" | "no_phone" | "not_here" {
    if (state !== "waiting") return "too_late"; if (!on) { this.asked.delete(ticket); return "in_person"; } if (!QV_WAYS.includes(via)) return "no_phone"; if (!this.sections.has(section)) return "not_here"; this.asked.add(ticket); return "video";
  }
  /** At the call; a second call for the same ticket keeps its room. */
  called(ticket: string, section: string, codes: ReadonlyMap<string, QvSide>, now: number): QvRoom | null {
    if (!this.asked.has(ticket) || !this.sections.has(section)) return null; const r = this.rooms.get(ticket); if (r && r.over === null) { r.opened = now; return r; } const n = new QvRoom(ticket, codes, now); this.rooms.set(ticket, n); return n;
  }
  sent_on(ticket: string, section: string, now: number): "video" | "in_person" | "come_in" {
    this.rooms.get(ticket)?.end(now); if (!this.asked.has(ticket)) return "in_person"; if (this.sections.has(section)) return "video"; this.asked.delete(ticket); return "come_in";
  }
  done(ticket: string, now: number): number { this.asked.delete(ticket); return this.rooms.get(ticket)?.end(now) ?? 0; }
}

export interface QvTicket { id: string; section: string; via: string; state: string; calls: number }
export interface QvHost { t: Tf; now: () => number; /** The video partner is signed here, or this is the practice page. */ ready: () => boolean; find: (id: string) => QvTicket | undefined; may: () => boolean }
/** LynkQueue's two sides of it, on one device's queue. It follows the queue itself: it never calls, ends or moves a ticket. */
export class QueueVideo {
  readonly P = new QvPlace(); private last = new Map<string, { section: string; state: string; calls: number }>(); private come = new Set<string>();
  constructor(private h: QvHost) {}
  private e = (k: string, v?: Record<string, string | number>): string => qvEsc(this.h.t(k, v));
  private sec = (): number => Math.floor(this.h.now() / 1000);
  private btn = (act: string, key: string, main = false): string => `<div class="ph-row"><button type="button" class="${main ? "primary" : "ghost"} inline" data-act="qv:${act}">${this.e(key)}</button></div>`;
  /** What the queue did since the last look. */
  private follow(id: string): QvTicket | undefined {
    const k = this.h.find(id), w = this.last.get(id), now = this.sec(); if (!k) return undefined;
    if (w && w.section !== k.section && this.P.sent_on(id, k.section, now) === "come_in") this.come.add(id);
    if (k.state === "called" && (w?.state !== "called" || w.calls !== k.calls)) this.P.called(id, k.section, new Map([[`${id}:p`, "person"], [`${id}:c`, "counter"]]), now);
    if (k.state !== "waiting" && k.state !== "called") this.P.done(id, now); this.last.set(id, { section: k.section, state: k.state, calls: k.calls }); return k;
  }
  /** On the person's phone, under the ticket. */
  phoneHtml(id: string): string {
    const k = this.follow(id); if (!k) return ""; const r = this.P.rooms.get(id), says = r?.says(this.sec());
    if (this.come.has(id) && (k.state === "waiting" || k.state === "called")) return `<p class="notice" role="status">${this.e("qv_come_in")}</p>`;
    if (k.state === "called" && r && says !== "over") return `<div class="ph-card card" data-item="queue_video">${r.has("person") ? `<p class="ok" role="status">${this.e("qv_open")}</p>${this.btn(`drop:${id}`, "qv_away")}` : `${says === "dropped" || says === "lost" ? noticeHtml(this.h.t, { level: "warning", text: this.h.t("qv_dropped") }) : ""}${this.btn(`join:${id}`, "qv_join", true)}`}<p class="sub">${this.e("qv_private")}</p></div>`;
    if (k.state !== "waiting" || !this.P.sections.has(k.section) || !QV_WAYS.includes(k.via)) return ""; if (!this.h.ready()) return `<p class="notice" role="status">${this.e("qv_ask")}: ${this.e("coming_soon")}</p>`;
    return this.P.asked.has(id) ? `<p class="notice" role="status">${this.e("qv_stay")}</p>${this.btn(`off:${id}`, "qv_in_person")}` : this.btn(`on:${id}`, "qv_ask");
  }
  /** At the counter, under the ticket being served. */
  counterHtml(id: string | null): string {
    const k = id ? this.follow(id) : undefined, r = k ? this.P.rooms.get(k.id) : undefined; if (!k || !r || k.state !== "called") return ""; if (!r.has("counter")) r.enter(`${k.id}:c`, "counter", this.sec());
    const s = r.says(this.sec()); return `<div class="ph-card card" data-item="queue_video"><strong>${this.e("qv_by")}</strong><p class="${s === "open" ? "ok" : "sub"}" role="status">${this.e(s === "open" ? "qv_open" : "qv_waiting")}</p><p class="sub">${this.e("qv_private")}</p></div>`;
  }
  /** The manager's switch for each section. */
  setupHtml(list: readonly { code: string; name: string }[]): string {
    const off = this.h.may() ? "" : ` disabled data-why="${this.e("fd_ask_manager")}"`;
    return `<div class="card ph-card" data-item="queue_video_setup"><h2>${this.e("qv_by")}</h2>${this.h.ready() ? "" : `<p class="notice">${this.e("coming_soon")}</p>`}${list.map((s) => { const on = this.P.sections.has(s.code); return `<button type="button" class="ph-toggle" data-act="qv:sec:${qvEsc(s.code)}" aria-pressed="${on}"${off}><span>${qvEsc(s.name)}</span><strong>${this.e(on ? "ppl_on" : "ppl_off")}</strong></button>`; }).join("")}<p class="sub">${this.e("qv_private")}</p></div>`;
  }
  act(a: string): boolean {
    if (!a.startsWith("qv:")) return false; const [, what, id = ""] = a.split(":"), k = what === "sec" ? undefined : this.follow(id), r = this.P.rooms.get(id);
    if (what === "sec") { if (this.h.may()) this.P.switch(id, !this.P.sections.has(id)); } else if (!k) return true;
    else if (what === "on") { if (this.h.ready()) this.P.ask(id, k.section, k.via, k.state); } else if (what === "off") this.P.ask(id, k.section, k.via, k.state, false);
    else if (what === "join") r?.enter(`${id}:p`, "phone", this.sec()); else if (what === "drop") r?.drop("person", this.sec()); return true;
  }
}
