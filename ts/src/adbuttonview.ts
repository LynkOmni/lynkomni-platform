/** The one button on the page (LynkAds; owner 25 December 2026; build section 12): On LynkOmni, Outside LynkOmni or Everywhere, on ts/src/adareas.ts.
 *  The list of areas comes only from the registers; what can be used is ticked, what cannot says why. Drawn inside ts/src/adoutview.ts, in a new
 *  advert and in a running one. Words adp_b_ and adp_a_ of web/advert. */
import type { AdBrief } from "./adformats.js";
import { adAdvice, adAreaRows, adAreaTurn, adAreas, adAreasOn, adBest, adBestFirst, adByWords, adCapped, adOwnEstimate, adSent, adShareOut, AD_AREAS } from "./adareas.js";
import type { AdArea, AdAreaCtx, AdAreaRow, AdSays, AdSent, AdSide } from "./adareas.js";
import { AD_SALES } from "./adsales.generated.js";

export interface AdButtonLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: string; money: (cents: number) => string; btn: { primary: string; secondary: string } }
/** What the page around it knows: the plan and what is connected, the advert written so far, the ready formats, the money paid ahead, own results. */
export interface AdButtonHost { ctx: () => AdAreaCtx; brief: () => AdBrief; ready: () => string[]; own: () => string[]; goal: () => string; paid: () => number; known: () => Record<string, number[]>; owner: () => boolean; guess: (cents: Record<string, number>, days: number) => { low: number; high: number } | null; right: () => [number, number]; /** by platform, the money a day above which more brought little more */ knees: () => Record<string, number>; index: () => number; preview: (L: AdButtonLook, area: AdArea) => string; cents: (v: string) => number; kind: () => string; one: () => boolean }
export interface AdButtonShare { cents: Record<string, number>; later: string[]; pay: number; sent: Record<string, AdSent> }
/** A set of ticks the business keeps under a name; ticks themselves are kept as what was unticked, so a new area comes by itself. */
export interface AdButtonSet { name: string; side: AdSide; off: string[] }

const AB_SIDES: readonly AdSide[] = ["all", "in", "out"];
const AB_SIDE: Readonly<Record<AdSide, string>> = { in: "adp_b_in", out: "adp_b_out", all: "adp_b_all" };
const AB_GO: Readonly<Record<AdSide, string>> = { in: "adp_b_go_in", out: "adp_b_go_out", all: "adp_b_go_all" };
const AB_GROUP: Readonly<Record<string, string>> = { apps: "adp_st_places", tills: "adp_st_till", receipts: "adp_st_receipts", screens: "adp_st_screens", offers: "adp_st_offers", suppliers: "adp_st_suppliers", social: "adp_b_social", search: "adp_fam_search", video: "adp_video", direct: "adp_b_direct", more: "adp_b_more" };
/** The name of each place of LynkOmni; a platform's own names are never translated. */
export const AB_PLACE: Readonly<Record<string, string>> = {
  receipt_footer: "adp_a_receipt", parking_receipt_footer: "adp_a_parking", pos_idle: "adp_a_idle", pos_after_sale: "adp_a_after", dashboard_card: "adp_a_dash", reorder_promoted: "adp_st_suppliers", loyalty_offer: "adp_a_loyalty", gate_pass_offer: "adp_a_gate_offer",
  discover_listing: "adp_a_explore", shop_search_sponsored: "adp_a_search", category_sponsor: "adp_st_sponsor", booking_listing: "adp_st_bookings", essential_offer: "adp_a_bills", customer_display_idle: "adp_a_display", dscreen_signage: "adp_a_shop", station_price_sign: "adp_a_fuel",
  station_listing: "adp_a_stations", cctv_installer_listing: "adp_a_security", public_camera_page: "adp_a_camera", gate_lane_idle: "adp_a_lane", stop_board: "adp_a_stops", rider_between_trips: "adp_a_trips", route_services: "adp_a_route" };
const AB_WHY: Readonly<Record<string, string>> = { locked: "adp_b_locked", own: "adp_b_own", country: "coming_soon", coming: "coming_soon", join: "adp_b_join", plan: "adp_b_plan", law: "adp_b_law", booking: "adp_b_booking", choice: "adp_b_choice" };
const AB_NEED: Readonly<Record<string, string>> = { words: "adp_words", photo: "adp_photo", cards: "adp_cards", video: "adp_video", products: "adp_products" };

export class AdButtonPage {
  side: AdSide = "all"; off: string[] = []; open = ""; find = ""; sets: AdButtonSet[] = []; locked: string[] = []; locking = false; say = ""; saying: "" | "check" | "none" = ""; name = ""; how = false; much: Record<string, string> = {}; tops: Record<string, string> = {}; looking = ""; private waits: string[] = []; private before = ""; private now = "";
  /** Called when a set is kept, so the page can remember it on this device. */
  onSets: (sets: readonly AdButtonSet[]) => void = () => undefined;
  constructor(private h: AdButtonHost, readonly areas: readonly AdArea[] = adAreas()) {}
  fresh(): void { this.side = "all"; this.off = []; this.open = this.find = this.say = this.saying = this.name = ""; this.locking = this.how = false; this.much = {}; this.tops = {}; this.waits = []; this.before = this.now = this.looking = ""; }
  held(): { side: AdSide; off: string[] } { return { side: this.side, off: [...this.off] }; }
  take(x: { side?: AdSide; off?: string[] }): void { this.side = AB_SIDES.includes(x.side ?? "all") ? x.side ?? "all" : "all"; this.off = (x.off ?? []).filter((a) => typeof a === "string"); }
  rows(): AdAreaRow[] { return adAreaRows(this.areas, this.h.brief(), { ...this.h.ctx(), locked: this.locked }, this.off); }
  sent(side: AdSide = this.side, off: readonly string[] = this.off): Record<string, AdSent> {
    const ids = adAreasOn(adAreaRows(this.areas, this.h.brief(), { ...this.h.ctx(), locked: this.locked }, off), side); return adSent(this.areas, ids, adBest(this.areas, ids, this.h.ready(), this.h.own(), this.h.goal())[0]);
  }
  /** Who gets how much of one budget: LynkOmni's part never passes what is paid ahead, and a small budget begins in few places. */
  share(total: number, side: AdSide, least: number): AdButtonShare {
    const ids = adAreasOn(this.rows(), side), [formats, fit] = adBest(this.areas, ids, this.h.ready(), this.h.own(), this.h.goal()), sent = adSent(this.areas, ids, formats), known = this.h.known();
    const [all, later, pay] = adShareOut(total, adBestFirst(Object.keys(sent), known, fit), this.h.one() ? this.much : {}, this.h.paid(), least, least), t = this.most(), some = Object.keys(all).some((k) => k in t);
    const cents = some && !pay ? adCapped(all, { ...Object.fromEntries(Object.entries(t).filter(([k]) => k in all)), ...("lynkomni" in all ? { lynkomni: Math.min(t["lynkomni"] ?? total, this.h.paid()) } : {}) }) : all; return { cents, later, pay, sent };
  }
  /** The most its owner allows for each platform, in cents; a campaign of several groups has none. */
  most(): Record<string, number> { return this.h.one() ? Object.fromEntries(Object.entries(this.tops).filter(([, v]) => v.trim()).map(([k, v]) => [k, this.h.cents(v)])) : {}; }
  /** The smallest budget worth sending to a choice for so many days (core/ad_areas.py least). */
  private least(side: AdSide, days: number, least: number): number { const ids = adAreasOn(this.rows(), side); return side === "in" ? new Set(this.areas.filter((a) => ids.includes(a.id)).map((a) => a.stream)).size * Math.max(1, days) * AD_SALES.prices.day_min : least; }
  /** Said before sending when the limits together are below the budget. */
  private unspent(L: AdButtonLook, total: number, s: AdButtonShare): string { const n = Object.values(s.cents).reduce((a, b) => a + b, 0); return n && !s.pay && n < total ? L.t("adp_b_unspent", { n: L.money(total - n) }) : ""; }
  placeName(t: AdButtonLook["t"], id: string): string { const a = this.areas.find((x) => x.id === id); return a?.name || t(AB_PLACE[id] ?? AB_GROUP[a?.group ?? ""] ?? "adp_b_more"); }
  private names(t: AdButtonLook["t"]): Record<string, string> { return { ...Object.fromEntries(Object.entries(AB_GROUP).map(([g, w]) => [`group:${g}`, t(w)])), ...Object.fromEntries(this.areas.map((a) => [a.id, this.placeName(t, a.id)])) }; }
  /** Keys on both sides of the button; true when something changed on the page. */
  act(w: string, v: string, t: AdButtonLook["t"]): boolean {
    if (w === "o_b_side" && v in AB_SIDE) { this.side = v as AdSide; this.before = ""; return true; }
    if (w === "o_b_much") { const [k, m] = v.split("."); if (k && m && m in AD_AREAS.much) this.much[k] = m; return true; }
    if (w === "o_b_open") { this.open = this.open === v ? "" : v; return true; }
    if (w === "o_b_look") { this.looking = this.looking === v ? "" : v; return true; }
    if (w === "o_b_how") { this.how = !this.how; return true; }
    if (w === "o_b_locking") { this.locking = !this.locking && this.h.owner(); return true; }
    if (w === "o_b_tick") {
      if (this.locking) { this.locked = this.locked.includes(v) ? this.locked.filter((x) => x !== v) : [...this.locked, v]; return true; }
      this.before = this.now; const a = v.startsWith("group:") ? !this.off.includes(v) && this.rows().some((r) => `group:${r.group}` === v && r.on) : !(this.off.includes(v) || this.off.includes(`group:${this.areas.find((x) => x.id === v)?.group}`)); this.off = adAreaTurn(this.areas, this.off, v, !a); return true;
    }
    if (w === "o_b_keep") { const n = this.name.trim(); if (n && (this.sets.length < AD_AREAS.sets || this.sets.some((s) => s.name === n))) { this.sets = [...this.sets.filter((s) => s.name !== n), { name: n, ...this.held() }]; this.name = ""; this.onSets(this.sets); } return true; }
    if (w === "o_b_say") {
      const names = this.names(t), got = adByWords(this.say, names, { in: t(AB_SIDE.in), out: t(AB_SIDE.out), all: t(AB_SIDE.all) }); if (!got) { this.saying = "none"; return true; }
      const [side, off, only] = got; this.side = side as AdSide; this.off = off ?? this.areas.filter((a) => !only.includes(a.id) && !only.includes(`group:${a.group}`)).map((a) => a.id); this.saying = "check"; return true;
    }
    return false;
  }
  input(w: string, v: string): "redraw" | "typed" | "" {
    if (w === "o_b_find") { this.find = v; return "redraw"; }
    if (w.startsWith("o_b_top_")) { this.tops[w.slice(8)] = v; return "typed"; }
    if (w === "o_b_words") { this.say = v; this.saying = ""; return "typed"; }
    if (w === "o_b_name") { this.name = v; return "typed"; }
    if (w === "o_b_set") { const s = this.sets.find((x) => x.name === v); if (s) this.take(s); return "redraw"; }
    return "";
  }

  // ---- drawing
  private btn(L: AdButtonLook, act: string, word: string): string { return `<button type="button" class="${L.btn.secondary}" data-act="adp:${L.esc(act)}">${L.esc(L.t(word))}</button>`; }
  why(L: AdButtonLook, r: AdAreaRow): string { return AB_NEED[r.why] ? L.t("adp_o_needs", { name: L.t(AB_NEED[r.why]!) }) : AB_WHY[r.why] ? L.t(AB_WHY[r.why]!) : ""; }
  /** The three choices beside each other, each with what the budget may bring there. Redrawn while the budget is typed. */
  sidesHtml(L: AdButtonLook, total: number, days: number, least: number): string {
    const { t, esc } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), rows = this.rows(), at = new Map(this.areas.map((a) => [a.id, a.stream])), line = (s: string): string => `<span class="sv-sub">${esc(s)}</span>`;
    const one = (side: AdSide): string => {
      const s = this.share(total, side, least), own = s.cents["lynkomni"] ? adOwnEstimate(s.cents["lynkomni"], [...new Set(s.sent["lynkomni"]!.places.map((p) => at.get(p)!))], [this.h.index()]) : null, g = this.h.guess(s.cents, days), quiet = Object.keys(s.cents).filter((k) => k !== "lynkomni"), says: AdSays = own ?? { seen: null, clicks: null };
      const sum = says.seen ? `${num(says.seen[0])} – ${num(says.seen[1])}` : says.clicks ? `${num(says.clicks[0])} – ${num(says.clicks[1])}` : ""; if (side === this.side) this.now = sum;      // what a tick changed stands beside the new number
      return `<button type="button" class="${L.btn.secondary} ad-side" aria-pressed="${side === this.side}" data-act="adp:o_b_side:${side}"><strong>${esc(t(AB_SIDE[side]))}</strong>${line(t("adp_b_places", { n: num(adAreasOn(rows, side).length) }))}${total < this.least(side, days, least) ? line(t("adp_b_least", { n: L.money(this.least(side, days, least)) })) : ""}${s.pay && !Object.keys(s.cents).length ? line(t("adp_b_pay", { n: L.money(s.pay) })) : ""}${says.seen ? line(t("adp_b_est_seen", { a: num(says.seen[0]), b: num(says.seen[1]) })) : ""}${side === this.side && this.before && this.before !== sum ? line(t("adp_c_was", { n: this.before })) : ""}${says.clicks ? line(t("adp_b_est_visits", { a: num(says.clicks[0]), b: num(says.clicks[1]) })) : ""}${Object.keys(s.cents).length ? line(g ? t("adp_b_est_got", { a: num(g.low), b: num(g.high) }) : t("adp_b_est_none")) : ""}${quiet.length ? line(t("adp_b_silent", { name: this.short(quiet) })) : ""}</button>`;
    };
    const known = this.h.known(), [best, reason] = adAdvice(known, this.h.ctx().mine), s = this.share(total, this.side, least), [good, all] = this.h.right(); this.waits = s.later;
    const alone = Object.values(s.sent).some((x) => x.without.some((a) => this.areas.find((y) => y.id === a && AD_AREAS.itself.some((f) => f.startsWith(y.platform)))));
    return `<div class="ad-sides" role="group" aria-label="${esc(t("adp_where"))}">${AB_SIDES.map(one).join("")}</div><p class="sv-note">${esc(reason === "cheaper" ? t("adp_b_cheaper", { name: t(AB_SIDE[best]) }) : t(reason === "begin" ? "adp_b_begin" : "adp_b_learn"))}</p>${s.later.length ? `<p class="sv-note">${esc(t("adp_b_small"))}</p>` : ""}<p class="sv-note" id="abAmt_"${this.unspent(L, total, s) ? "" : " hidden"}>${esc(this.unspent(L, total, s))}</p>${Object.keys(s.cents).length > 2 ? `<p class="sv-note">${esc(t("adp_b_twice"))}</p>` : ""}${alone ? `<p class="sv-note">${esc(t("adp_b_itself"))}</p>` : ""}${this.kneeHtml(L, s.cents, Math.max(1, days))}${this.muchHtml(L, [...Object.keys(s.cents), ...s.later], s.cents)}${all ? `<p class="sv-note">${esc(t("adp_b_right", { n: num(good), m: num(all) }))}</p>` : ""}`;
  }
  /** Each platform whose part a day is above the point where more money brought little more. */
  private kneeHtml(L: AdButtonLook, cents: Record<string, number>, days: number): string { const at = this.h.knees(); return Object.entries(cents).filter(([k, n]) => at[k] !== undefined && n > at[k]! * days).map(([k]) => `<p class="sv-note">${L.esc(L.t("adp_br_knee", { n: L.money(at[k]!), name: k === "lynkomni" ? "LynkOmni" : this.short([k]) }))}</p>`).join(""); }
  /** The words of the one button (owner, 25 December 2026, 16:19): it follows the choice and says how many places it means. */
  goWord(L: AdButtonLook): string { return `${L.t(AB_GO[this.side])} (${L.t("adp_b_places", { n: new Intl.NumberFormat(L.locale).format(adAreasOn(this.rows(), this.side).length) })})`; }
  /** Less, normal or more of the budget for each platform chosen, what that comes to and the most it may take; with one platform there is nothing to share. */
  private muchHtml(L: AdButtonLook, ks: string[], cents: Record<string, number>): string {
    if (ks.length < 2 || !this.h.one()) return ""; const { t, esc } = L, words: Readonly<Record<string, string>> = { less: "adp_b_less", normal: "adp_b_normal", more: "adp_b_most" };
    return `<h4>${esc(t("adp_b_much"))}</h4><ul class="sv-rows">${ks.map((k) => { const n = k === "lynkomni" ? "LynkOmni" : this.short([k]); return `<li><span class="sv-main"><span class="sv-nm" data-names="off">${esc(n)}</span><span class="sv-sub" id="abAmt_${esc(k)}">${esc(k in cents ? L.money(cents[k]!) : t("adp_b_later"))}</span></span><div class="sv-chips" role="group" aria-label="${esc(n)}">${Object.entries(words).map(([m, w]) => `<button type="button" class="${L.btn.secondary}" aria-pressed="${(this.much[k] ?? "normal") === m}" data-act="adp:o_b_much:${esc(k)}.${m}">${esc(t(w))}</button>`).join("")}</div><label class="sv-field" for="abTop_${esc(k)}"><span>${esc(t("adp_b_top"))}</span><input class="text" id="abTop_${esc(k)}" inputmode="decimal" data-in="adp:o_b_top_${esc(k)}" placeholder="10.00" value="${esc(this.tops[k] ?? "")}" autocomplete="off"></label></li>`; }).join("")}</ul>`;
  }
  private short(ks: string[]): string { return ks.map((k) => this.areas.filter((a) => a.platform === k).map((a) => a.name)[0]!).join(", "); }
  /** Why a place is good for the goal: its results cost least so far, or it shows the kind that suits the goal best. */
  private good(L: AdButtonLook, k: string, goal: Record<string, number>): string {
    if (this.waits.includes(k)) return L.t("adp_b_later"); const known = Object.entries(this.h.known()).filter(([, x]) => x[1]); if (known.length > 1 && adBestFirst(known.map(([p]) => p), Object.fromEntries(known), {})[0] === k) return L.t("adp_b_why_own");
    return (goal[k] ?? 9) <= 0 ? L.t("adp_b_why_kind", { kind: L.t(this.h.kind()) }) : "";
  }
  /** The list under the choice: groups that open, every area with its tick or the reason why it cannot be used. */
  listHtml(L: AdButtonLook, state?: (id: string) => string): string {
    const { t, esc } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), rows = this.rows().filter((r) => this.side === "all" || r.side === this.side), low = this.find.trim().toLowerCase(), goal = adBest(this.areas, rows.filter((r) => r.on).map((r) => r.id), this.h.ready(), this.h.own(), this.h.goal())[1];
    const groups = [...AD_AREAS.groups.in, ...AD_AREAS.groups.out].map((g) => ({ g, rows: rows.filter((r) => r.group === g && (!low || this.placeName(t, r.id).toLowerCase().includes(low) || t(AB_GROUP[g]!).toLowerCase().includes(low))) })).filter((x) => x.rows.length).map((x) => ({ ...x, no: !this.locking && x.rows.every((r) => r.why) })).sort((a, b) => Number(a.no) - Number(b.no));
    const area = (r: AdAreaRow): string => {
      const id = `ab_${r.id.replace(":", "_")}`, no = this.locking ? r.why === "own" : Boolean(r.why), on = this.locking ? this.locked.includes(r.id) : r.on, sub = no || r.why ? this.why(L, r) : state?.(r.id) || (r.on ? this.good(L, this.areas.find((a) => a.id === r.id)!.platform, goal) : "");
      const box = no ? '<span class="ad-tick ad-notick">' : `<label class="ad-tick" for="${id}"><input type="checkbox" id="${id}" data-act="adp:o_b_tick:${esc(r.id)}"${on ? " checked" : ""}>`;      // what cannot be used has its reason and no tick
      return `<li>${box}<span class="sv-main"><span class="sv-nm"${this.areas.find((a) => a.id === r.id)!.name ? ' data-names="off"' : ""}>${esc(this.placeName(t, r.id))}</span>${sub ? `<span class="sv-sub">${esc(sub)}</span>` : ""}</span>${no ? "</span>" : "</label>"}${r.why === "join" && !this.locking ? `<button type="button" class="${L.btn.secondary}" data-act="adp:o_b_join:${esc(this.areas.find((a) => a.id === r.id)!.platform)}">${esc(t("adp_b_connect"))}</button>` : ""}${r.on && !this.locking && !state ? `<button type="button" class="${L.btn.secondary}" aria-expanded="${this.looking === r.id}" aria-label="${esc(`${t("adp_looks")}: ${this.placeName(t, r.id)}`)}" data-act="adp:o_b_look:${esc(r.id)}">${esc(t("adp_looks"))}</button>${this.looking === r.id ? `<div class="ad-look">${this.h.preview(L, this.areas.find((a) => a.id === r.id)!)}</div>` : ""}` : ""}</li>`;
    };
    return `<label class="sv-field" for="abFind"><span>${esc(t("adp_find"))}</span><input class="text" id="abFind" type="search" data-in="adp:o_b_find" data-recents="ad_areas" placeholder="${esc(t("adp_a_receipt"))}" value="${esc(this.find)}" autocomplete="off"></label>
      ${groups.length ? `<ul class="sv-rows ad-areas">${groups.map(({ g, rows: rs, no }) => {
        const on = rs.filter((r) => r.on).length, open = Boolean(low) || this.open === g, id = `abg_${g}`, shut = this.locking ? this.locked.includes(`group:${g}`) : on > 0;
        return `<li class="ad-area"><div class="ad-area-top">${no ? '<span class="ad-tick ad-notick">' : `<label class="ad-tick" for="${id}"><input type="checkbox" id="${id}" data-act="adp:o_b_tick:group:${g}"${shut ? " checked" : ""}>`}<span class="sv-main"><span class="sv-nm">${esc(t(AB_GROUP[g]!))}</span><span class="sv-sub">${esc(no ? this.why(L, rs.find((r) => r.why === "choice") ?? rs[0]!) : t("adp_b_places", { n: `${num(on)} / ${num(rs.length)}` }))}</span></span>${no ? "</span>" : "</label>"}<button type="button" class="${L.btn.secondary}" aria-expanded="${open}" data-act="adp:o_b_open:${g}" aria-label="${esc(`${t("adp_open")}: ${t(AB_GROUP[g]!)}`)}">${esc(t("adp_open"))}</button></div>${open ? `<ul class="sv-rows">${rs.map(area).join("")}</ul>` : ""}</li>`; }).join("")}</ul>` : `<p class="sv-note">${esc(t("adp_no_match"))}</p>`}`;
  }
  /** Everything of the button in a new advert, but for the three choices, which stand beside the budget. */
  html(L: AdButtonLook): string {
    const { t, esc } = L;
    return `${this.sets.length ? `<label class="sv-field" for="abSet"><span>${esc(t("adp_b_sets"))}</span><select id="abSet" data-in="adp:o_b_set"><option value="">${esc(t("adp_b_all"))}</option>${this.sets.map((s) => `<option value="${esc(s.name)}">${esc(s.name)}</option>`).join("")}</select></label>` : ""}
      <label class="sv-field" for="abSay"><span>${esc(t("adp_b_say"))}</span><input class="text" id="abSay" data-in="adp:o_b_words" placeholder="${esc(t("adp_b_say_x"))}" value="${esc(this.say)}" autocomplete="off"></label><p class="sv-btns">${this.btn(L, "o_b_say", "adp_b_do")}</p>${this.saying ? `<p class="sv-note" role="status">${esc(t(this.saying === "check" ? "adp_b_check" : "adp_no_match"))}</p>` : ""}
      ${this.listHtml(L)}
      <label class="sv-field" for="abName"><span>${esc(t("adp_b_set"))}</span><input class="text" id="abName" data-in="adp:o_b_name" placeholder="${esc(t("adp_b_sets"))}" value="${esc(this.name)}" autocomplete="off"></label><p class="sv-btns">${this.btn(L, "o_b_keep", "adp_save")}${this.h.owner() ? `<button type="button" class="${L.btn.secondary}" aria-pressed="${this.locking}" data-act="adp:o_b_locking">${esc(t("adp_b_lock"))}</button>` : ""}<button type="button" class="${L.btn.secondary}" aria-expanded="${this.how}" data-act="adp:o_b_how">${esc(t("adp_b_how"))}</button></p>
      ${this.how ? `<p class="sv-note">${esc(t("adp_b_how_t"))}</p>` : ""}<p class="sv-note">${esc(t("adp_b_payers"))}</p>`;
  }
}
