/** LynkBooking's flights as a traveller sees them (section 8; blueprint 64.12) on ts/src/flightlive.ts: the search, a list at whole prices,
 *  what to know before paying, who travels, the price asked again when it changed, the ticket, the airline's changes, cancelling with the
 *  exact money back and the refund until it arrives. Only drawing and the person's own steps; the payment is the host's one pay step.
 *  Names and dates of birth stay on this device; nothing of a passport is asked (owner, 29 December 2026). Words bc_f_ (web/bookcust). */
import type { BcLook } from "./bookcust.js";
import { bkDay } from "./booklive.js";
import { noticeHtml } from "./errorbox.js";
import { tvAskHelp, tvCheaper, tvHelpAnswer, tvHelpState, tvMaySplit, tvRepair, tvRepaired, tvSplit } from "./flightcare.js";
import type { TvHelp, TvHelpKind, TvOther } from "./flightcare.js";
import { LiveFlights, tvAdds, tvAges, tvCovers, tvDays, tvMinutes, tvPrice, tvWarns } from "./flightlive.js";
import type { TvAddKind, TvAsk, TvCabin, TvCoverKind, TvDoors, TvLeg, TvOffer, TvOrder, TvPerson, TvPick, TvPrice, TvRow, TvSlice, TvSort, TvTerms } from "./flightlive.js";
import { menuOrder } from "./navigation.js";
import { ppHall } from "./placeplan.js";
import { PlanPick } from "./planpick.js";
import { TRAVEL } from "./travel.generated.js";
/** Example names as a passport prints them, in Latin letters in every language (hints, never values). */
const FV_NAME = { given: "Amina", family: "Uwase" } as const;

export interface FvPerson { given: string; family: string; y: string; m: string; d: string }
export interface FvState { at: "search" | "list" | "offer" | "who" | "seats" | "extras" | "review" | "date" | "order"; cabin: TvCabin; /** Only flights without a stop, leaving in this part of the day, with a bag in the price. */ direct: boolean; part: "" | "morning" | "afternoon" | "evening"; bagin: boolean; /** Seats by flight ("way.flight"), how many people get each extra, each traveller's meal, and the answer to each cover. */ seats: Record<string, string[]>; n: Partial<Record<TvAddKind, number>>; meals: string[]; yes: Partial<Record<TvCoverKind, boolean>>; leg: string; /** A ticket that gets something more or another date. */ later: string; from: string; to: string; out: string; back: string; adults: number; children: number; babies: number; bags: number; sort: TvSort; again: boolean; offer: string; who: FvPerson[]; tried: boolean; /** Where the review came from. */ told0: "seats" | "extras"; order: string; cancelling: boolean; told: string; /** Which part of looking after a trip is open: help, or a separate booking for those ticked. */ care: "" | "help" | "split"; tick: string[]; /** The flight asked of the airline. */ asked: { order: string; other: string } | null; /** The first booking a cheaper one takes the place of. */ swap: string }
export interface FvHost {
  look: () => BcLook; airports: readonly { code: string; city: string }[]; /** The suppliers' offers for a trip. */ offers: (from: string, to: string, out: string, back: string, cabin: TvCabin) => TvOffer[]; doors: TvDoors; online: () => boolean; /** The day today where the person is. */ today: () => string;
  /** The airline's other flights in place of one that is gone or moved. */ others: (o: TvOrder, slice: number) => TvOther[]; /** The same flights as the suppliers sell them now. */ again: (o: TvOrder) => TvOffer | null; /** The airline's own answer, when it comes. */ answer: (then: (ok: boolean) => void) => void;
}
const FV_CABIN = { economy: "bc_f_c_economy", premium: "bc_f_c_premium", business: "bc_f_c_business", first: "bc_l_first" } as const, FV_BRAND = { light: "bc_f_b_light", standard: "bc_f_b_standard", flex: "bc_f_b_flex" } as const, FV_SEAT = { front: "bc_f_s_front", room: "bc_f_s_room", usual: "bc_f_s_usual" } as const;
const FV_ADD = { bag: "bc_f_a_bag", sports: "bc_f_a_sports", priority: "bc_f_a_priority", lounge: "bc_f_a_lounge", wifi: "bc_f_a_wifi", meal: "bc_f_a_meal", seat: "bc_f_seats" } as const, FV_MEAL = { standard: "bc_f_m_standard", vegetarian: "bc_f_m_vegetarian", vegan: "bc_f_m_vegan", halal: "bc_f_m_halal", kosher: "bc_f_m_kosher", no_gluten: "bc_f_m_no_gluten", child: "bc_f_m_child" } as const, FV_COVER = { bags: "bc_f_v_bags", cancel: "bc_f_v_cancel", miss: "bc_f_v_miss" } as const, FV_PAYS = { bags: "bc_f_v_bags_how", cancel: "bc_f_v_cancel_how", miss: "bc_f_v_miss_how" } as const;
const kinds = ["adults", "children", "babies"] as const, blank = (): FvPerson => ({ given: "", family: "", y: "", m: "", d: "" });
export const fvStart = (): FvState => ({ at: "search", cabin: "economy", direct: false, part: "", bagin: false, seats: {}, n: {}, meals: [], yes: {}, leg: "0.0", later: "", from: "", to: "", out: "", back: "", adults: 1, children: 0, babies: 0, bags: 0, sort: "best", again: false, offer: "", who: [], tried: false, order: "", cancelling: false, told: "", care: "", tick: [], asked: null, swap: "", told0: "extras" });

export class FlightView {
  S: FvState = fvStart(); readonly F: LiveFlights;
  constructor(private h: FvHost) { this.F = new LiveFlights({ ...h.doors, reprice: (id) => h.doors.reprice(id) }); }
  private get L(): BcLook { return this.h.look(); }
  private t = (k: string, v?: Record<string, string | number>): string => this.L.t(k, v);

  // ---- small parts
  private city(code: string): string { return this.h.airports.find((a) => a.code === code)?.city ?? code; }
  private when(s: number, zone: string, day = true): string { return new Intl.DateTimeFormat(this.L.locale, { ...(day ? { weekday: "short", day: "numeric", month: "short" } : {}), hour: "2-digit", minute: "2-digit", timeZone: zone }).format(s * 1000); }
  /** From where to where, over every separate ticket of one way. */
  private where(o: TvOffer): string { const one = o.slices[1]?.separate ? o.slices.at(-1)! : o.slices[0]!; return `${this.city(o.slices[0]!.legs[0]!.from.code)} – ${this.city(one.legs.at(-1)!.to.code)}`; }
  private date(s: number): string { return new Intl.DateTimeFormat(this.L.locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(s * 1000); }
  private long(min: number): string { return this.t("bc_f_hours", { h: this.L.num(Math.floor(min / 60)), m: this.L.num(min % 60) }); }
  private money(n: number, c: string): string { return this.L.money(n, c); }
  private btn(act: string, word: string, kind: "primary" | "secondary" = "secondary", more = ""): string { return `<button type="button" class="${kind}" data-act="fv:${this.L.esc(act)}"${more}>${this.L.esc(word)}</button>`; }
  private net(): string { return this.h.online() ? " data-wait" : ` disabled data-why="${this.L.esc(this.t("bc_offline"))}"`; }
  private head(word: string): string { return `<div class="bc-head"><button type="button" class="bc-back" data-act="fv:back" aria-label="${this.L.esc(this.t("back"))}">${this.L.icon("ui-arrow-left")}</button><h1>${this.L.esc(word)}</h1></div>`; }
  private pick(id: string, label: string, value: string, list: readonly { v: string; w: string }[], order: string, bad = ""): string { return `<label class="bc-f" for="fv${id}"><span>${this.L.esc(label)}</span><select id="fv${id}" data-in="fv:${id}" ${order}${bad ? ' aria-invalid="true"' : ""}>${list.map((x) => `<option value="${this.L.esc(x.v)}"${x.v === value ? " selected" : ""}${x.v ? "" : ' data-place="first"'}>${this.L.esc(x.w)}</option>`).join("")}</select></label>`; }
  private counts(from: number, to: number): { v: string; w: string }[] { return Array.from({ length: to - from + 1 }, (_, i) => ({ v: String(from + i), w: this.L.num(from + i) })); }

  // ---- the party
  /** Before the names are known, each kind of traveller stands for a person of that age on the first day. */
  private ask(): TvAsk {
    const S = this.S, y = Number((S.out || this.h.today()).slice(0, 4)), md = (S.out || this.h.today()).slice(4).replace("-02-29", "-02-28"), people: TvPerson[] = kinds.flatMap((k) => Array.from({ length: S[k] }, (_, i): TvPerson => ({ ref: `${k}${i}`, born: `${y - (k === "adults" ? 30 : k === "children" ? 8 : 1)}${md}`, brings: "later", meets: "later" })));
    return { people, bags: S.bags };
  }
  private real(o: TvOffer): TvAsk {
    return { people: this.S.who.map((p, i) => ({ ref: `traveller${i + 1}`, born: `${p.y}-${p.m.padStart(2, "0")}-${p.d.padStart(2, "0")}`, brings: "later", meets: "later" })), bags: this.S.bags };
  }
  private problem(): string { const S = this.S; return !S.from || !S.to || S.from === S.to ? "bc_f_why_same" : S.babies > S.adults ? "bc_f_why_infants" : ""; }
  private offer(): TvOffer | undefined { return this.F.offers.find((o) => o.id === this.S.offer); }

  // ---- the search and the list
  private search(): string { this.S.at = "search"; return `${this.head(this.t("bc_s_flight"))}${this.form()}`; }
  private form(): string {
    const S = this.S, { lang } = this.L, first = this.h.today(), T = TRAVEL.ages, day = (d: string): string => new Intl.DateTimeFormat(this.L.locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
    const air = [{ v: "", w: "…" }, ...menuOrder(this.h.airports.map((a) => ({ id: a.code, label: `${a.city} (${a.code})` })), lang).map((x) => ({ v: x.id, w: x.label }))], days = Array.from({ length: 180 }, (_, i) => bkDay(first, i + 1)), alpha = 'data-order="alpha"', size = 'data-order="fixed" data-why="time_size"', bad = S.tried ? this.problem() : "";
    return `<div class="bc-form"><div class="bc-grid">${this.pick("from", this.t("bc_f_from"), S.from, air, alpha, bad === "bc_f_why_same" ? bad : "")}${this.pick("to", this.t("bc_f_to"), S.to, air, alpha, bad === "bc_f_why_same" ? bad : "")}${this.pick("out", this.t("bc_f_out"), S.out || days[0]!, days.map((d) => ({ v: d, w: day(d) })), size)}${this.pick("back", this.t("bc_f_back"), S.back, [{ v: "", w: this.t("bc_f_one_way") }, ...days.filter((d) => d >= (S.out || days[0]!)).map((d) => ({ v: d, w: day(d) }))], size)}
      ${this.pick("adults", this.t("bc_f_adults"), String(S.adults), this.counts(0, TRAVEL.party_max), size)}${this.pick("children", this.t("bc_f_children", { a: this.L.num(T.infant_under), b: this.L.num(T.child_under - 1) }), String(S.children), this.counts(0, 6), size)}${this.pick("babies", this.t("bc_f_babies", { a: this.L.num(T.infant_under) }), String(S.babies), this.counts(0, 4), size)}${this.pick("cabin", this.t("bc_f_cabin"), S.cabin, TRAVEL.cabins.map((c) => ({ v: c, w: this.t(FV_CABIN[c]) })), 'data-order="fixed" data-why="steps"')}${this.pick("bags", this.t("bc_f_bags"), String(S.bags), this.counts(0, 9), size)}</div>
      ${bad ? noticeHtml(this.t, { level: "error", text: this.t(bad), how: "", field: bad === "bc_f_why_infants" ? "fvbabies" : "fvfrom" }) : ""}${this.btn("find", this.t("bc_find"), "primary", this.net())}</div>`;
  }
  private line(s: TvSlice): string {
    const { esc, num } = this.L, a = s.legs[0]!, b = s.legs.at(-1)!, d = tvDays({ dep: a.dep, arr: b.arr, from: a.from, to: b.to });
    return `<span class="fv-line"><span class="fv-t"><strong>${esc(this.when(a.dep, a.from.zone, false))}</strong><span dir="ltr">${esc(a.from.code)}</span></span><span class="fv-mid"><span>${esc(this.long(tvMinutes(s)))}</span><span class="fv-bar" aria-hidden="true">${s.legs.slice(1).map(() => "<i></i>").join("")}</span><span>${esc(s.legs.length > 1 ? this.t("bc_f_stops", { n: num(s.legs.length - 1) }) : this.t("bc_f_direct"))}</span></span><span class="fv-t"><strong>${esc(this.when(b.arr, b.to.zone, false))}${d ? `<sup dir="ltr">${d > 0 ? "+" : "−"}${esc(num(Math.abs(d)))}</sup>` : ""}</strong><span dir="ltr">${esc(b.to.code)}</span></span></span>`;
  }
  private terms(T: TvTerms, c: string): string { return T.cancel === "all" ? this.t("bc_f_t_all") : T.cancel === "taxes" ? this.t("bc_f_t_taxes") : this.t("bc_f_t_fee", { fee: this.money(T.cancel_fee, c) }); }
  private beats(r: TvRow): string { const x = r.beats[0]; return !x || x.why === "same" ? "" : this.t(x.why === "cheaper" ? "bc_f_beats" : "bc_f_beats_refund", { name: x.supplier, amount: this.money(x.more, r.price.currency) }); }
  private list(): string {
    const S = this.S, { esc } = this.L, every = this.F.find(this.ask(), S.sort), rows = every.filter((r) => this.fits(r)), sum = `${this.city(S.from)} – ${this.city(S.to)}, ${[S.out, S.back].filter(Boolean).map((d) => new Intl.DateTimeFormat(this.L.locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`))).join(" – ")}`;
    const lone = !S.adults && !rows.length ? this.t("bc_f_why_alone") : this.t("bc_f_none");
    return `${this.head(this.t("bc_s_flight"))}<div class="bc-ask0"><button type="button" class="bc-again" aria-expanded="${S.again}" data-act="fv:again"><span>${esc(this.t("bc_understood", { what: sum }))}</span></button>${S.again ? this.form() : ""}</div>${this.near()}${every.length ? this.filters() : ""}${rows.length ? `<p class="bc-sub">${esc(this.t("bc_found_n", { n: this.L.num(rows.length) }))}</p>${this.pick("sort", this.t("bc_order"), S.sort, [{ v: "best", w: this.t("bc_o_best") }, { v: "price", w: this.t("bc_o_price") }, { v: "time", w: this.t("bc_f_o_time") }, { v: "early", w: this.t("bc_f_o_early") }], 'data-order="fixed" data-why="most_used"')}<ul class="bc-list">${rows.map((r) => { const o = r.offer, b = this.beats(r); return `<li class="bc-row"><button type="button" class="bc-open fv-open" data-act="fv:offer:${esc(o.id)}"><span class="fv-top"><strong data-names="off">${esc([...new Set(o.slices.flatMap((s) => s.legs.map((l) => l.airline)))].join(", "))}</strong><span class="bc-price">${r.fares.length > 1 ? `<span class="bc-sub">${esc(this.t("bc_f_from_price"))}</span>` : ""}<strong>${esc(this.money(r.price.total, o.currency))}</strong><span class="bc-sub">${esc(this.t("bc_full_price"))}</span></span></span>${o.slices.map((s) => this.line(s)).join("")}<span class="bc-sub">${esc(this.terms(o.terms, o.currency))}</span>${b ? `<span class="bc-sub">${esc(b)}</span>` : ""}${r.warns.length ? `<span class="fv-warn">${this.L.icon("ui-info")}<span>${esc(this.warn(r.warns[0]!))}</span></span>` : ""}</button></li>`; }).join("")}</ul><p class="bc-sub">${esc(this.t("bc_order_rule"))}</p>` : noticeHtml(this.t, { level: "info", text: lone })}`;
  }
  private warn(w: ReturnType<typeof tvWarns>[number]): string { const v = { at: this.city(w.at), n: this.L.num(w.min) }; return w.what === "long" ? this.t("bc_f_wait", { at: v.at, time: this.long(w.min) }) : this.t(({ separate: "bc_f_w_separate", short: "bc_f_w_short", night: "bc_f_w_night", visa_needed: "bc_f_w_visa_needed", visa_unknown: "bc_f_w_visa_unknown" } as Record<string, string>)[w.what]!, v); }

  // ---- one offer
  private trip(slices: readonly TvSlice[], o?: TvOrder): string {
    const { esc } = this.L, leg = (l: TvLeg, si: number, i: number): string => {
      const now = o ? this.F.times(o, si, i) : l, off = now.dep === null, dep = now.dep ?? l.dep, arr = now.arr ?? l.arr, n = slices[si]!.legs[i + 1], nd = n && (o ? this.F.times(o, si, i + 1).dep : n.dep);
      return `<li${off ? ' class="off"' : ""}><p><strong>${esc(this.when(dep, l.from.zone))}</strong> <span data-names="off">${esc(this.city(l.from.code))} (${esc(l.from.code)})</span></p><p class="bc-sub" data-names="off">${esc(`${l.airline} ${l.number}`)} · ${esc(this.long(Math.round((arr - dep) / 60)))}</p><p><strong>${esc(this.when(arr, l.to.zone))}</strong> <span data-names="off">${esc(this.city(l.to.code))} (${esc(l.to.code)})</span></p>${n && nd && !off && nd > arr ? `<p class="fv-wait">${this.L.icon("ui-clock")}<span>${esc(this.t("bc_f_wait", { at: this.city(l.to.code), time: this.long(Math.round((nd - arr) / 60)) }))}</span></p>` : ""}</li>`; };
    return slices.map((s, i) => `<section class="bc-card fv-trip"><h2 class="bc-g">${esc(slices[i]!.separate || i === 0 ? `${this.city(s.legs[0]!.from.code)} – ${this.city(s.legs.at(-1)!.to.code)}` : this.t("bc_f_back"))}</h2><ol data-order="fixed" data-why="steps">${s.legs.map((l, k) => leg(l, i, k)).join("")}</ol></section>`).join("");
  }
  /** Every line of the price: people by age, bags, seats and extras by kind, cover, LynkOmni's fee. */
  private price(p: TvPrice): string {
    const { esc, num } = this.L, by = new Map<string, { n: Set<number>; amount: number }>(), T = TRAVEL.ages, more = new Map<string, number>(); for (const l of p.lines) if (l.what === "person") { const x = by.get(l.age!) ?? { n: new Set(), amount: 0 }; x.n.add(l.who); x.amount += l.amount; by.set(l.age!, x); } else if (l.what !== "fee") { const w = l.what === "add" ? this.t(FV_ADD[l.kind as TvAddKind]) : l.what === "cover" ? this.t(FV_COVER[l.kind as TvCoverKind]) : l.what === "change" ? this.t("bc_f_change") : this.t("bc_f_more_bags"); more.set(w, (more.get(w) ?? 0) + l.amount); }
    const word = (k: string): string => k === "adult" ? this.t("bc_f_adults") : k === "child" ? this.t("bc_f_children", { a: num(T.infant_under), b: num(T.child_under - 1) }) : this.t("bc_f_babies", { a: num(T.infant_under) }), row = (a: string, b: number): string => `<div><dt>${esc(a)}</dt><dd>${esc(this.money(b, p.currency))}</dd></div>`;
    return `<dl class="bc-sums">${[...by].map(([k, x]) => row(`${word(k)}: ${num(x.n.size)}`, x.amount)).join("")}${[...more].map(([w, n]) => row(w, n)).join("")}${p.fee ? row(this.t("bc_f_fee"), p.fee) : ""}<div class="bc-total sum"><dt>${esc(this.t("bc_full_price"))}</dt><dd>${esc(this.money(p.total, p.currency))}</dd></div></dl>`;
  }
  // ---- finding better: filters and the days around
  private fits(r: TvRow): boolean {
    const S = this.S, l = r.offer.slices[0]!.legs[0]!, h = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: l.from.zone }).format(l.dep * 1000));
    return (!S.direct || r.offer.slices.every((s) => s.legs.length === 1 && !s.separate)) && (!S.part || (S.part === "morning" ? h < 12 : S.part === "afternoon" ? h >= 12 && h < 18 : h >= 18)) && (!S.bagin || r.fares.some((f) => f.offer.bags > 0));
  }
  private filters(): string {
    const S = this.S, any = { v: "", w: this.t("bc_f_any") }, size = 'data-order="fixed" data-why="time_size"', tick = (id: string, w: string, on: boolean): string => `<label><input type="checkbox" data-in="fv:${id}"${on ? " checked" : ""}> <span>${this.L.esc(w)}</span></label>`;
    return `<div class="bc-grid">${this.pick("part", this.t("bc_f_leaves"), S.part, [any, { v: "morning", w: this.t("bc_f_morning") }, { v: "afternoon", w: this.t("bc_f_afternoon") }, { v: "evening", w: this.t("bc_f_evening") }], size)}</div><div class="bc-needs">${tick("direct", this.t("bc_f_direct"), S.direct)}${tick("bagin", this.t("bc_f_bagin"), S.bagin)}</div>`;
  }
  /** The lowest whole price for the same party on the days around, the way back moved with it. */
  private days(out: string, back: string): { out: string; back: string; low: number; currency: string }[] {
    const S = this.S, first = this.h.today(), F = new LiveFlights(this.h.doors), l: { out: string; back: string; low: number; currency: string }[] = [];
    for (let d = -3; d <= 3; d++) { const o = bkDay(out, d), b = back ? bkDay(back, d) : ""; if (o <= first) continue; F.offers = this.h.offers(S.from, S.to, o, b, S.cabin); const r = F.find(this.ask(), "price")[0]; if (r) l.push({ out: o, back: b, low: r.price.total, currency: r.price.currency }); } return l;
  }
  private near(): string {
    const S = this.S, l = this.days(S.out, S.back), low = Math.min(...l.map((x) => x.low)), { esc } = this.L; if (l.length < 2) return "";
    return `<section aria-label="${esc(this.t("bc_f_near"))}"><h2 class="bc-g">${esc(this.t("bc_f_near"))}</h2><div class="fv-days" data-order="fixed" data-why="time_size" tabindex="0" role="group" aria-label="${esc(this.t("bc_f_near"))}">${l.map((x) => `<button type="button" class="fv-day${x.low === low ? " low" : ""}" aria-pressed="${x.out === S.out}" data-act="fv:day:${x.out}"><span>${esc(this.short(x.out))}</span><strong>${esc(this.money(x.low, x.currency))}</strong></button>`).join("")}</div></section>`;
  }
  private short(d: string): string { return new Intl.DateTimeFormat(this.L.locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)); }
  // ---- the airline's fares side by side, and what changing or cancelling costs
  private changes(T: TvTerms, c: string): string { return T.change === "free" ? this.t("bc_f_ch_free") : T.change === "no" ? this.t("bc_f_ch_no") : this.t("bc_f_ch_fee", { fee: this.money(T.change_fee, c) }); }
  private facts(o: TvOffer): string[] { return [this.t("bc_f_bag_in", { n: this.L.num(o.bags) }), this.changes(o.terms, o.currency), this.terms(o.terms, o.currency)]; }
  private fares(o: TvOffer): string {
    const { esc } = this.L, row = this.F.find(this.ask(), "price").find((r) => r.fares.some((f) => f.offer.id === o.id)), l = row?.fares.length ? row.fares : [], good = (x: TvOffer, i: number): boolean => (i === 0 ? x.bags > 0 : i === 1 ? x.terms.change !== "no" : x.terms.cancel !== "taxes"), list = (x: TvOffer): string => `<ul class="fv-facts">${this.facts(x).map((w, i) => `<li>${this.L.icon(good(x, i) ? "ui-check" : "ui-info")}<span>${esc(w)}</span></li>`).join("")}${x.terms.free_s && x.terms.cancel !== "all" ? `<li>${this.L.icon("ui-check")}<span>${esc(this.t("bc_f_t_free", { time: this.when(this.h.doors.now() + x.terms.free_s, x.slices[0]!.legs[0]!.from.zone) }))}</span></li>` : ""}</ul>`;
    if (l.length < 2) return list(o);
    return `<section><h2 class="bc-g">${esc(this.t("bc_f_fares"))}</h2><div class="fv-fares" role="radiogroup" aria-label="${esc(this.t("bc_f_fares"))}" data-order="fixed" data-why="time_size">${l.map((f) => `<label class="bc-card fv-fare"><span class="fv-top"><span><input type="radio" name="fvfare" data-in="fv:fare" value="${esc(f.offer.id)}"${f.offer.id === o.id ? " checked" : ""}> <strong>${esc(this.t(FV_BRAND[f.offer.brand ?? "standard"]))}</strong></span><strong>${esc(this.money(f.price.total, f.price.currency))}</strong></span>${list(f.offer)}</label>`).join("")}</div></section>`;
  }
  // ---- seats, extras and cover
  /** The offer and the ages these pages are about: a new booking, or a ticket that gets something more. */
  private on(): { offer: TvOffer; ages: ReturnType<typeof tvAges>; order: TvOrder | null } | null { const o = this.S.later ? this.F.get(this.S.later) : undefined; if (o) return { offer: o.offer, ages: o.ages, order: o }; const x = this.offer(); return x ? { offer: x, ages: tvAges(x, this.real(x).people), order: null } : null; }
  private flights(o: TvOffer): { k: string; slice: number; leg: number; l: TvLeg }[] { return o.slices.flatMap((s, slice) => s.legs.map((l, leg) => ({ k: `${slice}.${leg}`, slice, leg, l }))); }
  private sitting(x: { ages: ReturnType<typeof tvAges> }, slice: number): number[] { return x.ages.map((a, i) => (a[slice] === "infant" ? -1 : i)).filter((i) => i >= 0); }
  /** What was chosen, as the airline is asked for it. */
  private picks(): TvPick[] {
    const x = this.on(), S = this.S, out: TvPick[] = []; if (!x) return out; const had = new Set((x.order?.adds ?? []).map((a) => `${a.kind}|${a.who}|${a.slice}|${a.leg}|${a.label ?? ""}`)), add = (p: TvPick): void => { if (!had.has(`${p.kind}|${p.who}|${p.slice}|${p.leg}|${p.label ?? ""}`) && !x.order?.flown.includes(p.slice)) out.push(p); };
    for (const f of this.flights(x.offer)) { const sit = this.sitting(x, f.slice); (S.seats[f.k] ?? []).forEach((label, i) => { if (sit[i] !== undefined) add({ kind: "seat", who: sit[i]!, slice: f.slice, leg: f.leg, label }); }); S.meals.forEach((m, i) => { if (m && sit.includes(i)) add({ kind: "meal", who: i, slice: f.slice, leg: f.leg, label: m }); }); if (S.n.wifi) for (const i of sit.slice(0, S.n.wifi)) add({ kind: "wifi", who: i, slice: f.slice, leg: f.leg }); }
    for (const kind of TRAVEL.adds.person_slice) x.offer.slices.forEach((_, slice) => { for (const i of this.sitting(x, slice).slice(0, S.n[kind] ?? 0)) add({ kind, who: i, slice, leg: 0 }); }); return out;
  }
  private covers(): TvCoverKind[] { return TRAVEL.covers.kinds.filter((k) => this.S.yes[k]); }
  /** The whole price with everything chosen so far; for a ticket, only what is new. */
  private sum(): TvPrice | null {
    const x = this.on(); if (!x) return null; const a = tvAdds(x.offer, x.ages, this.picks(), this.F.seats), adds = "why" in a ? [] : a.adds; if (x.order) { const had = (p: TvPick): number => x.order!.adds.find((y) => y.kind === p.kind && y.who === p.who && y.slice === p.slice && y.leg === p.leg)?.amount ?? 0, lines = adds.map((p) => ({ what: "add" as const, who: p.who, slice: p.slice, age: null, amount: Math.max(0, p.amount - had(p)), kind: p.kind })).filter((l) => l.amount), n = lines.reduce((m, l) => m + l.amount, 0); return { lines, fare: n, fee: 0, total: n, currency: x.offer.currency }; }
    return tvPrice(x.offer, x.ages, this.S.bags, this.h.doors.fee(x.offer), adds, tvCovers(x.offer, x.ages.length, this.covers()));
  }
  private foot(next: string, word: string, skip = ""): string { const p = this.sum()!; return `<div class="bc-buy"><dl class="bc-sums"><div class="bc-total sum"><dt>${this.L.esc(this.t(this.S.later ? "bo_to_pay" : "bc_full_price"))}</dt><dd>${this.L.esc(this.money(p.total, p.currency))}</dd></div></dl><div class="bc-acts">${this.btn(next, word, "primary")}${skip}</div></div>`; }
  private seating = new Map<string, PlanPick>();
  private seatsHtml(): string {
    const x = this.on(); if (!x) return this.search(); const { esc, num } = this.L, S = this.S, fl = this.flights(x.offer).filter((f) => !x.order?.flown.includes(f.slice)), f = fl.find((y) => y.k === S.leg) ?? fl[0]!, m = this.F.seats?.(x.offer, f.slice, f.leg) ?? null, i = fl.indexOf(f), next = fl[i + 1], sit = this.sitting(x, f.slice), key = `${x.offer.id}|${f.k}`; S.leg = f.k; let body = noticeHtml(this.t, { level: "info", text: this.t("bc_f_no_seats"), how: "" });
    if (m) {
      const P = ppHall("front", m.rows.map((r) => ({ n: m.across, count: r.to - r.from + 1, from: r.from - 1, price: r.price, by: "vehicle" as const, name: `${this.t(FV_SEAT[r.kind])}, ${num(r.from)}–${num(r.to)}` })), m.walks), mine = new Set(x.order?.adds.filter((a) => a.kind === "seat" && a.slice === f.slice && a.leg === f.leg).map((a) => a.label)), gone = new Set(P.places().filter((q) => m.taken.includes(q.label) && !mine.has(q.label)).map((q) => q.id)), old = this.seating.get(key);
      const p = new PlanPick({ t: this.t, esc, num, money: (n) => this.money(n, x.offer.currency), act: "fv:pk", people: () => sit.length, own_alone: true }, P, gone); p.seats = S.seats[f.k] ?? []; if (old) { p.zoom = old.zoom; p.note = old.note; p.to = old.to; } this.seating.set(key, p); body = p.html();
    }
    const got = S.seats[f.k] ?? [], names = this.who_names(x.order), list = got.length ? `<dl class="bc-sums fv-nums">${got.map((s, j) => `<div><dt data-names="off">${esc(names[sit[j]!] ?? "")}</dt><dd dir="ltr">${esc(s)}</dd></div>`).join("")}</dl>` : "";
    return `${this.head(this.t("bc_f_pick_seats"))}${fl.length > 1 ? `<div class="pp-tabs" role="tablist" aria-label="${esc(this.t("bc_f_pick_seats"))}">${fl.map((y) => `<button type="button" role="tab" aria-selected="${y === f}" data-act="fv:leg:${y.k}">${esc(`${this.city(y.l.from.code)} – ${this.city(y.l.to.code)}`)}</button>`).join("")}</div>` : ""}<p class="bc-sub" data-names="off">${esc(`${f.l.airline} ${f.l.number} · ${this.when(f.l.dep, f.l.from.zone)}`)}</p>${S.told === "seat_taken" ? noticeHtml(this.t, { level: "warning", text: this.t("bc_f_seat_gone"), how: "" }) : ""}${body}${list}${got.length ? "" : `<p class="bc-sub">${esc(this.t("bc_f_seat_later"))}</p>`}${this.foot(next ? `leg:${next.k}` : S.later ? "review" : "extras", this.t(next ? "bc_f_next_flight" : "bc_f_continue"))}`;
  }
  private who_names(o: TvOrder | null): string[] { return o ? this.people(o) : this.S.who.map((p, i) => `${p.given} ${p.family}`.trim() || this.t("bc_person", { n: this.L.num(i + 1) })); }
  private extrasHtml(): string {
    const x = this.on(); if (!x) return this.search(); const { esc, num } = this.L, S = this.S, o = x.offer, c = o.currency, price = (k: string): number | null => o.adds?.find((a) => a.kind === k)?.price ?? null, names = this.who_names(x.order), most = x.ages.filter((a) => a[0] !== "infant").length, size = 'data-order="fixed" data-why="time_size"', meal = price("meal");
    const one = (k: TvAddKind): string => { const n = price(k); return n === null ? "" : `<div class="bc-card fv-add">${this.pick(`n.${k}`, this.t(FV_ADD[k]), String(S.n[k] ?? 0), this.counts(0, most), size)}<p class="bc-sub">${esc(this.t((TRAVEL.adds.person_leg as readonly string[]).includes(k) ? "bc_f_each_flight" : "bc_f_each_way", { amount: this.money(n, c) }))}</p></div>`; };
    const bags = x.order ? one("bag") : `<div class="bc-card fv-add">${this.pick("bags", this.t("bc_f_bags"), String(S.bags), this.counts(0, 9), size)}<p class="bc-sub">${esc(`${this.t("bc_f_bag_in", { n: num(o.bags) })}. ${this.t("bc_f_a_bag")}: ${this.t("bc_f_each_way", { amount: this.money(o.bag_price, c) })}`)}</p></div>`;
    const meals = meal === null ? "" : `<fieldset class="bc-card fv-p"><legend class="bc-g">${esc(this.t("bc_f_a_meal"))}</legend><p class="bc-sub">${esc(this.t("bc_f_each_flight", { amount: this.money(meal, c) }))}</p>${x.ages.map((a, i) => (a[0] === "infant" ? "" : this.pick(`meal.${i}`, names[i]!, S.meals[i] ?? "", [{ v: "", w: this.t("bc_l_none") }, ...menuOrder(TRAVEL.adds.meals.map((id) => ({ id: id as string, label: this.t(FV_MEAL[id]) })), this.L.lang).map((q) => ({ v: q.id, w: q.label }))], 'data-order="alpha"'))).join("")}</fieldset>`;
    const cover = x.order || !o.covers?.length ? "" : `<section><h2 class="bc-g">${esc(this.t("bc_f_protect"))}</h2><p class="bc-sub">${esc(this.t("bc_f_v_by", { name: o.covers[0]!.insurer, n: num(TRAVEL.covers.free_s / 86400) }))}</p>${o.covers.map((v) => `<fieldset class="bc-card fv-p"><legend class="fv-top"><strong>${esc(this.t(FV_COVER[v.kind]))}</strong><strong>${esc(this.money(v.price * x.ages.length, c))}</strong></legend><p>${esc(this.t(FV_PAYS[v.kind], { most: this.money(v.most, c) }))}</p><div class="fv-yes">${([true, false] as const).map((y) => `<label class="fv-opt"><input type="radio" name="fvc${v.kind}" data-in="fv:cover.${v.kind}" value="${y ? "yes" : "no"}"${S.yes[v.kind] === y ? " checked" : ""}> <span>${esc(this.t(y ? "bc_f_v_yes" : "bc_f_v_no"))}</span></label>`).join("")}</div></fieldset>`).join("")}</section>`;
    return `${this.head(this.t("bc_f_extras"))}<div class="fv-more">${bags}${one("sports")}${one("priority")}${one("lounge")}${one("wifi")}</div>${meals}${cover}${this.foot("review", this.t("bc_f_continue"))}`;
  }
  /** Everything on one page before the yes: flights, who sits where, every cost, and what a change of plans costs. */
  private reviewHtml(): string {
    const x = this.on(); if (!x) return this.search(); const { esc } = this.L, S = this.S, o = x.offer, p = this.sum()!, names = this.who_names(x.order), picks = this.picks(), T = o.terms, told = S.told ? noticeHtml(this.t, { level: "warning", text: this.t(S.told === "seat_taken" ? "bc_f_seat_gone" : "bc_f_gone"), fix: { label: this.t("bc_f_pick_seats"), act: "fv:seats" } }) : "", mine = (i: number): string => [...picks.filter((q) => q.who === i && q.kind === "seat").map((q) => q.label!), ...new Set(picks.filter((q) => q.who === i && q.kind !== "seat").map((q) => (q.kind === "meal" ? this.t(FV_MEAL[q.label as keyof typeof FV_MEAL]) : this.t(FV_ADD[q.kind]))))].join(", ");
    const who = `<section class="bc-card"><h2 class="bc-g">${esc(this.t("bc_f_who"))}</h2><dl class="bc-sums fv-nums">${names.map((n, i) => `<div><dt data-names="off">${esc(n)}</dt><dd>${esc(mine(i))}</dd></div>`).join("")}</dl></section>`, plans = `<section class="bc-card"><h2 class="bc-g">${esc(this.t("bc_f_plans"))}</h2><ul class="fv-facts">${[this.changes(T, o.currency), this.terms(T, o.currency), ...(T.free_s && !x.order ? [this.t("bc_f_t_free", { time: this.when(this.h.doors.now() + T.free_s, o.slices[0]!.legs[0]!.from.zone) })] : []), this.t("bc_f_adds_back")].map((w) => `<li>${this.L.icon("ui-info")}<span>${esc(w)}</span></li>`).join("")}</ul></section>`;
    if (x.order) return `${this.head(this.t("bc_f_more"))}${told}${who}${picks.length ? `<div class="bc-buy">${this.price(p)}${this.btn("ask", this.t(p.total ? "bc_pay_now" : "bc_f_send"), "primary", this.net())}</div>` : noticeHtml(this.t, { level: "info", text: this.t("bc_f_nothing_new"), how: "" })}`;
    return `${this.head(this.t("bc_f_review"))}${told}${this.trip(o.slices)}${who}${plans}<div class="bc-buy">${this.price(p)}<div class="bc-acts">${this.btn("book", this.t("bc_pay_now"), "primary", this.net())}${o.hold ? this.btn("hold", this.t("bc_f_hold"), "secondary", this.net()) : ""}</div></div>`;
  }
  // ---- another date for a ticket
  private moves(o: TvOrder): { day: string; offer: TvOffer; fare: number; fee: number; ask: number }[] {
    const a = o.offer.slices[0]!.legs[0]!, z = o.offer.slices[0]!.legs.at(-1)!, zone = a.from.zone, day = (s: number, tz: string): string => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: tz }).format(s * 1000), b = o.offer.slices[1]?.legs[0], out0 = day(a.dep, zone), back0 = b && !o.offer.slices[1]!.separate ? day(b.dep, b.from.zone) : "", F = new LiveFlights({ ...this.h.doors }), l: { day: string; offer: TvOffer; fare: number; fee: number; ask: number }[] = [];
    for (let d = -7; d <= 14; d++) { const out = bkDay(out0, d); if (!d || out <= this.h.today()) continue; const to = b && !back0 ? o.offer.slices.at(-1)!.legs.at(-1)!.to.code : z.to.code; for (const n of this.h.offers(a.from.code, to, out, back0 && bkDay(back0, d), o.offer.cabin ?? "economy")) { if (n.brand !== o.offer.brand || n.supplier !== o.offer.supplier || n.slices[0]!.legs[0]!.airline !== a.airline) continue; F.orders = [{ ...o, later: null }]; if (F.move(o.id, n).ok) { const q = F.orders[0]!.later!; l.push({ day: out, offer: n, fare: q.fare, fee: q.fee, ask: q.ask }); break; } } } return l;
  }
  private dateHtml(): string {
    const o = this.F.get(this.S.later); if (!o) return this.trips(); const { esc } = this.L, c = o.offer.currency, l = this.moves(o), x = l.find((y) => y.offer.id === this.S.offer);
    return `${this.head(this.t("bc_f_new_date"))}${this.trip(o.offer.slices, o)}<p>${esc(this.changes(o.offer.terms, c))}</p>${l.length ? `<h2 class="bc-g">${esc(this.t("bc_f_new_date"))}</h2><div class="fv-days wrap" data-order="fixed" data-why="time_size">${l.map((y) => `<button type="button" class="fv-day" aria-pressed="${y === x}" data-act="fv:to:${esc(y.offer.id)}"><span>${esc(this.short(y.day))}</span><strong>${esc(y.ask ? `+${this.money(y.ask, c)}` : this.money(0, c))}</strong></button>`).join("")}</div>` : noticeHtml(this.t, { level: "info", text: this.t("bc_f_no_other"), how: "" })}
      ${x ? `${this.trip(x.offer.slices)}${o.adds.some((q) => q.kind === "seat") ? noticeHtml(this.t, { level: "info", text: this.t("bc_f_seats_again"), how: "" }) : ""}<div class="bc-buy"><dl class="bc-sums">${[[this.t("bc_f_fare_more"), x.fare], [this.t("bc_f_change_fee"), x.fee]].map(([w, n]) => `<div><dt>${esc(String(w))}</dt><dd>${esc(this.money(Number(n), c))}</dd></div>`).join("")}<div class="bc-total sum"><dt>${esc(this.t("bo_to_pay"))}</dt><dd>${esc(this.money(x.ask, c))}</dd></div></dl>${this.btn("ask", this.t(x.ask ? "bc_pay_now" : "bc_f_send"), "primary", this.net())}</div>` : ""}`;
  }
  /** A change on its way, and what became of it. */
  private laterHtml(o: TvOrder): string {
    const l = o.later; if (!l) return ""; const m = this.money(l.ask, o.price.currency); if (l.state === "asks" || l.state === "paying") return noticeHtml(this.t, { level: "info", text: this.t("bc_f_l_open", { amount: m }), fix: { label: this.t("bc_pay_now"), act: "fv:laterpay" } });
    return l.state === "sent" ? noticeHtml(this.t, { level: "info", text: this.t("bc_f_asked"), how: "" }) : l.state === "done" ? noticeHtml(this.t, { level: "success", text: this.t("bc_f_l_done") }) : noticeHtml(this.t, { level: "warning", text: `${this.t("bc_f_l_no")}${l.ask ? ` ${this.t(l.state === "back" ? "bc_back_done" : "bc_back_waits", { amount: m })}` : ""}`, how: "" });
  }
  private one(): string {
    const o = this.offer(); if (!o) return this.list(); const a = this.ask(), { esc } = this.L, w = tvWarns(o, a.people, this.h.doors.entry).filter((x) => x.what !== "long");
    return `${this.head(`${this.city(this.S.from)} – ${this.city(this.S.to)}`)}${this.trip(o.slices)}${w.map((x) => noticeHtml(this.t, { level: x.what === "night" || x.what === "visa_unknown" ? "info" : "warning", text: this.warn(x), how: "" })).join("")}
      ${this.fares(o)}<div class="bc-buy">${this.price(tvPrice(o, tvAges(o, a.people), a.bags, this.h.doors.fee(o)))}${this.btn("who", this.t("bc_f_choose"), "primary")}</div>`;
  }
  private who(): string {
    const o = this.offer(); if (!o) return this.list(); const { esc, num } = this.L, S = this.S, y0 = Number(this.h.today().slice(0, 4)), months = Array.from({ length: 12 }, (_, i) => ({ v: String(i + 1), w: new Intl.DateTimeFormat(this.L.locale, { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, i, 15))) })), size = 'data-order="fixed" data-why="time_size"';
    const text = (i: number, k: "given" | "family", bad: string): string => `<label class="bc-f" for="fv${k}${i}"><span>${esc(this.t(`bc_f_${k}`))}</span><input id="fv${k}${i}" type="text" autocomplete="off" autocapitalize="words" placeholder="${FV_NAME[k]}" data-in="fv:p.${i}.${k}" data-names="off" value="${esc(S.who[i]![k])}"${bad ? ' aria-invalid="true"' : ""}></label>`;
    return `${this.head(this.t("bc_f_who"))}${S.who.map((p, i) => { const e = S.tried ? this.wrong(p, o) : "", field = p.given.trim() ? "family" : "given";
      return `<fieldset class="bc-card fv-p"><legend class="bc-g">${esc(this.t("bc_person", { n: num(i + 1) }))}</legend>${text(i, "given", e === "bo_why_name" && field === "given" ? e : "")}${text(i, "family", e === "bo_why_name" && field === "family" ? e : "")}<p class="fv-lab" id="fvb${i}">${esc(this.t("bc_f_born"))}</p><div class="fv-born" role="group" aria-labelledby="fvb${i}">${this.pick(`p.${i}.d`, "", p.d, [{ v: "", w: "–" }, ...this.counts(1, 31)], size)}${this.pick(`p.${i}.m`, "", p.m, [{ v: "", w: "–" }, ...months], size)}${this.pick(`p.${i}.y`, "", p.y, [{ v: "", w: "–" }, ...Array.from({ length: 111 }, (_, k) => ({ v: String(y0 - k), w: String(y0 - k) }))], size)}</div>${e ? noticeHtml(this.t, { level: "error", text: this.t(e), how: this.t("fd_type_again"), field: `fv${field}${i}` }) : ""}</fieldset>`; }).join("")}<div class="bc-acts">${this.btn("make", this.t("bc_f_continue"), "primary", this.net())}</div>`;
  }
  /** What is missing or wrong with one traveller: the first thing to put right. */
  private wrong(p: FvPerson, o: TvOffer): string {
    if (!p.given.trim() || !p.family.trim()) return "bo_why_name"; const b = `${p.y}-${p.m.padStart(2, "0")}-${p.d.padStart(2, "0")}`; if (!p.y || !p.m || !p.d || bkDay(b, 0) !== b || b > this.h.today()) return "bo_why_time"; return "";
  }

  // ---- looking after a booked trip (ts/src/flightcare.ts)
  helps = new Map<string, TvHelp[]>(); /** A cheaper booking and the one it takes the place of. */ swaps = new Map<string, string>();
  private people(o: TvOrder): string[] { return o.people.map((_, i) => this.names.get(o.id)?.[i] ?? this.t("bc_person", { n: this.L.num(i + 1) })); }
  /** Another flight in place of the one that is gone: only those that keep the whole trip whole and have seats for everyone. */
  private repair(o: TvOrder, slice: number): string {
    const r = tvRepair(this.F, o, slice, this.h.others(o, slice)), free = r.fits.filter((x) => !x.extra), { esc } = this.L; if (!free.length) return `<p>${esc(this.t("bc_f_no_other"))}</p>`;
    return `<section><h2 class="bc-g">${esc(this.t("bc_f_others"))}</h2>${free.map((x) => { const a = x.legs[0]!, z = x.legs.at(-1)!; return `<div class="bc-card"><p><strong>${esc(this.when(a.dep, a.from.zone))}</strong> ${esc(this.city(a.from.code))}</p><p class="bc-sub">${esc(`${a.airline} ${a.number}`)}</p><p><strong>${esc(this.when(z.arr, z.to.zone))}</strong> ${esc(this.city(z.to.code))}</p><div class="bc-acts">${this.btn(`other:${slice}:${x.id}`, this.t("bc_f_choose"), "primary", this.net())}</div></div>`; }).join("")}</section>`;
  }
  private cheaper(o: TvOrder): string {
    const old = this.swaps.get(o.id), was = old ? this.F.get(old) : undefined, c = was && this.F.cancelling(was.id); if (was && c) return noticeHtml(this.t, { level: "info", text: `${this.t("bc_f_ref")}: ${was.reference}. ${this.t("bc_cancel_free", { amount: this.money(c.back, was.price.currency) })}`, fix: { label: this.t("bo_cancel_booking"), act: `fv:drop:${was.id}` } });
    if (o.right || o.changes.length || [...this.swaps.values()].includes(o.id)) return ""; const now = this.h.again(o), x = now && tvCheaper(this.F, o, now, this.h.doors.fee(now)); return x ? noticeHtml(this.t, { level: "info", text: this.t("bc_cheaper", { amount: this.money(x.saves, o.price.currency) }), fix: { label: this.t("bc_cheaper_yes"), act: "fv:swap" } }) : "";
  }
  /** Help on every flight, and each airline's own answer beside it. */
  private help(o: TvOrder): string {
    const { esc } = this.L, h = this.helps.get(o.id) ?? [], names = this.people(o), open = this.S.care === "help"; if (!h.length && !open) return "";
    const each = [...new Set(h.map((x) => `${x.who}|${x.kind}`))].map((k) => { const mine = h.filter((x) => `${x.who}|${x.kind}` === k), s = tvHelpState(this.F, o, mine, this.h.doors.now()), one = mine[0]!; return `<div class="fv-help"><p><strong data-names="off">${esc(names[o.people.indexOf(one.who)] ?? "")}</strong> ${esc(this.t(`bc_f_h_${one.kind}`))}</p><ul>${mine.map((x) => { const l = o.offer.slices[x.slice]!.legs[x.leg]!; return `<li><span>${esc(`${this.city(l.from.code)} – ${this.city(l.to.code)}`)}</span>${this.L.chat.chip(x.state)}</li>`; }).join("")}</ul>${s.state === "confirmed" ? `<p class="bc-sub">${esc(this.t("bc_f_help_yes"))}</p>` : s.person ? `<p class="bc-sub">${esc(this.t("bc_f_help_person"))}</p>` : ""}</div>`; }).join("");
    const ask = open ? `<div class="fv-asks">${o.people.length > 1 ? this.pick("helpwho", this.t("bc_f_who"), this.S.tick[0] ?? o.people[0]!, o.people.map((v, i) => ({ v, w: names[i]! })), 'data-order="fixed" data-why="numbered"') : ""}${this.HELP().map((k) => this.btn(`help:${k.id}`, k.label, "secondary", this.net())).join("")}${this.btn("care:", this.t("bc_not_now"))}</div>` : "";
    return `<section class="bc-card" aria-live="polite"><h2 class="bc-g">${esc(this.t("bc_f_help"))}</h2>${each}${ask}</section>`;
  }
  private HELP(): { id: string; label: string }[] { return menuOrder(TRAVEL.help.kinds.map((id) => ({ id: id as string, label: this.t(`bc_f_h_${id}`) })), this.L.lang); }
  private split(o: TvOrder): string {
    const { esc } = this.L, names = this.people(o), n = this.S.tick.length; if (this.S.care !== "split" || o.people.length < 2) return "";
    return `<section class="bc-card"><h2 class="bc-g">${esc(this.t("bc_f_split"))}</h2><p>${esc(this.t("bc_f_split_how"))}</p><div class="bc-needs">${o.people.map((p, i) => `<label><input type="checkbox" data-in="fv:tick.${esc(p)}"${this.S.tick.includes(p) ? " checked" : ""}> <span data-names="off">${esc(names[i]!)}</span></label>`).join("")}</div>${this.S.told ? noticeHtml(this.t, { level: "error", text: this.t(this.S.told === "alone_no" ? "bc_f_why_alone" : "bc_f_why_infants"), how: "" }) : ""}<div class="bc-acts">${this.btn("split", this.t("bc_f_split"), "primary", n && n < o.people.length ? this.net() : ` disabled data-why="${esc(this.t("bc_f_split_how"))}"`)}${this.btn("care:", this.t("bc_not_now"))}</div></section>`;
  }
  /** What one traveller has on this ticket: seats and extras. */
  private own(o: TvOrder, i: number): string { const l = o.adds.filter((x) => x.who === i), w = [...l.filter((x) => x.kind === "seat" && x.label).map((x) => this.t("bc_seat", { seat: x.label! })), ...new Set(l.filter((x) => x.kind !== "seat").map((x) => (x.kind === "meal" ? this.t(FV_MEAL[x.label as keyof typeof FV_MEAL]) : this.t(FV_ADD[x.kind]))))]; return w.length ? `<span class="bc-sub">${this.L.esc(w.join(", "))}</span>` : ""; }
  private care(o: TvOrder): string {
    const near = !o.flown.length; const may = near && (!o.later || ["done", "back"].includes(o.later.state)); return `${this.laterHtml(o)}${o.adds.some((x) => x.kind === "seat" && !x.label) && may ? noticeHtml(this.t, { level: "warning", text: this.t("bc_f_seats_again"), fix: { label: this.t("bc_f_pick_seats"), act: "fv:later:seats" } }) : ""}${this.help(o)}${this.split(o)}<div class="bc-acts">${may ? `${this.btn("later:seats", this.t("bc_f_pick_seats"))}${this.btn("later:extras", this.t("bc_f_extras"))}${o.offer.terms.change !== "no" ? this.btn("later:date", this.t("bc_f_new_date")) : ""}` : ""}${near && this.S.care !== "help" ? this.btn("care:help", this.t("bc_f_help")) : ""}${near && o.people.length > 1 && o.paid.length === 1 && !o.covers.length && this.S.care !== "split" && !this.helps.get(o.id)?.length ? this.btn("care:split", this.t("bc_f_split")) : ""}${this.btn("cancelling", this.t("bo_cancel_booking"))}</div>`;
  }

  // ---- the order, its ticket, its changes and its money
  private owed(o: TvOrder): string {
    const x = o.owed; if (!x || o.state !== "refund_due") return ""; const amount = this.money(x.card + x.credit, o.price.currency), late = x.by < this.h.doors.now();
    return noticeHtml(this.t, { level: late ? "warning" : "info", text: this.t(x.who === "airline" ? "bc_f_owed_airline" : "bc_f_owed_partner", { amount, date: this.date(x.by) }), how: late ? this.t("bc_f_owed_late") : "" });
  }
  private orderHtml(): string {
    const o = this.F.get(this.S.order); if (!o) return this.trips(); const { esc, num } = this.L, S = this.S, zone = o.offer.slices[0]!.legs[0]!.from.zone, m = (n: number): string => this.money(n, o.price.currency), chip = this.L.chat.chip(TRAVEL.shown_state[o.state]), before = ["held", "ready", "asks_yes"].includes(o.state);
    const parts: string[] = [this.head(this.where(o.offer))];
    if (o.state === "ticketed") parts.push(`<article class="bc-tkt"><header><strong>${esc(this.t("bc_ticket"))}</strong>${chip}</header><p class="bc-sub">${esc(this.t("bc_f_ref"))}</p><p class="bc-code" dir="ltr">${esc(o.reference)}</p><dl class="bc-sums fv-nums">${o.tickets.map((x, i) => `<div><dt data-names="off">${esc(this.names.get(o.id)?.[i] ?? this.t("bc_person", { n: num(i + 1) }))}</dt><dd><span dir="ltr">${esc(x.number)}</span>${this.own(o, i)}</dd></div>`).join("")}</dl>${o.covers.length ? `<p>${esc(o.covers.map((v) => this.t(FV_COVER[v.kind])).join(", "))}</p>` : ""}<p>${esc(this.t("bc_paid", { amount: m(o.price.total) }))}</p></article>`);
    else if (!before) parts.push(`<p>${chip}</p>`);
    if (o.state === "asks_yes" && o.next) parts.push(noticeHtml(this.t, { level: "warning", text: this.t("bc_f_price_now", { a: m(o.price.total), b: m(o.next.total) }), fix: { label: this.t("bc_f_price_yes", { amount: m(o.next.total) }), act: `fv:yes:${o.next.total}` } }));
    if (o.state === "ended") parts.push(noticeHtml(this.t, { level: "info", text: this.t("bc_f_gone"), fix: { label: this.t("bc_find"), act: "fv:search" } }));
    if (o.state === "ticketing") parts.push(noticeHtml(this.t, { level: "info", text: this.t("bc_f_making", { n: num(TRAVEL.ticketing_wait_s / 60) }) }));
    if (o.state === "refund_due" && o.why !== "cancelled") parts.push(noticeHtml(this.t, { level: "warning", text: this.t("bc_f_no_ticket"), how: "" }));
    parts.push(this.owed(o)); if (o.back.length) parts.push(noticeHtml(this.t, { level: "success", text: this.t("bc_back_done", { amount: m(o.back.reduce((n, b) => n + b.amount, 0)) }) }));
    if (o.state === "ticketed") {
      const st = this.F.story(o.id), miss = this.F.missed(o.id), told = st.map((x) => { const l = o.offer.slices[x.slice]!.legs[x.leg]!; return x.now === null ? this.t("bc_f_dropped", { n: `${l.airline} ${l.number}` }) : this.t("bc_f_moved", { now: this.when(x.now, l.from.zone), was: this.when(x.was, l.from.zone) }); });
      if (told.length) parts.push(noticeHtml(this.t, { level: "warning", text: told.join(" "), how: [...miss.map((x) => this.t(x.who === "airline" ? "bc_f_missed_airline" : "bc_f_missed_own")), ...(o.right ? [this.t("bc_f_right")] : [])].join(" ") }));
      else parts.push(this.cheaper(o));
      if (S.asked?.order === o.id) parts.push(noticeHtml(this.t, { level: "info", text: this.t("bc_f_asked"), how: "" })); else if (st.length) parts.push(this.repair(o, st[0]!.slice));
      if (o.right && !st.some((x) => x.now === null)) parts.push(`<div class="bc-acts">${this.btn("keepnew", this.t("bc_f_keep_new"))}</div>`);
    }
    parts.push(this.trip(o.offer.slices, o));
    if (before) parts.push(`<div class="bc-buy">${this.price(o.price)}<p class="bc-sub">${esc(`${this.t("bc_f_kept", { time: this.when(o.until, zone) })}${o.offer.hold?.price_kept ? "" : ` ${this.t("bc_f_price_not")}`}`)}</p>${o.state === "asks_yes" ? "" : `<div class="bc-acts">${this.btn("pay", this.t("bc_pay_now"), "primary", this.net())}</div>`}</div>`);
    const c = S.cancelling ? this.F.cancelling(o.id) : null;
    if (c) parts.push(`<div class="bc-ask"><h2 class="bc-g">${esc(this.t("bc_cancel"))}</h2><dl class="bc-sums">${[[this.t("bo_total"), this.F.paidIn(o)], [this.t("bc_f_airline_keeps"), -(c.kept - (c.free ? 0 : o.price.fee))], [this.t("bc_f_fee"), c.free ? 0 : -o.price.fee]].filter((x) => x[1]).map(([a, n]) => `<div><dt>${esc(String(a))}</dt><dd>${esc(m(Number(n)))}</dd></div>`).join("")}</dl>${noticeHtml(this.t, { level: "info", text: this.t("bc_cancel_free", { amount: m(c.back) }) })}<div class="bc-acts">${this.btn(`cancel:${c.back}`, this.t("bo_cancel_booking"), "primary", this.net())}${this.btn("keep", this.t("bc_keep"))}</div></div>`);
    else if (o.state === "ticketed") parts.push(this.care(o));
    return parts.join("");
  }
  /** The names as typed, for this device's own screen only. */
  names = new Map<string, string[]>();
  /** The person's flights, for My bookings. */
  trips(): string {
    const { esc } = this.L, list = this.F.orders.filter((o) => o.state !== "ended"); if (!list.length) return "";
    return `<section><h2 class="bc-g">${esc(this.t("bc_s_flight"))}</h2>${list.map((o) => { const a = o.offer.slices[0]!.legs[0]!; return `<div class="bc-card"><button type="button" class="bc-open" data-act="fv:order:${esc(o.id)}"><span class="bc-ic">${this.L.icon("ui-go-straight")}</span><span class="bc-txt"><strong>${esc(this.where(o.offer))}</strong><span class="bc-sub">${esc(this.when(a.dep, a.from.zone))}</span>${this.L.chat.chip(TRAVEL.shown_state[o.state])}</span><span class="bc-go">${this.L.icon("ui-chevron-right")}</span></button>${this.owed(o)}</div>`; }).join("")}</section>`;
  }
  html(): string { const S = this.S, off = this.h.online() ? "" : noticeHtml(this.t, { level: "info", text: this.t("bc_offline") }), b = S.at === "list" ? this.list() : S.at === "offer" ? this.one() : S.at === "who" ? this.who() : S.at === "seats" ? this.seatsHtml() : S.at === "extras" ? this.extrasHtml() : S.at === "review" ? this.reviewHtml() : S.at === "date" ? this.dateHtml() : S.at === "order" ? this.orderHtml() : `${this.head(this.t("bc_s_flight"))}${this.form()}`; return `<div class="bc">${off}${b}</div>`; }
  address(): string { return this.S.at === "search" ? "/booking/flight" : `/booking/flight?step=${this.S.at}`; }

  // ---- the person's steps
  /** One step. "leave" goes back to LynkBooking's first page; "pay" is the host's one pay step. */
  act(a: string): { do: "leave" } | { do: "mine" } | { do: "pay"; order: string; amount: number } | null {
    const i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1), S = this.S, go = (at: FvState["at"]): null => { S.at = at; S.tried = S.cancelling = S.again = false; S.care = S.told = ""; S.tick = []; return null; };
    if (k !== "make" && k !== "split" && k !== "back") S.told = "";
    if (k === "back") { if (S.at === "search") return { do: "leave" }; if (S.at === "order") return { do: "mine" }; if (S.later) { const x = S.later; if (S.at === "review") return go(S.told0); S.later = ""; S.order = x; return go("order"); } return go(S.at === "review" ? "extras" : S.at === "extras" ? "seats" : S.at === "seats" ? "who" : S.at === "who" ? "offer" : S.at === "offer" ? "list" : "search"); }
    if (k === "search") return go("search"); if (k === "again") { S.again = !S.again; return null; }
    if (k === "find") { S.out ||= bkDay(this.h.today(), 1); if (S.back && S.back < S.out) S.back = S.out; S.tried = true; if (this.problem() || S.adults + S.children + S.babies < 1) return null; this.F.offers = this.h.offers(S.from, S.to, S.out, S.back, S.cabin); return go("list"); }
    if (k === "day") { const n = Math.round((Date.parse(v) - Date.parse(S.out)) / 86_400_000); if (S.back) S.back = bkDay(S.back, n); S.out = v; this.F.offers = this.h.offers(S.from, S.to, S.out, S.back, S.cabin); return go("list"); }
    if (k === "offer") { S.offer = v; S.swap = S.later = ""; S.seats = {}; S.n = {}; S.meals = []; S.yes = {}; return go("offer"); }
    if (k === "who") { const n = S.adults + S.children + S.babies; S.who = Array.from({ length: n }, (_, j) => S.who[j] ?? blank()); return go("who"); }
    if (k === "make") {
      const o = this.offer(); if (!o || !this.h.online()) return null; S.tried = true; if (S.who.some((p) => this.wrong(p, o))) return null; const no = this.F.can(o, this.real(o)); if (no) { S.told = no; return null; } S.leg = "0.0"; return go("seats");
    }
    if (k === "leg") { S.leg = v; S.told = ""; return null; } if (k === "seats") { S.leg = "0.0"; return go("seats"); } if (k === "extras") return go("extras"); if (k === "review") { S.told0 = S.at === "extras" ? "extras" : "seats"; return go("review"); }
    if (k === "pk") { const x = this.on(); if (!x) return null; if (!this.seating.has(`${x.offer.id}|${S.leg}`)) this.seatsHtml(); const p = this.seating.get(`${x.offer.id}|${S.leg}`); if (!p) return null; p.act(v); S.seats[S.leg] = [...p.seats]; return null; }
    if (k === "later") { const x = this.F.get(S.order); if (!x) return null; S.later = x.id; S.offer = ""; S.n = {}; S.yes = {}; S.meals = x.ages.map((_, i) => x.adds.find((y) => y.kind === "meal" && y.who === i)?.label ?? ""); S.seats = {}; for (const f of this.flights(x.offer)) { const l = this.sitting(x, f.slice).map((i) => x.adds.find((y) => y.kind === "seat" && y.who === i && y.slice === f.slice && y.leg === f.leg)?.label ?? ""); if (l.every(Boolean)) S.seats[f.k] = l; } S.leg = "0.0"; return go(v === "date" ? "date" : v === "extras" ? "extras" : "seats"); }
    if (k === "to") { S.offer = v; return null; }
    if (k === "ask" || k === "laterpay") {
      if (!this.h.online()) return null; const id = k === "ask" ? S.later : S.order, x = this.F.get(id); if (!x) return null; if (k === "ask") { if (x.later?.state === "asks") this.F.laterDrop(id); const n = S.at === "date" ? this.moves(x).find((y) => y.offer.id === S.offer) : null, r = S.at === "date" ? (n ? this.F.move(id, n.offer) : null) : this.F.more(id, this.picks()); if (!r?.ok) { S.told = r?.why ?? "gone"; return null; } S.later = ""; S.order = id; go("order"); }
      const l = x.later!; if (l.state === "paying") return { do: "pay", order: id, amount: l.ask }; const r = this.F.laterPay(id, l.ask); if (!r.ok) return null; if (l.ask) return { do: "pay", order: id, amount: l.ask }; this.h.answer((ok) => { this.F.laterAnswer(id, ok); }); return null;
    }
    if (k === "book" || k === "hold") {
      const o = this.offer(); if (!o || !this.h.online()) return null;
      const r = this.F.start(o.id, this.real(o), "me", this.picks(), this.covers()); if (!r.ok) { S.told = r.why!; return null; } S.order = r.id!; this.names.set(r.id!, S.who.map((p) => `${p.given} ${p.family}`.trim())); if (S.swap) this.swaps.set(r.id!, S.swap); S.swap = ""; go("order"); if (k === "hold") return null; const y = this.F.pay(S.order); return y.ok ? { do: "pay", order: S.order, amount: y.ask! } : null;
    }
    if (k === "order") { S.order = v; return go("order"); }
    const o = this.F.get(S.order);
    if (k === "care") { S.care = v === "help" || v === "split" ? v : ""; S.tick = []; return null; }
    if (k === "other" && o && this.h.online()) {
      const j = v.indexOf(":"), slice = Number(v.slice(0, j)), x = this.h.others(o, slice).find((y) => y.id === v.slice(j + 1)); if (!x || S.asked) return null; S.asked = { order: o.id, other: x.id };
      this.h.answer((ok) => { S.asked = null; if (ok) tvRepaired(this.F, o, slice, x, this.h.doors.now()); }); return null;
    }
    if (k === "help" && o && this.h.online()) {
      const who = S.tick[0] ?? o.people[0]!, had = this.helps.get(o.id) ?? []; S.care = ""; S.tick = []; if (had.some((x) => x.who === who && x.kind === v)) return null; const mine = tvAskHelp(o, who, v as TvHelpKind); this.helps.set(o.id, [...had, ...mine]);
      mine.forEach((m) => this.h.answer((ok) => { const all = this.helps.get(o.id)!, own = all.filter((x) => x.who === who && x.kind === v); this.helps.set(o.id, [...all.filter((x) => !own.includes(x)), ...tvHelpAnswer(own, m.slice, m.leg, ok)]); })); return null;
    }
    if (k === "split" && o && this.h.online()) {
      if (S.asked) return null; const leave = [...S.tick], no = tvMaySplit(o, leave); if (no) { S.told = no; return null; } S.asked = { order: o.id, other: "split" }; S.care = ""; S.tick = [];
      this.h.answer((ok) => {
        S.asked = null; const was = new Map(o.people.map((p, n) => [p, this.names.get(o.id)?.[n]])), r = ok ? tvSplit(this.F, o.id, leave, 0, this.h.doors.now()) : null; if (!r?.ok) return;
        if (this.names.has(o.id)) for (const x of [this.F.get(r.id!)!, o]) this.names.set(x.id, x.people.map((p) => was.get(p) ?? "")); if (S.at === "order" && S.order === o.id) { S.order = r.id!; go("order"); }
      }); return null;
    }
    if (k === "swap" && o) { const now = this.h.again(o); if (!now) return null; this.F.offers = [now]; S.offer = now.id; S.bags = o.bags; S.swap = o.id; const n = (a: string): number => o.ages.filter((x) => x[0] === a).length; S.adults = n("adult"); S.children = n("child"); S.babies = n("infant"); if (S.who.length !== o.people.length) S.who = o.people.map(() => blank()); go("who"); S.swap = o.id; return null; }
    if (k === "drop") { S.order = v; go("order"); S.cancelling = true; return null; }
    if (k === "yes") { this.F.accept(S.order, Number(v)); return null; }
    if (k === "pay") { const r = this.F.pay(S.order); return r.ok ? { do: "pay", order: S.order, amount: r.ask! } : null; }
    if (k === "keepnew") { this.F.keep(S.order); return null; } if (k === "cancelling") { S.cancelling = true; return null; } if (k === "keep") { S.cancelling = false; return null; }
    if (k === "cancel") { this.F.cancel(S.order, Number(v)); S.cancelling = false; return null; }
    return null;
  }
  /** True when the page has to be drawn again. */
  input(f: string, v: string): boolean {
    const S = this.S, [a, i, k] = f.split("."); if (a === "tick") { S.tick = S.tick.includes(i!) ? S.tick.filter((x) => x !== i) : [...S.tick, i!]; return true; } if (a === "helpwho") { S.tick = [v]; return false; } if (a === "p") { (S.who[Number(i)] as unknown as Record<string, string>)[k!] = v; return false; }
    if (f === "adults" || f === "children" || f === "babies" || f === "bags") S[f] = Number(v) || 0; else if (f === "from" || f === "to" || f === "out" || f === "back") S[f] = v; else if (f === "sort") S.sort = v as TvSort; else if (f === "cabin") S.cabin = v as TvCabin; else if (f === "part") S.part = v as FvState["part"]; else if (f === "direct") S.direct = !S.direct; else if (f === "bagin") S.bagin = !S.bagin; else if (f === "fare") S.offer = v; else if (a === "n" && i) S.n[i as TvAddKind] = Number(v) || 0; else if (a === "meal") S.meals[Number(i)] = v; else if (a === "cover") S.yes[i as TvCoverKind] = v === "yes"; else return false;
    return true;
  }
}
