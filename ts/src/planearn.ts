/** What a business may earn with its own layout (LL piece 9: E4 the stalls, E5 the places still free, E6 as a template, E17 Try Our Hall; owner locked 26 December 2026;
 *  section 8; blueprint 64.12.12). Each stays off until the business switches it on, and it sees the price, LynkOmni's part and what it gets before that. LynkOmni takes a part
 *  only from a customer that it brought. The sales here are a sample; the cloud's side is services/layout_sellers.py. Words pp_e_ (web/office). */
import { noticeHtml } from "./errorbox.js";
import { LA_ADS, laMayShow, laScreens } from "./layoutads.js";
import { lmShare } from "./layoutmoney.js";
import { lsOffered } from "./layoutfit.js";
import { lsFigures, lsOwnWork } from "./layoutsell.js";
import type { LsFigures } from "./layoutsell.js";
import { pdBox } from "./plandraw.js";
import { plKind, plPut, plStart } from "./placekinds.js";
import { PlacePlan } from "./placeplan.js";
import type { PpReady } from "./placeplan.js";
import type { GtHost } from "./planget.js";
import { scDate, scDay } from "./supplycal.js";

type EnWay = "stalls" | "fill" | "tmpl" | "hall" | "screen";
const EN_FILL: readonly PpReady[] = ["cinema", "concert", "theatre", "conference", "stadium", "restaurant"], EN_HALL: readonly PpReady[] = ["wedding", "birthday", "conference", "concert", "theatre"], EN_SCREEN: readonly PpReady[] = ["cinema", "concert", "theatre", "conference", "stadium", "wedding", "birthday"];
export class PlanEarn {
  open = false; private on = new Map<EnWay, string[]>(); private got = new Map<EnWay, number>(); private f = new Map<string, string>(); private readies: string[] | null = null;
  constructor(private h: GtHost & { minor: (s: string) => number | null; off: () => ReadonlySet<string> }) {}
  private get X() { return this.h.orders?.() ?? null; }
  private asked = ""; private rates: { ticket?: number; guest?: number; store_cap?: number } | null = null;
  /** On a real page the cloud says what is on and what was sold of it. */
  private load(): void { const X = this.X, id = this.h.layout?.() ?? ""; if (!X || !id || this.asked === id || this.h.online?.() === false) return; this.asked = id; void X.say("earning", { id }).then((r) => { if (r) this.took(r); else this.asked = ""; }); }
  private took(r: Record<string, unknown>): void { this.on.clear(); this.got.clear(); for (const [w, n] of Object.entries(r["on"] as Record<string, number>)) { this.on.set(w as EnWay, []); this.got.set(w as EnWay, n); } this.rates = r["fixed"] as typeof this.rates; }
  private real(w: EnWay, on: boolean): void {
    const X = this.X!, id = this.h.layout?.(); if (!id) { this.h.tell("info", this.h.t("pp_e_first")); return; } const b = pdBox(this.P, 0), hm = /^(\d{1,2}):?(\d\d)$/.exec(this.val("until", "18:00")), a = !on || w === "screen" ? {} : w === "stalls" ? { day: this.day("day") } : w === "fill" ? { until: hm ? Number(hm[1]) * 60 + Number(hm[2]) : -1, keep: this.keep() } : w === "tmpl" ? { price: this.price() } : { price: this.price(), w: Math.ceil(b.w), h: Math.ceil(b.h), ...this.rule() };
    void X.say(on ? "earn" : "earn_off", { id, way: w, ...a }).then((r) => { if (r) { this.took(r); if (on) this.h.tell("success", this.h.t(`pp_e_${w}_on`)); } });
  }
  /** A hall's own rule for cancelling, as it typed it. */
  private rule(): { free_days: number; keep_bp: number } { const n = (k: string, or: string, most: number): number => { const x = Number(this.val(k, or)); return Number.isInteger(x) && x >= 0 && x <= most ? x : NaN; }; return { free_days: n("free", "7", 365), keep_bp: n("keeps", "0", 100) * 100 }; }
  clean(): void { this.asked = ""; this.on.clear(); this.got.clear(); this.f.clear(); this.open = false; }
  private get P(): PlacePlan { return this.h.P(); }
  private ways(): EnWay[] { const k = this.P.kind, off = this.h.off(); return [...(k === "market" && !off.has("offered") ? ["stalls" as const] : []), ...(!off.has("offered") && EN_FILL.includes(k) && !this.P.priv ? ["fill" as const] : []), ...(EN_HALL.includes(k) ? ["hall" as const] : []), ...(!off.has("ads") && EN_SCREEN.includes(k) && laMayShow("E10", k, { answers: this.P.answers, hosting: true }) ? ["screen" as const] : []), "tmpl"]; }
  /** Every place with its price; a restaurant has none, because the guests pay their meal at the table. */
  private places(): { name: string; price: number; access: boolean }[] { return this.P.places().filter((x) => x.mark !== "closed").map((x) => ({ name: x.id, price: x.price, access: x.mark === "wheelchair" })); }
  /** The ready templates of this kind, once, so that a copy of one is never sold. */
  private own(): boolean { const k = this.P.kind; this.readies ??= []; const l = plKind(k).templates.map((x) => { const p = new PlacePlan(this.h.now, String); plPut(p, k, plStart(k, x.answers), "", (w) => w); return p.b; }); return lsOwnWork(this.P.b, l); }
  private val(k: string, or: string): string { return this.f.get(k) ?? or; }
  private day(k: string): number | null { const d = scDay(this.val(k, this.later())); return Number.isInteger(d) && d >= Math.floor(this.h.now() / 86400) ? d : null; }
  private later(): string { return scDate(Math.floor(this.h.now() / 86400) + 7); }
  private keep(): number { const n = Number(this.val("keep", "0")); return Number.isInteger(n) && n >= 0 ? n : 0; }
  private fixed(): { ticket: number; guest: number; store_cap: number } { if (this.X) return { ticket: this.rates?.ticket ?? 0, guest: this.rates?.guest ?? 0, store_cap: this.rates?.store_cap ?? 0 }; const u = this.h.unit() ?? 100; return { ticket: Math.round(u / 4), guest: Math.round(u / 4), store_cap: 50 * u }; }
  private share(w: EnWay, price: number): number { const m = { cur: "SAMPLE", fixed: this.fixed(), guests: 1, tickets: 1 }; return w === "stalls" ? lmShare("E4", price, m) : w === "tmpl" ? lmShare("E6", price, m) : w === "hall" || w === "screen" ? 0 : lmShare(this.P.kind === "restaurant" ? "E5t" : "E5e", price, m); }
  private free(w: EnWay): { name: string; price: number }[] { const l = this.places(); if (w === "stalls") return l.filter((x) => x.price); const names = new Set(lsOffered(l.map((x) => [x.name, x.access] as const), this.keep())); return l.filter((x) => names.has(x.name)); }
  private price(): number { return this.h.minor(this.val("price", "")) ?? 0; }

  private four(x: LsFigures, n: number): string { const { t, e, money } = this.h, row = (w: string, b: number, c = ""): string => `<div${c}><dt>${e(t(w))}</dt><dd>${e(money(b))}</dd></div>`; return `<p class="pp-cap">${e(t("pp_e_one"))}</p><dl class="sy-four">${row("pp_o_f_price", x.one)}${row("pp_o_f_share", x.share)}${row("pp_o_f_gets", x.gets, ' class="sy-gets"')}</dl>${n > 1 ? `<p class="note">${e(t("pp_e_all", { n: this.h.n(n), amount: money(x.all_gets) }))}</p>` : ""}`; }
  private one(w: EnWay): string {
    const { t, e, btn, field } = this.h, live = this.on.has(w), l = w === "stalls" || w === "fill" ? this.free(w) : [], eats = this.P.kind === "restaurant", least = l.length ? Math.min(...l.map((x) => x.price)) : 0, note = (k: string, v?: Record<string, string>): string => `<p class="note">${e(t(k, v))}</p>`;
    let form = "", why = "";
    if (w === "stalls") { why = l.length ? "" : t("pp_e_price"); form = `${field("ernday", "of_col_date", this.val("day", this.later()), this.later(), ' inputmode="numeric"')}`; if (this.day("day") === null) why = t("sy_w_late"); }
    if (w === "fill") form = `${field("ernuntil", "pp_e_until", this.val("until", "18:00"), "18:00", "")}${field("ernkeep", "pp_e_keep", this.val("keep", "0"), "10", ' inputmode="numeric"')}`;
    if (w === "tmpl") { form = field("ernprice", "of_price", this.val("price", ""), "25", ' inputmode="decimal"'); why = this.own() ? (this.price() ? "" : t("bo_why_number")) : t("pp_e_ready"); }
    if (w === "hall") { const R = this.rule(); form = `${field("ernprice", "of_price", this.val("price", ""), "500", ' inputmode="decimal"')}${field("ernfree", "pp_e_free_days", this.val("free", "7"), "7", ' inputmode="numeric"')}${field("ernkeeps", "pp_e_keeps", this.val("keeps", "0"), "30", ' inputmode="numeric"')}`; if (!this.price() || Number.isNaN(R.free_days) || Number.isNaN(R.keep_bp)) why = t("bo_why_number"); }
    const unit = this.h.unit() ?? 100, mille = laScreens(1000, Math.round((LA_ADS.until.cpm * unit) / 100)), n = l.length, show = w === "screen" ? note("pp_e_screen_eg", { n: this.h.n(1000), amount: this.h.money(mille.pays), part: this.h.money(mille.hall) }) + note("pp_e_screen_never") : w === "tmpl" ? (this.price() ? this.four(lsFigures(1, this.price(), this.share(w, this.price())), 1) : "") : w === "hall" ? "" : eats ? note("pp_e_guest", { amount: this.h.money(this.fixed().guest) }) : least ? this.four(lsFigures(n, least, this.share(w, least)), n) : w === "fill" ? note("pp_e_free") : "";
    const had = this.got.get(w) ?? 0, acts = live ? `${!this.X && w !== "hall" && w !== "screen" ? btn(`ernsome:${w}`, "pp_e_some") : ""}${btn(`ernoff:${w}`, "pp_e_off")}` : btn(`ernon:${w}`, "pp_e_on", "primary", why ? ` disabled data-why="${e(why)}"` : "");
    return `<li class="pp-part"><div><strong>${e(t(`pp_e_${w}`))}</strong>${live ? `<span class="pp-state pp-st-booked">${e(t("pp_e_is_on"))}</span>` : ""}</div>${note(`pp_e_${w}_how`)}${live ? `${had ? `<p>${e(t("pp_e_sold", { n: this.h.n(had) }))}</p>` : ""}` : `${form ? `<div class="acl-form">${form}</div>` : ""}${w === "fill" ? note("pp_e_access") : ""}${show}${why ? noticeHtml(t, { level: "info", text: why }) : ""}`}<div class="acl-acts">${acts}</div></li>`;
  }
  html(): string {
    const { t, e, btn } = this.h; if (!this.P.parts.length) return ""; if (this.open) this.load(); const card = (x: string): string => `<section class="of-form pp-wide pp-earn"><h2>${e(t("pp_e_h"))}</h2><p class="note">${e(t("pp_e_how"))}</p>${x}</section>`;
    return card(this.open ? `<ul class="pp-parts">${this.ways().map((w) => this.one(w)).join("")}</ul>` : `<div class="acl-acts">${btn("ernopen:1", "pp_e_h", "primary")}</div>`);
  }
  act(k: string, v: string): boolean {
    if (!k.startsWith("ern")) return false; const w = v as EnWay; if (k === "ernopen") { this.open = v === "1"; return true; } if (!this.ways().includes(w)) return true;
    if (this.X && (k === "ernon" || k === "ernoff")) { this.real(w, k === "ernon"); return true; } if (k === "ernon") { this.on.set(w, []); this.got.set(w, 0); this.h.tell("success", this.h.t(`pp_e_${w}_on`)); } else if (k === "ernoff") this.on.delete(w); else if (k === "ernsome") { const most = w === "tmpl" ? 999 : this.free(w).length; this.got.set(w, Math.min(most, (this.got.get(w) ?? 0) + 1)); } return true;
  }
  set(k: string, v: string): boolean { if (!k.startsWith("ern")) return false; this.f.set(k.slice(3), v.trim().slice(0, 20)); return true; }
}
/** Layouts that designers made and sell; the ready ones above them stay free. On samples only. */
export interface EnDesign { id: string; kind: PpReady; name: string; by: string; price: number; n: number }
export const EN_DESIGNS: readonly EnDesign[] = [
  { id: "d1", kind: "wedding", name: "Moon Garden", by: "Studio Baobab", price: 12, n: 144 }, { id: "d2", kind: "wedding", name: "River Lights", by: "Ama Designs", price: 9, n: 90 }, { id: "d3", kind: "concert", name: "Open Air Night", by: "Studio Baobab", price: 15, n: 600 },
  { id: "d4", kind: "birthday", name: "Star Picnic", by: "Ama Designs", price: 5, n: 40 }, { id: "d5", kind: "restaurant", name: "Corner Bistro", by: "Studio Baobab", price: 8, n: 56 }, { id: "d6", kind: "market", name: "Lantern Market", by: "Ama Designs", price: 7, n: 48 },
];
