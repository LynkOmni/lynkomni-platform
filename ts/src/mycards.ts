/** My cards (SERVICES UPDATE 67.11, build section 7; account.lynkomni.com/cards): for each LynkVCard card what takes money regularly, the
 *  person's own spending rules, trips told to the issuer, the last payments and disputes. Rules: ts/src/cardside.ts; the cloud keeps the
 *  truth (services/card_side.py), and only the issuer's answer confirms a trip or closes a dispute. Never a card number. Words: web/cards
 *  (prefix kd_); acts and typing carry the host's prefix; styles web/shell/rewards.css. */
import { ckParseAmount } from "./checkout.js";
import { CARD_SIDE } from "./cardside.generated.js";
import { KD_OPEN, kdLooser, kdMayDispute, kdTripProblem } from "./cardside.js";
import type { KdRules, KdWay } from "./cardside.js";
import { noticeHtml } from "./errorbox.js";
import { rwDay, rwEsc, rwLang } from "./myrewards.js";
import type { RwLook } from "./myrewards.js";
import type { UserState } from "./pos.js";

export interface KdRegular { shop: string; period: "week" | "month" | "year"; next: string; amount: number; rose: boolean; stopped: boolean }
export interface KdPay { id: string; shop: string; day: string; amount: number; state: string; reason?: string; said?: UserState; outcome?: "refund" | "no_refund" }
export interface KdTrip { id: string; countries: string[]; start: string; end: string; state: UserState }
export interface KdCard { id: string; name: string; last4: string; credit: boolean; rules: KdRules; regular: KdRegular[]; pays: KdPay[]; trips: KdTrip[] }
export interface KdLook extends RwLook { chip: (s: UserState) => string; country: (code: string) => string; countries: () => readonly string[]; dec: () => number; /** The issuer's answer, later. */ later: (fn: () => void) => void; /** Prove it is you, then the act goes on. */ stepUp: (act: string) => void }

export const kdSample = (day: string, unit: number, back: (n: number) => string): KdCard[] => [
  { id: "edge", name: "prepaid:edge", last4: "4242", credit: false, rules: { ...KD_OPEN, each: 200 * unit, month: 1000 * unit }, trips: [], regular: [{ shop: "kd_s_films", period: "month", next: back(-6), amount: 12 * unit, rose: true, stopped: false }, { shop: "kd_s_music", period: "month", next: back(-19), amount: 9 * unit, rose: false, stopped: false }],
    pays: [{ id: "p1", shop: "kd_s_films", day: back(24), amount: 12 * unit, state: "settled" }, { id: "p2", shop: "kd_s_books", day: back(9), amount: 31 * unit, state: "settled" }, { id: "p3", shop: "kd_s_taxi", day: back(2), amount: 7 * unit, state: "authorized" }, { id: "p4", shop: "kd_s_books", day: back(140), amount: 18 * unit, state: "settled" }] },
  { id: "hub", name: "credit:hub", last4: "1881", credit: true, rules: { ...KD_OPEN }, trips: [{ id: "t1", countries: ["KE"], start: day, end: back(-9), state: "confirmed" }], regular: [], pays: [{ id: "p5", shop: "kd_s_hotel", day: back(5), amount: 140 * unit, state: "settled", reason: "wrong_amount", said: "accepted" }] }];

export class MyCards {
  at = 0; private note: { at: string; ok: boolean; text: string; how?: string } | null = null; private f: Record<string, string> = {}; private draft: Record<string, KdRules> = {}; private open = ""; private n = 0; private picked: string[] = [];
  constructor(private readonly c: KdLook, public cards: KdCard[], private readonly plan: (name: string, last4: string) => string) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private say = (s: string): string => (/^kd_s_\w+$/.test(s) ? this.t(s) : s);
  private span(a: string, b: string): string { const at = (d: string): Date => new Date(`${d}T12:00:00Z`); return new Intl.DateTimeFormat(rwLang(this.c.lang()), { dateStyle: "medium", timeZone: "UTC" }).formatRange(at(a), at(b)); }
  private day = (d: string): string => rwDay(this.c.lang(), d);
  private btn(act: string, word: string, cls = "secondary", name = ""): string { return `<button type="button" class="${cls}" data-act="${rwEsc(this.c.prefix + act)}"${name ? ` aria-label="${rwEsc(`${this.t(word)}: ${name}`)}"` : ""}><span>${rwEsc(this.t(word))}</span></button>`; }
  private bad(at: string, why: string): void { this.note = { at, ok: false, text: this.t(why === "offline" ? "rw_why_offline" : `kd_why_${why}`), how: this.t(why === "offline" ? "fd_go_online" : `kd_fix_${why}`) }; }
  private told(at: string): string { const n = this.note; return !n || n.at !== at ? "" : n.ok ? noticeHtml(this.t, { level: "success", text: n.text }) : noticeHtml(this.t, { level: "error", text: n.text, how: n.how ?? "" }); }
  private field(key: string, word: string, type: string, eg: string, more: string): string { const id = `kd-${key}`; return `<label class="field" for="${id}"><span>${rwEsc(this.t(word))}</span><input id="${id}" type="${type}" autocomplete="off" data-in="${rwEsc(this.c.prefix + key)}" value="${rwEsc(this.f[key] ?? "")}" placeholder="${rwEsc(eg)}" ${more}></label>`; }
  private select(key: string, word: string, first: string, opts: readonly [string, string][], own: string): string { const id = `kd-${key}`, v = this.f[key] ?? ""; return `<label class="field" for="${id}"><span>${rwEsc(this.t(word))}</span><select id="${id}" data-in="${rwEsc(this.c.prefix + key)}" ${own}><option value="">${rwEsc(this.t(first))}</option>${opts.map(([k, x]) => `<option value="${rwEsc(k)}"${k === v ? " selected" : ""}>${rwEsc(x)}</option>`).join("")}</select></label>`; }
  private plain(minor: number | null): string { return minor === null ? "" : (minor / 10 ** this.c.dec()).toFixed(this.c.dec()); }
  private rules(x: KdCard): KdRules { return (this.draft[x.id] ??= { ...x.rules }); }

  html(): string {
    const x = this.cards[this.at]!, name = this.plan(x.name, x.last4);
    const tabs = this.cards.length < 2 ? "" : `<div class="kd-pick" role="group" aria-label="${rwEsc(this.t("kd_choose"))}">${this.cards.map((c, i) => `<button type="button" class="secondary${i === this.at ? " on" : ""}" aria-pressed="${i === this.at}" data-act="${rwEsc(`${this.c.prefix}card:${i}`)}"><span>${rwEsc(this.plan(c.name, c.last4))}</span></button>`).join("")}</div>`;
    return `<div class="rw" data-kd="${rwEsc(x.id)}">${tabs}<h2 class="kd-name">${rwEsc(name)}</h2><div class="rw-cards">${this.payHtml(x)}${this.regularHtml(x)}${this.rulesHtml(x)}${this.tripHtml(x)}</div></div>`;
  }
  private regularHtml(x: KdCard): string {
    const rows = x.regular.map((r, i) => { const shop = this.say(r.shop); return `<li><strong>${rwEsc(shop)}</strong><span class="wl-held">${rwEsc(this.c.money(r.amount))}</span><span class="note kd-full">${rwEsc(r.stopped ? this.t("kd_stopped") : this.t(`kd_next_${r.period}`, { day: this.day(r.next) }))}${r.rose && !r.stopped ? ` ${rwEsc(this.t("kd_rose"))}` : ""}</span>${this.btn(`${r.stopped ? "allow" : "stop"}:${i}`, r.stopped ? "kd_allow" : "kd_stop", "secondary", shop)}</li>`; }).join("");
    return `<section class="card rw-card"><h3>${rwEsc(this.t("kd_regular"))}</h3>${this.told("regular")}${rows ? `<ul class="rw-list" role="list" data-order="fixed" data-why="time_size">${rows}</ul><p class="note">${rwEsc(this.t("kd_regular_why"))}</p>` : `<p>${rwEsc(this.t("kd_regular_none"))}</p>`}</section>`;
  }
  private rulesHtml(x: KdCard): string {
    const r = this.rules(x), eg = this.c.dec() ? "50.00" : "50000";
    const box = (w: KdWay): string => `<label class="kd-switch"><input type="checkbox" data-act="${rwEsc(`${this.c.prefix}way:${w}`)}"${r[w] ? " checked" : ""}><span>${rwEsc(this.t(`kd_way_${w}`))}</span></label>`;
    if (this.f["each"] === undefined) { this.f["each"] = this.plain(r.each); this.f["month"] = this.plain(r.month); }
    return `<section class="card rw-card"><h3>${rwEsc(this.t("kd_rules"))}</h3>${this.told("rules")}<fieldset class="kd-ways"><legend>${rwEsc(this.t("kd_where"))}</legend>${CARD_SIDE.ways.map(box).join("")}</fieldset><div class="rw-two">${this.field("each", "kd_f_each", "text", eg, 'inputmode="decimal"')}${this.field("month", "kd_f_month", "text", eg, 'inputmode="decimal"')}</div><p class="note">${rwEsc(this.t("kd_rules_why"))}</p><div class="actions">${this.btn("save", "kd_save", "primary")}</div></section>`;
  }
  private tripHtml(x: KdCard): string {
    const rows = x.trips.map((r) => { const where = r.countries.map((c) => this.c.country(c)).join(", "); return `<li><strong>${rwEsc(where)}</strong><span class="note">${rwEsc(this.span(r.start, r.end))}</span>${this.c.chip(r.state)}${this.btn(`endtrip:${r.id}`, "kd_trip_end", "secondary", where)}</li>`; }).join("");
    const chosen = this.picked.map((c) => `<button type="button" class="secondary kd-chosen" data-act="${rwEsc(`${this.c.prefix}unpick:${c}`)}" aria-label="${rwEsc(`${this.t("wl_remove")}: ${this.c.country(c)}`)}"><span>${rwEsc(this.c.country(c))}</span><span aria-hidden="true">×</span></button>`).join("");
    const left = this.c.countries().filter((c) => !this.picked.includes(c)).map((c): [string, string] => [c, this.c.country(c)]);
    return `<section class="card rw-card"><h3>${rwEsc(this.t("kd_trip"))}</h3><p>${rwEsc(this.t("kd_trip_why"))}</p>${this.told("trip")}${rows ? `<ul class="rw-list" role="list" data-order="fixed" data-why="time_size">${rows}</ul>` : ""}${this.select("country", "kd_f_country", "kd_choose_country", left, "")}${chosen ? `<div class="wl-shelf">${chosen}</div>` : ""}<div class="rw-two">${this.field("from", "kd_f_from", "date", this.c.today(), `min="${this.c.today()}"`)}${this.field("to", "kd_f_to", "date", this.c.today(), `min="${this.c.today()}"`)}</div><div class="actions">${this.btn("trip", "kd_trip_tell", "primary")}</div></section>`;
  }
  private payHtml(x: KdCard): string {
    const D = CARD_SIDE.dispute, rows = [...x.pays].sort((a, b) => (a.day < b.day ? 1 : -1)).map((p) => { const shop = this.say(p.shop);
      const end = p.outcome ? `<p class="kd-full">${rwEsc(this.t(p.outcome === "refund" ? "kd_out_refund" : "kd_out_no_refund"))}</p>` : "", form = this.open !== p.id ? "" : `<div class="kd-full kd-form">${this.select("reason", "kd_f_reason", "kd_choose_reason", D.reasons.map((r) => [r, this.t(`kd_r_${r}`)]), 'data-order="fixed" data-why="most_used"')}<label class="field" for="kd-words"><span>${rwEsc(this.t("kd_f_words"))}</span><textarea id="kd-words" rows="3" maxlength="${D.words_most}" data-draft="kd-words" data-in="${rwEsc(`${this.c.prefix}words`)}" placeholder="${rwEsc(this.t("kd_eg_words"))}">${rwEsc(this.f["words"] ?? "")}</textarea></label>${this.f["reason"] === "not_me" ? noticeHtml(this.t, { level: "warning", text: this.t("kd_not_me") }) : ""}<p class="note">${rwEsc(this.t("kd_dispute_why"))}</p><div class="actions">${this.btn("send", "kd_send", "primary", shop)}${this.btn("shut", "wl_close")}</div></div>`;
      return `<li><strong>${rwEsc(shop)}</strong><span class="wl-held">${rwEsc(this.c.money(p.amount))}</span><span class="note kd-full">${rwEsc(this.day(p.day))}</span>${p.said ? `<span class="note">${rwEsc(this.t(`kd_r_${p.reason ?? "twice"}`))}</span>${this.c.chip(p.said)}${end}` : kdMayDispute(p.state, p.day, this.c.today()) && !form ? this.btn(`wrong:${p.id}`, "kd_wrong", "secondary", shop) : ""}${form}</li>`; }).join("");
    return `<section class="card rw-card"><h3>${rwEsc(this.t("kd_pays"))}</h3>${this.told("pays")}${rows ? `<ul class="rw-list" role="list" data-order="fixed" data-why="time_size">${rows}</ul>` : `<p>${rwEsc(this.t("kd_pays_none"))}</p>`}</section>`;
  }

  private save(x: KdCard, sure: boolean): void {
    const r = { ...this.rules(x) };
    for (const k of ["each", "month"] as const) { const v = (this.f[k] ?? "").trim(); if (!v) { r[k] = null; continue; } const n = ckParseAmount(v, this.c.dec()); if (!n) { this.bad("rules", "amount"); return; } r[k] = n; }
    this.draft[x.id] = r; if (!sure && kdLooser(x.rules, r)) { this.c.stepUp(`${this.c.prefix}sure`); return; }
    x.rules = { ...r }; delete this.f["each"]; this.note = { at: "rules", ok: true, text: this.t("kd_saved") };
  }
  act(a: string): boolean {
    if (!a.startsWith(this.c.prefix)) return false; const [k = "", id = ""] = a.slice(this.c.prefix.length).split(":"), x = this.cards[this.at]!; this.note = null;
    const part: Record<string, string> = { stop: "regular", allow: "regular", save: "rules", sure: "rules", trip: "trip", endtrip: "trip", send: "pays" };
    if (part[k] && !this.c.online()) { this.bad(part[k]!, "offline"); return true; }
    switch (k) {
      case "card": this.at = this.cards[Number(id)] ? Number(id) : 0; this.open = ""; this.picked = []; this.f = {}; this.draft = {}; break;
      case "stop": case "allow": { const r = x.regular[Number(id)]; if (r) { r.stopped = k === "stop"; this.note = { at: "regular", ok: true, text: this.t(r.stopped ? "kd_stop_done" : "kd_allow_done", { shop: this.say(r.shop) }) }; } break; }
      case "way": { const w = CARD_SIDE.ways.find((q) => q === id), r = this.rules(x); if (w) r[w] = !r[w]; break; }
      case "save": this.save(x, false); break; case "sure": this.save(x, true); break;
      case "unpick": this.picked = this.picked.filter((c) => c !== id); break;
      case "trip": { const why = kdTripProblem(this.picked, this.f["from"] ?? "", this.f["to"] ?? "", this.c.today(), this.c.countries()); if (why) { this.bad("trip", why); break; } const T: KdTrip = { id: `n${++this.n}`, countries: this.picked, start: this.f["from"]!, end: this.f["to"]!, state: "sent" }; x.trips.push(T); this.picked = []; this.f["from"] = this.f["to"] = this.f["country"] = ""; this.note = { at: "trip", ok: true, text: this.t("kd_trip_sent") }; this.c.later(() => { T.state = "confirmed"; }); break; }
      case "endtrip": x.trips = x.trips.filter((r) => r.id !== id); break;
      case "wrong": this.open = id; this.f["reason"] = this.f["words"] = ""; break; case "shut": this.open = ""; break;
      case "send": { const p = x.pays.find((q) => q.id === this.open), why = CARD_SIDE.dispute.reasons.find((r) => r === this.f["reason"]); if (!p) break; if (!why) { this.bad("pays", "reason"); break; } p.reason = why; p.said = "sent"; this.open = ""; this.note = { at: "pays", ok: true, text: this.t("kd_sent") }; this.c.later(() => { if (p.said === "sent") p.said = "accepted"; }); break; }
    }
    return true;
  }
  /** Returns whether the page is drawn again (a country was picked, or a reason that shows a warning). */
  input(key: string, value: string): boolean {
    const k = key.slice(this.c.prefix.length); this.f[k] = value; if (k === "country") { this.f["country"] = ""; if (value && !this.picked.includes(value) && this.picked.length < CARD_SIDE.trip.most_countries) this.picked.push(value); return true; } return k === "reason";
  }
}
