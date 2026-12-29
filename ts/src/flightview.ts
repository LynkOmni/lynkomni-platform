/** LynkBooking's flights as a traveller sees them (section 8; blueprint 64.12) on ts/src/flightlive.ts: the search, a list at whole prices,
 *  what to know before paying, who travels, the price asked again when it changed, the ticket, the airline's changes, cancelling with the
 *  exact money back and the refund until it arrives. Only drawing and the person's own steps; the payment is the host's one pay step.
 *  Names, dates of birth and the passport line stay on this device. Words bc_f_ (web/bookcust). */
import type { BcLook } from "./bookcust.js";
import { bkDay } from "./booklive.js";
import { noticeHtml } from "./errorbox.js";
import { tvAskHelp, tvCheaper, tvHelpAnswer, tvHelpState, tvMaySplit, tvRepair, tvRepaired, tvSplit } from "./flightcare.js";
import type { TvHelp, TvHelpKind, TvOther } from "./flightcare.js";
import { LiveFlights, tvAges, tvDays, tvMinutes, tvNameFits, tvPrice, tvWarns } from "./flightlive.js";
import type { TvAsk, TvDoors, TvLeg, TvOffer, TvOrder, TvPerson, TvPrice, TvRow, TvSlice, TvSort, TvTerms } from "./flightlive.js";
import { menuOrder } from "./navigation.js";
import { TRAVEL } from "./travel.generated.js";
/** Example names as a passport prints them, in Latin letters in every language (hints, never values). */
const FV_NAME = { given: "Amina", family: "Uwase" } as const;

export interface FvPerson { given: string; family: string; y: string; m: string; d: string; line: string }
export interface FvState { at: "search" | "list" | "offer" | "who" | "order"; from: string; to: string; out: string; back: string; adults: number; children: number; babies: number; bags: number; sort: TvSort; again: boolean; offer: string; who: FvPerson[]; tried: boolean; order: string; cancelling: boolean; told: string; /** Which part of looking after a trip is open: help, or a separate booking for those ticked. */ care: "" | "help" | "split"; tick: string[]; /** The flight asked of the airline. */ asked: { order: string; other: string } | null; /** The first booking a cheaper one takes the place of. */ swap: string }
export interface FvHost {
  look: () => BcLook; airports: readonly { code: string; city: string }[]; /** The suppliers' offers for a trip. */ offers: (from: string, to: string, out: string, back: string) => TvOffer[]; doors: TvDoors; online: () => boolean; /** The day today where the person is. */ today: () => string;
  /** The airline's other flights in place of one that is gone or moved. */ others: (o: TvOrder, slice: number) => TvOther[]; /** The same flights as the suppliers sell them now. */ again: (o: TvOrder) => TvOffer | null; /** The airline's own answer, when it comes. */ answer: (then: (ok: boolean) => void) => void;
}
const kinds = ["adults", "children", "babies"] as const, blank = (): FvPerson => ({ given: "", family: "", y: "", m: "", d: "", line: "" });
export const fvStart = (): FvState => ({ at: "search", from: "", to: "", out: "", back: "", adults: 1, children: 0, babies: 0, bags: 0, sort: "best", again: false, offer: "", who: [], tried: false, order: "", cancelling: false, told: "", care: "", tick: [], asked: null, swap: "" });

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
    return { people: this.S.who.map((p, i) => ({ ref: `traveller${i + 1}`, born: `${p.y}-${p.m.padStart(2, "0")}-${p.d.padStart(2, "0")}`, brings: "later", meets: "later", ...(o.needs_passport ? { name: tvNameFits(p.given, p.family, p.line) } : {}) })), bags: this.S.bags };
  }
  private problem(): string { const S = this.S; return !S.from || !S.to || S.from === S.to ? "bc_f_why_same" : S.babies > S.adults ? "bc_f_why_infants" : ""; }
  private offer(): TvOffer | undefined { return this.F.offers.find((o) => o.id === this.S.offer); }

  // ---- the search and the list
  private form(): string {
    const S = this.S, { lang } = this.L, first = this.h.today(), T = TRAVEL.ages, day = (d: string): string => new Intl.DateTimeFormat(this.L.locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
    const air = [{ v: "", w: "…" }, ...menuOrder(this.h.airports.map((a) => ({ id: a.code, label: `${a.city} (${a.code})` })), lang).map((x) => ({ v: x.id, w: x.label }))], days = Array.from({ length: 180 }, (_, i) => bkDay(first, i + 1)), alpha = 'data-order="alpha"', size = 'data-order="fixed" data-why="time_size"', bad = S.tried ? this.problem() : "";
    return `<div class="bc-form"><div class="bc-grid">${this.pick("from", this.t("bc_f_from"), S.from, air, alpha, bad === "bc_f_why_same" ? bad : "")}${this.pick("to", this.t("bc_f_to"), S.to, air, alpha, bad === "bc_f_why_same" ? bad : "")}${this.pick("out", this.t("bc_f_out"), S.out || days[0]!, days.map((d) => ({ v: d, w: day(d) })), size)}${this.pick("back", this.t("bc_f_back"), S.back, [{ v: "", w: this.t("bc_f_one_way") }, ...days.filter((d) => d >= (S.out || days[0]!)).map((d) => ({ v: d, w: day(d) }))], size)}
      ${this.pick("adults", this.t("bc_f_adults"), String(S.adults), this.counts(0, TRAVEL.party_max), size)}${this.pick("children", this.t("bc_f_children", { a: this.L.num(T.infant_under), b: this.L.num(T.child_under - 1) }), String(S.children), this.counts(0, 6), size)}${this.pick("babies", this.t("bc_f_babies", { a: this.L.num(T.infant_under) }), String(S.babies), this.counts(0, 4), size)}${this.pick("bags", this.t("bc_f_bags"), String(S.bags), this.counts(0, 9), size)}</div>
      ${bad ? noticeHtml(this.t, { level: "error", text: this.t(bad), how: "", field: bad === "bc_f_why_infants" ? "fvbabies" : "fvfrom" }) : ""}${this.btn("find", this.t("bc_find"), "primary", this.net())}</div>`;
  }
  private line(s: TvSlice): string {
    const { esc, num } = this.L, a = s.legs[0]!, b = s.legs.at(-1)!, d = tvDays({ dep: a.dep, arr: b.arr, from: a.from, to: b.to });
    return `<span class="fv-line"><span class="fv-t"><strong>${esc(this.when(a.dep, a.from.zone, false))}</strong><span dir="ltr">${esc(a.from.code)}</span></span><span class="fv-mid"><span>${esc(this.long(tvMinutes(s)))}</span><span class="fv-bar" aria-hidden="true">${s.legs.slice(1).map(() => "<i></i>").join("")}</span><span>${esc(s.legs.length > 1 ? this.t("bc_f_stops", { n: num(s.legs.length - 1) }) : this.t("bc_f_direct"))}</span></span><span class="fv-t"><strong>${esc(this.when(b.arr, b.to.zone, false))}${d ? `<sup dir="ltr">${d > 0 ? "+" : "−"}${esc(num(Math.abs(d)))}</sup>` : ""}</strong><span dir="ltr">${esc(b.to.code)}</span></span></span>`;
  }
  private terms(T: TvTerms, c: string): string { return T.cancel === "all" ? this.t("bc_f_t_all") : T.cancel === "taxes" ? this.t("bc_f_t_taxes") : this.t("bc_f_t_fee", { fee: this.money(T.cancel_fee, c) }); }
  private beats(r: TvRow): string { const x = r.beats[0]; return !x || x.why === "same" ? "" : this.t(x.why === "cheaper" ? "bc_f_beats" : "bc_f_beats_refund", { name: x.supplier, amount: this.money(x.more, r.price.currency) }); }
  private list(): string {
    const S = this.S, { esc } = this.L, rows = this.F.find(this.ask(), S.sort), sum = `${this.city(S.from)} – ${this.city(S.to)}, ${[S.out, S.back].filter(Boolean).map((d) => new Intl.DateTimeFormat(this.L.locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`))).join(" – ")}`;
    const lone = !S.adults && !rows.length ? this.t("bc_f_why_alone") : this.t("bc_f_none");
    return `${this.head(this.t("bc_s_flight"))}<div class="bc-ask0"><button type="button" class="bc-again" aria-expanded="${S.again}" data-act="fv:again"><span>${esc(this.t("bc_understood", { what: sum }))}</span></button>${S.again ? this.form() : ""}</div>${rows.length ? `<p class="bc-sub">${esc(this.t("bc_found_n", { n: this.L.num(rows.length) }))}</p>${this.pick("sort", this.t("bc_order"), S.sort, [{ v: "best", w: this.t("bc_o_best") }, { v: "price", w: this.t("bc_o_price") }], 'data-order="fixed" data-why="most_used"')}<ul class="bc-list">${rows.map((r) => { const o = r.offer, b = this.beats(r); return `<li class="bc-row"><button type="button" class="bc-open fv-open" data-act="fv:offer:${esc(o.id)}"><span class="fv-top"><strong data-names="off">${esc([...new Set(o.slices.flatMap((s) => s.legs.map((l) => l.airline)))].join(", "))}</strong><span class="bc-price"><strong>${esc(this.money(r.price.total, o.currency))}</strong><span class="bc-sub">${esc(this.t("bc_full_price"))}</span></span></span>${o.slices.map((s) => this.line(s)).join("")}<span class="bc-sub">${esc(this.terms(o.terms, o.currency))}</span>${b ? `<span class="bc-sub">${esc(b)}</span>` : ""}${r.warns.length ? `<span class="fv-warn">${this.L.icon("ui-info")}<span>${esc(this.warn(r.warns[0]!))}</span></span>` : ""}</button></li>`; }).join("")}</ul><p class="bc-sub">${esc(this.t("bc_order_rule"))}</p>` : noticeHtml(this.t, { level: "info", text: lone })}`;
  }
  private warn(w: ReturnType<typeof tvWarns>[number]): string { const v = { at: this.city(w.at), n: this.L.num(w.min) }; return w.what === "long" ? this.t("bc_f_wait", { at: v.at, time: this.long(w.min) }) : this.t(({ separate: "bc_f_w_separate", short: "bc_f_w_short", night: "bc_f_w_night", visa_needed: "bc_f_w_visa_needed", visa_unknown: "bc_f_w_visa_unknown" } as Record<string, string>)[w.what]!, v); }

  // ---- one offer
  private trip(slices: readonly TvSlice[], o?: TvOrder): string {
    const { esc } = this.L, leg = (l: TvLeg, si: number, i: number): string => {
      const now = o ? this.F.times(o, si, i) : l, off = now.dep === null, dep = now.dep ?? l.dep, arr = now.arr ?? l.arr, n = slices[si]!.legs[i + 1], nd = n && (o ? this.F.times(o, si, i + 1).dep : n.dep);
      return `<li${off ? ' class="off"' : ""}><p><strong>${esc(this.when(dep, l.from.zone))}</strong> <span data-names="off">${esc(this.city(l.from.code))} (${esc(l.from.code)})</span></p><p class="bc-sub" data-names="off">${esc(`${l.airline} ${l.number}`)} · ${esc(this.long(Math.round((arr - dep) / 60)))}</p><p><strong>${esc(this.when(arr, l.to.zone))}</strong> <span data-names="off">${esc(this.city(l.to.code))} (${esc(l.to.code)})</span></p>${n && nd && !off && nd > arr ? `<p class="fv-wait">${this.L.icon("ui-clock")}<span>${esc(this.t("bc_f_wait", { at: this.city(l.to.code), time: this.long(Math.round((nd - arr) / 60)) }))}</span></p>` : ""}</li>`; };
    return slices.map((s, i) => `<section class="bc-card fv-trip"><h2 class="bc-g">${esc(slices[i]!.separate || i === 0 ? `${this.city(s.legs[0]!.from.code)} – ${this.city(s.legs.at(-1)!.to.code)}` : this.t("bc_f_back"))}</h2><ol data-order="fixed" data-why="steps">${s.legs.map((l, k) => leg(l, i, k)).join("")}</ol></section>`).join("");
  }
  private price(p: TvPrice): string {
    const { esc, num } = this.L, by = new Map<string, { n: Set<number>; amount: number }>(); for (const l of p.lines) if (l.what === "person") { const x = by.get(l.age!) ?? { n: new Set(), amount: 0 }; x.n.add(l.who); x.amount += l.amount; by.set(l.age!, x); }
    const T = TRAVEL.ages, word = (k: string): string => k === "adult" ? this.t("bc_f_adults") : k === "child" ? this.t("bc_f_children", { a: num(T.infant_under), b: num(T.child_under - 1) }) : this.t("bc_f_babies", { a: num(T.infant_under) }), row = (a: string, b: number): string => `<div><dt>${esc(a)}</dt><dd>${esc(this.money(b, p.currency))}</dd></div>`, bags = p.lines.find((l) => l.what === "bags");
    return `<dl class="bc-sums">${[...by].map(([k, x]) => row(`${word(k)}: ${num(x.n.size)}`, x.amount)).join("")}${bags ? row(this.t("bc_f_more_bags"), bags.amount) : ""}${p.fee ? row(this.t("bc_f_fee"), p.fee) : ""}<div class="bc-total sum"><dt>${esc(this.t("bc_full_price"))}</dt><dd>${esc(this.money(p.total, p.currency))}</dd></div></dl>`;
  }
  private one(): string {
    const o = this.offer(); if (!o) return this.list(); const a = this.ask(), { esc, num } = this.L, w = tvWarns(o, a.people, this.h.doors.entry).filter((x) => x.what !== "long");
    return `${this.head(`${this.city(this.S.from)} – ${this.city(this.S.to)}`)}${this.trip(o.slices)}${w.map((x) => noticeHtml(this.t, { level: x.what === "night" || x.what === "visa_unknown" ? "info" : "warning", text: this.warn(x), how: "" })).join("")}
      <ul class="fv-facts">${[this.terms(o.terms, o.currency), ...(o.terms.free_s && o.terms.cancel !== "all" ? [this.t("bc_f_t_free", { time: this.when(this.h.doors.now() + o.terms.free_s, o.slices[0]!.legs[0]!.from.zone) })] : []), this.t("bc_f_bag_in", { n: num(o.bags) })].map((x, i) => `<li>${this.L.icon(i || o.terms.cancel === "all" ? "ui-check" : "ui-info")}<span>${esc(x)}</span></li>`).join("")}</ul><div class="bc-buy">${this.price(tvPrice(o, tvAges(o, a.people), a.bags, this.h.doors.fee(o)))}${this.btn("who", this.t("bc_f_choose"), "primary")}</div>`;
  }
  private who(): string {
    const o = this.offer(); if (!o) return this.list(); const { esc, num } = this.L, S = this.S, y0 = Number(this.h.today().slice(0, 4)), months = Array.from({ length: 12 }, (_, i) => ({ v: String(i + 1), w: new Intl.DateTimeFormat(this.L.locale, { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, i, 15))) })), size = 'data-order="fixed" data-why="time_size"';
    const text = (i: number, k: "given" | "family" | "line", bad: string): string => `<label class="bc-f" for="fv${k}${i}"><span>${esc(this.t(`bc_f_${k === "line" ? "line" : k}`))}</span>${k === "line" ? `<textarea id="fvline${i}" rows="2" dir="ltr" maxlength="60" autocomplete="off" autocapitalize="characters" spellcheck="false" data-sensitive="1" data-unsaved="off" data-in="fv:p.${i}.line" data-names="off"${bad ? ' aria-invalid="true"' : ""}>${esc(S.who[i]!.line)}</textarea>` : `<input id="fv${k}${i}" type="text" autocomplete="off" autocapitalize="words" placeholder="${FV_NAME[k as "given" | "family"]}" data-in="fv:p.${i}.${k}" data-names="off" value="${esc(S.who[i]![k])}"${bad ? ' aria-invalid="true"' : ""}>`}</label>`;
    return `${this.head(this.t("bc_f_who"))}${S.who.map((p, i) => { const e = S.tried ? this.wrong(p, o) : "", field = e === "bc_f_name_family" ? "family" : e === "bc_f_name_given" ? "given" : "line";
      return `<fieldset class="bc-card fv-p"><legend class="bc-g">${esc(this.t("bc_person", { n: num(i + 1) }))}</legend>${text(i, "given", e && field === "given" ? e : "")}${text(i, "family", e && field === "family" ? e : "")}<p class="fv-lab" id="fvb${i}">${esc(this.t("bc_f_born"))}</p><div class="fv-born" role="group" aria-labelledby="fvb${i}">${this.pick(`p.${i}.d`, "", p.d, [{ v: "", w: "–" }, ...this.counts(1, 31)], size)}${this.pick(`p.${i}.m`, "", p.m, [{ v: "", w: "–" }, ...months], size)}${this.pick(`p.${i}.y`, "", p.y, [{ v: "", w: "–" }, ...Array.from({ length: 111 }, (_, k) => ({ v: String(y0 - k), w: String(y0 - k) }))], size)}</div>${o.needs_passport ? `${text(i, "line", e && field === "line" ? e : "")}<p class="bc-sub">${esc(this.t("bc_f_line_how"))}</p>` : ""}${e ? noticeHtml(this.t, { level: "error", text: this.t(e, { n: num(44) }), how: e === "bc_f_name_cut" || e === "bc_f_name_unreadable" ? "" : this.t("fd_type_again"), field: `fv${field}${i}` }) : ""}</fieldset>`; }).join("")}<div class="bc-acts">${this.btn("make", this.t("bc_f_continue"), "primary", this.net())}</div>`;
  }
  /** What is missing or wrong with one traveller: the first thing to put right. */
  private wrong(p: FvPerson, o: TvOffer): string {
    if (!p.given.trim() || !p.family.trim()) return "bo_why_name"; const b = `${p.y}-${p.m.padStart(2, "0")}-${p.d.padStart(2, "0")}`; if (!p.y || !p.m || !p.d || bkDay(b, 0) !== b || b > this.h.today()) return "bo_why_time"; if (!o.needs_passport) return "";
    const n = tvNameFits(p.given, p.family, p.line); return n === "fits" ? "" : ({ family: "bc_f_name_family", given: "bc_f_name_given", cut: "bc_f_name_cut", unreadable: "bc_f_name_unreadable" } as const)[n];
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
  private care(o: TvOrder): string {
    const near = !o.flown.length; return `${this.help(o)}${this.split(o)}<div class="bc-acts">${near && this.S.care !== "help" ? this.btn("care:help", this.t("bc_f_help")) : ""}${near && o.people.length > 1 && this.S.care !== "split" && !this.helps.get(o.id)?.length ? this.btn("care:split", this.t("bc_f_split")) : ""}${this.btn("cancelling", this.t("bo_cancel_booking"))}</div>`;
  }

  // ---- the order, its ticket, its changes and its money
  private owed(o: TvOrder): string {
    const x = o.owed; if (!x || o.state !== "refund_due") return ""; const amount = this.money(x.card + x.credit, o.price.currency), late = x.by < this.h.doors.now();
    return noticeHtml(this.t, { level: late ? "warning" : "info", text: this.t(x.who === "airline" ? "bc_f_owed_airline" : "bc_f_owed_partner", { amount, date: this.date(x.by) }), how: late ? this.t("bc_f_owed_late") : "" });
  }
  private orderHtml(): string {
    const o = this.F.get(this.S.order); if (!o) return this.trips(); const { esc, num } = this.L, S = this.S, zone = o.offer.slices[0]!.legs[0]!.from.zone, m = (n: number): string => this.money(n, o.price.currency), chip = this.L.chat.chip(TRAVEL.shown_state[o.state]), before = ["held", "ready", "asks_yes"].includes(o.state);
    const parts: string[] = [this.head(this.where(o.offer))];
    if (o.state === "ticketed") parts.push(`<article class="bc-tkt"><header><strong>${esc(this.t("bc_ticket"))}</strong>${chip}</header><p class="bc-sub">${esc(this.t("bc_f_ref"))}</p><p class="bc-code" dir="ltr">${esc(o.reference)}</p><dl class="bc-sums fv-nums">${o.tickets.map((x, i) => `<div><dt data-names="off">${esc(this.names.get(o.id)?.[i] ?? this.t("bc_person", { n: num(i + 1) }))}</dt><dd dir="ltr">${esc(x.number)}</dd></div>`).join("")}</dl><p>${esc(this.t("bc_paid", { amount: m(o.price.total) }))}</p></article>`);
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
  html(): string { const S = this.S, off = this.h.online() ? "" : noticeHtml(this.t, { level: "info", text: this.t("bc_offline") }), b = S.at === "list" ? this.list() : S.at === "offer" ? this.one() : S.at === "who" ? this.who() : S.at === "order" ? this.orderHtml() : `${this.head(this.t("bc_s_flight"))}${this.form()}`; return `<div class="bc">${off}${b}</div>`; }
  address(): string { return this.S.at === "search" ? "/booking/flight" : `/booking/flight?step=${this.S.at}`; }

  // ---- the person's steps
  /** One step. "leave" goes back to LynkBooking's first page; "pay" is the host's one pay step. */
  act(a: string): { do: "leave" } | { do: "mine" } | { do: "pay"; order: string; amount: number } | null {
    const i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1), S = this.S, go = (at: FvState["at"]): null => { S.at = at; S.tried = S.cancelling = S.again = false; S.care = S.told = ""; S.tick = []; return null; };
    if (k !== "make" && k !== "split" && k !== "back") S.told = "";
    if (k === "back") { if (S.at === "search") return { do: "leave" }; if (S.at === "order") return { do: "mine" }; return go(S.at === "who" ? "offer" : S.at === "offer" ? "list" : "search"); }
    if (k === "search") return go("search"); if (k === "again") { S.again = !S.again; return null; }
    if (k === "find") { S.out ||= bkDay(this.h.today(), 1); if (S.back && S.back < S.out) S.back = S.out; S.tried = true; if (this.problem() || S.adults + S.children + S.babies < 1) return null; this.F.offers = this.h.offers(S.from, S.to, S.out, S.back); return go("list"); }
    if (k === "offer") { S.offer = v; S.swap = ""; return go("offer"); }
    if (k === "who") { const n = S.adults + S.children + S.babies; S.who = Array.from({ length: n }, (_, j) => S.who[j] ?? blank()); return go("who"); }
    if (k === "make") {
      const o = this.offer(); if (!o || !this.h.online()) return null; S.tried = true; if (S.who.some((p) => this.wrong(p, o))) return null;
      const r = this.F.start(o.id, this.real(o), "me"); if (!r.ok) { S.told = r.why!; return null; } S.order = r.id!; this.names.set(r.id!, S.who.map((p) => `${p.given} ${p.family}`.trim())); if (S.swap) this.swaps.set(r.id!, S.swap); S.swap = ""; for (const p of S.who) p.line = ""; return go("order");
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
  /** True when the page has to be drawn again. A chooser takes only what it offers: a known traveller, airport, order or a real day. */
  input(f: string, v: string): boolean {
    const S = this.S, [a, i, k] = f.split("."), rider = (x: string | undefined): string | undefined => this.F.get(S.order)?.people.find((p) => p === x);
    if (a === "tick") { const p = rider(i); if (!p) return false; S.tick = S.tick.includes(p) ? S.tick.filter((x) => x !== p) : [...S.tick, p]; return true; } if (a === "helpwho") { const p = rider(v); if (p) S.tick = [p]; return false; }
    if (a === "p") { const who = S.who[Number(i)] as unknown as Record<string, string> | undefined, key = who && Object.keys(who).find((x) => x === k); if (who && key) who[key] = v; return false; }
    if (f === "adults" || f === "children" || f === "babies" || f === "bags") S[f] = Number(v) || 0; else if (f === "from" || f === "to") S[f] = this.h.airports.find((x) => x.code === v)?.code ?? ""; else if (f === "out" || f === "back") S[f] = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) : ""; else if (f === "sort") S.sort = TRAVEL.sorts.find((x) => x === v) ?? S.sort; else return false;
    return true;
  }
}
