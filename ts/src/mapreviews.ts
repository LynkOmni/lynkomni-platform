/** What other people wrote about a business, on its card on the map (MAP; the leader's options, 29 December 2026): read them in the order
 *  the reader wants, find a word in them, see the business's answer and its writer's pictures, and report one. They are LynkMarket's own
 *  reviews (services/market.py), only from people who bought or visited; the map never changes one, and who reported one is never told.
 *  Rules: catalog/market.v1.json reviews. Words: web/map (mp_rv_). */
import { MAP_REG } from "./map.generated.js";
import { mpFold } from "./mapgeo.js";
import { pictureHtml } from "./placeholder.js";

export interface MrvRead { id: string; stars: number; text: string; t: number; answer?: string | null; /** Only when the writer chose to show it. */ by?: string; pictures?: readonly string[]; /** The language it was written in, and the same in the reader's, when LynkOmni could translate it surely. */ lang?: string; read?: string }
export type MrvSort = "new" | "high" | "low";
const MRV_SORT: readonly (readonly [MrvSort, string])[] = [["new", "mp_rv_new"], ["high", "mp_rv_high"], ["low", "mp_rv_low"]];
const MRV_WHY: Readonly<Record<(typeof MAP_REG.card.report_review)[number], string>> = { contact_details: "mp_rv_contact", insult: "mp_rv_insult", not_about_the_item: "mp_rv_other", against_the_law: "mp_rv_law" };
/** In the order asked for, the newest first among equals; only those that hold every word looked for, in the review or in its answer. */
export function mrvList(all: readonly MrvRead[], sort: MrvSort, word: string): MrvRead[] {
  const w = mpFold(word).split(" ").filter(Boolean), rank = (r: MrvRead): number => (sort === "high" ? -r.stars : sort === "low" ? r.stars : 0);
  return all.filter((r) => { const x = mpFold(`${r.text} ${r.read ?? ""} ${r.answer ?? ""}`); return w.every((q) => x.includes(q)); }).sort((a, b) => rank(a) - rank(b) || b.t - a.t);
}

export interface MrvHost { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; date: (t: number) => string; /** The name of a language in the reader's own. */ language: (code: string) => string; typed: Record<string, string>; btn: (act: string, text: string, o?: { main?: boolean; on?: boolean }) => string; field: (id: string, label: string, hint: string) => string; select: (id: string, label: string, list: readonly (readonly [string, string])[], value: string) => string; /** One was reported: the cloud hears it. */ report?: (id: string, why: string) => void }
export class MapReviews {
  private gone = new Set<string>(); private own = new Set<string>(); private at = ""; private more = false; private told = false;
  constructor(private h: MrvHost) {}
  private X = (k: string, v?: Record<string, string | number>): string => this.h.esc(this.h.t(k, v));
  fresh(): void { this.told = false; }
  private one(r: MrvRead): string {
    const T = this.h.typed, why = T["rv-why"] ?? MAP_REG.card.report_review[0];
    return `<li class="mp-rv"><b>${"★".repeat(r.stars)}<span aria-hidden="true">${"☆".repeat(5 - r.stars)}</span></b> <small>${this.h.esc([r.by, this.h.date(r.t)].filter(Boolean).join(" · "))}</small>${r.text ? `<p dir="auto">${this.h.esc(r.read && !this.own.has(r.id) ? r.read : r.text)}</p>${r.read ? `<p class="mp-sub">${this.X("translated_from", { lang: this.h.language(r.lang ?? "") })}</p><div class="mp-row">${this.h.btn(`rv-own:${r.id}`, this.h.t("show_original"), { on: this.own.has(r.id) })}</div>` : ""}` : ""}${(r.pictures ?? []).slice(0, 4).map((x) => pictureHtml(x, this.h.t("mp_ca_reviews"), "4 / 3")).join("")}${r.answer ? `<p class="mp-sub" dir="auto">${this.X("mp_rv_answer", { text: r.answer })}</p>` : ""}${this.at === r.id ? `${this.h.select("rv-why", this.h.t("mp_e_what"), MAP_REG.card.report_review.map((k) => [k, this.h.t(MRV_WHY[k])] as const), why)}<div class="mp-row">${this.h.btn(`rv-send:${r.id}`, this.h.t("mp_tell"), { main: true })}${this.h.btn("rv-ask:", this.h.t("mp_v_back"))}</div>` : `<div class="mp-row">${this.h.btn(`rv-ask:${r.id}`, this.h.t("mp_rv_report"))}</div>`}</li>`;
  }
  html(all: readonly MrvRead[]): string {
    const seen = all.filter((r) => !this.gone.has(r.id)), T = this.h.typed, sort = (MRV_SORT.some(([k]) => k === T["rv-sort"]) ? T["rv-sort"] : "new") as MrvSort, got = mrvList(seen, sort, T["rv-word"] ?? ""), told = this.told ? `<p role="status" class="mp-said">${this.X("mp_rv_told")}</p>` : ""; if (!seen.length) return told;
    const show = this.more ? got : got.slice(0, 3);
    return `${told}${all.length > 1 ? `${this.h.select("rv-sort", this.h.t("mp_rv_sort"), MRV_SORT.map(([k, w]) => [k, this.h.t(w)] as const), sort)}${this.h.field("rv-word", this.h.t("mp_rv_word"), this.h.t("mp_ca_parking"))}<div class="mp-row">${this.h.btn("rv-find", this.h.t("mp_find"))}</div>` : ""}${got.length ? `<ul class="mp-plain" data-order="fixed" data-why="time_size">${show.map((r) => this.one(r)).join("")}</ul>` : `<p role="status">${this.X("mp_rv_none")}</p>`}${got.length > show.length ? `<div class="mp-row">${this.h.btn("rv-more", this.h.t("mp_rv_more"))}</div>` : ""}`;
  }
  /** k without its "rv-". */
  act(k: string, v: string): void {
    this.told = false; if (k === "ask") { this.at = v; delete this.h.typed["rv-why"]; } else if (k === "more") this.more = true; else if (k === "own") { if (!this.own.delete(v)) this.own.add(v); }
    else if (k === "send") { this.gone.add(v); this.h.report?.(v, this.h.typed["rv-why"] ?? MAP_REG.card.report_review[0]); this.at = ""; this.told = true; }
  }
}
