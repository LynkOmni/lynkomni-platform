/** The card of a shop or service on the map (MAP; the leader's options, 29 December 2026): its hours for the week, how to reach it, what it
 *  sells with its prices, what it has, reviews and questions, and one place to say what is wrong or missing, with where each correction
 *  stands. Everything comes from the business itself, here (mapbiz.ts) or in its Storefront; a review only from a person who bought or visited; calling, messages,
 *  orders and bookings open the service that owns them. Rules: catalog/map.v1.json shops, card and corrections. Words: web/map (mp_ca_). */
import { MAP_REG } from "./map.generated.js";
import { MapReviews } from "./mapreviews.js";
import type { LiveMap, MpFix2 } from "./maplive.js";
import { markedPictureHtml, pictureProblemsHtml, pictureRulesHtml } from "./brandview.js";
import { pfFix, pfRead } from "./picturefile.js";
import type { PfRead } from "./picturefile.js";
import { pictureHtml, uploadHtml } from "./placeholder.js";
import { mbStars } from "./mapshops.js";
import type { MbShop } from "./mapshops.js";
import type { LocPlace } from "./location.js";

const MCD = MAP_REG.card;
export type McdHas = (typeof MCD.has)[number];
export type McdOpen = "chat" | "order" | "book" | "taxi" | "flights";
/** The service that owns what a button opens; its name is never translated. */
const MCD_OWNER: Readonly<Record<McdOpen, string>> = { chat: "LynkChat", order: "LynkMarket", book: "LynkBooking", taxi: "LynkBooking", flights: "LynkBooking" };
export const MCD_HAS: Readonly<Record<McdHas, string>> = { step_free: "mp_ca_step", parking: "mp_ca_parking", card: "mp_ca_card", cash: "mp_ca_cash", toilet: "mp_ca_toilet", delivery: "mp_ca_delivery", takeaway: "mp_ca_away", vegetarian: "mp_ca_veg", halal: "mp_ca_halal", wifi: "mp_ca_wifi", baby_changing: "mp_ca_baby", outside_seats: "mp_ca_outside", pets: "mp_ca_pets" };
const MCD_STATE: Readonly<Record<string, string>> = { sent: "mp_ca_sent", checking: "mp_ca_wait", accepted: "mp_ca_yes", refused: "mp_ca_no", undone: "mp_ca_no" };
/** What a person can say about a place, with what the register calls it. */
const MCD_WRONG = [["hours", "mp_ca_w_hours"], ["place_moved", "mp_ca_w_moved"], ["place_gone", "mp_ca_w_gone"], ["entrance", "mp_ca_w_door"], ["place_missing", "mp_ca_w_place"], ["road_missing", "mp_ca_w_road"]] as const;

/** The week from Monday or Sunday on, each day with its hours; a day with none is closed, unknown hours are null. */
export function mcdWeek(h: MbShop["hours"], first: number): { day: number; spans: [number, number][] }[] | null {
  return h && Array.from({ length: 7 }, (_, i) => (i + first) % 7).map((day) => ({ day, spans: h.filter((x) => x.day === day).map((x): [number, number] => [x.open, x.close]).sort((a, b) => a[0] - b[0]) }));
}
/** A person may write one review of a business where they bought or visited, and never of their own. */
export const mcdMayReview = (s: Pick<MbShop, "bought" | "mine">, had: boolean): boolean => !!s.bought && !s.mine && !had;
/** The stars of a shop with the person's own just given: counted only after the check, so here only its share of the text is shown. */
export interface McdReview { stars: number; text: string; t: number; /** The person's own picture, shown to others after the check. */ pic?: string }

export interface McdHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: () => string; now: () => number; live: () => LiveMap; typed: Record<string, string>; clock_min: (min: number) => string; weekday: (n: number) => string; money: (minor: number, currency: string) => string; /** A review was reported: the cloud hears it. */ report?: (id: string, why: string) => void; /** The part is drawn again: a picture was read. */ again?: () => void; copy: (name: string, value: string) => string;
  btn: (act: string, text: string, o?: { main?: boolean; on?: boolean }) => string; field: (id: string, label: string, hint: string) => string; select: (id: string, label: string, list: readonly (readonly [string, string])[], value: string) => string;
}
export class MapCard {
  private reviews = new Map<string, McdReview>(); private asked = new Map<string, string[]>(); private said: Record<string, string> = {}; private fix_says = ""; private pic: string | null = null; private refused: PfRead | null = null; filter: McdHas | "" = "";
  readonly others: MapReviews;
  constructor(private h: McdHost) { this.others = new MapReviews({ t: h.t, esc: h.esc, date: (t) => this.date(t), language: (c) => { try { return new Intl.DisplayNames([h.locale()], { type: "language" }).of(c) ?? c; } catch { return c; } }, typed: h.typed, btn: h.btn, field: h.field, select: h.select, report: (i, w) => h.report?.(i, w) }); }
  private X = (k: string, v?: Record<string, string | number>): string => this.h.esc(this.h.t(k, v));
  private num = (n: number): string => new Intl.NumberFormat(this.h.locale()).format(n);
  private date = (t: number): string => new Intl.DateTimeFormat(this.h.locale(), { dateStyle: "medium" }).format(new Date(t * 1000));
  private box(id: string, title: string, body: string, open = false): string { return `<details id="${id}"${open ? " open" : ""}><summary>${title}</summary>${body}</details>`; }
  private note = (k: string): string => (this.said[k] ? `<p role="status" class="mp-said">${this.h.esc(this.said[k]!)}</p>` : "");
  /** Only shops that have what the person needs; what a shop did not say is not promised. */
  keep(list: readonly MbShop[]): readonly MbShop[] { return this.filter ? list.filter((s) => s.has?.includes(this.filter as McdHas)) : list; }
  filterHtml(): string { return `<p class="mp-sub">${this.X("mp_ca_has")}</p><div class="mp-row">${MCD.has.map((k) => this.h.btn(`ca-filter:${k}`, this.h.t(MCD_HAS[k]), { on: this.filter === k })).join("")}</div>`; }

  html(s: MbShop, line: string): string {
    const go = ([["chat", "mp_ca_message"], ["order", "mp_ca_order"], ["book", "mp_ca_book"]] as const).filter(([k]) => k === "chat" || (k === "order" ? s.items?.length : s.books)), week = mcdWeek(s.hours, MCD.week_first), stars = mbStars(s), mine = this.reviews.get(s.id), asks = this.asked.get(s.id) ?? [];
    const hours = week ? `<dl class="mp-dl">${week.map((d) => `<dt>${this.h.esc(this.h.weekday(d.day))}</dt><dd>${d.spans.length ? d.spans.map(([a, b]) => `${this.h.esc(this.h.clock_min(a))} – ${this.h.esc(this.h.clock_min(b % 1440))}`).join(", ") : this.X("mp_v_closed")}</dd>`).join("")}</dl>` : `<p class="mp-sub">${this.X("mp_h_unknown")}</p>`;
    const share = s.dist && stars !== null ? `<ul class="mp-plain" data-order="fixed" data-why="numbered">${[5, 4, 3, 2, 1].map((n) => `<li>${"★".repeat(n)}<span aria-hidden="true">${"☆".repeat(5 - n)}</span> ${this.h.esc(this.num(s.dist![n - 1] ?? 0))}</li>`).join("")}</ul>` : "";
    const write = mine ? `<div class="mp-line"><span><b>${this.X("mp_ca_yours")}: ${"★".repeat(mine.stars)}</b><small>${this.h.esc(mine.text)}</small></span>${mine.pic ? pictureHtml(mine.pic, this.h.t("mp_ca_yours"), "4 / 3") : ""}${this.h.btn(`ca-rewrite:${s.id}`, this.h.t("mp_l_edit"))}${this.h.btn(`ca-unreview:${s.id}`, this.h.t("mp_k_remove"))}</div>` : mcdMayReview(s, false) ? `<h3>${this.X("mp_ca_write")}</h3>${this.h.select("ca-stars", this.h.t("mp_ca_stars"), [5, 4, 3, 2, 1].map((n): [string, string] => [String(n), `${"★".repeat(n)} ${this.num(n)}`]), this.h.typed["ca-stars"] ?? "5")}${this.h.field("ca-text", this.h.t("mp_ca_yours"), this.h.t("mp_ca_text_x"))}${this.picHtml()}<div class="mp-row">${this.h.btn(`ca-review:${s.id}`, this.h.t("mp_ca_send"), { main: true })}</div>` : `<p class="mp-sub">${this.X("mp_ca_only")}</p>`;
    return `<div id="mpCard"><p class="mp-sub">${this.h.esc(line)}</p>${(s.photos ?? []).slice(0, 10).map((x) => pictureHtml(x, s.name, "4 / 3")).join("")}<div class="mp-row">${go.map(([k, w], i) => this.h.btn(`ca-open:${k}:${s.id}`, this.h.t(w), { main: i === 0 })).join("")}</div>${this.note("open")}${s.phone ? this.h.copy(this.h.t("mp_ca_phone"), s.phone) + `<div class="mp-row"><a class="mp-call" href="tel:${this.h.esc(s.phone.replace(/[^+\d]/g, ""))}">${this.X("mp_ca_call")}</a></div>` : ""}${s.site ? this.h.copy(this.h.t("mp_ca_site"), s.site) : ""}${this.box("mpHours", this.X("mp_ca_hours"), hours)}${s.items?.length ? this.box("mpItems", this.X("mp_ca_items"), `<dl class="mp-dl">${s.items.map((x) => `<dt>${this.h.esc(x.name)}</dt><dd>${this.h.esc(this.h.money(x.minor, x.currency))}</dd>`).join("")}</dl>`) : ""}${s.has?.length ? this.box("mpHas", this.X("mp_ca_has"), `<ul class="mp-plain" data-order="fixed" data-why="most_used">${MCD.has.filter((k) => s.has!.includes(k)).map((k) => `<li>${this.X(MCD_HAS[k])}</li>`).join("")}</ul>`) : ""}${this.box("mpReviews", `${this.X("mp_ca_reviews")}${stars === null ? "" : ` · ${this.X("mp_bz_stars", { x: new Intl.NumberFormat(this.h.locale(), { minimumFractionDigits: 1 }).format(stars / 10), n: this.num(s.reviews!) })}`}`, `${this.note("review")}${stars === null ? `<p class="mp-sub">${this.X("mp_bz_few")}</p>` : share}${write}${this.others.html(s.told ?? [])}`, !!this.said["review"])}${this.box("mpAsks", this.X("mp_ca_questions"), `${this.note("ask")}${asks.map((q) => `<div class="mp-line"><span><b>${this.h.esc(q)}</b><small>${this.X("mp_ca_sent")}</small></span></div>`).join("")}${this.h.field("ca-ask", this.h.t("mp_ask_yours"), this.h.t("mp_ca_ask_x"))}<div class="mp-row">${this.h.btn(`ca-ask:${s.id}`, this.h.t("mp_ca_ask"), { main: true })}</div>`, !!this.said["ask"])}</div>`;
  }
  private picHtml(): string {
    const R = this.refused, why = R ? `${markedPictureHtml(this.h.t, R.src, R.problems)}${pictureProblemsHtml(this.h.t, R.problems, "map:ca-pic", "mpRevPic")}` : ""; return `${this.pic ? `${pictureHtml(this.pic, this.h.t("mp_ca_yours"), "4 / 3")}${uploadHtml(this.h.t("mp_ca_yours"), 100, "queued", this.h.t)}<div class="mp-row">${this.h.btn("ca-picoff", this.h.t("mp_k_remove"))}</div>` : pictureRulesHtml(this.h.t, "review_photo")}${why}<label class="mp-file"><span>${this.X(this.pic ? "bd_change" : "bd_add")}</span><input type="file" id="mpRevPic" accept="image/png,image/jpeg,image/webp" data-map-review aria-describedby="mpRevPic-msg"></label>`;
  }
  private read(r: PfRead): void { this.refused = r.problems.length ? r : null; this.pic = r.problems.length ? null : r.src; this.said["review"] = ""; this.h.again?.(); }
  picture(f: Blob, name: string): void { pfRead("review_photo", f, name, [], (r) => this.read(r)); }
  /** One form for everything that is wrong or missing at a point. */
  fixHtml(shop: boolean): string {
    const list = MCD_WRONG.filter(([k]) => (shop ? k !== "place_missing" && k !== "road_missing" : k === "place_missing" || k === "road_missing")).map(([k, w]): [string, string] => [k, this.h.t(w)]), on = this.h.typed["ca-what"], what = list.some(([k]) => k === on) ? on! : list[0]![0]; return this.box("mpFix", this.X("mp_ca_fix"), `${this.fix_says ? `<p role="status" class="mp-said">${this.h.esc(this.fix_says)}</p>` : ""}${this.h.select("ca-what", this.h.t("mp_e_what"), list, what)}${this.h.field("ca-right", this.h.t("mp_ca_right"), this.h.t("mp_mark_x"))}<div class="mp-row">${this.h.btn("ca-fix", this.h.t("mp_tell"), { main: true })}</div>`, !!this.fix_says);
  }
  /** Everything this person told the map, the newest first, and where each stands. */
  mineHtml(): string { const F = this.h.live().fixes.filter((f) => f.by === "me"); return F.length ? this.box("mpFixes", this.X("mp_ca_mine"), [...F].sort((a, b) => b.t - a.t).map((f) => `<div class="mp-line"><span><b>${this.h.esc(this.name(f))}</b><small>${this.h.esc(`${f.say} · ${this.date(f.t)}`)}</small></span><span>${this.X(MCD_STATE[f.state] ?? "mp_ca_wait")}</span></div>`).join("")) : ""; }
  private name(f: MpFix2): string { const w = MCD_WRONG.find(([k]) => k === f.kind); return this.h.t(w ? w[1] : "mp_wd_h"); }
  fresh(): void { this.said = {}; this.fix_says = ""; this.others.fresh(); }
  opens(k: McdOpen, name: string): string { return this.h.t("mp_ca_opens", { service: MCD_OWNER[k], name }); }
  /** k without its "ca-". False when it is not one of these. */
  act(k: string, v: string, s: MbShop | null, at: LocPlace | null): boolean {
    this.fresh(); const T = this.h.typed;
    if (k === "filter") this.filter = this.filter === v ? "" : (v as McdHas); else if (k === "open" && s) this.said["open"] = this.opens(v as McdOpen, s.name);
    else if (k === "review" && s) { const n = Number(T["ca-stars"] ?? 5); if (mcdMayReview(s, this.reviews.has(s.id)) && n >= 1 && n <= 5) { this.reviews.set(s.id, { stars: n, text: (T["ca-text"] ?? "").trim().slice(0, MCD.text_max), t: this.h.now(), ...(this.pic ? { pic: this.pic } : {}) }); this.pic = null; this.refused = null; delete T["ca-text"]; delete T["ca-stars"]; this.said["review"] = this.h.t("mp_ca_after"); } }
    else if (k === "picoff") { this.pic = null; this.refused = null; } else if (k === "pic") { if (v === "ask" && this.refused) { this.pic = this.refused.src; this.refused = null; } else if (this.refused) pfFix("review_photo", v, this.refused, [], (r) => this.read(r)); }
    else if (k === "unreview") this.reviews.delete(v); else if (k === "rewrite") { const r = this.reviews.get(v); if (r) { T["ca-stars"] = String(r.stars); T["ca-text"] = r.text; this.pic = r.pic ?? null; this.reviews.delete(v); } }
    else if (k === "ask" && s) { const q = (T["ca-ask"] ?? "").trim().slice(0, MCD.text_max); if (q) { this.asked.set(s.id, [...(this.asked.get(s.id) ?? []), q]); delete T["ca-ask"]; this.said["ask"] = this.h.t("mp_ca_asked", { name: s.name }); } }
    else if (k === "fix" && at) { const list = MCD_WRONG.map(([x]) => x) as readonly string[], kind = list.includes(T["ca-what"] ?? "") ? T["ca-what"]! : s ? "hours" : "place_missing", r = this.h.live().correct({ kind: kind as MpFix2["kind"], target: s?.id ?? `${at[0]},${at[1]}`, say: T["ca-right"] ?? "", by: "me" }); this.fix_says = this.h.t(r.ok ? "mp_n_check" : "mp_ca_say"); if (r.ok) delete T["ca-right"]; }
    else return false; return true;
  }
}
