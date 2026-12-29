/** Get What You Need, Find A Hall and Book It All, on the page of the layout maker (LL piece 5: E1, E2, E3, E13, E14, F1; owner locked 26 December 2026; section 8; blueprint
 *  64.12.12): one order with several sellers on ts/src/layoutorder.ts. It opens only when pressed. A seller hears of it when the host presses Send, and then sees the number of
 *  things, the date and the area: never a guest, never the layout. The full price stands before the yes; what is not on LynkOmni is said to be missing. The sellers here are a
 *  sample; the cloud's side is services/layout_orders.py. Words pp_o_ (web/office). */
import { noticeHtml } from "./errorbox.js";
import { pcNeeds } from "./plancount.js";
import type { PcNeed } from "./plancount.js";
import type { PlacePlan } from "./placeplan.js";
import { pdBox } from "./plandraw.js";
import { lmShare, lmTerms } from "./layoutmoney.js";
import type { LmTerms } from "./layoutmoney.js";
import { LW_LAST, lwInParts, lwOnce, lwSafe, lwSetting } from "./layoutways.js";
import type { LwFails, LwParts, LwSetting, LwTake } from "./layoutways.js";
import { LAYOUT_MONEY } from "./layoutmoney.generated.js";
import { loFits } from "./layoutfit.js";
import { laMayShow } from "./layoutads.js";
import { lsWorkers } from "./layoutsell.js";
import type { LsRole } from "./layoutsell.js";
import { loAsk, loBest, loCancel, loDone, loFail, loGivenBack, loKept, loMore, loOrder, loPaid, loPart, loPay, loReady, loTook, loReplace, loReply, loTotal, loUnpaid } from "./layoutorder.js";
import type { LoOrder, LoPart, LoState } from "./layoutorder.js";
import { PlanTalk } from "./plantalk.js";
import type { PtTalk } from "./plantalk.js";
import { scDate, scDay } from "./supplycal.js";

export interface GtHost {
  t: (k: string, v?: Record<string, string | number>) => string; e: (s: string) => string; n: (x: number) => string; now: () => number; lang: () => string; act: string; money: (n: number) => string;
  btn: (act: string, word: string, cls?: string, more?: string) => string; raw: (act: string, text: string, cls?: string, more?: string) => string; field: (k: string, word: string, v: string, eg?: string, more?: string, label?: string) => string; select: (k: string, word: string, l: readonly (readonly [string, string])[], v: string) => string;
  P: () => PlacePlan; name: (x: PcNeed) => string; price: (x: PcNeed) => number | undefined; unit: () => number | null; tell: (level: "success" | "warning" | "info", text: string) => void; /** Booked through this layout: it is kept free for a year after the event. */ kept: (day: number) => void; /** How this country works, out of its pack. */ way?: () => LwSetting | null; tier?: () => string; /** Orders wait for internet; the layout itself does not. */ online?: () => boolean;
}
export type GtGroup = "hall" | "hire" | "cake" | "rooms" | "rides" | "van" | "planner" | "crew";
const GT_GROUPS: readonly GtGroup[] = ["hall", "hire", "van", "cake", "planner", "crew", "rooms", "rides"], GT_WORD: Record<GtGroup, string> = { hall: "pp_o_hall", hire: "pp_o_hire", cake: "pp_cake", rooms: "pp_o_rooms", rides: "pp_o_rides", van: "pp_o_van", planner: "pp_o_planner", crew: "pp_o_crew" }, GT_EARN: Record<GtGroup, string> = { hall: "E2", hire: "E1h", cake: "E1g", rooms: "E3s", rides: "E3r", van: "E14", planner: "E7", crew: "E15" };
export type GtLink = "sellers" | "guests" | "delivery" | "offered" | "ads" | "chat" | "map" | "assist" | "phone";
const GT_LINKS: readonly GtLink[] = ["sellers", "guests", "delivery", "offered", "ads", "chat", "map", "assist", "phone"], GT_OF: Record<GtGroup, GtLink> = { hall: "sellers", hire: "sellers", cake: "sellers", planner: "sellers", crew: "sellers", rooms: "guests", rides: "guests", van: "delivery" };
const GT_CREW: readonly LsRole[] = ["setup", "waiter", "security"], GT_ROLE: Record<LsRole, string> = { setup: "pp_o_r_setup", waiter: "pp_o_r_waiter", security: "pp_o_r_security" };
export const GT_STATE: Record<LoState, string> = { chosen: "dv_not_sent", asked: "pp_o_s_asked", agreed: "pp_o_s_yes", refused: "pp_o_s_no", waiting: "pp_o_s_wait", booked: "bo_s_confirmed", done: "of_done", failed: "pp_o_s_failed", cancelled: "bo_s_cancelled" };
/** A sample seller: how far, how good, how long cancelling is free, and what is kept after that. */
interface GtSeller { id: string; group: GtGroup; name: string; metres: number; stars: number; free: number; keep: number; hall?: { most: number; w: number; h: number }; bp?: number; price?: number; without?: readonly string[]; /** The seller itself switched Pay In Parts on. */ parts?: boolean; /** One person for an hour. */ hour?: Record<LsRole, number> }
const GT_SELLERS: readonly GtSeller[] = [
  { id: "h1", group: "hall", name: "Lakeside Hall", metres: 3200, stars: 48, free: 30, keep: 3000, hall: { most: 260, w: 3000, h: 2600 }, price: 1000, parts: true }, { id: "h2", group: "hall", name: "Garden Pavilion", metres: 7800, stars: 46, free: 14, keep: 2000, hall: { most: 400, w: 4000, h: 3000 }, price: 1350, parts: true }, { id: "h3", group: "hall", name: "Old Town Room", metres: 900, stars: 44, free: 7, keep: 5000, hall: { most: 90, w: 1400, h: 1200 }, price: 380, parts: true },
  { id: "s1", group: "hire", name: "Bright Party Hire", metres: 5200, stars: 47, free: 7, keep: 2500, bp: 10000, parts: true }, { id: "s2", group: "hire", name: "City Event Things", metres: 11400, stars: 45, free: 3, keep: 5000, bp: 9200, without: ["dance", "stage"] }, { id: "s3", group: "hire", name: "All Tents And Tables", metres: 18000, stars: 49, free: 14, keep: 1000, bp: 10800 },
  { id: "c1", group: "cake", name: "Sweet Corner Bakery", metres: 2400, stars: 49, free: 5, keep: 5000, price: 150 }, { id: "r1", group: "rooms", name: "Hillview Hotel", metres: 1900, stars: 43, free: 2, keep: 10000, price: 500 }, { id: "d1", group: "rides", name: "Green Hills Coach", metres: 4100, stars: 46, free: 1, keep: 10000, price: 100 }, { id: "v1", group: "van", name: "Swift Van", metres: 3000, stars: 48, free: 1, keep: 0, price: 80 },
  { id: "p1", group: "planner", name: "Clear Day Planning", metres: 2900, stars: 48, free: 10, keep: 3000, price: 180 }, { id: "p2", group: "planner", name: "Ama Osei Events", metres: 6100, stars: 47, free: 7, keep: 2000, price: 140 }, { id: "w1", group: "crew", name: "Many Hands Crew", metres: 3300, stars: 46, free: 5, keep: 4000, hour: { setup: 6, waiter: 7, security: 9 } }, { id: "w2", group: "crew", name: "Evening Team", metres: 5600, stars: 48, free: 3, keep: 3000, hour: { setup: 7, waiter: 8, security: 9 } },
];
const GT_SPONSOR: GtSeller = { id: "a1", group: "hire", name: "Grand Event Rentals", metres: 21000, stars: 45, free: 7, keep: 2000, bp: 10400 };
const GT_RIVALS: Record<string, string> = { h1: "h2", h2: "h1", h3: "h1", s1: "s3", s2: "s1", s3: "s1", p1: "p2", p2: "p1", w1: "w2", w2: "w1" }, GT_CHARGE_BP = 200;
/** Sample rules, only to look at each way; a country's real one comes from its pack. */
const GT_FAILS: Record<LwFails, string> = { A: "pp_o_w_fa", B: "pp_o_w_fb", C: "pp_o_w_fc" }, GT_PARTS: Record<LwParts, string> = { A: "pp_o_w_pa", B: "pp_o_w_pb", C: "pp_o_w_pc", D: "pp_o_w_pd" };
const gtWay = (f: LwFails, p: LwParts): LwSetting => ({ fails: { way: f, keep_days: f === "B" ? 30 : null }, parts: { way: p, most_parts: p === "B" ? 3 : null, most_days: p === "B" ? 60 : null, notice: p === "B" ? "sample" : null, withdraw_days: p === "B" ? 14 : null, partner: p === "C" ? "Sample Lender" : null }, confirmed: true });
export interface GtAsk { ref: string; title: string; day: number; area: string; n: number; things: string[]; terms: LmTerms; state: LoState; talk?: PtTalk }

export class PlanGet {
  open = false; day = ""; area = ""; pick = new Map<GtGroup, string>(); cash = new Set<string>(); o: LoOrder | null = null; private who = new Map<string, GtSeller>(); private asked = 0; private sure = ""; private tryF: LwFails | "" = ""; private tryP: LwParts | "" = ""; private split = new Map<string, number>(); private read = false; private takes = new Map<string, LwTake[]>(); private had = new Map<string, number>(); private stopped = new Set<string>();
  readonly talk: PlanTalk;
  constructor(private h: GtHost) { this.talk = new PlanTalk(h, () => this.o, (o) => { this.o = o; }); }
  clean(): void { this.open = false; this.gift = false; this.pick.clear(); this.cash.clear(); this.o = null; this.who.clear(); this.split.clear(); this.read = false; this.takes.clear(); this.had.clear(); this.stopped.clear(); this.talk.clean(); }
  /** This country's own way, or the last one of each while nobody confirmed it. */
  private get way(): LwSetting { const w = lwSetting(this.h.way?.() ?? LW_LAST); return this.tryF || this.tryP ? gtWay(this.tryF || w.fails.way, this.tryP || w.parts.way) : w; }
  private plan(p: LoPart): LwTake[] { const t = Math.floor(this.h.now() / 86400), d = Math.max(t, this.on ?? t), n = this.split.get(p.id) ?? 0; return (n && this.who.get(p.id)?.parts ? lwInParts(this.way, p.amount, t, d, n) : null) ?? lwOnce(this.way, p.amount, t, d); }
  private get limits(): boolean { return this.way.parts.way === "B" && !!this.o?.parts.some((p) => p.state === "agreed" && p.pay === "online" && (this.split.get(p.id) ?? 0) > 1 && this.who.get(p.id)?.parts); }
  private get unit(): number { return this.h.unit() ?? 0; }
  private needs(): PcNeed[] { return pcNeeds(this.h.P()); }
  private get people(): number { return Math.max(1, this.h.P().totals().places); }
  private size(): { people: number; w: number; h: number } { const b = pdBox(this.h.P(), 0); return { people: this.people, w: Math.ceil(b.w), h: Math.ceil(b.h) }; }
  private has(s: GtSeller): PcNeed[] { return this.needs().filter((x) => !s.without?.includes(x.item) && this.h.price(x) !== undefined); }
  /** The full price of one seller for this layout; null when nothing of it is there. */
  cost(s: GtSeller): number | null { if (s.hour) { const ask = this.team(), rates = Object.fromEntries(GT_CREW.map((r) => [r, s.hour![r] * this.unit])); try { return Math.round(lsWorkers(rates, ask, this.hours * 4) / this.unit) * this.unit; } catch { return null; } } if (s.group !== "hire") return (s.price ?? 0) * this.unit || null; const l = this.has(s); return l.length ? Math.round((l.reduce((a, x) => a + x.n * this.h.price(x)!, 0) * s.bp!) / 10000 / this.unit) * this.unit : null; }
  /** How many of each kind of worker and for how long, as the host typed it. */
  private crew = new Map<LsRole, number>([["setup", 4], ["waiter", 6], ["security", 2]]); private hours = 5; private team(): Record<string, number> { return Object.fromEntries([...this.crew].filter(([, n]) => n > 0)); }
  /** Who can do it, in the usual order: what fits, how near, the price and how well rated. */
  list(g: GtGroup): GtSeller[] {
    if (!this.unit) return []; const need = this.size(), l = GT_SELLERS.filter((s) => s.group === g).flatMap((s) => { const price = this.cost(s), unfit = s.hall ? loFits(s.hall, need) : g === "hire" ? 10000 - Math.floor((this.has(s).length * 10000) / Math.max(1, this.needs().length)) : 0; return price === null || unfit === null ? [] : [{ s, unfit, price }]; });
    return loBest(l.map((x) => ({ id: x.s.id, unfit: x.unfit, metres: x.s.metres, price: x.price, stars: x.s.stars }))).map((i) => GT_SELLERS.find((s) => s.id === i)!);
  }
  private get on(): number | null { const d = scDay(this.day); return Number.isInteger(d) && d >= Math.floor(this.h.now() / 86400) ? d : null; }
  private part(s: GtSeller, id: string, instead = ""): LoPart { const d = this.on!; return loPart(id, GT_EARN[s.group], s.id, this.cost(s)!, { pay: this.cash.has(s.group) ? "cash" : "online", free_until: Math.max(0, d - s.free), keep_bp: s.keep, of: s.group === "van" ? "hire" : "", instead }); }
  private chosen(): GtSeller[] { return this.groups().flatMap((g) => { const s = [...GT_SELLERS, GT_SPONSOR].find((x) => x.id === this.pick.get(g)); return s && (g !== "van" || this.pick.get("hire")) ? [s] : []; }); }

  private card(x: string): string { return `<section class="of-form pp-wide pp-get"><h2>${this.h.e(this.h.t("pp_o_h"))}</h2>${x}</section>`; }
  private note(k: string, v?: Record<string, string | number>): string { return `<p class="note">${this.h.e(this.h.t(k, v))}</p>`; }
  private km(m: number): string { return this.h.t("vf_away", { n: new Intl.NumberFormat(this.h.lang(), { maximumFractionDigits: 1 }).format(m / 1000) }); }
  private rule(p: Pick<LoPart, "free_until" | "keep_bp" | "amount">): string { const t = this.h.t; return p.keep_bp ? t("pp_o_rule", { day: this.date(p.free_until), amount: this.h.money(loKept({ ...p, pay: "online" } as LoPart, p.free_until + 1)) }) : t("pp_o_rule0"); }
  private date(d: number): string { return new Intl.DateTimeFormat(this.h.lang(), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d * 86_400_000); }

  // ---- what it works with (LL piece 11; services/layout_links.py): each switched off by the business, and the layout still works alone
  readonly off = new Set<GtLink>(); private q = ""; private said = new Map<string, string>();
  private get online(): boolean { return this.h.online?.() ?? true; }
  /** Why an order cannot go out now, for the button that waits. */
  private net(x = ""): string { return this.online ? x : ` disabled data-why="${this.h.e(this.h.t("pp_o_offline"))}"`; }
  private groups(): GtGroup[] { return GT_GROUPS.filter((g) => !this.off.has(GT_OF[g])); }
  linksHtml(): string { const { t, e } = this.h; return `<details class="of-form pp-wide pp-links"${this.showLinks ? " open" : ""}><summary data-act="${e(this.h.act)}:getlinks">${e(t("pp_l_h"))}</summary><p class="note">${e(t("pp_l_how"))}</p><div class="pp-ticks" data-order="fixed" data-why="most_used">${GT_LINKS.map((l) => `<label class="pp-tick" for="pv_getlink_${l}"><input type="checkbox" id="pv_getlink_${l}" data-pv-set="getlink_${l}"${this.off.has(l) ? "" : " checked"}><span>${e(l === "chat" ? "LynkChat" : l === "map" ? "LynkMap" : l === "assist" ? "LynkAssist" : t(`pp_l_${l}`))}</span></label>`).join("")}</div></details>`; }
  private showLinks = false;
  /** One question to a seller, in LynkChat. The seller sees the request that it already has, and nobody's name. */
  private question(p: LoPart): string { const { t, e, btn, field } = this.h; if (this.off.has("chat") || !["asked", "agreed", "booked"].includes(p.state)) return ""; const had = this.said.get(p.id); return had ? `<p class="note">${e(t("pp_o_q_sent"))}</p><blockquote class="pp-q" data-names="off">${e(had)}</blockquote>` : this.q === p.id ? `<div class="acl-form">${field(`getq_${p.id}`, "cu_ask", "", t("pp_o_q_eg"), "")}</div>` : `<div class="acl-acts">${btn(`getq:${p.id}`, "pp_o_q", "secondary", this.net())}</div>`; }

  // ---- paid places (LL piece 10): labelled, under the normal list, never in its order; and offers that a brand pays for
  private gift = false;
  private paid(g: GtGroup, sel: string, row: (s: GtSeller) => string): string {
    if (g !== "hire" || this.off.has("ads") || !laMayShow("E9", this.h.P().kind, { answers: this.h.P().answers, tier: this.h.tier?.() ?? "free" })) return ""; const s = GT_SPONSOR; if (this.cost(s) === null) return "";
    void sel; return `<div class="pp-paid"><p class="pp-cap"><span class="pp-ad">${this.h.e(this.h.t("pp_o_ad"))}</span> ${this.h.e(this.h.t("pp_o_ad_how"))}</p>${row(s)}</div>`;
  }
  private brand(): string {
    const P = this.h.P(), { t, e, btn } = this.h; if (this.off.has("ads") || P.kind !== "wedding" && P.kind !== "birthday" && P.kind !== "conference" || !laMayShow("E8", P.kind, { answers: P.answers })) return "";
    return `<section class="pp-brand"><h3 class="pp-cap"><span class="pp-ad">${e(t("pp_o_ad"))}</span> ${e(t("pp_o_offers"))}</h3>${this.note("pp_o_offers_how")}<div class="pp-part"><div><span><strong data-names="off">Baobab Lemonade</strong><br><span class="note">${e(t("pp_o_gift", { n: this.h.n(this.people) }))}</span></span>${this.gift ? `<span class="pp-state pp-st-booked">${e(t("pp_o_gift_has"))}</span>` : ""}</div><div class="acl-acts">${btn("getgift", this.gift ? "of_cancel" : "pp_o_gift_take")}</div></div></section>`;
  }

  html(): string {
    const { t, e, n, money, btn } = this.h; if (!this.needs().length) return ""; if (!this.o && !this.groups().length) return ""; if (!this.open && !this.o) return this.card(`${this.note("pp_o_how")}<div class="acl-acts">${btn("getopen:1", "pp_o_h", "primary")}</div>`);
    if (!this.unit) return this.card(noticeHtml(t, { level: "info", text: t("pp_o_none") })); if (this.o) return this.card(this.order(this.o)); if (!this.day) this.day = scDate(Math.floor(this.h.now() / 86400) + 60);
    const groups = this.groups().filter((g) => g !== "van" || this.pick.get("hire")).map((g) => { const l = this.list(g), sel = (this.pick.get(g) ?? "").replace("none", ""), row = (id: string, name: string, line: string, price: string): string => `<label class="pp-offer"><input type="radio" id="pvg_${g}_${e(id)}" name="pvg_${g}" data-pv-set="getpick_${g}" value="${e(id)}"${sel === id ? " checked" : ""}><span><strong${id ? ' data-names="off"' : ""}>${e(name)}</strong>${line ? `<br><span class="note">${e(line)}</span>` : ""}</span><b>${e(price)}</b></label>`;
      const crew = g !== "crew" ? "" : `<div class="pp-crew">${GT_CREW.map((r) => this.h.field(`getcrew_${r}`, GT_ROLE[r], String(this.crew.get(r) ?? 0), "4", ' inputmode="numeric"')).join("")}${this.h.field("gethours", "co_unit_hours", String(this.hours), "5", ' inputmode="numeric"')}</div>${this.note("pp_o_adults")}`;
      const line = (s: GtSeller): string => [this.km(s.metres), s.hall ? t("pp_o_most", { n: n(s.hall.most) }) : g === "hire" ? t("pp_o_has", { a: n(this.has(s).length), b: n(this.needs().length) }) : "", t("bo_stars_n", { n: new Intl.NumberFormat(this.h.lang(), { minimumFractionDigits: 1 }).format(s.stars / 10) })].filter(Boolean).join(" · ");
      return `<fieldset class="pp-offers" data-order="fixed" data-why="most_used"><legend>${e(t(GT_WORD[g]))}</legend>${crew}${l.map((s) => row(s.id, s.name, line(s), money(this.cost(s)!))).join("") || noticeHtml(t, { level: "info", text: t("pp_o_nobody") })}${row("", t(g === "van" ? "pp_o_own" : ["planner", "crew", "rooms", "rides"].includes(g) ? "fw_out_skipped" : "pp_o_have"), "", "")}${this.paid(g, sel, (s) => row(s.id, s.name, line(s), money(this.cost(s)!)))}</fieldset>`; }).join("");
    const l = this.chosen(), sum = l.reduce((a, s) => a + this.cost(s)!, 0), bad = this.on === null;
    return this.card(`${this.note("pp_o_how")}<div class="acl-form">${this.h.field("getday", "of_col_date", this.day, this.day, ' inputmode="numeric"')}${this.h.field("getarea", "pp_o_where", this.area, "Lakeside", "")}</div>${bad ? noticeHtml(t, { level: "warning", text: t("sy_w_late") }) : ""}<div class="pp-groups">${groups}</div>${this.brand()}<div class="pp-due"><span>${e(t("pp_o_total"))}</span><strong>${e(money(sum))}</strong></div>${noticeHtml(t, { level: "info", text: t("pp_o_see") })}<div class="acl-acts">${this.h.raw("getsend", t("pp_o_send", { n: n(l.length) }), "primary", l.length && !bad ? this.net() : ` disabled data-why="${e(t(bad ? "sy_w_late" : "pp_w_nothing"))}"`)}${btn("getopen:0", "pp_s_not")}</div>`);
  }
  private order(o: LoOrder): string {
    const { t, e, money, btn, raw } = this.h, asked = o.parts.some((p) => p.state === "asked"), fresh = o.parts.filter((p) => p.state === "chosen"), agreed = o.parts.filter((p) => p.state === "agreed"), due = agreed.reduce((a, p) => a + p.amount, 0), hand = o.parts.filter((p) => p.pay === "cash" && !["refused", "failed", "cancelled"].includes(p.state)).reduce((a, p) => a + p.amount, 0);
    const row = (p: LoPart): string => { const s = this.who.get(p.id)!, mine = this.partner(p), open = mine - p.back, other = (p.state === "failed" || p.state === "refused") && !o.parts.some((q) => q.instead === p.id && !["refused", "failed", "cancelled"].includes(q.state)) ? this.other(s) : null, d = other ? this.cost(other)! - p.amount : 0;
      const more = (x: number): string => (x ? t(x > 0 ? "pp_o_more" : "pp_o_less", { amount: money(Math.abs(x)) }) : t("pp_o_same")), over = this.talk.over(p.id), acts = [p.state === "booked" && !over ? raw(`getfail:${p.id}`, t("pp_o_try_fail"), "secondary") : "", p.state === "booked" && ["E7", "E15"].includes(p.earning) ? btn(`getgood:${p.id}`, "pp_o_good") : "", p.state === "booked" && !over ? btn(`getdrop:${p.id}`, "of_cancel") : ""].join("");
      return `<li class="pp-part"><div><span><strong data-names="off">${e(s.name)}</strong><br><span class="note">${e(t(GT_WORD[s.group]))}${p.pay === "cash" ? ` · ${e(t("pp_o_cash"))}` : ""}</span></span><b>${e(money(p.amount))}</b></div><p class="pp-state pp-st-${p.state}">${e(t(GT_STATE[p.state]))}${p.instead ? ` · ${e(more(loMore(o, p.id)))}` : ""}</p>${["agreed", "booked", "chosen", "asked"].includes(p.state) ? `<p class="note">${e(this.rule(p))}</p>` : ""}${mine ? noticeHtml(t, { level: open > 0 ? "info" : "success", text: t(open > 0 ? "pp_o_back" : "pp_o_back_done", { amount: money(mine) }) }) : ""}${p.owed > mine ? noticeHtml(t, { level: "warning", text: t("pp_o_debt", { amount: money(p.owed - mine) }) }) : ""}${other ? `<div class="pp-other"><p class="note">${e(t("pp_o_other"))}</p><p><strong data-names="off">${e(other.name)}</strong> ${e(money(this.cost(other)!))} · ${e(more(d))}</p>${btn(`getnew:${p.id}`, "pp_o_take", "primary")}</div>` : ""}${this.later(p)}${this.sure === p.id ? `${noticeHtml(t, { level: "warning", text: t("pp_o_drop", { amount: money(p.pay === "cash" ? 0 : p.amount - loKept(p, Math.floor(this.h.now() / 86400))) }) })}<div class="acl-acts">${btn(`getsure:${p.id}`, "acl_yes", "primary")}${btn("getsure:", "acl_no")}</div>` : acts ? `<div class="acl-acts">${acts}</div>` : ""}${this.talk.html(p)}${this.question(p)}</li>`; };
    const pay = loReady(o) ? `<div class="pp-due"><span>${e(t("pp_o_total"))}</span><strong>${e(money(due))}</strong></div>${hand ? this.note("pp_o_hand", { amount: money(hand) }) : ""}<div class="acl-form">${this.h.select("gettryf", "pp_o_try_way", LAYOUT_MONEY.ways.fails.map((f): [string, string] => [f, t(GT_FAILS[f])]), this.way.fails.way)}${this.h.select("gettryp", "pp_o_parts", LAYOUT_MONEY.ways.parts.map((f): [string, string] => [f, t(GT_PARTS[f])]), this.way.parts.way)}</div><ul class="pp-parts">${agreed.map((p) => this.howPaid(p)).join("")}</ul>${this.way.parts.way === "C" ? noticeHtml(t, { level: "info", text: t("pp_o_lender", { name: this.way.parts.partner ?? "" }) }) : ""}${this.limits ? `${noticeHtml(t, { level: "info", text: t("pp_o_step", { n: this.h.n(this.way.parts.withdraw_days ?? 0) }) })}<label class="pp-tick" for="pv_getread"><input type="checkbox" id="pv_getread" data-pv-set="getread"${this.read ? " checked" : ""}><span>${e(t("pp_o_read"))}</span></label>` : ""}<div class="acl-form">${agreed.map((p) => this.h.select(`getcash_${p.id}`, "", [["online", t("cc_status_online")], ["cash", t("pp_o_cash")]], p.pay).replace("<span></span>", `<span data-names="off">${e(this.who.get(p.id)!.name)}</span>`)).join("")}</div><div class="acl-acts">${raw(`getpay:${due}`, t("pp_o_pay", { amount: money(agreed.reduce((a, p) => a + (p.pay === "online" ? this.plan(p)[0]!.amount : 0), 0)) }), "primary", this.limits && !this.read ? ` disabled data-why="${e(t("pp_o_read"))}"` : this.net())}</div>${this.note("pp_o_same_total")}${this.note("pp_o_test")}` : "";
    return `<ul class="pp-parts">${o.parts.map(row).join("")}</ul>${fresh.length ? `<div class="acl-acts">${raw("getask", t("pp_o_send", { n: this.h.n(fresh.length) }), "primary", this.net())}</div>` : ""}${asked ? `<div class="acl-acts">${btn("getyes", "pp_o_try_yes")}</div>` : ""}${pay}${o.due ? noticeHtml(t, { level: "info", text: t("pp_o_s_wait") }) : ""}${o.parts.some((p) => p.state === "booked") ? this.note("pp_o_kept") : ""}<div class="acl-acts">${btn("getend", "gr_close")}</div>`;
  }
  /** What is taken on which day, and what happens to it when the seller does not come: said before the yes. */
  private howPaid(p: LoPart): string {
    const { t, e, money } = this.h, s = this.who.get(p.id)!, head = `<div><strong data-names="off">${e(s.name)}</strong><b>${e(money(p.amount))}</b></div>`; if (p.pay === "cash") return `<li class="pp-part">${head}<p class="note">${e(t("pp_o_cash"))}</p></li>`; const l = this.plan(p), safe = lwSafe(l.filter((x) => x.how === "online"), l.length);
    const can = s.parts && (this.way.parts.way === "A" || this.way.parts.way === "B"); return `<li class="pp-part">${head}<ul class="pp-takes">${l.map((x, i) => this.takeRow(x, i === 0)).join("")}</ul>${safe.back ? `<p class="note">${e(t("pp_o_keeps", { amount: money(safe.back) }))}</p>` : ""}${safe.owes ? `<p class="note">${e(t("pp_o_owes", { amount: money(safe.owes) }))}</p>` : ""}${can ? this.h.select(`getsplit_${p.id}`, "pp_o_parts", [["0", t("pp_o_all")], ...[2, 3, 4].map((n): [string, string] => [String(n), t("pp_o_n", { n: this.h.n(n) })])], String(this.split.get(p.id) ?? 0)) : ""}</li>`;
  }
  /** What the partner gives back at once; the rest is the failed seller's own debt, and is said to be that. */
  private partner(p: LoPart): number { const l = this.takes.get(p.id); return !l || p.state !== "failed" ? p.owed : Math.min(p.owed, lwSafe(l, this.had.get(p.id) ?? 1).back); }
  private takeRow(x: LwTake, now: boolean, done = false): string { const { t, e, money } = this.h; return `<li><span>${e(now ? t("fc_col_now") : this.date(x.day))}${x.how === "person" ? ` · ${e(t("pp_o_cash"))}` : ""}${done ? ` · ${e(t("of_state_paid"))}` : ""}</span><b>${e(money(x.amount))}</b></li>`; }
  /** The later parts of something that is booked, which the host can stop and then pays by hand. */
  private later(p: LoPart): string {
    const l = this.takes.get(p.id); if (!l || l.length < 2 || p.state !== "booked") return ""; const { t, e, btn } = this.h, had = this.had.get(p.id) ?? 1, next = l[had], more = next?.how === "online";
    return `<ul class="pp-takes">${l.map((x, i) => this.takeRow(x, false, i < had)).join("")}</ul>${this.stopped.has(p.id) ? `<p class="note">${e(t("pp_o_stopped"))}</p>` : ""}${more ? `<div class="acl-acts">${btn(`getnext:${p.id}`, this.stopped.has(p.id) ? "of_do_pay_all" : "pp_o_try_next")}${this.stopped.has(p.id) ? "" : btn(`getstop:${p.id}`, "pp_o_stop")}</div>` : ""}`;
  }
  private other(s: GtSeller): GtSeller | null { if (s.group === "van") return this.hire() ? s : null; const x = GT_SELLERS.find((y) => y.id === GT_RIVALS[s.id]); return x && this.cost(x) !== null && (!x.hall || loFits(x.hall, this.size()) !== null) && ![...this.who.values()].includes(x) ? x : null; }

  /** The hire that still stands, for its delivery. */
  private hire(): string { return this.o?.parts.find((p) => p.earning === "E1h" && !["refused", "failed", "cancelled"].includes(p.state))?.id ?? ""; }

  /** What each seller is shown: counts, date and area, and its own four figures. */
  requests(): GtAsk[] { const o = this.o; return !o ? [] : o.parts.filter((p) => ["asked", "agreed", "booked", "waiting"].includes(p.state) || this.talk.talks.has(p.id)).map((p) => { const s = this.who.get(p.id)!; return { ref: p.id, title: this.h.t(GT_WORD[s.group]), day: this.on ?? 0, area: this.area, n: this.people, things: s.group === "hire" || s.group === "van" ? this.has(s.group === "van" ? this.who.get("hire")! : s).map((x) => `${this.h.n(x.n)} × ${this.h.name(x)}`) : [], terms: lmTerms(p.amount, lmShare(p.earning, p.amount), p.pay === "online" ? Math.round((p.amount * GT_CHARGE_BP) / 10000) : 0), state: p.state, talk: this.talk.talks.get(p.id) }; }); }
  /** A seller's own answer. */
  answer(id: string, yes: boolean): void { if (this.o?.parts.some((p) => p.id === id && p.state === "asked")) this.o = loReply(this.o, id, yes); }
  /** The payment partner's answer, which the page plays as a practice partner: only then a part is booked. */
  settle(ok = true): void { const o = this.o; if (!o) return; if (o.due) this.o = ok ? loPaid(o, `p${++this.asked}`, o.due) : loUnpaid(o); else for (const p of o.parts) if (this.partner(p) > p.back) this.o = loGivenBack(this.o!, p.id, `b${++this.asked}`, this.partner(p) - p.back); if (this.o!.parts.some((p) => p.state === "booked") && this.on !== null) this.h.kept(this.on); }
  /** The partner that this page plays answers after a moment. */
  private going = false; wait(then: () => void): void { if (!this.waits || this.going || typeof window === "undefined") return; this.going = true; window.setTimeout(() => { this.going = false; this.settle(); then(); }, 1500); }
  get waits(): boolean { return !!this.o && (this.o.due > 0 || this.o.parts.some((p) => this.partner(p) > p.back)); }

  act(k: string, v: string): boolean {
    const t = this.h.t; if (this.talk.act(k, v)) return true; if (k === "getlinks") { this.showLinks = !this.showLinks; return true; } if (k === "getq") { this.q = v; return true; } if (k === "getgift") { this.gift = !this.gift; return true; } if (k === "getopen") { this.open = v === "1"; return true; }
    if (k === "getsend") { const l = this.chosen(); if (!l.length || this.on === null) return true; const id = (s: GtSeller): string => s.group; this.who = new Map(l.map((s) => [id(s), s])); this.o = loAsk(loOrder(`g${++this.asked}`, "", l.map((s) => this.part(s, id(s))))); return true; }
    const o = this.o; if (!o) return false; if (k === "getask") { this.o = loAsk(o); return true; } if (k === "getyes") { for (const p of o.parts) this.answer(p.id, true); return true; } if (k === "getend") { this.clean(); return true; }
    if (k === "getpay") { if (this.limits && !this.read) return true; this.takes.clear(); for (const p of o.parts) if (p.state === "agreed" && p.pay === "online") { this.takes.set(p.id, this.plan(p)); this.had.set(p.id, 1); } try { this.o = loPay({ ...o, parts: o.parts.map((p) => (this.takes.has(p.id) ? { ...p, now: this.takes.get(p.id)![0]!.amount } : p)) }, Number(v)); if (!this.o.due) this.settle(); } catch { this.h.tell("warning", t("sd_why_state")); } return true; }
    if (k === "getstop") { this.stopped.add(v); return true; } if (k === "getnext") { const l = this.takes.get(v), i = this.had.get(v) ?? 1, x = l?.[i]; if (x?.how === "online") { this.o = loTook(o, v, `n${++this.asked}`, x.amount); this.had.set(v, i + 1); } return true; }
    if (k === "getfail") { this.o = loFail(o, v); return true; } if (k === "getgood") { this.o = loDone(o, v); return true; } if (k === "getdrop") { this.sure = v; return true; } if (k === "getsure") { this.sure = ""; if (v) this.o = loCancel(o, v, Math.floor(this.h.now() / 86400)); return true; }
    if (k === "getnew") { const s = this.other(this.who.get(v)!); if (s) { const id = `${s.group}${this.who.size}`; this.o = loReplace(o, v, { ...this.part(s, id, v), of: s.group === "van" ? this.hire() : "" }); this.who.set(id, s); } return true; } return false;
  }
  set(k: string, v: string): boolean {
    if (this.talk.set(k, v)) return true; if (k === "getday") { this.day = v.trim(); return true; } if (k.startsWith("getlink_")) { const l = k.slice(8) as GtLink; if (this.off.has(l)) this.off.delete(l); else this.off.add(l); this.showLinks = true; return true; } if (k.startsWith("getq_")) { const x = v.trim().slice(0, 300); if (x) { this.said.set(k.slice(5), x); this.q = ""; } return true; } if (k === "gethours") { const n = Number(v); if (Number.isInteger(n) && n >= 1 && n <= 24) this.hours = n; return true; } if (k.startsWith("getcrew_")) { const n = Number(v); if (Number.isInteger(n) && n >= 0 && n <= 200) this.crew.set(k.slice(8) as LsRole, n); return true; } if (k === "getarea") { this.area = v.trim().slice(0, 60); return true; } if (k.startsWith("getpick_")) { const g = k.slice(8) as GtGroup; if (v) this.pick.set(g, v); else this.pick.set(g, "none"); return true; }
    if (k === "gettryf") { this.tryF = v as LwFails; return true; } if (k === "gettryp") { this.tryP = v as LwParts; return true; } if (k === "getread") { this.read = !this.read; return true; } if (k.startsWith("getsplit_")) { this.split.set(k.slice(9), Number(v)); return true; }
    if (k.startsWith("getcash_")) { const id = k.slice(8), o = this.o; if (o) this.o = { ...o, parts: o.parts.map((p) => (p.id === id && p.state === "agreed" ? { ...p, pay: v === "cash" ? "cash" : "online" } : p)) }; return true; } return false;
  }
}
