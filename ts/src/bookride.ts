/** A traveller on a line with stops in LynkBooking: buses, trains and boats (section 8; blueprint 64.12.12; catalog/lines.v1.json). From where to where,
 *  the trips with a seat on that part of the line, the seats, luggage, the tickets, and a choice when the operator changes something. A later part of
 *  LynkBooking's page (ts/src/later.ts) on ts/src/linelive.ts and ts/src/lineops.ts. Words bc_ (web/bookcust), ln_ and bo_ (web/office). */
import type { BcLook } from "./bookcust.js";
import { bkDate, bkDay, bkShare } from "./booklive.js";
import { BOOKINGS } from "./bookings.generated.js";
import { noticeHtml } from "./errorbox.js";
import { LiveLine } from "./linelive.js";
import type { LnBagKind, LnPerson, LnRules, LnSeat, LnTicket, LnTrip } from "./linelive.js";
import { LineOps } from "./lineops.js";
import { LINES } from "./lines.generated.js";
import { menuOrder } from "./navigation.js";
import { qrSvg } from "./qr.js";

export const LR_SVCS = ["bus", "train", "ferry"] as const;
export type LrSvc = (typeof LR_SVCS)[number];
/** What the page hands in. `by` is the operator's own desk: the cloud acts for it by the rules the traveller saw. */
export interface LrHost { look: () => BcLook; me: string; by: string; online: () => boolean; now: () => number; zone: () => string; currency: () => string; unit: () => number; code: () => string; digest: (s: string) => string; codes: Map<string, string> }
export interface LrState { at: "search" | "trip" | "order"; svc: LrSvc; from: string; to: string; day: string; adults: number; kids: number; kind: "" | "woman" | "chair"; trip: string; seats: string[]; order: string; cancelling: boolean; bag: LnBagKind; kg: number; adding: boolean; why: string }
export type LrAsked = { do: "pay"; order: string; amount: number } | { do: "back"; order: string } | { do: "mine" } | { do: "home" } | null;
type LrTold = { kind: "left"; next: string | null; on_top: number } | { kind: "closed"; end: "from" | "to"; other: number | null } | { kind: "moved" };
const LR_BAG: Record<LnBagKind, string> = { bag: "ln_b_bag", big: "ln_b_big", bicycle: "ln_b_bicycle", motorbike: "ln_b_motorbike", goods: "ln_b_goods" };
const LR_STEP = { taken: "ln_s_taken", loaded: "ln_s_loaded", moved: "ln_s_moved", unloaded: "ln_s_unloaded", given: "ln_s_given" } as const, LR_WORD: Record<LrSvc, string> = { bus: "bc_s_bus", train: "bc_s_train", ferry: "bc_s_ferry" }, LR_MOST = 6;
const LR_WHY: Record<string, string> = { too_heavy: "ln_why_heavy", no_room: "ln_why_room", needs_place: "ln_why_chair", women: "ln_why_women", taken: "ln_why_taken", stop_closed: "ln_why_closed" };
export const lrStart = (svc: LrSvc = "bus"): LrState => ({ at: "search", svc, from: "", to: "", day: "", adults: 1, kids: 0, kind: "", trip: "", seats: [], order: "", cancelling: false, bag: "bag", kg: 18, adding: false, why: "" });

export class RidePart {
  S: LrState = lrStart(); readonly L: LiveLine; readonly O: LineOps; private svc = new Map<string, LrSvc>(); told = new Map<string, LrTold>();
  constructor(private h: LrHost) { this.L = new LiveLine([{ id: h.by, role: "owner" }], h.now, { code: h.code, digest: h.digest }); this.O = new LineOps(this.L); }
  private get k(): BcLook { return this.h.look(); }
  private t = (w: string, v?: Record<string, string | number>): string => this.k.t(w, v);

  // ---- small parts
  private btn(act: string, word: string, kind: "primary" | "secondary" = "secondary", net = true): string { const e = this.k.esc, off = net && !this.h.online(); return `<button type="button" class="${kind}" data-act="lr:${e(act)}"${off ? ` disabled data-why="${e(this.t("bc_offline"))}"` : net ? " data-wait" : ""}>${e(word)}</button>`; }
  private head(word: string): string { const e = this.k.esc; return `<div class="bc-head"><button type="button" class="bc-back" data-act="lr:back" aria-label="${e(this.t("back"))}">${this.k.icon("ui-arrow-left")}</button><h1>${e(word)}</h1></div>`; }
  private pick(id: string, label: string, value: string, list: readonly [string, string][], order = 'data-order="fixed" data-why="time_size"'): string { const e = this.k.esc; return `<label class="bc-f" for="lr${id}"><span>${e(label)}</span><select id="lr${id}" data-in="lr:${id}" ${order}>${list.map(([v, w]) => `<option value="${e(v)}"${v === value ? " selected" : ""}>${e(w)}</option>`).join("")}</select></label>`; }
  private money(n: number): string { return this.k.money(n, this.h.currency()); }
  private clock(s: number, zone: string): string { return new Intl.DateTimeFormat(this.k.locale, { hour: "2-digit", minute: "2-digit", timeZone: zone }).format(s * 1000); }
  private date(d: string): string { return new Intl.DateTimeFormat(this.k.locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)); }
  private when(s: number, zone: string): string { return `${this.date(bkDate(s, zone))}, ${this.clock(s, zone)}`; }
  private ends(x: { trip: string; from: number; to: number }): { a: string; b: string; za: string; zb: string } { const r = this.L.route(this.L.trips.get(x.trip)!), a = r.stops[x.from]!, b = r.stops[x.to]!; return { a: a.name, b: b.name, za: a.zone, zb: b.zone }; }
  private stops(svc: LrSvc): string[] { return [...new Set([...this.L.routes.values()].filter((r) => this.svc.get(r.id) === svc).flatMap((r) => r.stops.map((s) => s.name)))]; }
  private counts(a: number, b: number): [string, string][] { return Array.from({ length: b - a + 1 }, (_, i) => [String(a + i), this.k.num(a + i)]); }

  // ---- the search
  private people(): LnPerson[] { const S = this.S, woman = S.kind === "woman" ? { woman: true } : {}, grown = Array.from({ length: S.adults }, (_, i): LnPerson => ({ who: i ? `${this.h.me}-${i + 1}` : this.h.me, age: 30, ...woman, ...(S.kind === "chair" && !i ? { chair: true } : {}) })); return [...grown, ...Array.from({ length: S.kids }, (_, i): LnPerson => ({ who: `${this.h.me}-c${i + 1}`, age: 8 }))]; }
  private open(t: LnTrip, a: number, b: number): { all: LnSeat[]; enough: boolean } { const all = [...new Map([...(this.S.kind === "woman" ? this.L.free(t.id, a, b, { woman: true }) : this.L.free(t.id, a, b)), ...(this.S.kind === "chair" ? this.L.free(t.id, a, b, { chair: true }) : [])].map((s) => [s.no, s])).values()]; return { all, enough: all.length >= this.S.adults + this.S.kids && (this.S.kind !== "chair" || all.some((s) => s.kind === "wheelchair")) }; }
  /** Every trip of the day that goes from here to there, the soonest first. */
  found(): { trip: LnTrip; from: number; to: number; seats: number; enough: boolean }[] {
    const S = this.S, out: { trip: LnTrip; from: number; to: number; seats: number; enough: boolean }[] = [];
    for (const t of this.L.trips.values()) { if (t.state !== "planned" || this.svc.get(t.route) !== S.svc) continue; const r = this.L.route(t), a = r.stops.findIndex((x) => x.name === S.from), b = r.stops.findIndex((x) => x.name === S.to); if (a < 0 || b <= a || t.closed.has(a) || t.closed.has(b)) continue; const at = this.L.at(t.id, a); if (at <= this.h.now() || bkDate(at, r.stops[a]!.zone) !== S.day) continue; const o = this.open(t, a, b); out.push({ trip: t, from: a, to: b, seats: o.all.length, enough: o.enough }); }
    return out.sort((x, y) => this.L.at(x.trip.id, x.from) - this.L.at(y.trip.id, y.from));
  }
  private total(t: LnTrip, a: number, b: number): number { const seats = this.L.vehicles.get(t.vehicle)!.seats; return this.people().reduce((n, p, i) => n + this.L.price(t.id, a, b, p, seats.find((s) => s.no === this.S.seats[i])?.add ?? 0).total, 0); }
  private fill(): void { const S = this.S, l = this.stops(S.svc), today = bkDate(this.h.now(), this.h.zone()); if (!l.includes(S.from)) S.from = l[0] ?? ""; if (!l.includes(S.to) || S.to === S.from) S.to = l.filter((x) => x !== S.from).at(-1) ?? ""; if (!S.day || S.day < today) S.day = today; }
  private search(): string {
    this.fill(); const S = this.S, { esc, num } = this.k, today = bkDate(this.h.now(), this.h.zone()), alpha = 'data-order="alpha"', air = menuOrder(this.stops(S.svc).map((x) => ({ id: x, label: x })), this.k.lang).map((x): [string, string] => [x.id, x.label]), days = Array.from({ length: 60 }, (_, i): [string, string] => [bkDay(today, i), this.date(bkDay(today, i))]), rows = this.found();
    const form = `<div class="bc-form"><div class="bc-grid">${this.pick("from", this.t("bc_f_from"), S.from, air.filter(([x]) => x !== S.to || x === S.from), alpha)}${this.pick("to", this.t("bc_f_to"), S.to, air.filter(([x]) => x !== S.from), alpha)}${this.pick("day", this.t("bc_day"), S.day, days)}${this.pick("adults", this.t("bc_f_adults"), String(S.adults), this.counts(1, LR_MOST))}${this.pick("kids", this.t("bc_f_children", { a: num(LINES.ages.lap_under), b: num(LINES.ages.child_under - 1) }), String(S.kids), this.counts(0, LR_MOST - 1))}${this.pick("kind", this.t("ln_seat_for"), S.kind, [["", this.t("ln_for_any")], ["woman", this.t("ln_for_woman")], ["chair", this.t("ln_for_chair")]], 'data-order="fixed" data-why="most_used"')}</div>${this.btn("turn", this.t("bc_l_turn"), "secondary", false)}</div>`;
    const list = rows.length ? `<ul class="bc-list" data-order="fixed" data-why="time_size">${rows.map((r) => { const z = this.ends({ trip: r.trip.id, from: r.from, to: r.to }), R = this.L.route(r.trip); return `<li class="bc-row"><button type="button" class="bc-open" data-act="lr:trip:${esc(r.trip.id)}"${r.enough ? "" : ` disabled data-why="${esc(this.t("bo_why_full"))}"`}><span class="bc-ic">${this.k.icon("ui-clock")}</span><span class="bc-txt"><strong>${esc(`${this.clock(this.L.at(r.trip.id, r.from, true), z.za)} – ${this.clock(this.L.at(r.trip.id, r.to, true), z.zb)}`)}</strong><span class="bc-sub">${esc(`${R.company} · ${R.name}`)}</span><span class="bc-when">${esc(r.enough ? this.t("bo_left_n", { n: num(r.seats) }) : this.t("bo_why_full"))}</span></span><span class="bc-price"><strong>${esc(this.money(this.total(r.trip, r.from, r.to)))}</strong></span></button></li>`; }).join("")}</ul>` : noticeHtml(this.t, { level: "info", text: this.t("bc_none"), how: this.t("bc_l_none_how") });
    return `${this.head(this.t(LR_WORD[S.svc]))}${form}${list}`;
  }

  // ---- one trip: its stops, the seats, the price
  private trip(): string {
    const S = this.S, t = this.L.trips.get(S.trip), r = t && this.L.route(t), a = r?.stops.findIndex((x) => x.name === S.from) ?? -1, b = r?.stops.findIndex((x) => x.name === S.to) ?? -1; if (!t || !r || a < 0 || b <= a) { S.at = "search"; return this.search(); }
    const { esc, num } = this.k, bus = this.L.vehicles.get(t.vehicle)!, open = this.open(t, a, b), free = new Set(open.all.map((s) => s.no)), need = S.adults + S.kids, rule = r.rules.cancel; S.seats = S.seats.filter((s) => free.has(s));
    const way = `<ol class="bc-steps" data-order="fixed" data-why="steps">${r.stops.slice(a, b + 1).map((s, i) => `<li>${this.k.icon(i && i < b - a ? "ui-go-straight" : "ui-locate")}<span><strong>${esc(this.clock(this.L.at(t.id, a + i, true), s.zone))}</strong><span data-names="off">${esc(s.name)}</span></span></li>`).join("")}</ol>`;
    const rows: LnSeat[][] = []; bus.seats.forEach((s, i) => { if (i % 4 === 0) rows.push([]); rows.at(-1)!.push(s); });
    const seats = `<fieldset class="bc-seats" data-order="fixed" data-why="numbered"><legend>${esc(this.t("bc_pick_seats"))}: <strong>${esc(S.seats.join(", ") || this.t("ln_for_any"))}</strong></legend><div class="bc-plan" dir="ltr">${rows.map((l) => `<div class="bc-seatrow">${l.map((s, i) => `${i === 2 ? '<span class="bc-aisle" aria-hidden="true"></span>' : ""}<button type="button" class="bc-seat" aria-pressed="${S.seats.includes(s.no)}"${free.has(s.no) ? "" : " disabled"} aria-label="${esc(s.kind === "women" ? this.t("ln_seat_women", { n: s.no }) : s.kind === "wheelchair" ? this.t("ln_seat_chair", { n: s.no }) : this.t(free.has(s.no) ? "bc_seat" : "bc_seat_taken", { seat: s.no }))}" data-act="lr:seat:${esc(s.no)}">${esc(s.no)}</button>`).join("")}</div>`).join("")}</div></fieldset>`;
    const free_s = BOOKINGS.cancel[rule].free_until_s, until = free_s === null ? null : this.L.at(t.id, a) - free_s, m = this.money(this.total(t, a, b));
    return `${this.head(`${S.from} – ${S.to}`)}<p class="bc-big">${esc(this.when(this.L.at(t.id, a, true), r.stops[a]!.zone))}</p><p class="bc-sub">${esc(`${r.company} · ${r.name} · ${bus.name}`)}</p>${this.late(t)}${way}${seats}${S.why ? noticeHtml(this.t, { level: "warning", text: this.t(S.why) }) : ""}
      <div class="bc-buy"><dl class="bc-sums"><div class="bc-total"><dt>${esc(`${this.t("bc_full_price")} (${num(need)})`)}</dt><dd>${esc(m)}</dd></div></dl><p class="bc-sub">${esc(until === null ? this.t("bo_never_free") : until < this.h.now() ? this.t("bc_l_fee", { fee: this.money(bkShare(this.total(t, a, b), r.rules.late_bp)) }) : this.t("bo_free_until", { time: this.when(until, r.stops[a]!.zone) }))}</p><p class="bc-sub">${esc(this.t("ln_bag_rule"))}</p><div class="bc-acts">${this.btn("pay", this.t("bc_pay_now"), "primary")}</div></div>`;
  }
  private late(t: LnTrip): string { return t.late_s ? noticeHtml(this.t, { level: "warning", text: this.t("ln_late_now", { n: this.k.num(Math.round(t.late_s / 60)) }) }) : ""; }

  // ---- the tickets
  private live(o: string): LnTicket[] { return (this.L.orders.get(o)?.tickets ?? []).map((x) => this.L.tickets.get(x)!).filter((x) => !["moved", "cancelled"].includes(x.state)); }
  private tellHtml(x: LnTicket): string {
    const d = this.told.get(x.id); if (!d) return ""; const e = this.k.esc, z = this.ends(x); if (d.kind === "moved") return noticeHtml(this.t, { level: "info", text: this.t("bc_l_moved") });
    const back = this.btn(`no:${x.id}`, this.t("bc_l_back")); if (d.kind === "closed") return `<section class="bc-ask"><h2 class="bc-g">${e(this.t("bc_l_closed", { stop: d.end === "from" ? z.a : z.b }))}</h2><div class="bc-acts">${d.other === null ? "" : this.btn(`yes:${x.id}`, this.t("ln_to_stop", { stop: this.L.route(this.L.trips.get(x.trip)!).stops[d.other]!.name }), "primary")}${back}</div></section>`;
    const n = d.next ? this.L.next(x, this.L.due_at(x), true, this.live(x.order).length)[0] : undefined; return `<section class="bc-ask"><h2 class="bc-g">${e(this.t("bc_l_left"))}</h2><p>${e(this.t("ln_on_top", { amount: this.money(this.live(x.order).reduce((m, y) => m + ((this.told.get(y.id) as { on_top?: number } | undefined)?.on_top ?? 0), 0)) }))}</p><div class="bc-acts">${n ? this.btn(`yes:${x.id}`, this.t("bc_l_next", { time: this.when(n.at, z.za) }), "primary") : ""}${back}</div></section>`;
  }
  private order(): string {
    const S = this.S, o = this.L.orders.get(S.order); if (!o || o.customer !== this.h.me) { S.at = "search"; return this.search(); } const { esc, num } = this.k, all = this.live(o.id), one = all[0] ?? this.L.tickets.get(o.tickets.at(-1)!)!, t = this.L.trips.get(one.trip)!, z = this.ends(one), paid = this.L.paidIn(o) - o.back.reduce((n, p) => n + p.amount, 0), due = Math.max(0, this.L.due(o) - paid);
    if (o.state === "held") return `${this.head(this.t(LR_WORD[S.svc]))}${noticeHtml(this.t, { level: "info", text: this.t("bc_held", { n: num(Math.max(1, Math.ceil((o.until - this.h.now()) / 60))) }) })}<p class="bc-big">${esc(`${z.a} – ${z.b}`)}</p><div class="bc-acts">${this.btn("again", this.t("bc_pay_now"), "primary")}</div>`;
    const tk = all.map((x) => { const y = this.ends(x), out = this.told.get(x.id)?.kind === "left", code = this.h.codes.get(x.id); return `<article class="bc-tkt"><header><strong>${esc(`${y.a} – ${y.b}`)}</strong>${out ? "" : `<span class="bc-chip bc-${x.state === "boarded" ? "checked_in" : "confirmed"}">${esc(this.t(x.state === "boarded" ? "ln_on_board" : "bo_s_confirmed"))}</span>`}</header><p class="bc-big">${esc(this.when(this.L.at(x.trip, x.from, true), y.za))}</p><p class="bc-sub">${esc(`${this.L.route(this.L.trips.get(x.trip)!).company} · ${this.L.vehicles.get(this.L.trips.get(x.trip)!.vehicle)!.name}`)}</p>${out ? "" : `<p><strong>${esc(x.seat ? this.t("ln_seat", { n: x.seat }) : this.t("ln_on_lap"))}</strong></p>`}${code && x.digest && !out ? `<div class="bc-qr">${qrSvg(code, this.t("bo_ticket_code"), esc)}</div><p class="bc-code" dir="ltr" aria-label="${esc(this.t("bo_ticket_code"))}">${esc(`${code.slice(0, 4)} ${code.slice(4)}`)}</p>` : ""}</article>`; }).join(""), told = all.find((x) => this.told.has(x.id));
    this.O.follow(); const bags = [...this.O.bags.values()].filter((b) => all.some((x) => x.id === b.ticket)), bagList = bags.length ? `<ul class="bc-list">${bags.map((b) => `<li class="bc-card"><strong>${esc(`${this.t(LR_BAG[b.kind])} · ${this.t("ln_n_kg", { n: num(b.kg) })}`)}</strong><p class="bc-sub">${esc(`${b.tag} · ${b.steps.length ? this.t(LR_STEP[b.steps.at(-1)!.step]) : this.t("ln_not_taken")}${b.price ? ` · ${this.money(b.price)}` : ""}`)}</p></li>`).join("")}</ul>` : "";
    const kinds = LINES.bags.kinds, add = S.adding ? `<section class="bc-ask"><h2 class="bc-g">${esc(this.t("ln_add_bag"))}</h2><div class="bc-grid">${this.pick("bag", this.t("ln_luggage"), S.bag, kinds.map((x) => [x, this.t(LR_BAG[x])]))}${this.pick("kg", this.t("ln_kg"), String(S.kg), Array.from({ length: 32 }, (_, i): [string, string] => [String((i + 1) * 5), num((i + 1) * 5)]).concat([["18", num(18)], ["23", num(23)]]).sort((p, q) => Number(p[0]) - Number(q[0])))}</div>${S.why ? noticeHtml(this.t, { level: "warning", text: this.t(S.why) }) : `<p class="bc-sub">${esc(this.t("ln_bag_rule"))}</p>`}<div class="bc-acts">${this.btn("bagok", this.t("ln_add_bag"), "primary")}${this.btn("bagno", this.t("bc_not_now"), "secondary", false)}</div></section>` : "";
    const past = all.every((x) => this.h.now() >= this.L.at(x.trip, x.from, true)), fee = o.free_until !== null && this.h.now() <= o.free_until ? 0 : all.reduce((n, x) => n + bkShare(x.price, o.late_bp), 0);
    const cancel = S.cancelling ? `<div class="bc-ask"><h2 class="bc-g">${esc(this.t("bc_cancel"))}</h2>${noticeHtml(this.t, { level: fee ? "warning" : "info", text: fee ? this.t("bc_cancel_fee", { fee: this.money(fee) }) : this.t("bc_cancel_nothing"), ...(paid > fee ? { how: this.t("bc_cancel_free", { amount: this.money(paid - fee) }) } : {}) })}<div class="bc-acts">${this.btn("cancel", this.t("bo_cancel_booking"), "primary")}${this.btn("keep", this.t("bc_not_now"), "secondary", false)}</div></div>` : "";
    const ways = !all.length || past || told && this.told.get(told.id)!.kind !== "moved" || S.cancelling || S.adding ? "" : `<div class="bc-acts">${this.btn("bag", this.t("ln_add_bag"), "secondary", false)}${this.btn("cancelling", this.t("bo_cancel_booking"), "secondary", false)}</div>`;
    return `${this.head(this.t("bc_ticket"))}${all.length ? this.late(t) : noticeHtml(this.t, { level: "info", text: this.t("bo_s_cancelled") })}${told ? this.tellHtml(told) : ""}${tk}${all.length ? `<p class="bc-sub">${esc(this.t("bc_ticket_how"))}</p>` : ""}${this.owed(o.id)}${due ? noticeHtml(this.t, { level: "info", text: this.t("bc_pay_there", { amount: this.money(due) }), fix: { label: this.t("bc_pay_now"), act: "lr:rest" } }) : ""}${all.length ? `<h2 class="bc-g">${esc(this.t("ln_luggage"))}</h2>${bagList || `<p class="bc-sub">${esc(this.t("ln_bag_rule"))}</p>`}` : ""}${add}${S.why && !S.adding ? noticeHtml(this.t, { level: "warning", text: this.t(S.why) }) : ""}${cancel}${ways}`;
  }
  private owed(id: string): string { const o = this.L.orders.get(id)!; return o.owed_back ? noticeHtml(this.t, { level: "info", text: this.t("bc_back_waits", { amount: this.money(o.owed_back) }) }) : ""; }
  /** The person's trips for My bookings. */
  trips(): string {
    const { esc, icon } = this.k, l = [...this.L.orders.values()].filter((o) => o.customer === this.h.me && ["held", "confirmed"].includes(o.state)); if (!l.length) return "";
    return `<section><h2 class="bc-g">${esc(this.t("bc_l_trips"))}</h2>${l.map((o) => { const x = this.live(o.id)[0] ?? this.L.tickets.get(o.tickets.at(-1)!)!, z = this.ends(x); return `<div class="bc-card"><button type="button" class="bc-open" data-act="lr:order:${esc(o.id)}"><span class="bc-ic">${icon("ui-go-straight")}</span><span class="bc-txt"><strong>${esc(`${z.a} – ${z.b}`)}</strong><span class="bc-sub">${esc(this.when(this.L.at(x.trip, x.from, true), z.za))}</span>${esc(this.t(x.state === "cancelled" ? "bo_s_cancelled" : o.state === "held" ? "bo_to_pay" : "bo_s_confirmed"))}${this.told.has(x.id) ? `<strong>${esc(this.t("ln_please_check"))}</strong>` : ""}</span><span class="bc-go">${icon("ui-chevron-right")}</span></button>${this.owed(o.id)}</div>`; }).join("")}</section>`;
  }
  html(): string { const S = this.S, off = this.h.online() ? "" : noticeHtml(this.t, { level: "info", text: this.t("bc_offline") }); return `<div class="bc">${off}${S.at === "search" ? this.search() : S.at === "trip" ? this.trip() : this.order()}</div>`; }
  address(): string { return `/booking/${this.S.svc}${this.S.at === "search" ? "" : `?step=${this.S.at}`}`; }
  /** What the pay step says about an order. */
  paying(id: string): { name: string; what: string } | null { const o = this.L.orders.get(id), x = o && this.L.tickets.get(o.tickets[0]!); if (!o || !x) return null; const z = this.ends(x); return { name: o.company, what: `${z.a} – ${z.b}, ${this.when(this.L.at(x.trip, x.from), z.za)}` }; }

  // ---- steps
  input(f: string, v: string): boolean {
    const S = this.S, n = Number(v) || 0; S.why = ""; if (f === "from") { if (S.to === v) S.to = S.from; S.from = v; } else if (f === "to") S.to = v; else if (f === "day") S.day = v; else if (f === "adults") S.adults = Math.min(LR_MOST, Math.max(1, n)); else if (f === "kids") S.kids = Math.min(LR_MOST - 1, Math.max(0, n)); else if (f === "kind") S.kind = v as LrState["kind"]; else if (f === "bag") S.bag = v as LnBagKind; else if (f === "kg") S.kg = n; return true;
  }
  start(svc: LrSvc): void { this.S = { ...lrStart(svc), day: this.S.day }; this.fill(); }
  act(a: string): LrAsked {
    const S = this.S, L = this.L, i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1); S.why = "";
    if (k === "back") { if (S.at === "search") return { do: "home" }; if (S.at === "order") return { do: "mine" }; S.at = "search"; return null; }
    if (k === "turn") { [S.from, S.to] = [S.to, S.from]; return null; } if (k === "trip") { S.trip = v; S.seats = []; S.at = "trip"; return null; } if (k === "order") { S.order = v; S.cancelling = S.adding = false; S.at = "order"; const t = this.live(v)[0]; if (t) S.svc = this.svc.get(L.trips.get(t.trip)!.route) ?? S.svc; return null; }
    if (k === "seat") { S.seats = S.seats.includes(v) ? S.seats.filter((x) => x !== v) : [...S.seats, v].slice(-(S.adults + S.kids)); return null; }
    if (k === "cancelling" || k === "keep") { S.cancelling = k === "cancelling"; return null; } if (k === "bag" || k === "bagno") { S.adding = k === "bag"; return null; } if (!this.h.online()) return null;
    if (k === "pay") {
      const t = L.trips.get(S.trip)!, r = L.route(t), chairs = new Set(L.vehicles.get(t.vehicle)!.seats.filter((s) => s.kind === "wheelchair").map((s) => s.no)), own = S.seats.filter((x) => !chairs.has(x)), p = this.people().map((x) => { const seat = x.chair ? undefined : own.shift(); return { ...x, ...(seat ? { seat } : {}) }; });
      const h = L.hold(t.id, r.stops.findIndex((x) => x.name === S.from), r.stops.findIndex((x) => x.name === S.to), p, { customer: this.h.me, key: L.id("key"), source: "lynkbooking" }); if (!h.ok) { S.why = LR_WHY[h.why ?? ""] ?? "bo_why_full"; return null; } S.order = h.id!; return { do: "pay", order: h.id!, amount: h.total! };
    }
    const o = L.orders.get(S.order); if (!o || o.customer !== this.h.me) return null; if (k === "again") return { do: "pay", order: o.id, amount: o.total }; if (k === "rest") return { do: "pay", order: o.id, amount: Math.max(0, L.due(o) - L.paidIn(o) + o.back.reduce((n, p) => n + p.amount, 0)) };
    if (k === "cancel") { for (const x of this.live(o.id)) { this.O.cancel(x.id, "customer", this.h.me); this.told.delete(x.id); } S.cancelling = false; return { do: "back", order: o.id }; }
    if (k === "bagok") { const x = this.live(o.id)[0]; if (!x) return null; const r = this.O.addBag(x.id, S.bag, S.kg, this.h.by); if (!r.ok) S.why = LR_WHY[r.why ?? ""] ?? "bo_why_full"; else S.adding = false; return null; }
    if (k === "yes" || k === "no") {
      let done = false; for (const x of this.live(o.id)) {   // one answer for everyone of the booking
        const d = this.told.get(x.id); if (!d || d.kind === "moved") continue; const r = d.kind === "left" ? L.leftOut(x.id, k === "yes" ? "next" : "back", this.h.by) : L.otherStop(x.id, k === "yes" ? d.other : null, this.h.by); if (!r.ok) continue;
        done = true; this.told.delete(x.id); const code = (r as { code?: string }).code; if (code && r.id) this.h.codes.set(r.id, code);
      } if (!done) { S.why = "bo_why_full"; return null; } return { do: "back", order: o.id };
    }
    return null;
  }
  /** The provider's answer, written by the cloud: only then there are tickets. */
  paid(order: string, amount: number, ref: string): boolean { const r = this.L.paid(order, amount, ref); for (const [k, c] of Object.entries(r.codes ?? {})) this.h.codes.set(k, c); return r.ok; }

  // ---- the operator's side in this sample
  /** A smaller vehicle, a closed stop or a trip that does not run: everyone it touches is told here. */
  swap(trip: string, vehicle: string): void { for (const x of this.L.swap(trip, vehicle, this.h.by).left ?? []) this.told.set(x.ticket, { kind: "left", next: x.next, on_top: x.on_top }); }
  close(trip: string, stop: number): void { const t = this.L.trips.get(trip)!; for (const x of this.L.closeStop(t.route, stop, this.h.now(), t.start + 86_400, this.h.by).told ?? []) this.told.set(x.ticket, { kind: "closed", end: x.end, other: x.other }); }
  callOff(trip: string): void { const r = this.L.cancelTrip(trip, this.h.by), out = this.L.rescue(r.people ?? [], new Set(), this.h.now() + 3 * 86_400, this.h.by); for (const p of out.placed) { const n = this.L.tickets.get(this.L.tickets.get(p.ticket)?.moved ?? ""); if (!n) continue; this.told.set(n.id, { kind: "moved" }); this.h.codes.set(n.id, p.code); } for (const x of out.waiting) this.L.cancel(x, "operator", this.h.by); }
  line(svc: LrSvc, company: string, name: string, stops: readonly (readonly [string, number, number])[], every: readonly number[], seats: number, days = 21): string {
    const u = this.h.unit(), by = this.h.by, rules: LnRules = { cancel: "flexible", late_bp: 3000, moved_bp: 2500, ages: { baby: 0, child: 5000 }, early: null, seasons: [], weekdays: {}, codes: {}, women: "choice", per_person: 6, drive_max_min: 1440, bags: { free: 1, free_kg: 23, price: Object.fromEntries(LINES.bags.kinds.map((k, i) => [k, [3, 6, 8, 25, 20][i]! * u])), most_kg: { bag: 30, big: 60, bicycle: 25, motorbike: 160, goods: 90 }, lost_most: 400 * u } };
    const id = this.L.addRoute({ name, company, currency: this.h.currency(), stops: stops.map(([n, min]) => ({ name: n, min, zone: this.h.zone() })), rules, fares: [{ from: 0, upto: stops.map(([, , p]) => Math.round(p * u)) }], papers: null }, by).id!; this.svc.set(id, svc); const first = bkDate(this.h.now(), this.h.zone());
    every.forEach((m, i) => { const v = this.L.addVehicle({ name: `${company.split(" ").map((w) => w[0]).join("")} ${i + 1}`, owner: company, lift: true, hold_kg: 900, seats: this.plan(seats) }, by).id!; for (let d = 0; d < days; d++) this.L.addTrip({ route: id, vehicle: v, driver: `${id}-${i}`, date: bkDay(first, d), minute: m }, by); }); return id;
  }
  plan(n: number): LnSeat[] { return Array.from({ length: n }, (_, i) => ({ no: `${Math.floor(i / 4) + 1}${"ABCD"[i % 4]}`, kind: i === 0 ? "wheelchair" : i > 0 && i < 4 ? "women" : "normal", add: 0 })); }
}
/** Opened once the later part has arrived. */
export const lrOpen = (h: LrHost): RidePart => new RidePart(h);
