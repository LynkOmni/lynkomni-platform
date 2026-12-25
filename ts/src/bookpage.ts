// The customer's side of LynkBooking (build section 8; BOOKING UPDATE 64): search, one business's free times, the full price, the ticket,
// my bookings, prices followed and the messages about a booking. The rules are ts/src/bookfind.ts and each business's own LiveBooking;
// the payment is the one shared pay frame, drawn by the page that hosts this. Words in web/bookpage (prefix bc_) and web/office (bo_).
import { BOOKINGS } from "./bookings.generated.js";
import { BookFind, bfRisk, bfStars } from "./bookfind.js";
import type { BfAccess, BfAsk, BfHit, BfHost, BfSort } from "./bookfind.js";
import type { Bk, BkKind, BkQuote } from "./booklive.js";
import { noticeHtml } from "./errorbox.js";
import type { Notice } from "./errorbox.js";
import { qrSvg } from "./qr.js";
import { prepareSend, threadHtml } from "./chatview.js";
import type { ChatLook, ChatMsg } from "./chatview.js";
import type { ChatRegister } from "./chat.js";

type BcT = (k: string, v?: Record<string, string | number>) => string;
export type BcAt = "find" | "times" | "check" | "ticket" | "mine" | "move" | "chat" | "follow";
export interface BcLook { t: BcT; esc: (s: string) => string; icon: (id: string) => string; money: (n: number, currency: string) => string; clock: (s: number) => string; day: (d: string) => string; num: (n: number, d?: number) => string; online: boolean; ready: boolean; /** Typed money as whole smallest units, or null. */ parse: (text: string) => number | null; reg: ChatRegister; chat: ChatLook; logo: (h: BfHost) => string }
export interface BcMine { host: string; id: string; /** Kept only on this phone, so the ticket works with no internet. */ code: string }
export interface BcState {
  at: BcAt; ask: BfAsk; most: string; host: string; service: string; key: string; hold: string; id: string; name: string; below: string; more: boolean; sure: boolean;
  mine: BcMine[]; chats: Record<string, { from: "business" | "me"; text: string; t: number; /** Not yet accepted by the cloud. */ waits?: boolean }[]>; draft: string; warn: string[]; details: string; said: { level: "success" | "error" | "info"; text: string; how?: string; field?: string } | null;
}
export const bcStart = (day: string): BcState => ({ at: "find", ask: { kind: "", text: "", day, nights: 1, guests: 2, most: null, access: [], sort: "soonest" }, most: "", host: "", service: "", key: "", hold: "", id: "", name: "", below: "", more: false, sure: false, mine: [], chats: {}, draft: "", warn: [], details: "", said: null });
/** The address of each place (catalog/addresses.v1.json). A ticket's code or a name is never in it. */
export function bcAddress(s: BcState, f: BookFind): string {
  const h = f.host(s.host)?.handle ?? "";
  return s.at === "find" ? "shop.lynkomni.com/explore/services?view=booking" : s.at === "times" ? `shop.lynkomni.com/${h}/booking` : s.at === "check" ? `shop.lynkomni.com/${h}/booking?step=check` : s.at === "follow" ? `shop.lynkomni.com/${h}/booking?step=follow` : s.at === "mine" ? "account.lynkomni.com/orders" : `account.lynkomni.com/orders?step=${s.at}`;
}
const BC_KIND: Record<string, string> = { stay: "bo_k_stay", table: "bo_k_table", appointment: "bo_k_appointment", event: "bo_k_event", tour: "bo_k_tour", class: "bo_k_class" };
const BC_ICON: Record<string, string> = { stay: "ui-home", table: "ui-clock", appointment: "ui-user", event: "product-booking", tour: "ui-globe", class: "ui-info" };
export const bcWord = (t: BcT, w: string): string => t(w === "bo_k_stay" ? "bo_k_stay" : w === "bo_k_table" ? "bo_k_table" : w === "bo_k_event" ? "bo_k_event" : w === "bo_k_tour" ? "bo_k_tour" : w === "bo_k_class" ? "bo_k_class" : "bo_k_appointment");
const BC_ACCESS: Record<BfAccess, string> = { step_free: "bc_a_step_free", toilet: "bc_a_toilet", sign_language: "bc_a_sign_language", quiet: "bc_a_quiet" };
const BC_SORT: Record<BfSort, string> = { soonest: "bc_s_soonest", price: "bc_s_price", near: "bc_s_near", rated: "bc_s_rated" };

export class BookPage {
  constructor(public s: BcState, public f: BookFind, private l: () => BcLook, public now: () => number) {}
  private t: BcT = (k, v) => this.l().t(k, v);
  private e = (x: string): string => this.l().esc(x);
  private w = (x: string): string => bcWord(this.t, x);
  private h(): BfHost | undefined { return this.f.host(this.s.host); }
  bk(m: { host: string; id: string } = { host: this.s.host, id: this.s.id }): Bk | undefined { return this.f.host(m.host)?.house.B.get(m.id); }
  private btn(act: string, word: string, cls = "secondary", icon = ""): string { return `<button type="button" class="${cls}" data-act="bc:${this.e(act)}">${icon ? this.l().icon(icon) : ""}${this.e(this.t(word))}</button>`; }
  private back(): string { return `<button type="button" class="bc-back" data-act="bc:back">${this.l().icon("ui-arrow-left")}${this.e(this.t("back"))}</button>`; }
  private told(): string { const n = this.s.said; return n ? noticeHtml(this.t, { level: n.level, text: n.text, ...(n.how ? { how: n.how } : {}), ...(n.field ? { field: n.field } : {}) } as Notice) : ""; }
  private kind(service: string): BkKind { return this.h()?.house.B.service(service)?.kind ?? "appointment"; }
  private stars(h: BfHost): string { const n = bfStars(h); return n === null ? this.t("bc_no_reviews") : this.t("bc_stars", { n: this.l().num(n / 10, 1), total: this.l().num(h.reviews) }); }
  private far(h: BfHost): string { return h.metres === null ? "" : this.t("bc_far", { n: this.l().num(Math.round(h.metres / 100) / 10, 1) }); }
  private maker(h: BfHost): string { return `<p class="bc-maker"><strong>${this.e(h.name)}</strong> <span dir="ltr">@${this.e(h.handle)}</span>${h.checked ? ` <span class="bc-ok">${this.l().icon("ui-check")}${this.e(this.t("bc_checked"))}</span>` : ""}</p>`; }

  // ---- search
  private field(id: string, word: string, body: string): string { return `<label class="bc-field" for="${id}"><span>${this.e(this.t(word))}</span>${body}</label>`; }
  private step(what: "guests" | "nights", word: string, n: number, most: number): string {
    return `<div class="bc-field" role="group" aria-labelledby="bc_${what}"><span id="bc_${what}">${this.e(this.t(word))}</span><div class="bc-step"><button type="button" class="secondary" data-act="bc:${what}:-1" aria-label="${this.e(this.t("bc_less"))}"${n < 2 ? " disabled" : ""}>−</button><output aria-live="polite">${this.e(this.l().num(n))}</output><button type="button" class="secondary" data-act="bc:${what}:1" aria-label="${this.e(this.t("bc_more"))}"${n >= most ? " disabled" : ""}>+</button></div></div>`;
  }
  private days(): string[] { const from = this.f.hosts[0]!.house.today(); return Array.from({ length: 60 }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10)); }
  private daySelect(id: string, value: string, act: string): string { return `<select id="${id}" data-in="bc:${act}" data-order="fixed" data-why="time_size">${this.days().map((d) => `<option value="${d}"${d === value ? " selected" : ""}>${this.e(this.l().day(d))}</option>`).join("")}</select>`; }
  private findPage(): string {
    const { s, t } = this, a = s.ask, F = BOOKINGS.find, hits = this.f.search(a, this.w), l = this.l();
    const chips = (["", ...F.kinds] as string[]).map((k) => `<li><button type="button" class="bc-chip" data-act="bc:kind:${k}" aria-pressed="${a.kind === k}">${this.e(k ? t(BC_KIND[k]!) : t("bc_all"))}</button></li>`).join("");
    const more = `<details class="bc-more"${s.more ? " open" : ""}><summary data-act="bc:more">${this.e(t("bc_more_choices"))}</summary><div class="bc-grid"><label class="bc-field" for="bcMost"><span>${this.e(t("bc_most"))}</span><input id="bcMost" type="text" inputmode="decimal" data-in="bc:most" value="${this.e(s.most)}" placeholder="${this.e(t("of_grid_eg", { x: l.num(50) }))}" autocomplete="off"></label>
      ${this.field("bcSort", "bc_sort", `<select id="bcSort" data-in="bc:sort" data-order="fixed" data-why="most_used">${F.sorts.map((x) => `<option value="${x}"${a.sort === x ? " selected" : ""}>${this.e(t(BC_SORT[x]))}</option>`).join("")}</select>`)}</div>
      <fieldset class="bc-access"><legend>${this.e(t("bc_access"))}</legend>${F.access.map((x) => `<label><input type="checkbox" data-act="bc:access:${x}"${a.access.includes(x) ? " checked" : ""}><span>${this.e(t(BC_ACCESS[x]))}</span></label>`).join("")}</fieldset></details>`;
    const others = hits.length || this.f.wrong(a) ? [] : this.f.otherDays(a, this.w);
    const none = hits.length ? "" : `<div class="bc-none">${l.icon("ui-info")}<h2>${this.e(t("bc_none"))}</h2><p>${this.e(t(others.length ? "bc_none_other" : "bc_none_how"))}</p>${others.length ? `<div class="bc-acts">${others.map((d) => `<button type="button" class="secondary" data-act="bc:day:${d}">${this.e(l.day(d))}</button>`).join("")}</div>` : ""}</div>`;
    return `<div class="bc-top"><h1>${this.e(t("bc_title"))}</h1>${this.btn("mine", "bc_mine", "secondary", "product-booking")}</div>${this.told()}
      <ul class="bc-chips" data-order="fixed" data-why="most_used" aria-label="${this.e(t("bc_title"))}">${chips}</ul>
      <div class="bc-box"><label class="bc-field" for="bcText"><span>${this.e(t("bc_what"))}</span><input id="bcText" type="search" data-in="bc:text" data-recents="booking" value="${this.e(a.text)}" placeholder="${this.e(t("of_grid_eg", { x: t("bo_k_stay") }))}" autocomplete="off"></label>
      ${this.field("bcDay", "bc_day", this.daySelect("bcDay", a.day, "day"))}<div class="bc-grid">${this.step("guests", "bo_guests", a.guests, F.guests_max)}${a.kind === "stay" || a.kind === "" ? this.step("nights", "bo_nights", a.nights, F.nights_max) : ""}</div>
      ${more}${this.btn("search", "bc_search", "primary")}</div>
      <p class="bc-note">${this.e(t("bc_order_rule"))}</p>${none}<ul class="bc-list" data-order="fixed" data-why="time_size">${hits.map((x) => this.card(x)).join("")}</ul>`;
  }
  private card(x: BfHit): string {
    const l = this.l(), first = x.times[0]!, same = x.times.every((y) => y.total === x.low), price = x.low ? l.money(x.low, x.currency) : this.t("bc_free");
    return `<li class="bc-card"><button type="button" class="bc-open" data-act="bc:open:${x.host.id}:${x.service}"><span class="bc-pic" aria-hidden="true">${l.icon(BC_ICON[x.kind] ?? "product-booking")}</span><span class="bc-text"><strong>${this.e(this.w(x.word))}</strong><span>${this.e(x.host.name)}</span><span class="bc-sub">${this.e([this.stars(x.host), this.far(x.host)].filter(Boolean).join(" · "))}</span></span>
      <span class="bc-row"><span>${this.e(l.clock(first.from))}${x.times.length > 1 ? ` · ${this.e(this.t("bc_times_more", { n: l.num(x.times.length - 1) }))}` : ""}</span><strong class="bc-price">${this.e(same ? price : this.t("bc_from", { price }))}</strong></span></button></li>`;
  }

  // ---- one service: its free times, the full price and the rule for cancelling
  private bill(q: BkQuote): string {
    const l = this.l(), row = (k: string, v: string, cls = ""): string => `<div${cls ? ` class="${cls}"` : ""}><dt>${this.e(k)}</dt><dd>${this.e(v)}</dd></div>`;
    const name = (x: BkQuote["lines"][number]): string => (x.what === "night" ? l.day(x.tag) : x.what === "offer" ? this.t("bo_last_minute") : x.what === "code" ? x.tag : x.what === "guest" ? `${this.t("bo_guests")} × ${l.num(x.n)}` : this.t("bc_price"));
    return `<dl class="bc-bill">${q.lines.map((x) => row(name(x), l.money(x.amount, q.currency))).join("")}${row(this.t("bo_total"), l.money(q.total, q.currency), "bc-total")}</dl><p class="bc-note">${this.e(this.rule(q))}</p>`;
  }
  /** What cancelling costs, in one or two plain sentences, true at this moment. */
  private rule(q: BkQuote): string {
    const l = this.l(), t = this.t, fees = q.late_fee || q.no_show_fee ? t("bo_fees", { late: l.money(q.late_fee, q.currency), absent: l.money(q.no_show_fee, q.currency) }) : "";
    if (!q.total) return t("bc_free_to_start");
    if (q.free_until !== null && q.free_until > this.now() && q.late_fee) return `${t("bo_free_until", { time: this.when(q.free_until) })} ${fees}`;
    return !q.late_fee ? `${t("bc_free_to_start")} ${fees}`.trim() : q.late_fee >= q.total ? t("bo_never_free") : fees;
  }
  when(n: number): string { const l = this.l(); return `${l.day(new Date(n * 1000).toISOString().slice(0, 10))} ${l.clock(n)}`; }
  private timesPage(moving = false): string {
    const { s, t } = this, h = this.h()!, l = this.l(), a = s.ask, list = this.f.times(h, s.service, a), kind = this.kind(s.service), sv = h.house.B.service(s.service)!;
    if (!list.some((x) => x.key === s.key)) s.key = list.length === 1 ? list[0]!.key : "";
    const q = s.key ? this.f.quote(h, s.service, s.key, a) : null;
    return `${this.back()}<h1>${this.e(moving ? t("bo_change_time") : this.w(sv.name))}</h1>${this.maker(h)}<p class="bc-sub">${this.e([this.stars(h), this.far(h)].filter(Boolean).join(" · "))}</p>${h.access.length ? `<ul class="bc-tags" data-order="fixed" data-why="most_used">${h.access.map((x) => `<li>${this.e(t(BC_ACCESS[x]))}</li>`).join("")}</ul>` : ""}${this.told()}
      <div class="bc-box">${this.field("bcDay", "bc_day", this.daySelect("bcDay", a.day, "day"))}<div class="bc-grid">${this.step("guests", "bo_guests", a.guests, BOOKINGS.find.guests_max)}${kind === "stay" ? this.step("nights", "bo_nights", a.nights, BOOKINGS.find.nights_max) : ""}</div></div>
      <h2>${this.e(t("bo_free_times"))}</h2>${list.length ? `<ul class="bc-times" data-order="fixed" data-why="time_size">${list.map((x) => `<li><button type="button" class="bc-time" data-act="bc:time:${this.e(x.key)}" aria-pressed="${s.key === x.key}"><strong>${this.e(l.clock(x.from))}</strong>${x.left === null ? "" : `<span>${this.e(t("bo_left_n", { n: l.num(x.left) }))}</span>`}</button></li>`).join("")}</ul>` : `<p>${this.e(t("bo_nothing_free"))}</p>`}
      ${q ? this.bill(q) : ""}<div class="bc-acts">${list.length ? `<button type="button" class="primary" data-act="bc:${moving ? "moved" : "take"}"${q ? "" : ` disabled data-why="${this.e(t("bc_pick_time"))}"`}>${this.e(t(moving ? "bo_change_time" : "bo_book"))}</button>` : ""}${moving || !sv.price ? "" : this.btn("follow", "bc_follow")}</div>`;
  }
  /** The place is held for ten minutes: how long is left, the name, everything once more, and how to pay. */
  private checkPage(): string {
    const { s, t } = this, b = this.bk({ host: s.host, id: s.hold }), h = this.h()!, l = this.l(); if (!b) return this.timesPage();
    const left = Math.max(0, (b.until ?? 0) - this.now()), sv = h.house.B.service(b.service)!, cash = sv.cash && b.quote.rule !== "fixed" && !b.quote.deposit;
    if (s.mine.some((m) => m.host === s.host && m.id === b.id)) return `${this.back()}<h1>${this.e(t("bc_check"))}</h1>${noticeHtml(t, { level: "success", text: t("bo_ok_booked"), fix: { label: t("bc_mine"), act: "bc:mine" } })}`;   // Back never books twice
    if (b.state !== "held" || !left) return `${this.back()}<h1>${this.e(t("bc_check"))}</h1>${this.told()}${noticeHtml(t, { level: "warning", text: t("bo_why_hold_over"), fix: { label: t("bo_free_times"), act: "bc:again" } })}`;
    return `${this.back()}<h1>${this.e(t("bc_check"))}</h1><p class="bc-hold">${l.icon("ui-clock")}<span>${this.e(t("bc_held", { n: l.num(Math.ceil(left / 60)) }))}</span></p>${this.told()}${this.maker(h)}<p><strong>${this.e(`${this.w(sv.name)} · ${this.when(b.from)}`)}</strong><br>${this.e(t("bo_guests_n", { n: l.num(b.guests) }))}</p>
      <label class="bc-field" for="bcName"><span>${this.e(t("ppl_sv_q_name"))}</span><input id="bcName" type="text" data-in="bc:name" value="${this.e(s.name)}" placeholder="${this.e(t("of_grid_eg", { x: "Aline" }))}" autocomplete="name"></label>${this.bill(b.quote)}
      <div class="bc-acts">${!b.quote.total ? this.btn("place", "bo_book", "primary") : `${this.btn("pay", "bc_pay_now", cash ? "secondary" : "primary")}${cash ? this.btn("place", "bc_pay_place", "primary") : ""}`}</div>`;
  }

  // ---- my bookings and the ticket
  private state(b: Bk): string { return this.t(b.state === "checked_in" ? "bo_s_checked_in" : b.state === "cancelled" ? "bo_s_cancelled" : b.state === "no_show" ? "bo_s_no_show" : b.state === "asked" ? "bc_waits" : b.to <= this.now() ? "bc_over" : "bo_s_confirmed"); }
  private minePage(): string {
    const { s, t } = this, l = this.l(), all = s.mine.map((m) => ({ m, b: this.bk(m)!, h: this.f.host(m.host)! })).sort((x, y) => x.b.from - y.b.from), live = (x: (typeof all)[number]): boolean => x.b.to > this.now() && ["confirmed", "checked_in", "asked"].includes(x.b.state);
    const row = (x: (typeof all)[number]): string => `<li class="bc-card"><button type="button" class="bc-open one" data-act="bc:ticket:${x.m.host}:${x.m.id}"><span class="bc-text"><strong>${this.e(this.w(x.h.house.B.service(x.b.service)!.name))}</strong><span>${this.e(x.h.name)}</span><span class="bc-sub">${this.e(`${this.when(x.b.from)} · ${this.state(x.b)}`)}</span></span></button></li>`;
    const part = (word: string, r: typeof all): string => (r.length ? `<h2>${this.e(t(word))}</h2><ul class="bc-list" data-order="fixed" data-why="time_size">${r.map(row).join("")}</ul>` : "");
    const follows = this.f.follows.map((f) => { const h = this.f.host(f.host)!; return `<li class="bc-line"><div><strong>${this.e(this.w(h.house.B.service(f.service)!.name))}</strong><span class="bc-sub">${this.e(`${h.name} · ${l.day(f.day)}`)}</span><span>${this.e(f.told ? t("bc_now_costs", { price: l.money(f.told.price, f.currency) }) : t("bc_tell_at", { price: l.money(f.below, f.currency) }))}</span></div>${this.btn(`stop:${f.id}`, "bc_stop")}</li>`; });
    return `${this.back()}<h1>${this.e(t("bc_mine"))}</h1>${this.told()}${all.length ? "" : `<div class="bc-none">${l.icon("product-booking")}<h2>${this.e(t("bc_no_bookings"))}</h2>${this.btn("home", "bc_search", "primary")}</div>`}${part("bc_next", all.filter(live))}${part("bc_before", all.filter((x) => !live(x)).reverse())}${follows.length ? `<h2>${this.e(t("bc_followed"))}</h2><ul class="bc-lines" data-order="fixed" data-why="time_size">${follows.join("")}</ul>` : ""}`;
  }
  private ticketPage(): string {
    const { s, t } = this, b = this.bk(), h = this.h(), l = this.l(), m = s.mine.find((x) => x.host === s.host && x.id === s.id); if (!b || !h || !m) return this.minePage();
    const sv = h.house.B.service(b.service)!, due = h.house.due(b.id), live = b.state === "confirmed" && b.to > this.now(), door = !(BOOKINGS.door.self_ways as readonly string[]).includes(sv.way), early = this.now() < b.from - BOOKINGS.door.early_s, room = b.units.map((u) => h.house.B.unit(u)).find((u) => u?.kind === "room");
    const fee = b.quote.free_until !== null && this.now() <= b.quote.free_until ? 0 : b.quote.late_fee;
    const ask = s.sure ? `<div class="bc-box" role="alertdialog" aria-labelledby="bcSure"><h2 id="bcSure">${this.e(t("bc_sure"))}</h2><p>${this.e(fee ? t("bc_fee_now", { fee: l.money(fee, b.quote.currency) }) : t("bc_fee_none"))}</p><div class="bc-acts">${this.btn("cancel:yes", "bo_cancel_booking", "primary")}${this.btn("cancel:no", "bh_keep")}</div></div>` : "";
    const code = live && m.code ? `<div class="bc-qr"><div class="bc-code" aria-hidden="true">${qrSvg(m.code, "", l.esc)}</div><p class="bc-big" dir="ltr">${this.e(m.code)}</p><p class="bc-note">${this.e(t(door ? "bc_show_door" : "bc_show_desk"))}</p></div>` : "";
    const self = !live || door ? "" : early ? `<p class="bc-note">${this.e(t("bc_check_from", { time: this.when(b.from - BOOKINGS.door.early_s) }))}</p>` : this.btn("in", "bh_me", "primary");
    return `${this.back()}<h1>${this.e(this.w(sv.name))}</h1><p><span class="bc-state">${this.e(this.state(b))}</span></p>${this.told()}${ask}${code}${b.state === "checked_in" && room ? `<p class="bc-big">${this.e(t("bh_room", { name: `${t("bo_u_room")} ${room.name}` }))}</p>` : ""}${self}
      ${this.maker(h)}<p><strong>${this.e(this.when(b.from))}</strong><br>${this.e(t("bo_guests_n", { n: l.num(b.guests) }))}${this.far(h) ? ` · ${this.e(this.far(h))}` : ""}</p>${this.bill(b.quote)}${due && live ? noticeHtml(t, { level: "info", text: t("bc_pay_there", { amount: l.money(due, b.quote.currency) }) }) : ""}${b.fee ? `<p>${this.e(t("bo_fee_kept", { fee: l.money(b.fee, b.quote.currency) }))}</p>` : ""}${b.owed_back ? noticeHtml(t, { level: "info", text: t("bc_comes_back", { amount: l.money(b.owed_back, b.quote.currency) }) }) : ""}
      ${s.sure ? "" : `<div class="bc-acts">${live && b.from > this.now() ? `${fee || sv.way === "nights" ? "" : this.btn("move", "bo_change_time")}${this.btn("cancel:ask", "bo_cancel_booking")}` : ""}${this.btn("chat", "bc_write")}</div>`}`;
  }
  /** The conversation about a booking, drawn by the shared chat part; a business's message that asks for money elsewhere carries the plain note. */
  private chatPage(): string {
    const { s, t } = this, h = this.h()!, l = this.l(), k = `${s.host}:${s.id}`, list = s.chats[k] ?? [];
    const note = (text: string): string => { const risk = bfRisk(text); return risk ? noticeHtml(t, { level: "warning", text: t(risk === "number" ? "bc_r_number" : risk === "outside" ? "bc_r_outside" : "bc_r_elsewhere"), how: t("bc_r_how") }) : ""; };
    const msgs = list.map((m, i): ChatMsg => ({ id: `${k}-${i}`, author: m.from === "me" ? "customer" : "business", out: m.from === "me", text: m.text, at: m.t * 1000, state: m.waits ? (l.online ? "sent" : "queued") : "accepted", times: { written: m.t * 1000 }, ...(m.from === "me" ? {} : { from: { business: h.name, logoHtml: l.logo(h) }, noteHtml: note(m.text) }) }));
    return `${this.back()}<h1>${this.e(h.name)}</h1>${this.maker(h)}<p class="bc-note">${this.e(t("bc_chat_rule"))}</p>${list.length ? "" : `<p>${this.e(t("msg_none"))}</p>`}<div class="bc-chat">${threadHtml(l.reg, l.chat, { id: k, kind: "business", title: h.name, side: "internal", msgs, online: l.online, queued: list.filter((m) => m.waits && !l.online).length, draft: s.draft, draftHint: t("of_grid_eg", { x: t("bc_m_thanks") }), warning: s.warn, readerShowsSeen: true, act: "ch", ...(s.details ? { details: s.details } : {}) })}</div>`;
  }
  /** The composer: card numbers and codes are hidden before anything leaves the phone. */
  chat(what: string, id = ""): void {
    const s = this.s, l = this.l(), k = `${s.host}:${s.id}`;
    if (what === "edit") s.warn = []; else if (what === "details") s.details = s.details === id ? "" : id; else if (what === "closedetails") s.details = "";
    else if (what === "send" || what === "sendmasked" || what === "attach" || what === "record") {
      const r = prepareSend(l.reg, this.t, what === "attach" ? "photo.jpg" : what === "record" ? "voice-0-05.m4a" : s.draft); if (!r.text) return;
      if (r.found.length && what !== "sendmasked") { s.warn = r.found; return; }
      s.chats[k] = [...(s.chats[k] ?? []), { from: "me", text: r.text, t: this.now(), waits: true }]; s.warn = []; if (what.startsWith("send")) s.draft = "";
    }
  }
  private followPage(): string {
    const { s, t } = this, h = this.h()!, l = this.l(), list = this.f.times(h, s.service, s.ask), low = list.length ? Math.min(...list.map((x) => x.total)) : null, cur = h.house.B.service(s.service)!.currency;
    return `${this.back()}<h1>${this.e(t("bc_follow"))}</h1><p><strong>${this.e(this.w(h.house.B.service(s.service)!.name))}</strong> · ${this.e(h.name)} · ${this.e(l.day(s.ask.day))}</p>${low === null ? "" : `<p>${this.e(t("bc_now_costs", { price: l.money(low, cur) }))}</p>`}${this.told()}
      <label class="bc-field" for="bcBelow"><span>${this.e(t("bc_below"))}</span><input id="bcBelow" type="text" inputmode="decimal" data-in="bc:below" value="${this.e(s.below)}" placeholder="${this.e(t("of_grid_eg", { x: l.num(30) }))}" autocomplete="off"></label><p class="bc-note">${this.e(t("bc_follow_rule"))}</p><div class="bc-acts">${this.btn("following", "bc_follow", "primary")}</div>`;
  }
  draw(): string { const s = this.s; if (s.at !== "find" && s.at !== "mine" && !this.h()) s.at = "find"; return `<div class="bc">${s.at === "times" ? this.timesPage() : s.at === "move" ? this.timesPage(true) : s.at === "check" ? this.checkPage() : s.at === "ticket" ? this.ticketPage() : s.at === "mine" ? this.minePage() : s.at === "chat" ? this.chatPage() : s.at === "follow" ? this.followPage() : this.findPage()}</div>`; }

  // ---- what a tap does; "pay" is the page's: the shared pay frame opens
  private no(why: string | undefined, field?: string): void { const t = this.t; this.s.said = { level: "error", text: t(why === "customer" ? "bc_name_missing" : why === "full" ? "bo_why_full" : why === "past" ? "bo_why_past" : why === "hold_over" ? "bo_why_hold_over" : why === "per_person" ? "bo_why_per_person" : why === "too_late" ? "bc_too_late" : why === "amount" ? "bo_why_number" : why === "too_many" ? "bc_follow_most" : "sd_why_state"), how: t(field ? "fd_type_again" : "fd_choose_other"), ...(field ? { field } : {}) }; }
  private good(word: string): void { this.s.said = { level: "success", text: this.t(word) }; }
  private keep(id: string, code: string): void { const s = this.s; s.mine = [...s.mine.filter((m) => m.host !== s.host || m.id !== id), { host: s.host, id, code }]; s.id = id; s.hold = ""; s.at = "ticket"; }
  /** The name goes on the booking just before it is made; a missing one is said beside its box. */
  named(): boolean { const r = this.h()!.house.B.nameHold(this.s.hold, this.s.name); if (!r.ok) this.no(r.why, r.why === "customer" ? "bcName" : undefined); return r.ok; }
  /** The provider's answer, written by the cloud: only now is it paid and booked. When the place went to someone else meanwhile, the money goes back. */
  paid(ref: string): boolean { const s = this.s, h = this.h()!, r = h.house.B.paid(s.hold, h.house.due(s.hold), ref); if (r.ok && r.code) { this.keep(s.hold, r.code); this.good("bo_ok_booked"); return true; }
    s.said = { level: "info", text: `${this.t("bo_why_full")} ${this.t("bc_comes_back", { amount: this.l().money(r.owed_back ?? 0, h.house.B.get(s.hold)!.quote.currency) })}` }; return false;
  }
  act(a: string): "pay" | null {
    const s = this.s, [k = "", x = "", y = ""] = a.split(":"), v = a.slice(k.length + 1), q = s.ask, B = this.h()?.house.B; s.said = null;
    if (k === "home") s.at = "find"; else if (k === "mine") s.at = "mine";
    else if (k === "back") { s.sure = false; s.at = s.at === "check" || s.at === "follow" ? "times" : s.at === "move" || s.at === "chat" ? "ticket" : s.at === "ticket" ? "mine" : "find"; }
    else if (k === "kind") q.kind = x as BfAsk["kind"]; else if (k === "more") s.more = !s.more; else if (k === "day") q.day = x;
    else if (k === "guests" || k === "nights") q[k] = Math.min(k === "guests" ? BOOKINGS.find.guests_max : BOOKINGS.find.nights_max, Math.max(1, q[k] + Number(x)));
    else if (k === "access") q.access = q.access.includes(x as BfAccess) ? q.access.filter((z) => z !== x) : [...q.access, x as BfAccess];
    else if (k === "search") { const n = s.most.trim() ? this.l().parse(s.most) : null; if (s.most.trim() && n === null) { s.more = true; this.no("amount", "bcMost"); } else q.most = n; }
    else if (k === "open") { s.host = x; s.service = y; s.key = ""; s.at = "times"; } else if (k === "time") s.key = v; else if (k === "again") { s.hold = ""; s.key = ""; s.at = "times"; }
    else if (k === "take" && B) {
      const o = this.f.times(this.h()!, s.service, q).find((z) => z.key === s.key), old = s.hold ? B.get(s.hold) : undefined; if (old?.state === "held") B.cancel(s.hold, "customer", old.customer);
      const r = o ? B.hold(s.service, { ...o.ask, guests: q.guests }, { customer: s.name.trim() || "-", source: "lynkbooking" }) : { ok: false, why: "full" };
      if (r.ok) { s.hold = r.id!; s.at = "check"; } else this.no(r.why);
    }
    else if (k === "pay") { if (this.named()) return "pay"; }
    else if (k === "place" && B) { if (this.named()) { const r = B.book(s.hold); if (r.ok && r.code) { this.keep(s.hold, r.code); this.good("bo_ok_booked"); } else this.no(r.why); } }
    else if (k === "ticket") { s.host = x; s.id = y; s.sure = false; s.at = "ticket"; } else if (k === "chat") s.at = "chat";
    else if (k === "in" && B) { const b = this.bk(), r = b ? B.selfIn(b.id, b.customer) : { ok: false, why: "" }; if (r.ok) this.good("bh_done"); else this.no(r.why); }
    else if (k === "cancel" && B) { s.sure = x === "ask"; const b = this.bk(); if (x === "yes" && b) { const r = B.cancel(b.id, "customer", b.customer); if (r.ok) this.good("bo_s_cancelled"); else this.no(r.why); } }
    else if (k === "move" && B) { const b = this.bk()!; s.service = b.service; s.key = ""; q.day = this.h()!.house.today(); q.guests = b.guests; s.at = "move"; }
    else if (k === "moved" && B) { const b = this.bk()!, o = this.f.times(this.h()!, s.service, q).find((z) => z.key === s.key), r = o ? B.change(b.id, { ...o.ask, guests: q.guests }, b.customer) : { ok: false, why: "full" }; if (r.ok && r.code) { this.keep(b.id, r.code); this.good("bo_ok_moved"); } else this.no(r.why); }
    else if (k === "follow") { s.below = ""; s.at = "follow"; } else if (k === "stop") this.f.stop(x);
    else if (k === "following") { const n = this.l().parse(s.below), r = n === null ? { ok: false, why: "amount" } : this.f.follow({ host: s.host, service: s.service, guests: q.guests, day: q.day, nights: q.nights, below: n, currency: B!.service(s.service)!.currency }); if (r.ok) { s.at = "mine"; this.good("saved"); } else this.no(r.why, r.why === "amount" ? "bcBelow" : undefined); }
    return null;
  }
  /** True when the page is drawn again: a choice, never typing. */
  input(f: string, v: string): boolean { const s = this.s; if (f === "text") s.ask.text = v; else if (f === "most") s.most = v; else if (f === "name") s.name = v; else if (f === "below") s.below = v; else if (f === "day") { s.ask.day = v; return true; } else if (f === "sort") { s.ask.sort = v as BfSort; return true; } return false; }
}
