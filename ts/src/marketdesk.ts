/** The shop's own side of LynkMarket (blueprint 104; section 7): online orders, problems, items coming back, reviews and the shop's
 *  figures, in the Storefront of the Business app. The rules are ts/src/market.ts; the cloud (services/market.py desk, figures) alone
 *  moves an order, a problem or money: this part only asks, and draws what came back. It never shows who bought, and the buyer's
 *  hand-over code is typed, sent and forgotten. Words: web/market (prefix mkd_). */
import { TimesDesk } from "./markettimesdesk.js";
import type { TdAsk, TdDesk, TdLook } from "./markettimesdesk.js";
import { mwKeptHtml } from "./marketwishview.js";
import type { MwKept } from "./marketwishview.js";
import { mtWordsProblem } from "./markettalk.js";
import { OfferDesk } from "./marketofferdesk.js";
import type { OdAsk, OdDesk } from "./marketofferdesk.js";
import { ItemsDesk } from "./marketitemsdesk.js";
import type { MidAsk, MidDesk } from "./marketitemsdesk.js";
import { ChoiceDesk } from "./marketchoicedesk.js";
import type { CwAsk, CwItem } from "./marketchoicedesk.js";
import { MARKET } from "./market.generated.js";
import { BrandDesk } from "./brandcareview.js";
import type { BvAsk, BvDesk } from "./brandcareview.js";
import { alertNoteHtml } from "./alertcard.js";
import { mkOrderLate, mkReviewProblem, mkShopNext } from "./market.js";
import type { MkAdvice, MkShopAct, MkStanding, MkStep } from "./market.js";
import { MrDesk } from "./marketrulesview.js";
import type { MrOrder } from "./marketrulesview.js";
import { codeFieldHtml } from "./codefield.js";
import { noticeHtml } from "./errorbox.js";
import { hintFor } from "./hints.js";
import { deliverOutput, outputsHtml } from "./outputs.js";
import { qrSvg } from "./qr.js";
import { AbroadDesk, type AbdAsk, type AbdDesk } from "./marketabroaddesk.js";
import { mpoHtml, type MpoAll } from "./marketpayouts.js";
import type { DocCell, OutDoc, OutputKind } from "./outputs.js";

export interface MsOrder { /** A chosen time, a gift with its words, a note. */ wish?: MwKept; id: string; code: string; step: MkStep; way: string; cash: boolean; total: number; currency: string; at: number; answerBy: number | null; /** The time the shop gave itself, once it accepted. */ readyBy?: number | null; why: string | null; refund: "none" | "due" | "asked" | "returned"; lines: { name: string; qty: number; price: number }[]; /** Alcohol, pharmacy items, hot food and weights: what this order needs first. */ rules?: Omit<MrOrder, "step"> }
export interface MsProblem { id: string; order: string; kind: string; want: string; text: string; items: string[]; most: number; currency: string; step: "open" | "offered" | "with_support" | "settled"; answerBy: number | null }
export interface MsReturn { id: string; order: string; item: string; /** What the buyer wants instead of the money. */ to?: string; step: string; shopPays: boolean }
export interface MsReview { id: string; item: string; stars: number; text: string; answer: string | null; pictures: number }
export interface MsOwed { id: string; order: string; amount: number; currency: string; byHand: boolean; state: "due" | "asked" }
export interface MsItem { name: string; seen: number | null; seenChange: number | null; orders: number; ordersChange: number | null; perHundred: number | null; money: number; currency: string; reviews: number; stars: number | null; price: number; priceWas: number | null; /** what could help it sell (core/market.py coach) */ coach?: readonly MkAdvice[] }
export interface MsQuestion { id: string; item: string; text: string; answer: string | null; others: number }
export interface MsDesk { /** How the shop is doing, for the shop alone. */ standing: MkStanding[]; /** Other countries the shop also sends to. */ abroad: AbdDesk; /** The payment partner's payouts with the orders behind them; past gives the code of an order no longer on this page. */ paid: { all: MpoAll; currency: string; past: Record<string, string> }; /** The shop's own items and what it keeps in stock. */ goods: MidDesk; /** When orders are handed over, days away, wrapping. */ times: TdDesk; /** Public questions on the shop's items: never who asked. */ questions: MsQuestion[]; /** Offers, codes and prices for larger numbers. */ offers: OdDesk; /** Items in sizes, colours and other choices. */ choices: { currency: string; items: CwItem[] }; orders: MsOrder[]; problems: MsProblem[]; returns: MsReturn[]; reviews: MsReview[]; owed: MsOwed[]; items: MsItem[]; words: { word: string; visits: number }[]; /** words buyers look for that no name in the shop says */ addWords?: readonly string[]; /** The minutes the shop said last. */ readyIn?: number; /** Brands: questions about the shop's items, and the brands it holds itself. */ brands: BvDesk }
/** What the shop asked for: the host sends it and puts the cloud's answer back. */
export type MsAsk = MidAsk | AbdAsk | TdAsk | { what: "question"; id: string; text: string } | CwAsk | OdAsk | { what: "order"; id: string; to: MkShopAct; reason?: string; code?: string; minutes?: number } | { what: "time"; id: string; minutes: number } | { what: "problem"; id: string; outcome: string; amount: number } | { what: "return"; id: string; to: string; reason?: string } | { what: "review"; id: string; text: string } | { what: "refund" | "back"; id: string } | { what: "weigh"; id: string; line: string; milli: number } | { what: "made"; id: string } | BvAsk;
export interface MsLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; lang: string; dir: "ltr" | "rtl"; money: (minor: number, currency: string) => string; num: (n: number, digits?: number) => string; clock: (s: number) => string; parse: (text: string) => number | null; decimals: number; online: boolean; now: number; countries: readonly { code: string; name: string }[]; country: string }

const MS_TABS = ["orders", "problems", "returns", "reviews", "items", "figures", "choices", "offers", "times", "abroad", "brands"] as const;
export type MsTab = (typeof MS_TABS)[number];
const MS_TAB: Record<MsTab, string> = { orders: "mkd_orders", problems: "mkd_problems", returns: "mkd_returns", reviews: "mk_reviews", items: "mkd_i_tab", figures: "mkd_figures", choices: "mkd_o_tab", offers: "mkd_f_tab", times: "mkd_w_tab", abroad: "mkd_a_tab", brands: "mkb_tab" };
const MS_STEP: Record<MkStep, string> = { waiting_payment: "trk_waiting", placed: "trk_placed", accepted: "trk_accepted", ready: "trk_ready", on_the_way: "trk_on_the_way", received: "trk_received", payment_failed: "trk_failed", refused: "trk_declined", cancelled: "trk_cancelled", lapsed: "mkd_lapsed", failed: "trk_failed" };
const MS_DO: Partial<Record<MkShopAct, string>> = { accepted: "mkd_accept", refused: "mkd_refuse", ready: "mkd_ready", on_the_way: "mkd_send", failed: "mkd_fail", hand_over: "mkd_hand", done_online: "mkd_done" };
const MS_WAY: Record<string, string> = { pickup: "mk_w_pickup", delivery: "mk_w_delivery", at_business: "mk_w_at_business", at_customer: "mkd_at_buyer", online: "mk_w_online" };
const MS_HELP: Record<string, string> = { out_of_stock: "mkd_c_out_of_stock", no_picture: "mkd_c_no_picture", no_text: "mkd_c_no_text", not_bought: "mkd_c_not_bought", pickup_only: "mkd_c_pickup_only", few_pictures: "mkd_c_few_pictures", short_text: "mkd_c_short_text", no_unit: "mkd_c_no_unit" };
const MS_DOING: Record<MkStanding["kind"], [string, string]> = { late: ["mkd_s_late", "mkd_s_late_how"], refused: ["mkd_s_refused", "mkd_s_refused_how"], problem: ["mkd_s_prob", "mkd_s_prob_how"] };
const MS_KIND: Record<string, string> = { not_arrived: "mk_k_not_arrived", damaged: "mk_k_damaged", wrong_item: "mk_k_wrong_item", not_as_described: "mk_k_not_as_described", missing_items: "mk_k_missing_items" };
const MS_WHY: Record<string, string> = { out_of_stock: "mk_out", closed: "mkd_r_closed", too_far: "mkd_r_too_far", other: "mk_v_pic_other", not_found: "mkd_r_not_found", damaged: "mkd_r_damaged", shop_could_not: "mkd_r_shop_could_not", buyer_away: "mkd_r_buyer_away", used: "mkd_r_used", too_late: "mkd_r_too_late", not_ours: "mkd_r_not_ours", payment_failed: "trk_failed", not_arrived: "mk_k_not_arrived", no_id: "mkd_r_no_id" };
const MS_RET: Record<string, string> = { asked: "mk_ret_asked", accepted: "mk_ret_accepted", back: "mk_ret_back", refused: "mk_ret_refused", cancelled: "trk_cancelled" };

export class MarketDesk {
  tab: MsTab = "orders"; open = ""; told: { level: "success" | "error" | "info"; text: string; how?: string; field?: string } | null = null;
  private asking = ""; private reason = ""; private code = ""; private outcome = ""; private amount = ""; private answers: Record<string, string> = {}; private tried = false; private minutes = 0; private newTime = false;
  readonly R = new MrDesk(); readonly B: BrandDesk; readonly I: ItemsDesk; readonly O: ChoiceDesk; readonly F: OfferDesk; readonly T: TimesDesk; readonly A: AbroadDesk;
  constructor(readonly d: MsDesk) { this.B = new BrandDesk(d.brands); this.I = new ItemsDesk(d.goods); this.O = new ChoiceDesk(d.choices.items, d.choices.currency); this.F = new OfferDesk(d.offers); this.T = new TimesDesk(d.times); this.A = new AbroadDesk(d.abroad); }
  /** What waits on the shop: the number beside Online orders. */
  static waiting(d: MsDesk, now: number): number { return d.orders.filter((o) => o.step === "placed" || mkOrderLate(o.step, o.readyBy, now)).length + d.problems.filter((p) => p.step === "open").length + d.returns.filter((r) => r.step === "asked").length + d.questions.filter((q) => q.answer === null).length + d.brands.questions.filter((q) => q.step === "asked").length; }
  private clear(): void { this.asking = this.reason = this.code = this.outcome = this.amount = ""; this.tried = this.newTime = false; this.minutes = 0; this.R.clear(); }
  /** The Storefront's Payouts page: every amount leads to its order. */
  private payout = "";
  payouts(o: MsLook): string {
    const { all, currency, past } = this.d.paid;
    return mpoHtml(all, currency, this.payout, o, (id) => { const x = this.d.orders.find((y) => y.id === id); return { code: x?.code ?? past[id] ?? "", here: !!x }; }, (iso) => new Intl.DateTimeFormat(o.lang, { timeZone: "UTC", dateStyle: "medium" }).format(Date.parse(iso)));
  }
  show(tab: MsTab, open = ""): void { this.tab = tab; this.open = open; this.told = null; this.clear(); }

  html(o: MsLook): string {
    const { t, esc } = o, n: Partial<Record<MsTab, number>> = { orders: this.d.orders.filter((x) => x.step === "placed" || mkOrderLate(x.step, x.readyBy, o.now)).length, problems: this.d.problems.filter((p) => p.step === "open").length, returns: this.d.returns.filter((r) => r.step === "asked").length, reviews: this.d.questions.filter((q) => q.answer === null).length, brands: this.B.waiting };
    const tabs = `<div class="ms-tabs acl-scroll" role="group" aria-label="${esc(t("mkd_orders"))}" data-order="fixed" data-why="most_used" data-item="desk_tabs">${MS_TABS.map((x) => `<button type="button" class="pk-chip" data-item="desk_${x}" data-act="ms:tab:${x}" aria-pressed="${x === this.tab}">${esc(t(MS_TAB[x]))}${n[x] ? `<span class="ms-n">${esc(o.num(n[x]!))}</span>` : ""}</button>`).join("")}</div>`;
    const said = this.told && !this.told.field ? noticeHtml(t, { level: this.told.level, text: this.told.text, ...(this.told.how ? { how: this.told.how } : {}) } as Parameters<typeof noticeHtml>[1]) : "";
    const off = o.online ? "" : noticeHtml(t, { level: "info", text: t("fd_go_online") });
    const body = this.tab === "orders" ? (this.d.orders.some((x) => x.id === this.open) ? this.order(o) : this.orders(o)) : this.tab === "problems" ? this.problems(o) : this.tab === "returns" ? this.returns(o) : this.tab === "reviews" ? this.questions(o) + this.reviews(o) : this.tab === "abroad" ? this.A.html(o) : this.tab === "brands" ? this.B.html(o) : this.tab === "items" ? this.I.html(o) : this.tab === "choices" ? this.O.html(o) : this.tab === "offers" ? this.F.html(o) : this.tab === "times" ? this.T.html(this.day(o)) : this.figures(o);
    const inside = (this.tab === "items" && this.I.open) || (this.tab === "choices" && this.O.open) || (this.tab === "offers" && this.F.open);          // one item or one offer fills the screen; its Back leads to the list
    return `<div class="ms" data-item="market_orders">${inside ? "" : tabs}${said}${off}<div class="ms-body">${body}</div></div>`;
  }
  /** Today, in the clock of the page: a day is the shop's own. */
  day(o: MsLook): TdLook { const n = new Date(o.now * 1000); return { ...o, today: Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 86_400_000 }; }
  private empty(o: MsLook, word: string, next = ""): string { return `<div class="card ms-empty"><p><strong>${o.esc(o.t(word))}</strong></p>${next ? `<p>${o.esc(o.t(next))}</p>` : ""}</div>`; }
  private btn(o: MsLook, act: string, word: string, main = false, vars?: Record<string, string | number>): string { return `<button type="button" class="${main ? "primary inline" : "ghost inline"}"${main && /^(answer|say):/.test(act) ? " data-send" : ""} data-act="ms:${act}"${o.online ? "" : ` disabled data-why="${o.esc(o.t("fd_go_online"))}"`}><span>${o.esc(o.t(word, vars))}</span></button>`; }
  private choose(o: MsLook, name: string, legend: string, items: readonly { id: string; label: string }[], on: string): string { return `<fieldset class="ms-choose" data-order="fixed" data-why="most_used"><legend>${o.esc(o.t(legend))}</legend>${items.map((x) => `<label><input type="radio" name="${name}" data-act="toggle:ms:${name}:${x.id}"${x.id === on ? " checked" : ""}><span>${o.esc(x.label)}</span></label>`).join("")}</fieldset>`; }
  /** The reasons a step needs, then the button that sends it. */
  private why(o: MsLook, reasons: readonly string[], act: string, word: string): string {
    const need = this.tried && !this.reason ? noticeHtml(o.t, { level: "error", text: o.t("mk_need"), how: o.t("mkd_choose") }) : "";
    return `<div class="card">${need}${this.choose(o, "why", "emp_why", reasons.map((r) => ({ id: r, label: o.t(MS_WHY[r] ?? "mk_v_pic_other") })), this.reason)}<div class="ms-acts">${this.btn(o, act, word, true)}<button type="button" class="ghost inline" data-act="ms:never"><span>${o.esc(o.t("nv_back"))}</span></button></div></div>`;
  }
  /** Minutes in the reader's own words: 30 minutes, 2 hours, 1 day. */
  private span(o: MsLook, n: number): string { const [v, unit] = n % 1440 === 0 ? [n / 1440, "day"] : n % 60 === 0 ? [n / 60, "hour"] : [n, "minute"]; return new Intl.NumberFormat(o.lang, { style: "unit", unit: unit as string, unitDisplay: "long" }).format(v as number); }
  /** In how many minutes an order is ready: asked when the shop accepts it, and again when it takes longer. Only later times are offered then. */
  private times(o: MsLook, from: number | null): string {
    const list = MARKET.orders.ready_in.choices.filter((n) => from === null || o.now + n * 60 > from); if (!list.some((n) => n === this.minutes)) this.minutes = from === null ? this.d.readyIn ?? MARKET.orders.ready_in.first : list[0]!;
    return `<div class="card">${this.choose(o, "in", "mkd_ready_in", list.map((n) => ({ id: String(n), label: this.span(o, n) })), String(this.minutes))}</div>`;
  }
  private late(o: MsLook, x: MsOrder, open: boolean): string {
    return mkOrderLate(x.step, x.readyBy, o.now) ? alertNoteHtml(o.t, { word: "overdue", text: o.t("mkd_late"), how: `${open ? `${x.lines.map((l) => `${l.name} × ${o.num(l.qty)}`).join(", ")} · ` : ""}${o.t("mkd_ready_by", { time: o.clock(x.readyBy!) })}`, ...(open ? { acts: [{ label: o.t("mkd_see_order"), act: `ms:open:${x.id}` }] } : {}) }) : "";
  }
  private owed(o: MsLook, code: string): string {
    return this.d.owed.filter((b) => b.order === code).map((b) => { const amount = o.money(b.amount, b.currency); return `<div class="card">${b.byHand ? noticeHtml(o.t, { level: "info", text: o.t("mkd_give_cash", { amount }) }) : b.state === "asked" ? noticeHtml(o.t, { level: "info", text: o.t("mkd_give_sent", { amount }) }) : this.btn(o, `back:${b.id}`, "mkd_give", true, { amount })}</div>`; }).join("");
  }

  /** The cloud's answer about the code stands under the code, where the person looks. */
  private codeSaid(o: MsLook): string { return this.told?.field === "msCode" ? noticeHtml(o.t, { level: "error", text: this.told.text, field: "msCode", how: this.told.how ?? "" }) : ""; }
  private orders(o: MsLook): string {
    const { t, esc } = o; if (!this.d.orders.length) return this.empty(o, "sf_no_orders", "mkd_none_next");
    return `${this.d.orders.map((x) => this.late(o, x, true)).join("")}<ul class="list card" data-order="fixed" data-why="time_size">${this.d.orders.map((x) => `<li><button type="button" class="rowbtn" data-act="ms:open:${esc(x.id)}"><span class="main"><span class="nm">${esc(x.lines.map((l) => `${l.name} × ${o.num(l.qty)}`).join(", "))}</span><span class="sub">${esc(`${o.money(x.total, x.currency)} · ${t(MS_WAY[x.way] ?? "mk_w_pickup")} · ${t(MS_STEP[x.step])}`)}</span>${x.answerBy ? `<span class="sub ms-due">${esc(t("mkd_answer_by", { time: o.clock(x.answerBy) }))}</span>` : x.step === "accepted" && x.readyBy ? `<span class="sub">${esc(t("mkd_ready_by", { time: o.clock(x.readyBy) }))}</span>` : ""}</span>${o.icon("ui-chevron-right")}</button></li>`).join("")}</ul>${outputsHtml(t, esc, "ms:list", "ghost")}`;
  }
  private order(o: MsLook): string {
    const { t, esc } = o, x = this.d.orders.find((y) => y.id === this.open)!, next = mkShopNext(x.step, x.way), [good, bad] = next, reasons = bad === "refused" ? MARKET.orders.refuse_reasons : MARKET.orders.fail_reasons.filter((y) => y !== "no_id" || !!x.rules?.idCheck), ro: MrOrder = { step: x.step, ...x.rules }, held = good ? this.R.first(ro, good, o.now) : null;
    const rows = x.lines.map((l) => `<li class="kv"><span>${esc(`${l.name} × ${o.num(l.qty)}`)}</span><strong>${esc(o.money(l.price * l.qty, x.currency))}</strong></li>`).join("");
    const code = good === "hand_over" ? `<div class="card">${codeFieldHtml({ t, lang: o.lang }, { id: "msCode", label: t("mkd_code"), value: this.code, act: "ms:code" })}<p>${esc(t("mkd_code_note"))}</p>${this.tried && this.code.length < MARKET.orders.code.digits ? noticeHtml(t, { level: "error", text: t("mkd_code_short", { n: o.num(MARKET.orders.code.digits) }), field: "msCode", how: t("fd_type_again") }) : this.codeSaid(o)}</div>` : "";
    const does = !next.length ? "" : this.newTime ? `${this.times(o, x.readyBy ?? null)}<p class="sub">${esc(t("mkd_new_note"))}</p><div class="ms-acts">${this.btn(o, "time", "mkd_new_time", true)}<button type="button" class="ghost inline" data-act="ms:never"><span>${esc(t("nv_back"))}</span></button></div>` : this.asking ? this.why(o, reasons, `do:${bad}`, MS_DO[bad!]!) : `${good ? this.R.html(ro, good, o.now, o.clock, o) : ""}${code}${good === "accepted" && !held ? this.times(o, null) : ""}<div class="ms-acts">${held && held !== "id" ? "" : this.btn(o, `do:${good}`, MS_DO[good!]!, true)}${x.step === "accepted" ? this.btn(o, "later", "mkd_new_time") : ""}${this.btn(o, "ask", MS_DO[bad!]!)}</div>`;
    const refund = x.refund === "due" ? `<div class="card">${this.btn(o, `refund:${x.id}`, "mkd_give", true, { amount: o.money(x.total, x.currency) })}</div>` : x.refund === "asked" ? noticeHtml(t, { level: "info", text: t("mkd_give_sent", { amount: o.money(x.total, x.currency) }) }) : x.refund === "returned" ? noticeHtml(t, { level: "success", text: t("trk_refunded") }) : "";
    return `<button type="button" class="ghost inline" data-act="ms:tab:orders"><span>${esc(t("mkd_all_orders"))}</span></button>${this.late(o, x, false)}<div class="card"><h2>${esc(t(MS_STEP[x.step]))}</h2>${x.why ? `<p>${esc(t(MS_WHY[x.why] ?? "mk_v_pic_other"))}</p>` : ""}${x.answerBy ? `<p class="ms-due">${esc(t("mkd_answer_by", { time: o.clock(x.answerBy) }))}</p>` : x.step === "accepted" && x.readyBy ? `<p>${esc(t("mkd_ready_by", { time: o.clock(x.readyBy) }))}</p>` : ""}<p><span dir="ltr">${esc(x.code)}</span> · ${esc(o.clock(x.at))}</p>
      <ul class="ms-lines" data-order="fixed" data-why="time_size">${rows}<li class="kv"><span>${esc(t(x.cash ? "mkd_cash" : "mkd_online"))}</span><strong>${esc(o.money(x.total, x.currency))}</strong></li></ul><p>${esc(t(MS_WAY[x.way] ?? "mk_w_pickup"))}</p>${x.wish?.gift ? noticeHtml(t, { level: "info", text: `${t("mko_w_gift")}. ${t("mkd_w_gift")}` }) : ""}${mwKeptHtml(x.wish ? { ...x.wish, gift: x.wish.gift?.words ? x.wish.gift : null } : undefined, { ...o, btn: { primary: "", secondary: "" } })}</div>${does}${["accepted", "ready"].includes(x.step) && x.way !== "online" ? `<div class="card"><h2>${esc(t("mkd_s_slip"))}</h2><p>${esc(t("mkd_s_slip_note"))}</p><div class="ms-acts"><button type="button" class="ghost inline" data-act="ms:slip:${esc(x.id)}">${esc(t("of_out_print"))}</button></div></div>` : ""}${refund}${this.owed(o, x.code)}`;
  }
  private problems(o: MsLook): string {
    const { t, esc } = o; if (!this.d.problems.length) return this.empty(o, "mkd_none_problems");
    return this.d.problems.map((p) => {
      const mine = this.open === p.id, all = o.money(p.most, p.currency), n = this.amount.trim() ? o.parse(this.amount) : null, bad = n === null || n < 1 || n > p.most;
      const outs = [...(p.want === "replace" ? [{ id: "replace", label: t("mk_want_new") }] : []), { id: "all", label: t("mkd_all_back", { amount: all }) }, ...(p.kind === "not_arrived" ? [] : [{ id: "part", label: t("mkd_part_back") }]), ...(p.want === "replace" ? [] : [{ id: "replace", label: t("mk_want_new") }]), { id: "nothing", label: t("mkd_nothing") }];
      const need = this.tried && !this.outcome ? noticeHtml(t, { level: "error", text: t("mk_need"), how: t("mkd_choose") }) : "";
      const form = `${need}${this.choose(o, "out", "mkd_answer", outs, this.outcome)}${this.outcome === "part" ? `<label class="ms-field" for="msAmount"><span>${esc(t("mkd_how_much"))}</span><input class="text" id="msAmount" data-must type="text" inputmode="decimal" autocomplete="off" dir="ltr" data-in="ms:amount" placeholder="${esc(hintFor("amount", t, o.lang))}" value="${esc(this.amount)}"></label>${this.tried && bad ? noticeHtml(t, { level: "error", text: t("mkd_amount_bad"), field: "msAmount", how: t("mkd_amount_how", { amount: all }) }) : ""}` : ""}<div class="ms-acts">${this.btn(o, `answer:${p.id}`, "mkd_send_answer", true)}</div><p>${esc(t("mkd_p_note"))}</p>`;
      const state = p.step === "open" ? (mine ? `<div data-form>${form}</div>` : `<div class="ms-acts">${this.btn(o, `take:${p.id}`, "mkd_answer_it", true)}</div>`) : noticeHtml(t, { level: p.step === "settled" ? "success" : "info", text: t(p.step === "settled" ? "mk_p_settled" : p.step === "offered" ? "mkd_p_buyer" : "mk_p_support") });
      return `<section class="card"><h2>${esc(t(MS_KIND[p.kind] ?? "mkd_problems"))}</h2><p><span dir="ltr">${esc(p.order)}</span> · ${esc(p.items.join(", "))}</p>${p.text ? `<blockquote class="ms-said" dir="auto">${esc(p.text)}</blockquote>` : ""}<p>${esc(t("mkd_wants", { what: t(p.want === "refund" ? "mk_want_money" : "mk_want_new") }))}</p>${p.answerBy ? `<p class="ms-due">${esc(t("mkd_answer_by", { time: o.clock(p.answerBy) }))}</p>` : ""}${state}</section>${this.owed(o, p.order)}`;
    }).join("");
  }
  private returns(o: MsLook): string {
    const { t, esc } = o; if (!this.d.returns.length) return this.empty(o, "mkd_none_returns");
    return this.d.returns.map((r) => {
      const does = r.step === "asked" ? (this.asking === r.id ? this.why(o, MARKET.returns.refuse_reasons, `ret:${r.id}:refused`, "mkd_ret_refuse") : `<div class="ms-acts">${this.btn(o, `ret:${r.id}:accepted`, "mkd_ret_accept", true)}${this.btn(o, `retask:${r.id}`, "mkd_ret_refuse")}</div>`) : r.step === "accepted" ? `<div class="ms-acts">${this.btn(o, `ret:${r.id}:back`, "mkd_ret_back", true)}</div><p>${esc(t("mkd_ret_note"))}</p>` : "";
      return `<section class="card"><h2>${esc(r.item)}</h2><p><span dir="ltr">${esc(r.order)}</span> · ${esc(t(MS_RET[r.step] ?? "mk_ret_asked"))}</p>${r.to ? `<p><strong>${esc(t("mko_for", { what: r.to }))}</strong></p>` : ""}<p>${esc(t(r.shopPays ? "mk_r_shop" : "mkd_ret_buyer_pays"))}</p>${does}</section>${r.step === "back" ? this.owed(o, r.order) : ""}`;
    }).join("");
  }
  /** Public questions on the shop's items, those without its answer first. */
  private questions(o: MsLook): string {
    const { t, esc } = o, rows = [...this.d.questions].sort((a, b) => Number(a.answer !== null) - Number(b.answer !== null)); if (!rows.length) return "";
    return `<h2 class="ms-h">${esc(t("mko_q_title"))}</h2>${rows.map((q) => {
      const mine = this.open === q.id, text = this.answers[q.id] ?? "", no = this.tried ? mtWordsProblem(text, "answer") : null;
      const form = `<label class="ms-field" for="msAnswer"><span>${esc(t("mkd_answer"))}</span><textarea class="text" id="msAnswer" data-must rows="3" dir="auto" maxlength="${MARKET.talk.answer.longest}" data-in="ms:text" data-draft="market:question:${esc(q.id)}" placeholder="${esc(t("hint_answer"))}">${esc(text)}</textarea></label>${no ? noticeHtml(t, { level: "error", text: t(no === "contact_details" ? "mk_no_contact" : "mk_need"), field: "msAnswer", how: t(no === "contact_details" ? "mk_no_contact_how" : "mko_q_short") }) : ""}<div class="ms-acts">${this.btn(o, `tell:${q.id}`, "mko_q_publish", true)}</div>`;
      return `<section class="card"><h2>${esc(q.item)}</h2><blockquote class="ms-said" dir="auto">${esc(q.text)}</blockquote>${q.others ? `<p class="sub">${esc(t("mkd_q_others", { n: o.num(q.others) }))}</p>` : ""}${q.answer !== null ? `<p>${esc(t("mk_v_answer", { text: q.answer }))}</p>` : mine ? `<div data-form>${form}</div>` : `<div class="ms-acts">${this.btn(o, `take:${q.id}`, "mkd_answer_it", true)}</div>`}</section>`; }).join("")}<h2 class="ms-h">${esc(t("mk_reviews"))}</h2>`;
  }
  private reviews(o: MsLook): string {
    const { t, esc } = o; if (!this.d.reviews.length) return this.empty(o, "mkd_none_reviews");
    return this.d.reviews.map((r) => {
      const mine = this.open === r.id, text = this.answers[r.id] ?? "", no = mkReviewProblem(1, text.trim());
      const form = `<label class="ms-field" for="msAnswer"><span>${esc(t("mkd_answer"))}</span><textarea class="text" id="msAnswer" data-must rows="3" maxlength="${MARKET.reviews.longest_text}" data-in="ms:text" data-draft="market:answer:${esc(r.id)}" placeholder="${esc(t("hint_answer"))}">${esc(text)}</textarea></label>${this.tried && !text.trim() ? noticeHtml(t, { level: "error", text: t("mk_need"), field: "msAnswer", how: t("mkd_type_answer") }) : this.tried && no ? noticeHtml(t, { level: "error", text: t("mk_no_contact"), field: "msAnswer", how: t("mk_no_contact_how") }) : ""}<div class="ms-acts">${this.btn(o, `say:${r.id}`, "mkd_send_answer", true)}</div><p>${esc(t("mkd_rev_once"))}</p>`;
      return `<section class="card"><h2>${esc(r.item)}</h2><p>${esc(t("mk_out_of", { stars: o.num(r.stars) }))}${r.pictures ? ` · ${esc(t("mkd_pics", { n: o.num(r.pictures) }))}` : ""}</p>${r.text ? `<blockquote class="ms-said" dir="auto">${esc(r.text)}</blockquote>` : ""}${r.answer ? `<p>${esc(t("mk_v_answer", { text: r.answer }))}</p>` : mine ? `<div data-form>${form}</div>` : `<div class="ms-acts">${this.btn(o, `take:${r.id}`, "mkd_answer_it")}</div>`}</section>`;
    }).join("");
  }
  private rows(o: MsLook, x: MsItem): { head: string; text: string; cell?: DocCell; note?: string }[] {
    const { t } = o, few = t("mkd_few", { n: o.num(MARKET.seller_figures.smallest) });      // the cloud never sends a count that is too small
    const moved = (c: number | null): string => (c === null ? "" : c === 0 ? t("mkd_same") : t(c > 0 ? "mkd_up" : "mkd_down", { n: o.num(Math.abs(c)) })), per = x.perHundred;
    return [{ head: t("mkd_seen"), text: x.seen === null ? few : o.num(x.seen), note: moved(x.seenChange) }, { head: t("mkd_orders"), text: o.num(x.orders), note: moved(x.ordersChange) }, { head: t("mkd_per100"), text: per === null ? "–" : o.num(per / 10, 1) },
      { head: t("mkd_money"), text: o.money(x.money, x.currency), cell: { text: o.money(x.money, x.currency), minor: x.money, decimals: o.decimals } }, { head: t("mk_reviews"), text: x.stars === null ? o.num(x.reviews) : `${o.num(x.reviews)} · ${t("mk_out_of", { stars: o.num(x.stars / 10, 1) })}` }, ...(x.priceWas === null ? [] : [{ head: t("mk_price"), text: o.money(x.price, x.currency), note: t("mkd_price_was", { price: o.money(x.priceWas, x.currency) }) }])];
  }
  /** What could help this item, in words; it changes nothing by itself. */
  private help(o: MsLook, x: MsItem): string {
    const { t, esc } = o; return x.coach?.length ? `<h3 class="ms-helph">${esc(t("mkd_coach"))}</h3><ul class="ms-help">${x.coach.map((c) => `<li>${esc(c.kind === "problem" ? t("mkd_c_problem", { n: o.num(c.n ?? 0), what: t(MS_KIND[c.what ?? ""] ?? "mkd_problems") }) : t(MS_HELP[c.kind] ?? "mkd_coach"))}</li>`).join("")}</ul>` : "";
  }
  private figures(o: MsLook): string {
    const { t, esc } = o, few = o.num(MARKET.seller_figures.smallest);
    const words = this.d.words.length ? `<ul class="ms-lines" data-order="fixed" data-why="most_used">${this.d.words.map((w) => `<li class="kv"><span dir="auto">${esc(w.word)}</span><strong>${esc(t("mkd_visits", { n: o.num(w.visits) }))}</strong></li>`).join("")}</ul>` : "";
    const items = this.d.items.map((x) => `<section class="card"><h2>${esc(x.name)}</h2><dl class="ms-fig">${this.rows(o, x).map((r) => `<div class="kv"><dt>${esc(r.head)}</dt><dd><strong>${esc(r.text)}</strong>${r.note ? `<span class="sub">${esc(r.note)}</span>` : ""}</dd></div>`).join("")}</dl>${this.help(o, x)}</section>`).join(""), add = (this.d.addWords ?? []).map((w) => `<p dir="auto">${esc(t("mkd_c_word", { word: w }))}</p>`).join("");
    const doing = this.d.standing.map((x) => `<div class="kv"><dt>${esc(t(MS_DOING[x.kind][0]))}</dt><dd><strong>${esc(x.n === null ? t("mkd_s_few") : t("mkd_s_of", { n: o.num(x.n), m: o.num(x.of!) }))}</strong>${x.n ? `<span class="sub">${esc(t(MS_DOING[x.kind][1]))}</span>` : ""}</dd></div>`).join("");
    return `<p class="sub">${esc(t("mkd_fig_days", { n: o.num(MARKET.seller_figures.days) }))}</p><section class="card"><h2>${esc(t("mkd_s_doing"))}</h2><dl class="ms-fig">${doing}</dl></section><section class="card"><h2>${esc(t("mkd_looked"))}</h2>${words}<p>${esc(t("mkd_words_few", { n: few }))}</p>${add}</section>${items || this.empty(o, "sf_no_offers")}${items ? outputsHtml(t, esc, "ms:out", "ghost") : ""}`;
  }
  /** The figures as a file: the same rows as the page, never more. */
  private doc(o: MsLook): OutDoc {
    const { t } = o, all = this.d.items.map((x) => this.rows(o, x)), heads = [...new Set(all.flatMap((r) => r.map((c) => c.head)))];
    return { title: t("mkd_figures"), about: [t("mkd_fig_days", { n: o.num(MARKET.seller_figures.days) })], lang: o.lang, dir: o.dir, file: "shop-figures", sections: [{ heading: t("mkd_orders"), table: { head: [t("mk_which"), ...heads], rows: this.d.items.map((x, i) => [x.name, ...heads.map((h): DocCell => { const c = all[i]!.find((y) => y.head === h); return c?.cell ?? c?.text ?? ""; })]) } }, { heading: t("mkd_looked"), table: { head: [t("mkd_looked"), t("mkd_seen")], rows: this.d.words.map((w) => [w.word, o.num(w.visits)]) } }] };
  }

  /** Every order on the page as a file. */
  private ordersDoc(o: MsLook): OutDoc {
    const { t } = o; return { title: t("mkd_orders"), about: [], lang: o.lang, dir: o.dir, file: "orders", sections: [{ heading: t("mkd_orders"), table: { head: [t("tx_f_code"), t("trk_placed"), t("mkd_o_name"), t("mk_price")], rows: this.d.orders.map((x): DocCell[] => [x.code, `${o.clock(x.at)} · ${t(MS_STEP[x.step])}`, x.lines.map((l) => `${l.name} × ${o.num(l.qty)}`).join(", "), { text: o.money(x.total, x.currency), minor: x.total, decimals: o.decimals }]) } }] };
  }
  /** What goes in the parcel: the order's code and the items; never who ordered or where it goes, and no price in a gift. */
  slip(x: MsOrder, o: MsLook): OutDoc {
    const { t } = o, gift = !!x.wish?.gift;
    return { title: t("mkd_s_slip"), about: [x.code, ...(gift ? [t("mkd_s_gift"), ...(x.wish!.gift!.words ? [x.wish!.gift!.words] : [])] : [])], lang: o.lang, dir: o.dir, file: `slip-${x.code}`, code: { svg: qrSvg(`https://shop.lynkomni.com/track/${x.code}`, x.code, o.esc), label: x.code, address: `shop.lynkomni.com/track/${x.code}` },
      sections: [{ heading: "", table: { head: [t("mkd_o_name"), t("mkd_s_qty"), ...(gift ? [] : [t("mk_price")])], rows: x.lines.map((l): DocCell[] => [l.name, o.num(l.qty), ...(gift ? [] : [{ text: o.money(l.price * l.qty, x.currency), minor: l.price * l.qty, decimals: o.decimals }])]) } }] };
  }

  /** What a tap does (act without its "ms:"); an ask is the host's to send. */
  act(act: string, o: MsLook): MsAsk | null {
    const [what = "", id = "", more = ""] = act.split(":"); this.told = null;
    const send = (a: MsAsk): MsAsk | null => (o.online ? a : null);
    if (what === "b") return this.B.act(act.slice(2), o);
    if (what === "i") return this.I.act(act.slice(2), o);
    if (what === "a") return this.A.act(act.slice(2), o);
    if (what === "o") return this.O.act(act.slice(2), o);
    if (what === "t") return this.T.act(act.slice(2), this.day(o));
    if (what === "f") return this.F.act(act.slice(2), o);
    switch (what) {
      case "tab": this.show((MS_TABS as readonly string[]).includes(id) ? id as MsTab : "orders"); return null;
      case "open": case "take": this.clear(); this.open = id; return null;
      case "ask": this.clear(); this.asking = "order"; return null;
      case "retask": this.clear(); this.asking = id; return null;
      case "never": this.clear(); return null;
      case "why": this.reason = id; return null;
      case "in": this.minutes = Number(id); return null;
      case "later": this.clear(); this.newTime = true; return null;
      case "payout": this.payout = this.payout === id ? "" : id; return null;
      case "slip": { const x = this.d.orders.find((y) => y.id === id); if (x) deliverOutput(this.slip(x, o), "print"); return null; }
      case "list": deliverOutput(this.ordersDoc(o), id as OutputKind); return null;
      case "time": { const a: MsAsk = { what: "time", id: this.open, minutes: this.minutes }; if (o.online) this.clear(); return send(a); }
      case "out": if (id === "print" || id === "pdf" || id === "docx" || id === "xlsx" || id === "csv") { deliverOutput(this.doc(o), id as OutputKind); return null; } this.outcome = id; return null;
      case "do": {
        const x = this.d.orders.find((y) => y.id === this.open), to = id as MkShopAct; if (!x || !mkShopNext(x.step, x.way).includes(to)) return null;
        this.tried = true;
        if ((to === "refused" || to === "failed") && !this.reason) return null;
        if (to === "hand_over" && x.rules?.idCheck && !this.R.sawId) { this.R.tried = true; return null; }
        if (to === "hand_over" && this.code.length < MARKET.orders.code.digits) return null;
        const a: MsAsk = { what: "order", id: x.id, to, ...(to === "refused" || to === "failed" ? { reason: this.reason } : {}), ...(to === "hand_over" ? { code: this.code } : {}), ...(to === "accepted" ? { minutes: this.minutes || this.d.readyIn || MARKET.orders.ready_in.first } : {}) }; if (o.online) this.clear(); return send(a);
      }
      case "answer": {
        const p = this.d.problems.find((y) => y.id === id); this.tried = true; if (!p || !this.outcome) return null;
        const n = this.outcome === "part" ? o.parse(this.amount) : this.outcome === "all" ? p.most : 0; if (n === null || (this.outcome === "part" && (n < 1 || n > p.most))) return null;
        const outcome = this.outcome === "all" || this.outcome === "part" ? "refund" : this.outcome; if (o.online) { this.clear(); this.open = ""; } return send({ what: "problem", id, outcome, amount: n });
      }
      case "ret": this.tried = true; if (more === "refused" && !this.reason) return null; { const a: MsAsk = { what: "return", id, to: more, ...(more === "refused" ? { reason: this.reason } : {}) }; if (o.online) this.clear(); return send(a); }
      case "say": { const text = (this.answers[id] ?? "").trim(); this.tried = true; if (!text || mkReviewProblem(1, text)) return null; if (o.online) { this.clear(); this.open = ""; delete this.answers[id]; } return send({ what: "review", id, text }); }
      case "tell": { const text = (this.answers[id] ?? "").trim(); this.tried = true; if (mtWordsProblem(text, "answer")) return null; if (o.online) { this.clear(); this.open = ""; delete this.answers[id]; } return send({ what: "question", id, text }); }
      case "id": this.R.sawId = !this.R.sawId; return null;
      case "made": return send({ what: "made", id: this.open });
      case "weigh": { const n = this.R.weight(id); return n === null ? null : send({ what: "weigh", id: this.open, line: id, milli: n }); }
      case "refund": case "back": return send({ what, id });
      default: return null;
    }
  }
  /** Typing keeps what is typed and never redraws; true only for a choice in a list. */
  input(field: string, value: string): boolean {
    if (field.startsWith("b-")) return this.B.input(field.slice(2), value);
    if (field.startsWith("i:")) return this.I.input(field.slice(2), value);
    if (field.startsWith("a:")) return this.A.input(field.slice(2), value);
    if (field.startsWith("t:")) return this.T.input(field.slice(2), value);
    if (field.startsWith("f:")) return this.F.input(field.slice(2), value);
    if (field.startsWith("o:")) { this.O.input(field.slice(2), value); return false; }
    if (field.startsWith("w-")) { this.R.input(field.slice(2), value); return false; }
    if (field === "code") this.code = value.replace(/\D/g, "").slice(0, MARKET.orders.code.digits);
    if (field === "amount") this.amount = value.slice(0, 20);
    if (field === "text") this.answers[this.open] = value;
    return false;
  }
}
