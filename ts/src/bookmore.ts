/** What the later parts of LynkBooking's customer page share (section 8; blueprint 64.12.12): small pieces of screen, one way to pay, to get money back and to go back.
 *  Each service (ts/src/bookshow.ts and those after it) adds its own steps on its own rules. Words bc_ (web/bookcust), ln_ and bo_ (web/office). */
import { MN_ACTS } from "./moneycloud.js";
import type { MnLook, MoneyCloud } from "./moneycloud.js";
import type { BcLook } from "./bookcust.js";
import type { LiveFind } from "./bookfind.js";
import type { OfferCloud } from "./offercloud.js";
import type { LiveOffers } from "./offershop.js";
import type { StayCloud } from "./staycloud.js";
import type { LiveStays } from "./stayshop.js";
import { bkFormat, bkAt, bkDate, bkDay } from "./booklive.js";
import { noticeHtml } from "./errorbox.js";
import { menuOrder } from "./navigation.js";
import { qrSvg } from "./qr.js";

export interface MpHost { /** A link that leaves LynkOmni, with its notice (ts/src/outlink.ts). */ out?: (href: string, label: string) => string; /** What stands under a ticket whose bookings are in LynkBooking's own engine: checking in, messages, the way there, stars. */ ticket?: (bookings: readonly string[]) => string; /** A drawn picture by its name, until a house has its own photos. */ pic?: (name: string) => string; /** Room for filters beside a list. */ wide?: () => boolean; /** What stands under a ticket that is not this part's own, such as "This is for work". */ under?: (b: { id: string; state: string }) => string; /** A link somebody of the family got, on a real page: the code after the #, a random word of this phone for its one vote, and the public door (services/layout_door.py public). */ family?: { code: string; who: string; ask: (op: "look" | "vote", a: Record<string, unknown>) => Promise<{ ok: boolean } & Record<string, unknown>>; after: () => void }; look: () => BcLook; me: string; by: string; online: () => boolean; now: () => number; zone: () => string; currency: () => string; unit: () => number; code: () => string;
  /** LynkBooking's own search and bookings, for an order of several services. */ find?: () => LiveFind; open?: (svc: string) => boolean; keep?: (id: string, code: string) => void;
  /** On a real page: the offers' cloud for these services, once it is there; and what a step came to that the cloud answered later. */ offers?: (L: LiveOffers) => OfferCloud | null; stays?: (E: LiveStays) => StayCloud | null; /** Its bookings are not in the engine behind My bookings, so this part lists them itself. */ apart?: boolean; did?: (r: MpAsked) => void }
export type MpAsked = { do: "pay"; order: string; amount: number } | { do: "back"; order: string; amount: number } | { do: "mine" } | { do: "ticket"; id: string } | { do: "home" } | /** Another service, or the way to a place. */ { do: "open"; svc: string } | null;
/** What was asked for and paid; the ticket itself is in the service's own engine. */
export interface MpOrder { id: string; svc: string; /** Who sells it, as the payment step names them. */ by: { name: string; handle: string }; title: string; what: string; at: number; total: number; paid: number; back: number; back_done: boolean; until: number; codes: { name: string; code: string }[]; state: "held" | "booked" | "cancelled"; /** The bookings inside one order of several services. */ parts?: { id: string; svc: string; at: number; guests: number; total: number }[] }
const mpPlain = (s: string): string => s.replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
/** The filters of a list with how many each choice leaves: every tick and every choice of a drop-down but its first, which stands for all. */
export function mpCounted(html: string, left: (id: string, value: string) => number, num: (n: number) => string): string {
  return html.replace(/<div class="bc-needs">/g, '<div class="bc-needs fv-pickn">').replace(/(<input type="checkbox" data-in="mp:([^"]+)"[^>]*><span>[^<]*<\/span>)<\/label>/g, (_, a: string, id: string) => `${a}<small>${num(left(mpPlain(id), ""))}</small></label>`)
    .replace(/(<select [^>]*data-in="mp:([^"]+)"[^>]*>)([\s\S]*?)<\/select>/g, (_, top: string, id: string, l: string) => `${top}${l.replace(/<option value="([^"]*)"([^>]*)>([^<]*)<\/option>/g, (all, v: string, more: string, w: string) => (v === "" || v === "0" ? all : `<option value="${v}"${more}>${w} (${num(left(mpPlain(id), mpPlain(v)))})</option>`))}</select>`);
}
export abstract class MpPart<S extends { at: string; id: string; why: string; did: string; open: string }> {
  abstract S: S; orders = new Map<string, MpOrder>(); protected n = 0;
  constructor(protected h: MpHost, readonly svcs: readonly string[]) {}
  protected get k(): BcLook { return this.h.look(); }
  protected t = (w: string, v?: Record<string, string | number>): string => this.k.t(w, v);
  protected e = (s: string): string => this.k.esc(s);
  protected money(n: number): string { return this.k.money(n, this.h.currency()); }
  protected num(n: number): string { return this.k.num(n); }
  protected clock(s: number): string { return bkFormat(this.k.locale, { hour: "2-digit", minute: "2-digit", timeZone: this.h.zone() }).format(s * 1000); }
  protected date(d: string): string { return bkFormat(this.k.locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)); }
  protected when(s: number): string { return `${this.date(bkDate(s, this.h.zone()))}, ${this.clock(s)}`; }
  protected today(): string { return bkDate(this.h.now(), this.h.zone()); }
  protected on(days: number, minute: number): number { return bkAt(bkDay(this.today(), days), minute, this.h.zone()); }
  protected btn(act: string, word: string, kind: "primary" | "secondary" = "secondary", net = true): string { const off = net && !this.h.online(); return `<button type="button" class="${kind}" data-act="mp:${this.e(act)}"${off ? ` disabled data-why="${this.e(this.t("bc_offline"))}"` : net ? " data-wait" : ""}>${this.e(word)}</button>`; }
  /** The same word on many things says which one it is for, to who cannot see where the button stands. */
  protected namedFor(html: string, word: string, name: string): string { return html.replace('<button type="button"', `<button type="button" aria-label="${this.e(`${word}: ${name}`)}"`); }
  protected acts(...b: string[]): string { const l = b.filter(Boolean); return l.length ? `<div class="bc-acts">${l.join("")}</div>` : ""; }
  protected head(word: string): string { return `<div class="bc-head"><button type="button" class="bc-back" data-act="mp:back" aria-label="${this.e(this.t("back"))}">${this.k.icon("ui-arrow-left")}</button><h1>${this.e(word)}</h1></div>`; }
  protected pick(id: string, label: string, value: string, list: readonly [string, string][], order = "time_size"): string { const l = order === "alpha" ? [...list.filter(([i]) => !i), ...menuOrder(list.filter(([i]) => i).map(([i, w]) => ({ id: i, label: w })), this.k.lang).map((x): [string, string] => [x.id, x.label])] : list; return `<label class="bc-f" for="mp${id}"><span>${this.e(label)}</span><select id="mp${id}" data-in="mp:${id}"${order === "alpha" ? ' data-order="alpha"' : ` data-order="fixed" data-why="${order}"`}>${l.map(([v, w]) => `<option value="${this.e(v)}"${v === value ? " selected" : ""}${v || order !== "alpha" ? "" : ' data-place="first"'}>${this.e(w)}</option>`).join("")}</select></label>`; }
  protected count(id: string, label: string, value: number, most: number, from = 0): string { return this.pick(id, label, String(value), Array.from({ length: most - from + 1 }, (_, i) => [String(i + from), this.num(i + from)])); }
  protected tick(id: string, on: boolean, word: string): string { return `<label><input type="checkbox" data-in="mp:${this.e(id)}"${on ? " checked" : ""}><span>${this.e(word)}</span></label>`; }
  protected ticks(...l: string[]): string { return `<div class="bc-needs">${l.join("")}</div>`; }
  protected form(...l: string[]): string { return `<div class="bc-form"><div class="bc-grid">${l.join("")}</div></div>`; }
  protected facts(l: readonly string[]): string { return `<ul class="bc-has">${l.map((f) => `<li>${this.k.icon("ui-check")}<span>${this.e(f)}</span></li>`).join("")}</ul>`; }
  /** How the boxes of ts/src/moneycloud.ts are drawn here. */
  protected mnLook(): MnLook { return { t: (k, v) => this.t(k, v), e: (x) => this.e(x), num: (n) => this.num(n), money: (n) => this.money(n), btn: (a, w, kind) => this.btn(a, w, kind === "primary" ? "primary" : "secondary"), info: (x, l, m) => this.info(x, l, m), radios: (n, label, on, l) => `<div class="fv-yes" role="radiogroup" aria-label="${this.e(label)}">${l.map(([v, w]) => `<label class="fv-opt"><input type="radio" name="sp${n}" data-in="mp:${n}" value="${this.e(v)}"${v === on ? " checked" : ""}> <span>${this.e(w)}</span></label>`).join("")}</div>` }; }
  /** A code that makes it cheaper, or a gift. */
  protected codeField(code: string, bad: boolean): string { return `<section class="bc-card"><label class="bc-f" for="mpcode"><span>${this.e(this.t("bc_f_code"))}</span><input id="mpcode" type="text" dir="ltr" autocomplete="off" autocapitalize="characters" data-recents="off" maxlength="20" placeholder="${this.e(this.t("bc_f_code_hint"))}" data-in="mp:code" value="${this.e(code)}"${bad ? ' aria-invalid="true"' : ""}></label>${bad ? this.info(this.t("bc_gift_no"), "warning", { how: this.t("fd_type_again"), field: "mpcode" }) : ""}${this.btn("code", this.t("bc_f_code_use"))}</section>`; }
  /** A press of one of those boxes: the page is drawn again with the answer. */
  protected mnDo(M: MoneyCloud | null, id: string, k: string, v: string, done: () => void): boolean { if (!M || !MN_ACTS.includes(k)) return false; if (this.h.online()) void M.act(id, k, v).then(done); return true; }
  protected info(text: string, level: "info" | "warning" | "success" = "info", more: object = {}): string { return noticeHtml(this.t, { level, text, ...more }); }
  protected sub(text: string): string { return `<p class="bc-sub">${this.e(text)}</p>`; }
  protected h2(text: string): string { return `<h2 class="bc-g">${this.e(text)}</h2>`; }
  protected big(text: string): string { return `<p class="bc-big" data-names="off">${this.e(text)}</p>`; }
  protected box(title: string, body: string, acts: string): string { return `<section class="bc-ask">${this.h2(title)}${body}<div class="bc-acts">${acts}${this.btn("open:", this.t(acts ? "bc_not_now" : "close"), "secondary", false)}</div></section>`; }
  protected say(): string { return `${this.S.did ? this.info(this.S.did, "success") : ""}${this.S.why ? this.info(this.t(this.S.why), "warning") : ""}`; }
  protected sums(l: readonly (readonly [string, string])[], total: number): string { return `<dl class="bc-sums">${l.map(([w, b]) => `<div><dt>${this.e(w)}</dt><dd>${this.e(b)}</dd></div>`).join("")}<div class="bc-total"><dt>${this.e(this.t("bc_full_price"))}</dt><dd>${this.e(this.money(total))}</dd></div></dl>`; }
  protected row(act: string, icon: string, name: string, lines: readonly string[], price = "", why = ""): string { return `<li class="bc-row"><button type="button" class="bc-open" data-act="mp:${this.e(act)}"${why ? ` disabled data-why="${this.e(why)}"` : ""}><span class="bc-ic">${this.k.icon(icon)}</span><span class="bc-txt"><strong data-names="off">${this.e(name)}</strong>${lines.map((l) => `<span class="bc-sub">${this.e(l)}</span>`).join("")}</span>${price ? `<span class="bc-price"><strong>${this.e(price)}</strong></span>` : ""}</button></li>`; }
  protected list(rows: readonly string[], why = "time_size"): string { return rows.length ? `<ul class="bc-list" data-order="fixed" data-why="${why}">${rows.join("")}</ul>` : this.info(this.t("bc_none"), "info", { how: this.t("bc_none_how") }); }
  /** A ticket: its name, its state in words, its time and its codes. */
  protected card(o: MpOrder, lines: readonly string[] = [], state = ""): string { const off = o.state === "cancelled"; return `<article class="bc-tkt"><header><strong data-names="off">${this.e(o.title)}</strong><span class="bc-chip bc-${off ? "cancelled" : "confirmed"}">${this.e(this.t(state || (off ? "bo_s_cancelled" : "bo_s_confirmed")))}</span></header><p class="bc-big">${this.e(this.when(o.at))}</p>${o.what ? `<p data-names="off">${this.e(o.what)}</p>` : ""}${lines.map((l) => this.sub(l)).join("")}${off ? "" : o.codes.map((c) => `${o.codes.length > 1 || c.name ? this.sub(c.name) : ""}<div class="bc-qr">${qrSvg(c.code, this.t("bo_ticket_code"), this.e)}</div><p class="bc-code" dir="ltr" aria-label="${this.e(this.t("bo_ticket_code"))}">${this.e(c.code)}</p>`).join("")}</article>`; }
  protected paidLine(o: MpOrder): string { return o.back ? this.info(this.t(o.back_done ? "bc_back_done" : "bc_back_waits", { amount: this.money(o.back) }), o.back_done ? "success" : "info") : o.paid ? this.sub(this.t("bc_paid", { amount: this.money(o.paid) })) : ""; }
  protected heldLine(o: MpOrder): string { return this.info(o.until - this.h.now() > 10_800 ? this.t("bc_held_long", { time: this.when(o.until) }) : this.t("bc_held", { n: this.num(Math.max(1, Math.ceil((o.until - this.h.now()) / 60))) })); }
  protected make(x: Partial<MpOrder> & Pick<MpOrder, "svc" | "by" | "title" | "at" | "total">): MpOrder { const o: MpOrder = { id: `${x.svc}-${this.h.now()}-${++this.n}`, what: "", paid: 0, back: 0, back_done: false, until: this.h.now() + 600, codes: [], state: "held", ...x }; this.orders.set(o.id, o); return o; }
  protected giveBack(o: MpOrder, n: number): MpAsked { const back = Math.min(o.paid - o.back, n); o.state = "cancelled"; if (back <= 0) return null; o.back = back; return { do: "back", order: o.id, amount: back }; }
  /** The payment provider's answer, once. False: the hold was over, and the money goes back. */
  paid(id: string, amount: number, ref: string): boolean { const o = this.orders.get(id); if (!o || o.paid || !this.booked(o, amount, ref)) return false; o.paid = amount; o.state = "booked"; return true; }
  protected abstract booked(o: MpOrder, amount: number, ref: string): boolean;
  refunded(id: string): void { const o = this.orders.get(id); if (o) o.back_done = true; }
  /** What goes back at once after a payment. */
  owing(_id: string): number { return 0; }
  /** Steps that wait for somebody else, whom the sandbox plays a little later. */
  waits: readonly string[] = []; later(_act: string, _id: string): MpAsked { return null; }
  /** Booked without paying online now; the page writes these down. */
  made: string[] = []; protected free(o: MpOrder): void { if (this.booked(o, 0, "")) { o.state = "booked"; this.made.push(o.id); } }
  protected choice(text: string, more: string, back = true): string { return `<section class="bc-ask">${this.info(text, "warning")}${this.acts(more, back ? this.btn("choose:money", this.t("bc_l_back")) : "")}</section>`; }
  protected chips(act: string, label: string, l: readonly (readonly [string, string, string?])[], on: string): string { return `<fieldset class="bc-times" data-order="fixed" data-why="time_size"><legend>${this.e(label)}</legend>${l.map(([v, w, sub]) => `<button type="button" class="bc-time" aria-pressed="${v === on}" data-act="mp:${this.e(act)}:${this.e(v)}">${this.e(w)}${sub ? `<span class="bc-sub">${this.e(sub)}</span>` : ""}</button>`).join("")}</fieldset>`; }
  protected days(id: string, value: string, n = 7, from = 0): string { return this.pick(id, this.t("bc_day"), value, Array.from({ length: n }, (_, i): [string, string] => { const d = bkDay(this.today(), i + from); return [d, this.date(d)]; })); }
  protected at(day: string, minute: number): number { return bkAt(day, minute, this.h.zone()); }
  protected askCancel(o: MpOrder, back: number): string { return this.box(this.t("bc_cancel"), this.info(this.t(back || !o.paid ? "bc_cancel_nothing" : "bc_too_late"), "info", back ? { how: this.t("bc_cancel_free", { amount: this.money(back) }) } : {}), this.btn("cancel", this.t("bo_cancel_booking"), "primary")); }
  coming(): MpOrder[] { return [...this.orders.values()].filter((o) => o.state === "booked"); }
  abstract start(svc: string, day: string): void; abstract html(): string; abstract act(a: string): MpAsked; abstract input(f: string, v: string, on: boolean): void; abstract sample(k: string): MpAsked;
}
/** The parts together: one place that knows which service is open. */
export class MoreHub {
  now = ""; constructor(private parts: readonly MpPart<{ at: string; id: string; why: string; did: string; open: string }>[], private h: MpHost) {}
  has(svc: string): boolean { return this.parts.some((p) => p.svcs.includes(svc)); }
  part(svc = this.now): MpPart<{ at: string; id: string; why: string; did: string; open: string }> { return this.parts.find((p) => p.svcs.includes(svc)) ?? this.parts[0]!; }
  start(svc: string, day = ""): void { this.now = svc; this.part().start(svc, day); }
  of(order: string): MpPart<{ at: string; id: string; why: string; did: string; open: string }> | null { return this.parts.find((p) => p.orders.has(order)) ?? null; }
  order(id: string): MpOrder | null { return this.of(id)?.orders.get(id) ?? null; }
  act(a: string): MpAsked { if (a.startsWith("order:")) { const id = a.slice(6), o = this.order(id); if (!o) return { do: "home" }; this.now = o.svc; const S = this.part().S; S.at = "order"; S.id = id; S.open = ""; S.why = ""; S.did = ""; return null; } const r = this.part().act(a); if (r?.do === "open" && this.has(r.svc)) { this.start(r.svc); return null; } return r; }
  input(f: string, v: string, on = false): void { this.part().input(f, v, on); }
  /** A typed sentence with several services in it opens as one order. */
  read(text: string): boolean { const p = this.part("mix"); if (!("read" in p) || !(p as { read(t: string): boolean }).read(text)) return false; this.now = "mix"; return true; }
  /** A suggested trip that was kept is paid as one order. */
  adopt(ids: readonly string[]): boolean { const p = this.part("mix"); if (!("adopt" in p) || !(p as { adopt(l: readonly string[]): boolean }).adopt(ids)) return false; this.now = "mix"; return true; }
  html(): string { const L = this.h.look(); return `<div class="bc">${this.h.online() ? "" : noticeHtml(L.t, { level: "info", text: L.t("bc_offline") })}${this.part().html()}${this.below()}</div>`; }
  /** Who a booking is for and whether it is for work: under every ticket whose part does not show it itself. */
  private below(): string { const p = this.part(), o = p.S.at === "order" && !["event", "cinema"].includes(this.now) ? p.orders.get(p.S.id) : undefined; return o && o.state !== "held" ? this.h.under?.({ id: o.id, state: o.state === "booked" ? "confirmed" : o.state }) ?? "" : ""; }
  address(): string { const S = this.part().S; return `/booking/${this.now}${S.at === "list" ? "" : `?step=${S.at === "order" ? "order" : "offer"}`}`; }
  /** Bookings made since the last look that needed no payment. */
  made(): MpOrder[] { return this.parts.flatMap((p) => p.made.splice(0).map((i) => p.orders.get(i)!)); }
  trips(): string { const L = this.h.look(), l = this.parts.flatMap((p) => p.coming()).sort((a, b) => a.at - b.at); return l.length ? `<section><h2 class="bc-g">${L.esc(L.t("bc_e_mine"))}</h2>${l.map((o) => `<div class="bc-card"><button type="button" class="bc-open" data-act="mp:order:${L.esc(o.id)}"><span class="bc-ic">${L.icon("ui-clock")}</span><span class="bc-txt"><strong data-names="off">${L.esc(o.title)}</strong><span class="bc-sub">${L.esc(L.t(`bc_s_${o.svc}`))}</span></span><span class="bc-go">${L.icon("ui-chevron-right")}</span></button></div>`).join("")}</section>` : ""; }
}
