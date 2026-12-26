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
import { loAsk, loBest, loCancel, loFail, loFits, loGivenBack, loKept, loMore, loOrder, loOwed, loPaid, loPart, loPay, loReady, loReplace, loReply, loTotal, loUnpaid } from "./layoutorder.js";
import type { LoOrder, LoPart, LoState } from "./layoutorder.js";
import { scDate, scDay } from "./supplycal.js";

export interface GtHost {
  t: (k: string, v?: Record<string, string | number>) => string; e: (s: string) => string; n: (x: number) => string; now: () => number; lang: () => string; act: string; money: (n: number) => string;
  btn: (act: string, word: string, cls?: string, more?: string) => string; raw: (act: string, text: string, cls?: string, more?: string) => string; field: (k: string, word: string, v: string, eg?: string, more?: string, label?: string) => string; select: (k: string, word: string, l: readonly (readonly [string, string])[], v: string) => string;
  P: () => PlacePlan; name: (x: PcNeed) => string; price: (x: PcNeed) => number | undefined; unit: () => number | null; tell: (level: "success" | "warning" | "info", text: string) => void; /** Booked through this layout: it is kept free for a year after the event. */ kept: (day: number) => void;
}
export type GtGroup = "hall" | "hire" | "cake" | "rooms" | "rides" | "van";
const GT_GROUPS: readonly GtGroup[] = ["hall", "hire", "cake", "rooms", "rides", "van"], GT_WORD: Record<GtGroup, string> = { hall: "pp_o_hall", hire: "pp_o_hire", cake: "pp_o_cake", rooms: "pp_o_rooms", rides: "pp_o_rides", van: "pp_o_van" }, GT_EARN: Record<GtGroup, string> = { hall: "E2", hire: "E1h", cake: "E1g", rooms: "E3s", rides: "E3r", van: "E14" };
export const GT_STATE: Record<LoState, string> = { chosen: "pp_o_s_new", asked: "pp_o_s_asked", agreed: "pp_o_s_yes", refused: "pp_o_s_no", waiting: "pp_o_s_wait", booked: "bo_s_confirmed", done: "of_done", failed: "pp_o_s_failed", cancelled: "bo_s_cancelled" };
/** A sample seller: how far, how good, how long cancelling is free, and what is kept after that. */
interface GtSeller { id: string; group: GtGroup; name: string; metres: number; stars: number; free: number; keep: number; hall?: { most: number; w: number; h: number }; bp?: number; price?: number; without?: readonly string[] }
const GT_SELLERS: readonly GtSeller[] = [
  { id: "h1", group: "hall", name: "Lakeside Hall", metres: 3200, stars: 48, free: 30, keep: 3000, hall: { most: 260, w: 3000, h: 2600 }, price: 1000 }, { id: "h2", group: "hall", name: "Garden Pavilion", metres: 7800, stars: 46, free: 14, keep: 2000, hall: { most: 400, w: 4000, h: 3000 }, price: 1350 }, { id: "h3", group: "hall", name: "Old Town Room", metres: 900, stars: 44, free: 7, keep: 5000, hall: { most: 90, w: 1400, h: 1200 }, price: 380 },
  { id: "s1", group: "hire", name: "Bright Party Hire", metres: 5200, stars: 47, free: 7, keep: 2500, bp: 10000 }, { id: "s2", group: "hire", name: "City Event Things", metres: 11400, stars: 45, free: 3, keep: 5000, bp: 9200, without: ["dance", "stage"] }, { id: "s3", group: "hire", name: "All Tents And Tables", metres: 18000, stars: 49, free: 14, keep: 1000, bp: 10800 },
  { id: "c1", group: "cake", name: "Sweet Corner Bakery", metres: 2400, stars: 49, free: 5, keep: 5000, price: 150 }, { id: "r1", group: "rooms", name: "Hillview Hotel", metres: 1900, stars: 43, free: 2, keep: 10000, price: 500 }, { id: "d1", group: "rides", name: "Green Hills Coach", metres: 4100, stars: 46, free: 1, keep: 10000, price: 100 }, { id: "v1", group: "van", name: "Swift Van", metres: 3000, stars: 48, free: 1, keep: 0, price: 80 },
];
const GT_RIVALS: Record<string, string> = { h1: "h2", h2: "h1", h3: "h1", s1: "s3", s2: "s1", s3: "s1" }, GT_CHARGE_BP = 200;
export interface GtAsk { ref: string; title: string; day: number; area: string; n: number; things: string[]; terms: LmTerms; state: LoState }

export class PlanGet {
  open = false; day = ""; area = ""; pick = new Map<GtGroup, string>(); cash = new Set<string>(); o: LoOrder | null = null; private who = new Map<string, GtSeller>(); private asked = 0; private sure = "";
  constructor(private h: GtHost) {}
  clean(): void { this.open = false; this.pick.clear(); this.cash.clear(); this.o = null; this.who.clear(); }
  private get unit(): number { return this.h.unit() ?? 0; }
  private needs(): PcNeed[] { return pcNeeds(this.h.P()); }
  private get people(): number { return Math.max(1, this.h.P().totals().places); }
  private size(): { people: number; w: number; h: number } { const b = pdBox(this.h.P(), 0); return { people: this.people, w: Math.ceil(b.w), h: Math.ceil(b.h) }; }
  private has(s: GtSeller): PcNeed[] { return this.needs().filter((x) => !s.without?.includes(x.item) && this.h.price(x) !== undefined); }
  /** The full price of one seller for this layout; null when nothing of it is there. */
  cost(s: GtSeller): number | null { if (s.group !== "hire") return (s.price ?? 0) * this.unit || null; const l = this.has(s); return l.length ? Math.round((l.reduce((a, x) => a + x.n * this.h.price(x)!, 0) * s.bp!) / 10000 / this.unit) * this.unit : null; }
  /** Who can do it, in the usual order: what fits, how near, the price and how well rated. */
  list(g: GtGroup): GtSeller[] {
    if (!this.unit) return []; const need = this.size(), l = GT_SELLERS.filter((s) => s.group === g).flatMap((s) => { const price = this.cost(s), unfit = s.hall ? loFits(s.hall, need) : g === "hire" ? 10000 - Math.floor((this.has(s).length * 10000) / Math.max(1, this.needs().length)) : 0; return price === null || unfit === null ? [] : [{ s, unfit, price }]; });
    return loBest(l.map((x) => ({ id: x.s.id, unfit: x.unfit, metres: x.s.metres, price: x.price, stars: x.s.stars }))).map((i) => GT_SELLERS.find((s) => s.id === i)!);
  }
  private get on(): number | null { const d = scDay(this.day); return Number.isInteger(d) && d >= Math.floor(this.h.now() / 86400) ? d : null; }
  private part(s: GtSeller, id: string, instead = ""): LoPart { const d = this.on!; return loPart(id, GT_EARN[s.group], s.id, this.cost(s)!, { pay: this.cash.has(s.group) ? "cash" : "online", free_until: Math.max(0, d - s.free), keep_bp: s.keep, of: s.group === "van" ? "hire" : "", instead }); }
  private chosen(): GtSeller[] { return GT_GROUPS.flatMap((g) => { const s = GT_SELLERS.find((x) => x.id === this.pick.get(g)); return s && (g !== "van" || this.pick.get("hire")) ? [s] : []; }); }

  private card(x: string): string { return `<section class="of-form pp-wide pp-get"><h2>${this.h.e(this.h.t("pp_o_h"))}</h2>${x}</section>`; }
  private note(k: string, v?: Record<string, string | number>): string { return `<p class="note">${this.h.e(this.h.t(k, v))}</p>`; }
  private km(m: number): string { return this.h.t("vf_away", { n: new Intl.NumberFormat(this.h.lang(), { maximumFractionDigits: 1 }).format(m / 1000) }); }
  private rule(p: Pick<LoPart, "free_until" | "keep_bp" | "amount">): string { const t = this.h.t; return p.keep_bp ? t("pp_o_rule", { day: this.date(p.free_until), amount: this.h.money(loKept({ ...p, pay: "online" } as LoPart, p.free_until + 1)) }) : t("pp_o_rule0"); }
  private date(d: number): string { return new Intl.DateTimeFormat(this.h.lang(), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d * 86_400_000); }

  html(): string {
    const { t, e, n, money, btn } = this.h; if (!this.needs().length) return ""; if (!this.open && !this.o) return this.card(`${this.note("pp_o_how")}<div class="acl-acts">${btn("getopen:1", "pp_o_h", "primary")}</div>`);
    if (!this.unit) return this.card(noticeHtml(t, { level: "info", text: t("pp_o_none") })); if (this.o) return this.card(this.order(this.o)); if (!this.day) this.day = scDate(Math.floor(this.h.now() / 86400) + 60);
    const groups = GT_GROUPS.filter((g) => g !== "van" || this.pick.get("hire")).map((g) => { const l = this.list(g), sel = (this.pick.get(g) ?? "").replace("none", ""), row = (id: string, name: string, line: string, price: string): string => `<label class="pp-offer"><input type="radio" id="pvg_${g}_${e(id)}" name="pvg_${g}" data-pv-set="getpick_${g}" value="${e(id)}"${sel === id ? " checked" : ""}><span><strong${id ? ' data-names="off"' : ""}>${e(name)}</strong>${line ? `<br><span class="note">${e(line)}</span>` : ""}</span><b>${e(price)}</b></label>`;
      const line = (s: GtSeller): string => [this.km(s.metres), s.hall ? t("pp_o_most", { n: n(s.hall.most) }) : g === "hire" ? t("pp_o_has", { a: n(this.has(s).length), b: n(this.needs().length) }) : "", t("pp_o_stars", { n: new Intl.NumberFormat(this.h.lang(), { minimumFractionDigits: 1 }).format(s.stars / 10) })].filter(Boolean).join(" · ");
      return `<fieldset class="pp-offers" data-order="fixed" data-why="most_used"><legend>${e(t(GT_WORD[g]))}</legend>${l.map((s) => row(s.id, s.name, line(s), money(this.cost(s)!))).join("") || noticeHtml(t, { level: "info", text: t("pp_o_nobody") })}${row("", t(g === "van" ? "pp_o_own" : "pp_o_have"), "", "")}</fieldset>`; }).join("");
    const l = this.chosen(), sum = l.reduce((a, s) => a + this.cost(s)!, 0), bad = this.on === null;
    return this.card(`${this.note("pp_o_how")}<div class="acl-form">${this.h.field("getday", "of_col_date", this.day, this.day, ' inputmode="numeric"')}${this.h.field("getarea", "pp_o_where", this.area, "Lakeside", "")}</div>${bad ? noticeHtml(t, { level: "warning", text: t("sy_w_late") }) : ""}<div class="pp-groups">${groups}</div><div class="pp-due"><span>${e(t("pp_o_total"))}</span><strong>${e(money(sum))}</strong></div>${noticeHtml(t, { level: "info", text: t("pp_o_see") })}<div class="acl-acts">${this.h.raw("getsend", t("pp_o_send", { n: n(l.length) }), "primary", l.length && !bad ? "" : ` disabled data-why="${e(t(bad ? "sy_w_late" : "pp_w_nothing"))}"`)}${btn("getopen:0", "pp_s_not")}</div>`);
  }
  private order(o: LoOrder): string {
    const { t, e, money, btn, raw } = this.h, asked = o.parts.some((p) => p.state === "asked"), fresh = o.parts.filter((p) => p.state === "chosen"), agreed = o.parts.filter((p) => p.state === "agreed"), due = agreed.reduce((a, p) => a + p.amount, 0), hand = o.parts.filter((p) => p.pay === "cash" && !["refused", "failed", "cancelled"].includes(p.state)).reduce((a, p) => a + p.amount, 0);
    const row = (p: LoPart): string => { const s = this.who.get(p.id)!, open = p.owed - p.back, other = (p.state === "failed" || p.state === "refused") && !o.parts.some((q) => q.instead === p.id && !["refused", "failed", "cancelled"].includes(q.state)) ? this.other(s) : null, d = other ? this.cost(other)! - p.amount : 0;
      const more = (x: number): string => (x ? t(x > 0 ? "pp_o_more" : "pp_o_less", { amount: money(Math.abs(x)) }) : t("pp_o_same")), acts = [p.state === "booked" ? raw(`getfail:${p.id}`, t("pp_o_try_fail"), "secondary") : "", p.state === "booked" ? btn(`getdrop:${p.id}`, "of_cancel") : ""].join("");
      return `<li class="pp-part"><div><span><strong data-names="off">${e(s.name)}</strong><br><span class="note">${e(t(GT_WORD[s.group]))}${p.pay === "cash" ? ` · ${e(t("pp_o_cash"))}` : ""}</span></span><b>${e(money(p.amount))}</b></div><p class="pp-state pp-st-${p.state}">${e(t(GT_STATE[p.state]))}${p.instead ? ` · ${e(more(loMore(o, p.id)))}` : ""}</p>${["agreed", "booked", "chosen", "asked"].includes(p.state) ? `<p class="note">${e(this.rule(p))}</p>` : ""}${p.owed ? noticeHtml(t, { level: open ? "info" : "success", text: t(open ? "pp_o_back" : "pp_o_back_done", { amount: money(p.owed) }) }) : ""}${other ? `<div class="pp-other"><p class="note">${e(t("pp_o_other"))}</p><p><strong data-names="off">${e(other.name)}</strong> ${e(money(this.cost(other)!))} · ${e(more(d))}</p>${btn(`getnew:${p.id}`, "pp_o_take", "primary")}</div>` : ""}${this.sure === p.id ? `${noticeHtml(t, { level: "warning", text: t("pp_o_drop", { amount: money(p.pay === "cash" ? 0 : p.amount - loKept(p, Math.floor(this.h.now() / 86400))) }) })}<div class="acl-acts">${btn(`getsure:${p.id}`, "acl_yes", "primary")}${btn("getsure:", "acl_no")}</div>` : acts ? `<div class="acl-acts">${acts}</div>` : ""}</li>`; };
    const pay = loReady(o) ? `<div class="pp-due"><span>${e(t("pp_o_total"))}</span><strong>${e(money(due))}</strong></div>${hand ? this.note("pp_o_hand", { amount: money(hand) }) : ""}<div class="acl-form">${agreed.filter((p) => p.pay === "online" || p.pay === "cash").map((p) => this.h.select(`getcash_${p.id}`, "", [["online", t("pp_o_online")], ["cash", t("pp_o_cash")]], p.pay).replace("<span></span>", `<span data-names="off">${e(this.who.get(p.id)!.name)}</span>`)).join("")}</div><div class="acl-acts">${raw(`getpay:${due}`, t("pp_o_pay", { amount: money(agreed.reduce((a, p) => a + (p.pay === "online" ? p.amount : 0), 0)) }), "primary")}</div>${this.note("pp_o_test")}` : "";
    return `<ul class="pp-parts">${o.parts.map(row).join("")}</ul>${fresh.length ? `<div class="acl-acts">${raw("getask", t("pp_o_send", { n: this.h.n(fresh.length) }), "primary")}</div>` : ""}${asked ? `<div class="acl-acts">${btn("getyes", "pp_o_try_yes")}</div>` : ""}${pay}${o.due ? noticeHtml(t, { level: "info", text: t("pp_o_s_wait") }) : ""}${o.parts.some((p) => p.state === "booked") ? this.note("pp_o_kept") : ""}<div class="acl-acts">${btn("getend", "gr_close")}</div>`;
  }
  private other(s: GtSeller): GtSeller | null { if (s.group === "van") return this.hire() ? s : null; const x = GT_SELLERS.find((y) => y.id === GT_RIVALS[s.id]); return x && this.cost(x) !== null && (!x.hall || loFits(x.hall, this.size()) !== null) && ![...this.who.values()].includes(x) ? x : null; }

  /** The hire that still stands, for its delivery. */
  private hire(): string { return this.o?.parts.find((p) => p.earning === "E1h" && !["refused", "failed", "cancelled"].includes(p.state))?.id ?? ""; }

  /** What each seller is shown: counts, date and area, and its own four figures. */
  requests(): GtAsk[] { const o = this.o; return !o ? [] : o.parts.filter((p) => ["asked", "agreed", "booked", "waiting"].includes(p.state)).map((p) => { const s = this.who.get(p.id)!; return { ref: p.id, title: this.h.t(GT_WORD[s.group]), day: this.on ?? 0, area: this.area, n: this.people, things: s.group === "hire" || s.group === "van" ? this.has(s.group === "van" ? this.who.get("hire")! : s).map((x) => `${this.h.n(x.n)} × ${this.h.name(x)}`) : [], terms: lmTerms(p.amount, lmShare(p.earning, p.amount), p.pay === "online" ? Math.round((p.amount * GT_CHARGE_BP) / 10000) : 0), state: p.state }; }); }
  /** A seller's own answer. */
  answer(id: string, yes: boolean): void { if (this.o?.parts.some((p) => p.id === id && p.state === "asked")) this.o = loReply(this.o, id, yes); }
  /** The payment partner's answer, which the page plays as a practice partner: only then a part is booked. */
  settle(ok = true): void { const o = this.o; if (!o) return; if (o.due) this.o = ok ? loPaid(o, `p${++this.asked}`, o.due) : loUnpaid(o); else for (const p of o.parts) if (p.owed > p.back) this.o = loGivenBack(this.o!, p.id, `b${++this.asked}`, p.owed - p.back); if (this.o!.parts.some((p) => p.state === "booked") && this.on !== null) this.h.kept(this.on); }
  /** The partner that this page plays answers after a moment. */
  private going = false; wait(then: () => void): void { if (!this.waits || this.going || typeof window === "undefined") return; this.going = true; window.setTimeout(() => { this.going = false; this.settle(); then(); }, 1500); }
  get waits(): boolean { return !!this.o && (this.o.due > 0 || loOwed(this.o) > 0); }

  act(k: string, v: string): boolean {
    const t = this.h.t; if (k === "getopen") { this.open = v === "1"; return true; }
    if (k === "getsend") { const l = this.chosen(); if (!l.length || this.on === null) return true; const id = (s: GtSeller): string => s.group; this.who = new Map(l.map((s) => [id(s), s])); this.o = loAsk(loOrder(`g${++this.asked}`, "", l.map((s) => this.part(s, id(s))))); return true; }
    const o = this.o; if (!o) return false; if (k === "getask") { this.o = loAsk(o); return true; } if (k === "getyes") { for (const p of o.parts) this.answer(p.id, true); return true; } if (k === "getend") { this.clean(); return true; }
    if (k === "getpay") { try { this.o = loPay(o, Number(v)); if (!this.o.due) this.settle(); } catch { this.h.tell("warning", t("sd_why_state")); } return true; }
    if (k === "getfail") { this.o = loFail(o, v); return true; } if (k === "getdrop") { this.sure = v; return true; } if (k === "getsure") { this.sure = ""; if (v) this.o = loCancel(o, v, Math.floor(this.h.now() / 86400)); return true; }
    if (k === "getnew") { const s = this.other(this.who.get(v)!); if (s) { const id = `${s.group}${this.who.size}`; this.o = loReplace(o, v, { ...this.part(s, id, v), of: s.group === "van" ? this.hire() : "" }); this.who.set(id, s); } return true; } return false;
  }
  set(k: string, v: string): boolean {
    if (k === "getday") { this.day = v.trim(); return true; } if (k === "getarea") { this.area = v.trim().slice(0, 60); return true; } if (k.startsWith("getpick_")) { const g = k.slice(8) as GtGroup; if (v) this.pick.set(g, v); else this.pick.set(g, "none"); return true; }
    if (k.startsWith("getcash_")) { const id = k.slice(8), o = this.o; if (o) this.o = { ...o, parts: o.parts.map((p) => (p.id === id && p.state === "agreed" ? { ...p, pay: v === "cash" ? "cash" : "online" } : p)) }; return true; } return false;
  }
}
