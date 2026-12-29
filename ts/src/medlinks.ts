/** The page of connections of a health place (MED, blueprint section 121; services/health_links.py is the cloud's side): what LynkBooking,
 *  LynkHR and LynkStock may tell it, and which of their things is which of ours. Only the owner switches a connection. Nothing is matched
 *  by itself and nothing is guessed. The list belongs to the person signed in: gone at Lock and for the next person. */
import { noticeHtml } from "./errorbox.js";
import { medMinuteDraw } from "./medalert.js";

export type MedLinkKind = "booking_place" | "staff" | "item" | "customer";
export interface MedLinkOpen { kind: MedLinkKind; theirs: string; name: string | null; seen: number; n: number; starts: number | null }
export interface MedLinkDone { kind: MedLinkKind; theirs: string; name: string | null; ours: string | null }
export interface MedLinksPage { links: { id: string; on: boolean }[]; may_switch: boolean; open: MedLinkOpen[]; done: MedLinkDone[] }
export interface MedLinksDoor {
  overview(by: string): Promise<MedLinksPage>; pair(by: string, kind: MedLinkKind, theirs: string, ours: string): Promise<void>;
  notOurs(by: string, kind: MedLinkKind, theirs: string): Promise<void>; unpair(by: string, kind: MedLinkKind, theirs: string): Promise<void>; switch(by: string, link: string, on: boolean): Promise<void>;
}

const HL_MAY: Readonly<Record<string, readonly MedLinkKind[]>> = { owner: ["booking_place", "staff", "item", "customer"], clinical_lead: ["booking_place", "staff", "item", "customer"], pharmacist: ["item"], reception: ["customer"], nurse: ["customer"], doctor: ["customer"] };
/** A stand-in for the cloud in demos and tests: the same answers as services/health_links.py, in memory only. */
export class MedSandLinks implements MedLinksDoor {
  readonly on: Record<string, boolean> = { "booking-health": true, "hr-health": true, "stock-health": true };
  constructor(private readonly role: (by: string) => string | null, public open: MedLinkOpen[] = [], public done: MedLinkDone[] = []) {}
  private may(by: string, kind?: MedLinkKind): readonly MedLinkKind[] { const k = HL_MAY[this.role(by) ?? ""] ?? []; if (!k.length || (kind && !k.includes(kind))) throw new Error("role"); return k; }
  async overview(by: string): Promise<MedLinksPage> {
    const k = this.may(by); return { links: Object.entries(this.on).map(([id, on]) => ({ id, on })), may_switch: this.role(by) === "owner", open: this.open.filter((x) => k.includes(x.kind)), done: this.done.filter((x) => k.includes(x.kind)) };
  }
  private end(kind: MedLinkKind, theirs: string, ours: string | null): void {
    const x = this.open.find((y) => y.kind === kind && y.theirs === theirs), old = this.done.find((y) => y.kind === kind && y.theirs === theirs);
    this.open = this.open.filter((y) => y !== x); this.done = [...this.done.filter((y) => y !== old), { kind, theirs, name: x?.name ?? old?.name ?? null, ours }];
  }
  async pair(by: string, kind: MedLinkKind, theirs: string, ours: string): Promise<void> { this.may(by, kind); if (kind !== "booking_place" && !ours.trim()) throw new Error("which"); this.end(kind, theirs, ours); }
  async notOurs(by: string, kind: MedLinkKind, theirs: string): Promise<void> { this.may(by, kind); if (kind === "customer") throw new Error("kind"); this.end(kind, theirs, null); }
  async unpair(by: string, kind: MedLinkKind, theirs: string): Promise<void> { this.may(by, kind); this.done = this.done.filter((y) => y.kind !== kind || y.theirs !== theirs); }
  async switch(by: string, link: string, on: boolean): Promise<void> { if (this.role(by) !== "owner" || !(link in this.on)) throw new Error("role"); this.on[link] = on; }
}

export interface MedLinksHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (x: string) => string; num: (n: number) => string; date: (seconds: number) => string; moment: (seconds: number) => string;
  me: () => string; open: () => boolean; hidden: () => boolean; online: () => boolean; screen: () => HTMLElement | null; draw: () => void;
  /** Our own colleagues, medicines or people to choose from, and how one of them is called. */
  ours: (kind: MedLinkKind) => { id: string; label: string }[]; f: () => Record<string, string>; saved: (text: string) => void;
}
const HL_LINK: Readonly<Record<string, string>> = { "booking-health": "hl_booking", "hr-health": "hl_hr", "stock-health": "hl_stock" };
const HL_ASK: Readonly<Record<MedLinkKind, string>> = { booking_place: "hl_ask_place", staff: "hl_ask_staff", item: "hl_ask_item", customer: "hl_ask_customer" };
const HL_KIND: readonly MedLinkKind[] = ["customer", "booking_place", "staff", "item"];

export class MedLinksView {
  private page: MedLinksPage | null = null; private who = ""; private asked = 0; private turn = 0; private need = ""; private off = false;
  constructor(private readonly h: MedLinksHost, private door: MedLinksDoor) {}
  use(d: MedLinksDoor): void { this.door = d; this.clear(); }
  clear(): void { this.turn++; this.page = null; this.who = ""; this.asked = 0; this.need = ""; this.off = false; for (const k of Object.keys(this.h.f())) if (k.startsWith("hl_")) delete this.h.f()[k]; }
  private mine(): MedLinksPage | null { return this.h.open() && !this.h.hidden() && this.who === this.h.me() ? this.page : null; }
  tab(): string { const n = this.mine()?.open.length ?? 0; return `${this.h.t("hl_tab")}${n ? ` · ${this.h.num(n)}` : ""}`; }
  /** With the page's clock: read when somebody signs in who may see it, and each minute after. */
  tick(now: number, may: boolean): void {
    const h = this.h, me = h.open() && !h.hidden() && may ? h.me() : ""; if (me !== this.who) { this.clear(); this.who = me; }
    if (!me || !h.online() || now - this.asked < 60_000) return;
    this.asked = now; const was = JSON.stringify(this.page); void this.load(me).then(() => { const el = h.screen(); if (this.who === me && JSON.stringify(this.page) !== was && el && !medMinuteDraw(el, h.draw)) this.asked = 0; });
  }
  async load(me: string): Promise<void> { const turn = this.turn; try { const p = await this.door.overview(me); if (turn === this.turn) { this.page = p; this.off = false; } } catch { if (turn === this.turn) this.off = true; } }
  html(): string {
    const { t, esc, num } = this.h, p = this.mine(), off = this.off || !this.h.online(), head = `<h2>${esc(t("hl_tab"))}</h2><p class="sub">${esc(t("hl_note"))}</p>${off ? `<p class="sub" role="status">${esc(t("fd_go_online"))}</p>` : ""}`;
    if (!p) return head;
    const links = p.links.filter((x) => HL_LINK[x.id]).map((x) => { const id = `hl_s_${x.id}`;
      return `<li class="row"><div><strong id="${id}">${esc(t(HL_LINK[x.id]!))}</strong></div>${p.may_switch ? `<button class="secondary" role="switch" aria-checked="${x.on}" aria-labelledby="${id}" data-act="hl:sw:${x.id}:${x.on ? 0 : 1}">${esc(t(x.on ? "emk_on" : "emk_off"))}</button>` : `<span class="sub">${esc(t(x.on ? "emk_on" : "emk_off"))}</span>`}</li>`; }).join("");
    const all = HL_KIND.flatMap((k) => p.open.filter((x) => x.kind === k)), items = all.filter((x) => x.kind === "item").length;
    const one = (x: MedLinkOpen): string => {
      const key = `${x.kind}:${x.theirs}`, fid = `hl_v_${x.theirs}`, pick = this.h.ours(x.kind), v = this.h.f()[fid] ?? "";
      const box = x.kind === "booking_place" ? "" : `<label class="field" for="f_${esc(fid)}"><span>${esc(t(HL_ASK[x.kind]))}</span><select id="f_${esc(fid)}" data-field="${esc(fid)}"><option value="" data-place="first">${esc(t("hl_choose"))}</option>${pick.map((o) => `<option value="${esc(o.id)}"${o.id === v ? " selected" : ""}>${esc(o.label)}</option>`).join("")}</select></label>`;
      const about = [x.starts ? t("hl_appointment", { date: this.h.moment(x.starts) }) : this.h.date(x.seen), x.n > 1 ? `× ${num(x.n)}` : ""].filter(Boolean).join(" · ");
      return `<li class="card"><p><strong>${esc(x.name ?? t(x.kind === "booking_place" ? "hl_booking" : "hl_no_name"))}</strong></p><p class="sub">${esc(about)}</p>${x.kind === "booking_place" ? `<p>${esc(t(HL_ASK[x.kind]))}</p>` : box}${this.need === key ? noticeHtml(t, { level: "error", text: t("hc_need"), how: t(HL_ASK[x.kind]), field: `f_${fid}` }) : ""}<div class="acts"><button class="primary" data-act="hl:pair:${esc(key)}" data-saves>${esc(t(x.kind === "booking_place" ? "hl_yes" : "hl_match"))}</button>${x.kind === "customer" ? "" : `<button class="secondary" data-act="hl:not:${esc(key)}">${esc(t("hl_not"))}</button>`}</div></li>`;
    };
    const mine = (x: MedLinkDone): string => (x.ours === null ? t("hl_not") : x.kind === "booking_place" ? t("hc_place") : this.h.ours(x.kind).find((o) => o.id === x.ours)?.label ?? "");
    return `${head}<ul data-order="fixed" data-why="steps">${links}</ul>${p.may_switch ? "" : `<p class="sub">${esc(t("hl_owner_only"))}</p>`}
      <h3>${esc(t("hl_open"))}</h3>${all.length ? `${items > 2 ? `<div class="acts"><button class="secondary" data-act="hl:none">${esc(t("hl_none_ours"))}</button></div>` : ""}<ul class="td-list" data-order="fixed" data-why="time_size">${all.map(one).join("")}</ul>` : `<p class="sub">${esc(t("hl_nothing"))}</p>`}
      ${p.done.length ? `<h3>${esc(t("hl_done"))}</h3><ul data-order="fixed" data-why="time_size">${p.done.map((x) => `<li class="row"><div><strong>${esc(x.name ?? t(x.kind === "booking_place" ? "hl_booking" : "hl_no_name"))}</strong><span class="sub">${esc(mine(x))}</span></div><button class="secondary" data-act="hl:undo:${esc(`${x.kind}:${x.theirs}`)}" aria-label="${esc(`${t("undo")}: ${x.name ?? mine(x)}`)}">${esc(t("undo"))}</button></li>`).join("")}</ul>` : ""}`;
  }
  /** Handles this page's own buttons; false when the button was not one of them. Nothing shows as done before the cloud says so. */
  act(a: string): boolean {
    if (!a.startsWith("hl:")) return false;
    const [, k = "", x = "", ...rest] = a.split(":"), theirs = rest.join(":"), me = this.h.me(), kind = x as MedLinkKind, p = this.mine(); this.need = "";
    if (!p) { this.h.draw(); return true; }
    if (!this.h.online()) { this.off = true; this.h.draw(); return true; }
    const fid = `hl_v_${theirs}`, ours = this.h.f()[fid] ?? "";
    let job: () => Promise<void>;
    if (k === "sw") { job = () => this.door.switch(me, x, theirs === "1"); }
    else if (k === "pair") { if (kind !== "booking_place" && !this.h.ours(kind).some((o) => o.id === ours)) { this.need = `${x}:${theirs}`; this.h.draw(); document.getElementById(`f_${fid}`)?.focus(); return true; } job = () => this.door.pair(me, kind, theirs, ours); }
    else if (k === "not") { job = () => this.door.notOurs(me, kind, theirs); }
    else if (k === "none") { const l = p.open.filter((y) => y.kind === "item"); job = async () => { for (const y of l) await this.door.notOurs(me, "item", y.theirs); }; }
    else if (k === "undo") { job = () => this.door.unpair(me, kind, theirs); }
    else return true;
    const turn = this.turn;
    void job().then(() => { delete this.h.f()[fid]; return true; }, () => false).then(async (ok) => { if (turn !== this.turn) return; await this.load(me); if (turn !== this.turn) return; if (ok) this.h.saved(this.h.t("hc_saved")); else this.off = true; this.h.draw(); });
    return true;
  }
}
