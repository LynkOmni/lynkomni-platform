/** What a business says about its place on the map, typed on the map itself (MAP; the leader's options, 29 December 2026): what people find
 *  there, the days and hours, the days it is closed, what it has, bookings and whether its phone number shows. The number is the one the
 *  business confirmed in its account, never typed again here. It is part of the place, so it waits on the device without internet and is
 *  sent with it (mapcloud.ts, services/map_cloud.py). Rules: catalog/map.v1.json shops and card. Words: web/map (mp_bc_). */
import { MAP_REG } from "./map.generated.js";
import type { LiveMap, MpBiz, MpHours, MpSpot } from "./maplive.js";
import type { MbShop } from "./mapshops.js";
import { MCD_HAS } from "./mapcard.js";
import type { McdHas } from "./mapcard.js";

/** "8:30" as minutes of the day; null when it is no time of day. */
export function mbzMin(x: string): number | null { const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(x.trim()); return m ? Number(m[1]) * 60 + Number(m[2]) : null; }
const mbzText = (m: number): string => `${String(Math.floor((m % 1440) / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** One day's opening. Closing at or before the opening means the next day; the same time twice says nothing and is refused, except midnight to midnight: the whole day. */
export function mbzSpan(day: number, from: string, to: string): MpHours | null { const a = mbzMin(from), b = mbzMin(to); return a === null || b === null || (a === b && a !== 0) ? null : { day, open: a, close: b > a ? b : b + 1440 }; }
/** The words between commas, each once, in the order they were written. */
export const mbzWords = (x: string): string[] => [...new Map(x.split(/[,،、，]/).map((w) => w.trim()).filter(Boolean).map((w) => [w.toLowerCase(), w])).values()];
export type MbzWhy = "words" | "time" | "days" | "";
export function mbzCheck(offers: readonly string[], hours: readonly (MpHours | null)[], off: { from: string; to: string } | null): MbzWhy {
  const S = MAP_REG.shops; if (!offers.length || offers.length > S.offers_most || offers.some((w) => w.length > S.offer_max)) return "words";
  if (hours.some((h) => !h)) return "time"; return off && (!/^\d{4}-\d\d-\d\d$/.test(off.from) || !/^\d{4}-\d\d-\d\d$/.test(off.to) || off.to < off.from) ? "days" : "";
}
/** The business's own places as the map shows them to everyone. */
export const mbzShops = (places: readonly MpSpot[]): MbShop[] => places.filter((p) => p.public && p.biz).map((p) => ({ id: p.id, name: p.name, at: p.at, offers: p.biz!.offers, hours: p.hours, mine: true, ...(p.biz!.phone ? { phone: p.biz!.phone } : {}), ...(p.biz!.books ? { books: true } : {}), ...(p.biz!.has?.length ? { has: p.biz!.has } : {}), ...(p.biz!.off ? { off: p.biz!.off } : {}) }));

export interface MbzHost { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; live: LiveMap; typed: Record<string, string>; weekday: (n: number) => string; /** The business's confirmed number in its account, or none. */ phone: () => string | null; btn: (act: string, text: string, o?: { main?: boolean; on?: boolean }) => string; field: (id: string, label: string, hint: string) => string; today: (p: MpSpot) => string }
export class MapBiz {
  edit = ""; private open = new Set<number>(); private two = new Set<number>(); private has = new Set<McdHas>(); private books = false; private shows = false; private same = true;
  constructor(private h: MbzHost) {}
  private X = (k: string, v?: Record<string, string | number>): string => this.h.esc(this.h.t(k, v));
  private days(): number[] { return Array.from({ length: 7 }, (_, i) => (MAP_REG.card.week_first + i) % 7); }
  start(p: MpSpot): void {
    this.edit = p.id; const T = this.h.typed, B = p.biz; for (const k of Object.keys(T)) if (k.startsWith("bz-")) delete T[k];
    T["bz-offers"] = (B?.offers ?? []).join(", "); T["bz-off-a"] = B?.off?.from ?? ""; T["bz-off-b"] = B?.off?.to ?? ""; this.open.clear(); this.two.clear(); this.has = new Set((B?.has ?? []) as McdHas[]); this.books = !!B?.books; this.shows = !!B?.phone;
    for (const x of p.hours ?? []) { const n = this.open.has(x.day) ? 1 : 0; if (n && this.two.has(x.day)) continue; this.open.add(x.day); if (n) this.two.add(x.day); T[`bz-a${n}-${x.day}`] = mbzText(x.open); T[`bz-b${n}-${x.day}`] = mbzText(x.close); }
    const first = this.first(); this.same = !this.open.size || [...this.open].every((d) => this.row(d) === this.row(first)); if (this.same && this.open.size) this.spread(first);
  }
  private first(): number { return this.days().find((d) => this.open.has(d)) ?? MAP_REG.card.week_first; }
  private row(d: number): string { const T = this.h.typed; return ["a0", "b0", "a1", "b1"].map((k) => T[`bz-${k}-${d}`] ?? "").join("|") + this.two.has(d); }
  /** Same hours every day: the boxes of one day stand for all. */
  private spread(d: number): void { const T = this.h.typed; for (const k of ["a0", "b0", "a1", "b1"]) T[`bz-${k}-all`] = T[`bz-${k}-${d}`] ?? ""; if (this.two.has(d)) this.two.add(-1); else this.two.delete(-1); }
  private time(id: string, word: string, hint: string): string { return `<label class="mp-time" for="mp-${id}"><span>${this.X(word)}</span><input type="time" id="mp-${id}" class="mp-inp" data-in="map:${id}" placeholder="${hint}" value="${this.h.esc(this.h.typed[id] ?? "")}"></label>`; }
  private rows(key: string, n: number): string { return `<div class="mp-times">${this.time(`bz-a0-${key}`, "mp_bc_from", "08:00")}${this.time(`bz-b0-${key}`, "mp_bc_to", "18:00")}</div>${this.two.has(n) ? `<div class="mp-times">${this.time(`bz-a1-${key}`, "mp_bc_from", "14:00")}${this.time(`bz-b1-${key}`, "mp_bc_to", "20:00")}</div>` : ""}<div class="mp-row">${this.h.btn(`w-bc-two:${n}`, this.h.t(this.two.has(n) ? "mp_bc_one" : "mp_bc_two"))}</div>`; }
  html(): string {
    const p = this.h.live.place(this.edit), phone = this.h.phone(), shown = this.days().filter((d) => this.open.has(d)); if (!p) return "";
    const date = (id: string, word: string): string => `<label class="mp-time" for="mp-${id}"><span>${this.X(word)}</span><input type="date" id="mp-${id}" class="mp-inp" data-in="map:${id}" min="${this.h.today(p)}" placeholder="2027-01-01" value="${this.h.esc(this.h.typed[id] ?? "")}"></label>`;
    return `<section id="mpBiz"><h3>${this.h.esc(p.name)}</h3><p class="mp-sub">${this.X("mp_bc_s")}</p>${this.h.field("bz-offers", this.h.t("mp_bc_offers"), this.h.t("mp_bz_hint"))}
<h3>${this.X("mp_ca_hours")}</h3><p class="mp-sub">${this.X("mp_bc_days")}</p><div class="mp-row">${this.days().map((d) => this.h.btn(`w-bc-day:${d}`, this.h.weekday(d), { on: this.open.has(d) })).join("")}</div>${shown.length ? `<div class="mp-row">${this.h.btn("w-bc-same", this.h.t("mp_bc_same"), { on: this.same })}${this.h.btn("w-bc-night", this.h.t("mp_bc_night"))}</div>${this.same ? this.rows("all", -1) : shown.map((d) => `<h4>${this.h.esc(this.h.weekday(d))}</h4>${this.rows(String(d), d)}`).join("")}` : ""}
<h3>${this.X("mp_bc_off")}</h3><div class="mp-times">${date("bz-off-a", "mp_dy_first")}${date("bz-off-b", "mp_dy_last")}</div>
<h3>${this.X("mp_ca_has")}</h3><div class="mp-row">${MAP_REG.card.has.map((k) => this.h.btn(`w-bc-has:${k}`, this.h.t(MCD_HAS[k]), { on: this.has.has(k) })).join("")}${this.h.btn("w-bc-books", this.h.t("mp_bc_books"), { on: this.books })}</div>${phone ? `<div class="mp-row">${this.h.btn("w-bc-phone", this.h.t("mp_bc_phone", { phone }), { on: this.shows })}</div>` : ""}
<div class="mp-row">${this.h.btn("w-bc-save", this.h.t("mp_k_save_area"), { main: true })}${this.h.btn("w-bc-shut", this.h.t("mp_v_back"))}</div></section>`;
  }
  private hours(): (MpHours | null)[] {
    const T = this.h.typed, out: (MpHours | null)[] = []; for (const d of this.days()) if (this.open.has(d)) { const k = this.same ? "all" : String(d), n = this.same ? -1 : d; out.push(mbzSpan(d, T[`bz-a0-${k}`] ?? "", T[`bz-b0-${k}`] ?? "")); if (this.two.has(n)) out.push(mbzSpan(d, T[`bz-a1-${k}`] ?? "", T[`bz-b1-${k}`] ?? "")); } return out;
  }
  /** What is said after a press; empty when there is nothing to say. */
  act(k: string, v: string): string {
    const n = Number(v), T = this.h.typed;
    if (k === "day") { if (!this.open.delete(n)) this.open.add(n); } else if (k === "two") { if (!this.two.delete(n)) this.two.add(n); } else if (k === "books") this.books = !this.books; else if (k === "phone") this.shows = !this.shows; else if (k === "shut") this.edit = "";
    else if (k === "has") { if (!this.has.delete(v as McdHas)) this.has.add(v as McdHas); } else if (k === "same") { if (this.same) for (const d of this.open) { for (const x of ["a0", "b0", "a1", "b1"]) T[`bz-${x}-${d}`] = T[`bz-${x}-all`] ?? ""; if (this.two.has(-1)) this.two.add(d); else this.two.delete(d); } else this.spread(this.first()); this.same = !this.same; }
    else if (k === "night") { for (const d of this.same ? ["all"] : [...this.open].map(String)) { T[`bz-a0-${d}`] = "00:00"; T[`bz-b0-${d}`] = "00:00"; } this.two.clear(); }
    else if (k === "save") {
      const p = this.h.live.place(this.edit), offers = mbzWords(T["bz-offers"] ?? ""), a = T["bz-off-a"] ?? "", b = T["bz-off-b"] ?? "", off = a || b ? { from: a || b, to: b || a } : null, hours = this.hours(), why = mbzCheck(offers, hours, off); if (!p) return "";
      if (why) return this.h.t(why === "words" ? "mp_bc_need" : why === "time" ? "mp_bc_time" : "mp_bc_dates");
      const biz: MpBiz = { offers, ...(this.has.size ? { has: MAP_REG.card.has.filter((x) => this.has.has(x)) } : {}), ...(this.books ? { books: true } : {}), ...(this.shows && this.h.phone() ? { phone: this.h.phone()! } : {}), ...(off ? { off } : {}) };
      this.h.live.setBiz(p.id, biz, hours as MpHours[], "me"); this.edit = ""; return this.h.t("mp_bc_saved");
    }
    return "";
  }
}
