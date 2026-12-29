/** The selling part every LynkPOS screen shares, on the one basket (ts/src/tillcart.ts): what the offers gave, the age check, stopped
 *  goods, holding a basket and going on with it, a discount code, a discount by hand with a second person's own PIN, and giving goods
 *  back at what they really cost. Words: web/pos (prefix tp_); acts tp:…; typing data-tp; styles web/shell/till.css. No page draws its own. */
import { staffPicker, type StaffLock } from "./devicekit.js";
import { noticeHtml } from "./errorbox.js";
import type { LiveSelf } from "./selflive.js";
import type { GePic, LiveGoodEye } from "./goodeye.js";
import { sfDeskHtml, sfTeachHtml } from "./selfview.js";
import { pinPad } from "./signin.js";
import { TILL_RULES } from "./till.generated.js";
import type { TcItem, TillCart } from "./tillcart.js";
import type { TsUi } from "./tillsell.js";
import { TillSell } from "./tillsell.js";
import type { TsHost } from "./tillsell.js";
import { TillDay, TY_VIEWS } from "./tillday.js";
import type { TyHost, TyUi } from "./tillday.js";
import { TC_VIEWS, TillClub } from "./tillclub.js";
import type { TcHost } from "./tillclub.js";
import { TillShop, TV_VIEWS } from "./tillshop.js";
import type { TvHost } from "./tillshop.js";
import { TillPics } from "./tillpics.js";
import type { TwHost } from "./tillpics.js";
import type { TillOrders } from "./tillorders.js";
import type { LiveTill, TlRes, TlSale } from "./tilllive.js";

type TpT = (k: string, v?: Record<string, string | number>) => string;
export interface TpHost extends TsHost, TyHost, TcHost, TvHost { t: TpT; /** Pictures of the goods, on a device that can choose or take one. */ pics?: TwHost; /** Orders from the online shop, on a device that has no page of its own for them. */ online?: (u: TyUi) => TillOrders; /** Nothing is left to pay: the device records the sale and goes on to its receipt. */ nothing?: () => void; /** Says something in the device's own short message. */ tell?: (text: string) => void; icon: (id: string) => string; money: (n: number) => string; name: (sku: string) => string; staff: StaffLock; who: () => string; now: () => number; clock: (at: number) => string; /** A day as this device writes it. */ day?: (at: number) => string; decimals: () => number; /** Digits of any script as 0 to 9. */ digits: (s: string) => string; /** This device types amounts on its own number keys, in the smallest unit, as its cash step does. */ keys?: boolean; /** False on a screen without letters: a code cannot be typed there. */ letters?: () => boolean; buttons?: () => { primary: string; ghost: string; link: string };
  /** Store credit was given for goods without a receipt, or used on this sale; its code is digits only. */
  code?: () => string; gaveCredit?: (code: string, amount: number, sku: string, qty: number, why: string) => void; usedCredit?: (code: string, amount: number) => void;
  /** Paying in parts: cash came in for goods kept here; all is paid and they are handed over, or the money went back. */
  later?: { took: (sale: string, amount: number) => void; ended: (sale: string, how: "done" | "back", amount: number) => void };
  /** The shop's other tills, while the network is there: a basket held at one of them goes on here, and is gone there. */ tills?: () => readonly { n: number; till: LiveTill }[];
  /** The shop's self-checkouts, while the network is there: who waits for a member of staff is answered here. */ selfs?: () => readonly { n: number; self: LiveSelf }[]; /** The camera above the scale of the self-checkouts, taught by staff: a picture of the goods in front of this device's camera now, and the camera's own part of the step. */ eye?: { eye: LiveGoodEye; look: (sku: string) => GePic | null; html?: () => string }; /** Grams as this device writes them. */ weight?: (grams: number) => string;
  /** What the drawer holds, and cash that went to the safe, out or in. */
  drawer?: { cash: () => number; moved: (kind: "in" | "out" | "safe", amount: number, why: string) => void; /** This device opens no shift by hand. */ auto?: boolean };
  /** The goods came back: the device writes its own event and puts the piece on the shelf again when it is still good. */ gaveBack?: (sale: string, sku: string, qty: number, amount: number, why: string) => void }
export const TP_CUTS = [500, 1000, 1500, 2000, 3000, 5000] as const, TP_WHYS = ["damaged", "wrong_price", "other"] as const, TP_BACKS = ["damaged", "wrong_item", "wrong_price"] as const;
export const TP_DAYS = [14, 30, 60, 90] as const, TP_MOVES = ["safe", "out", "in", "open"] as const, TP_CASH_WHYS = ["buy", "change", "other"] as const, TP_DIFFS = ["miscount", "forgot", "other"] as const;
export type TpView = "" | "more" | "check" | "held" | "cut" | "code" | "back" | "yes" | "nopaper" | "credit" | "later" | "keep" | "pays" | "drawer" | "diff" | "self" | "find" | "any" | "line1" | "note" | "buyer" | "tiles" | "tipown" | "pick" | "how" | "notax" | "swap" | "sales" | "holdname" | "outs" | "newbuyer" | "item" | "itemform" | "gift" | "club" | "orders" | "free" | "price" | "cancel" | "empties" | "seller" | "foreign" | "company";
const TP_FREE = [["waited", "tb_f_waited"], ["wrong", "tb_f_wrong"], ["gift", "tb_f_gift"], ["other", "tb_f_other"]] as const;
const TP_SELL: Partial<Record<TpView, string>> = { find: "tp_find", any: "tp_any", line1: "tp_qty", note: "tp_note", buyer: "tp_buyer", tiles: "tp_tiles", tipown: "tip" };
const tpEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A code in groups of five, as people read it. */
export const tpCode = (c: string): string => c.replace(/(\d{5})(?=\d)/g, "$1 ");

export class TillPart {
  view: TpView = ""; note: { ok: boolean; text: string } | null = null; private line = ""; private bp = 1000; private why = ""; private typed = ""; private sale = ""; private boss = ""; private pin = ""; private next: ((yes?: string) => TlRes) | null = null; private from: TpView = ""; private done = ""; private part = ""; private on = false; private fixed = 0;
  private sum = ""; private pick = ""; private days = 30; private move: (typeof TP_MOVES)[number] = "safe";
  /** Finding, any amount, how many, notes, the customer, first tiles and tips. */
  readonly sell: TillSell;
  /** Sizes, how goods go out, no tax, swaps, past sales, names, sold out, new customers and items. */
  readonly day_: TillDay;
  /** Gift cards and the shop's points. */
  readonly club: TillClub;
  /** Another price, cancelling, empties, who sold it, other currencies and company invoices. */
  readonly shop: TillShop;
  /** Pictures of the goods; null on a device without them. */
  readonly pics: TillPics | null;
  /** Orders from the online shop. */
  readonly online: TillOrders | null;
  constructor(readonly cart: TillCart, private readonly h: TpHost) { cart.label = (x) => h.name(x); const ui = { t: (k: string, v?: Record<string, string | number>) => h.t(k, v), money: (n: number) => h.money(n), name: (x: string) => h.name(x), digits: (x: string) => h.digits(x), icon: (x: string) => h.icon(x), letters: () => h.letters?.() !== false, btn: (a: string, w: string, k?: "primary" | "ghost" | "link", o?: string, n?: string) => this.btn(a, w, k, o, n), chips: (a: string, l: readonly (readonly [string, string])[], o: string) => this.chips(a, l, o), sum: (w: string, e: number) => this.sumHtml(w, e), typed: () => this.typedSum() } satisfies TsUi; this.sell = new TillSell(cart, h, ui); const more: TyUi = { ...ui, who: () => h.who(), clock: (x) => h.clock(x), ask: (r, d, v) => this.ask(r, d, v), code: () => h.code?.() ?? "", gaveCredit: (...x) => h.gaveCredit?.(...x), pics: () => this.pics }; this.pics = h.pics ? new TillPics(ui.t, (a, w) => this.btn(a, w), h.pics, (run) => { this.stays = true; this.ask((yes) => { const w = cart.till.mayChange(h.who(), yes); if (w.ok) run(); return w; }, "tp_ok_held"); }) : null; this.shop = new TillShop(cart, h, more, (n) => { const D = this.day_, code = D.credit?.code ?? more.code(); cart.till.stored[code] = (cart.till.stored[code] ?? 0) + n; D.credit = { code, left: (D.credit?.left ?? 0) + n }; more.gaveCredit(code, n, "", 0, "damaged"); }); this.day_ = new TillDay(cart, h, more, (x) => this.shop.saleHtml(x)); this.club = new TillClub(cart, h, more); this.online = h.online?.(more) ?? null; }
  private t: TpT = (k, v) => this.h.t(k, v);
  private cls(): { primary: string; ghost: string; link: string } { return this.h.buttons?.() ?? { primary: "primary", ghost: "", link: "link" }; }
  private btn(act: string, word: string, kind: "primary" | "ghost" | "link" = "ghost", off = "", name = ""): string { const c = this.cls()[kind]; return `<button type="button"${c ? ` class="${c}"` : ""} data-act="tp:${tpEsc(act)}"${off ? ` disabled data-why="${tpEsc(this.t(off))}"` : ""}${name ? ` aria-label="${tpEsc(`${word}: ${name}`)}"` : ""}>${tpEsc(word)}</button>`; }
  private chips(act: string, list: readonly (readonly [string, string])[], on: string): string { return `<div class="tp-chips">${list.map(([k, w]) => `<button type="button" class="tp-chip" data-act="tp:${act}:${k}" aria-pressed="${k === on}">${tpEsc(w)}</button>`).join("")}</div>`; }
  private say(): string { return this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("fd_ask_manager") }) : ""; }
  private whyText(w: string | undefined): string { return this.t(`tp_why_${(w ?? "tl_why_state").replace("tl_why_", "")}`); }
  /** Why the basket refused the last thing, in words; "" when nothing was refused. */
  refused(): string { return this.cart.why ? this.whyText(this.cart.why) : ""; }
  /** Nothing is paid while this shows a reason. */
  blocked(): boolean { return this.cart.age() > 0 || this.cart.stopped().length > 0; }
  /** A tile was pressed: true when the item asks for its size or kind first. */
  tap(p: TcItem, qty = 1000): boolean { if (!this.day_.tap(p, qty)) return false; this.view = "pick"; this.note = null; return true; }
  /** Leaves every step (Lock, a new sale, another person). */
  shut(): void { this.view = ""; this.note = null; this.pin = ""; this.boss = ""; this.next = null; this.why = ""; this.typed = ""; this.sale = ""; this.part = ""; this.fixed = 0; this.sum = ""; this.pick = ""; this.sell.shut(); this.day_.shut(); this.club.shut(); this.shop.shut(); this.online?.shut(); }

  /** Under the lines of the basket: what the offers gave. */
  basketHtml(): string {
    const C = this.cart, offers = C.offers(), W = C.worked(), S = C.sale(), house = (W?.lines ?? []).reduce((n, l) => n + (S?.lines.find((x) => x.id === l.id)?.hand_bp === 10_000 ? l.hand : 0), 0), cut = (W?.hand ?? 0) - house;
    return this.sell.saidHtml() + this.club.saidHtml() + this.shop.saidHtml() + this.day_.saidHtml() + (offers.length || cut || house ? `<ul class="tp-gave" aria-label="${tpEsc(this.t("tp_offers"))}">${offers.map(([n, x]) => `<li><span>${tpEsc(this.club.nameOf(n) ?? this.h.name(n))}</span><span>${tpEsc(this.h.money(-x))}</span></li>`).join("")}${house ? `<li><span>${tpEsc(this.t("tb_house"))}</span><span>${tpEsc(this.h.money(-house))}</span></li>` : ""}${cut ? `<li><span>${tpEsc(this.t("tp_discount"))}</span><span>${tpEsc(this.h.money(-cut))}</span></li>` : ""}</ul>` : "");
  }
  private others(): { n: number; till: LiveTill }[] { return [...(this.h.tills?.() ?? []), ...(this.h.selfs?.() ?? []).map((x) => ({ n: x.n, till: x.self.till }))]; }
  private heldAll(): number { return this.cart.till.held().length + this.others().reduce((n, x) => n + x.till.held().length, 0); }
  /** How many shoppers at a self-checkout wait for a member of staff. */
  waits(): number { return (this.h.selfs?.() ?? []).reduce((n, x) => n + x.self.helps.filter((q) => q.state === "waiting").length, 0); }
  /** The button beside Charge: holding, held baskets (their number shows), discounts, codes and giving back. */
  moreHtml(cls: string): string { const h = this.heldAll(), w = this.waits(), o = (this.online?.waits() ?? 0), n = h + w + o, says = [h ? `${this.t("tp_held")}: ${h}` : "", w ? `${this.t("slf_desk")}: ${w}` : "", o ? `${this.t("tp_orders")}: ${o}` : ""].filter(Boolean).join(", "); return `<button type="button" class="tp-dots ${cls}${o ? " tp-ring" : ""}" data-act="tp:open:more" aria-label="${tpEsc(this.t("tp_more"))}${n ? ` (${tpEsc(says)})` : ""}">${this.h.icon("ui-menu")}${n ? `<span class="tp-n" aria-hidden="true">${n}</span>` : ""}</button>`; }
  /** What just happened, for the device's own toast (read once); "" when a step shows it itself. */
  said(): string { if (this.view || !this.note) return ""; const x = this.note.text; this.note = null; return x; }
  /** Before anything is paid: true when nothing waits. A buyer's age or a stopped item opens its own step first. */
  ready(): boolean { if (!this.blocked()) { const s0 = this.cart.sale(); if (s0?.state === "open" && s0.lines.length && this.cart.due() === 0 && this.h.nothing) { if (this.cart.till.nothing(s0.id).ok) this.h.nothing(); return false; } const w = this.day_.swapPays(); if (!w) return true; const r = this.cart.till.pay(this.cart.id, "store_credit", w.amount, { card: w.code }); if (!r.ok) return true; const more = this.cart.till.stored[w.code] ?? 0; const left = more > 0 ? this.t("tp_ok_credit", { x: this.h.money(more), c: tpCode(w.code) }) : ""; this.h.usedCredit?.(w.code, w.amount); if (left) this.h.tell?.(left); return false; } this.view = "check"; this.note = null; return false; }
  /** The check is done and the sale goes on to the payment by itself (read once). */
  goesOn(): boolean { const g = this.on; this.on = false; return g; }
  /** A step of its own, in the place of the basket; "" when none is open. */
  html(): string {
    const v = this.view; if (!v) return ""; const C = this.cart, head = (word: string): string => `<div class="tp-head">${this.btn(v === "yes" ? "no" : "close", this.t("tp_back"), "link")}<h2>${tpEsc(this.t(word))}</h2></div>`;
    if (v === "yes") return this.yesHtml(head("tp_second")); if (TY_VIEWS[v]) return `<div class="tp-step">${head(TY_VIEWS[v]!)}${this.say()}${this.day_.html(v)}</div>`; if (TC_VIEWS[v]) return `<div class="tp-step">${head(TC_VIEWS[v]!)}${this.say()}${this.club.html(v)}</div>`; if (v === "orders") return `<div class="tp-step">${head("tp_orders")}${this.say()}${(this.online?.html() ?? "")}</div>`; if (TV_VIEWS[v]) return `<div class="tp-step">${head(TV_VIEWS[v]!)}${this.say()}${this.shop.html(v, this.line)}</div>`; if (v === "free") return this.freeHtml(head); if (TP_SELL[v]) return `<div class="tp-step">${head(TP_SELL[v]!)}${this.say()}${this.sell.html(v, this.line)}</div>`;
    if (v === "more") { const has = !!C.sale()?.lines.length, held = this.heldAll(); return `<div class="tp-step">${head("tp_more")}<div class="tp-menu">${has ? this.btn(this.h.letters?.() === false ? "hold" : "open:holdname", this.t("tp_hold")) + this.btn("open:cut", this.t("tp_discount")) + (this.h.letters?.() === false ? "" : this.btn("open:code", this.t("tp_code"))) + (this.h.later ? this.btn("open:later", this.t("tp_later")) : "") : ""}${this.sell.menuHtml(true)}${this.club.menuHtml(true)}${this.shop.menuHtml(true)}${this.day_.menuHtml(true)}</div>${has ? `<hr class="tp-line">` : ""}<div class="tp-menu">${this.online?.menuHtml() ?? ""}${this.club.menuHtml(false)}${this.shop.menuHtml(false)}${this.sell.menuHtml(false)}${this.day_.menuHtml(false)}${this.btn("open:held", `${this.t("tp_held")}${held ? ` (${held})` : ""}`)}${this.h.selfs ? this.btn("open:self", `${this.t("slf_desk")}${this.waits() ? ` (${this.waits()})` : ""}`) : ""}${this.btn("open:back", this.t("tp_give_back"))}${this.h.later ? this.btn("open:keep", `${this.t("tp_later_list")}${this.laybys().length ? ` (${this.laybys().length})` : ""}`) : ""}${this.h.drawer ? this.btn("open:drawer", this.t("tp_drawer")) : ""}</div></div>`; }
    if (v === "check") { const age = C.age(); return `<div class="tp-step">${head("tp_check")}${C.stopped().map((x) => noticeHtml(this.t, { level: "error", text: `${this.h.name(x)}: ${this.t("tp_why_stopped")}`, fix: { act: `tp:out:${x}`, label: this.t("tp_take_out") } })).join("")}${age ? `${noticeHtml(this.t, { level: "warning", text: this.t("tp_age", { n: age }), how: this.t("tp_age_how") })}<div class="tp-menu">${this.btn("age:looked_older", this.t("tp_age_looks"))}${this.btn("age:id_seen", this.t("tp_age_id"))}${this.btn("age:refused", this.t("tp_age_no"))}</div>` : ""}</div>`; }
    if (v === "held") {
      const row = (T: LiveTill, s: TlSale, act: string, at: string): string => `<li><span>${s.held_name ? `<strong>${tpEsc(s.held_name)}</strong><br>` : ""}<strong>${tpEsc(this.h.money(T.total(s.id).total))}</strong> · ${tpEsc(this.h.clock(s.held_at! * 1000))}${at ? ` · ${tpEsc(at)}` : ""}<br><small>${tpEsc(s.lines.map((l) => `${this.h.name(l.sku)} × ${l.qty / 1000}`).join(", "))}</small></span>${this.btn(act, this.t("tp_go_on"), "ghost", "", this.h.clock(s.held_at! * 1000))}</li>`;
      const L = [...C.till.held().map((s) => row(C.till, s, `fetch:${s.id}`, "")), ...this.others().flatMap((x) => x.till.held().map((s) => row(x.till, s, `bring:${x.n}:${s.id}`, this.t("ppl_counter_n", { n: x.n }))))];
      return `<div class="tp-step">${head("tp_held")}${this.say()}${L.length ? `<ul class="tp-list">${L.join("")}</ul>` : `<p class="tp-note">${tpEsc(this.t("tp_none_held"))}</p>`}</div>`;
    }
    if (v === "self") return `<div class="tp-step">${head("slf_desk")}${this.say()}${sfDeskHtml(this.h.selfs?.() ?? [], { t: this.t, money: this.h.money, weight: (g) => this.weight(g), name: this.h.name }, { primary: this.cls().primary, ghost: this.cls().ghost })}${this.h.eye && this.h.selfs?.().length ? sfTeachHtml(this.h.eye.eye, this.h.selfs()[0]!.self.loose(), { t: this.t, name: this.h.name }, this.cls(), this.h.eye.html?.() ?? "") : ""}</div>`;
    if (v === "code") return `<div class="tp-step">${head("tp_code")}${this.say()}<label class="tp-field"><span>${tpEsc(this.t("tp_code"))}</span><input id="tpCode" data-tp="code" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${tpEsc(this.typed)}" aria-label="${tpEsc(this.t("tp_code"))}" placeholder="SAVE10"></label><div class="tp-row">${this.btn("usecode", this.t("tp_use_code"), "primary")}</div></div>`;
    if (v === "cut") {
      const s = C.sale(); if (!s?.lines.length) return ""; const on = s.lines.some((l) => l.id === this.line) ? this.line : (this.line = s.lines[0]!.id), l = s.lines.find((x) => x.id === on)!, p = this.h.staff.find(this.h.who()), most = C.till.discountLimit((["manager", "owner"].includes(p?.role ?? "") ? p!.role : "cashier") as "cashier");
      return `<div class="tp-step">${head("tp_discount")}${this.say()}${s.lines.length > 1 ? this.chips("line", s.lines.map((x) => [x.id, this.h.name(x.sku)] as const), on) : `<p><strong>${tpEsc(this.h.name(l.sku))}</strong></p>`}${this.chips("bp", TP_CUTS.map((b) => [String(b), `${b / 100}%`] as const), String(this.bp))}<p class="tp-label">${tpEsc(this.t("tp_reason"))}</p>${this.chips("why", TP_WHYS.map((w) => [w, this.t(`tp_r_${w}`)] as const), this.why)}
        ${this.bp > most ? `<p class="tp-note">${tpEsc(this.t("tp_why_manager"))}</p>` : ""}<div class="tp-row">${this.btn("give", this.t("tp_give"), "primary", this.why ? "" : "tp_why_reason")}</div></div>`;
    }
    if (v !== "back") return this.moreStep(v, head); const s = this.sale ? C.till.sale(this.sale) : null;
    if (!s) { const L = C.till.sales.filter((x) => x.state === "done" && !x.practice).slice(-12).reverse(); return `<div class="tp-step">${head("tp_give_back")}${this.say()}${L.length ? `<ul class="tp-list">${L.map((x) => `<li><span><strong>${tpEsc(this.h.money(x.total!.total))}</strong> · ${tpEsc(this.h.clock(x.day! * 1000))}<br><small>${tpEsc(x.lines.map((l) => `${this.h.name(l.sku)} × ${l.qty / 1000}`).join(", "))}</small></span>${this.btn(`sale:${x.id}`, this.t("tp_open"), "ghost", "", this.h.clock(x.day! * 1000))}</li>`).join("")}</ul>` : `<p class="tp-note">${tpEsc(this.t("tp_no_sales"))}</p>`}${this.h.gaveCredit ? `<div class="tp-row">${this.btn("open:nopaper", this.t("tp_no_paper"))}</div>` : ""}</div>`; }
    return `<div class="tp-step">${head("tp_give_back")}${this.say()}<p class="tp-note">${tpEsc(this.t("tp_back_rule"))}</p><p class="tp-label">${tpEsc(this.t("tp_reason"))}</p>${this.chips("why", TP_BACKS.map((w) => [w, this.t(`tp_r_${w}`)] as const), this.why)}<ul class="tp-list">${s.lines.map((l) => { const left = l.qty - (s.back[l.id] ?? 0); return `<li><span>${tpEsc(this.h.name(l.sku))} × ${left / 1000}</span>${left > 0 ? this.btn(`take:${l.id}`, this.t("tp_take_back"), "ghost", this.why ? "" : "tp_why_reason", this.h.name(l.sku)) : `<span class="tp-note">${tpEsc(this.t("tp_all_back"))}</span>`}</li>`; }).join("")}</ul></div>`;
  }
  private weight(g: number): string { return this.h.weight?.(g) ?? `${g} g`; }
  /** A line on the house: why, then a manager's own PIN. */
  private freeHtml(head: (word: string) => string): string { const l = this.cart.sale()?.lines.find((x) => x.id === this.line); return `<div class="tp-step">${head("tb_house")}${this.say()}${l ? `<p><strong>${tpEsc(this.h.name(l.sku))}</strong></p>` : ""}<p class="tp-note">${tpEsc(this.t("tb_house_rule"))}</p>${this.chips("why", TP_FREE.map(([w, k]) => [w, this.t(k)] as const), this.why)}<div class="tp-row">${this.btn("freeok", this.t("tb_house"), "primary", this.why ? "" : "tp_why_reason")}</div></div>`; }

  // ---- without a receipt, store credit, paying in parts, and the cash drawer ----------------------------------------------------------
  /** An amount typed on this step: the device's own number keys, or a field. */
  private sumHtml(word: string, eg: number): string {
    const d = this.h.decimals(), w = tpEsc(this.t(word)); if (this.h.keys) return this.shown(w, this.h.money(this.sum ? Number(this.sum) : this.view === "pays" ? eg : 0));
    return `<label class="tp-field"><span>${w}</span><input id="tpSum" data-tp="sum" inputmode="decimal" autocomplete="off" value="${tpEsc(this.sum)}" aria-label="${w}" placeholder="${tpEsc(d ? (eg / 10 ** d).toFixed(d) : String(eg))}"></label>`;
  }
  private shown(word: string, x: string): string { return `<div class="tp-pay"><div class="tp-field"><span>${word}</span><output aria-live="polite">${tpEsc(x)}</output></div></div>`; }
  private laybys(): TlSale[] { return this.cart.till.sales.filter((s) => s.layby && s.state === "paying"); }
  private day(at: number): string { return this.h.day?.(at * 1000) ?? new Date(at * 1000).toISOString().slice(0, 10); }
  private moreStep(v: TpView, head: (word: string) => string): string {
    const C = this.cart, step = (word: string, body: string): string => `<div class="tp-step">${head(word)}${this.say()}${body}</div>`, label = (word: string): string => `<p class="tp-label">${tpEsc(this.t(word))}</p>`, note = (word: string): string => `<p class="tp-note">${tpEsc(this.t(word))}</p>`;
    const whys = (list: readonly string[]): string => label("tp_reason") + this.chips("why", list.map((w) => [w, this.t(`tp_r_${w}`)] as const), this.why);
    if (v === "nopaper") return step("tp_no_paper", `<p class="tp-note">${tpEsc(this.t("tp_no_paper_rule", { n: TILL_RULES.limits.no_receipt_days }))}</p>${this.chips("pick", C.goods().map((g) => [g.id, this.h.name(g.id)] as const), this.pick)}${whys(TP_BACKS)}<div class="tp-row">${this.btn("credit", this.t("tp_give_credit"), "primary", !this.pick ? "tp_why_item" : this.why ? "" : "tp_why_reason")}</div>`);
    if (v === "credit") { const w = tpEsc(this.t("tp_credit_code")); return step("tp_credit", `${this.h.keys ? this.shown(w, this.typed || "–") : `<label class="tp-field"><span>${w}</span><input id="tpCode" data-tp="code" inputmode="numeric" autocomplete="off" value="${tpEsc(this.typed)}" aria-label="${w}" placeholder="${tpEsc(this.t("tp_credit_eg"))}"></label>`}<div class="tp-row">${this.btn("usecredit", this.t("tp_credit_use"), "primary")}</div>`); }
    if (v === "later") return step("tp_later", `${note("tp_later_rule")}${this.sumHtml("tp_later_first", Math.ceil((C.worked()?.total ?? 0) / 4))}${label("tp_later_until")}${this.chips("days", TP_DAYS.map((n) => [String(n), this.day(this.h.now() + n * 86_400)] as const), String(this.days))}<div class="tp-row">${this.btn("keep", this.t("tp_later_keep"), "primary")}</div>`);
    if (v === "keep") { const L = this.laybys(); return step("tp_later_list", L.length ? `<ul class="tp-list">${L.map((s) => `<li><span><strong>${tpEsc(s.lines.map((l) => `${this.h.name(l.sku)}${l.qty === 1000 ? "" : ` ×${l.qty / 1000}`}`).join(", "))}</strong><br><small>${tpEsc(this.t("tp_left"))}: ${tpEsc(this.h.money(C.till.due(s.id)))} · ${tpEsc(s.layby!.until < this.h.now() ? this.t("tp_why_late") : this.day(s.layby!.until))}</small></span>${this.btn(`pays:${s.id}`, this.t("tp_open"))}</li>`).join("")}</ul>` : note("tp_no_sales")); }
    if (v === "pays") { const s = C.till.sale(this.sale); return step("tp_later_list", !s?.layby ? "" : `<ul class="tp-list">${s.lines.map((l) => `<li><span>${tpEsc(this.h.name(l.sku))}</span><span>${l.qty / 1000}</span></li>`).join("")}</ul><p class="tp-label">${tpEsc(this.t("tp_left"))}: ${tpEsc(this.h.money(C.till.due(s.id)))}</p>${this.sumHtml("tp_part", C.till.due(s.id))}<div class="tp-row">${this.btn("layin", this.t("tp_later_pay"), "primary")}${this.btn("layoff", this.t("tp_later_off"))}</div>`); }
    if (v === "diff") return step("tp_diff", `<p>${tpEsc(this.h.money(this.gap))}</p>${this.chips("why", TP_DIFFS.map((w) => [w, this.t(`tp_r_${w}`)] as const), this.why)}<div class="tp-row">${this.btn("closeit", this.t("tp_d_do"), "primary", this.why ? "" : "tp_why_reason")}</div>`);
    return step("tp_drawer", `${this.chips("move", TP_MOVES.map((m) => [m, this.t(`tp_d_${m}`)] as const), this.move)}${this.move === "open" ? "" : this.sumHtml("tp_part", 5000)}${this.move === "safe" ? "" : whys(TP_CASH_WHYS)}<div class="tp-row">${this.btn("moveit", this.t("tp_d_do"), "primary", this.move === "safe" || this.why ? "" : "tp_why_reason")}</div>`);
  }
  /** The drawer was counted: a larger difference needs a reason first, then the device closes it. True when it could close at once. */
  counted(diff: number, close: (why: string) => void): boolean { if (Math.abs(diff) <= this.cart.till.limit("count_reason_over")) { close("-"); return true; } this.shut(); this.gap = diff; this.close = close; this.view = "diff"; return false; }
  private gap = 0; private close: ((why: string) => void) | null = null;
  private moreAct(k: string, v: string, by: string): void {
    const C = this.cart, T = C.till, bad = (why?: string): void => { this.note = { ok: false, text: this.whyText(why) }; };
    if (k === "closeit") { const f = this.close, w = this.why; if (!w) { bad("tl_why_reason"); return; } this.close = null; this.view = ""; this.why = ""; f?.(this.t(`tp_r_${w}`)); return; }
    if (k === "freeok") { const id = C.id, l = this.line, w = this.why; if (!w) { bad("tl_why_reason"); return; } this.ask((yes) => T.onHouse(id, l, by, this.t(TP_FREE.find(([x]) => x === w)![1]), yes), "tp_ok_discount"); return; }
    if (k === "pick") this.pick = v; else if (k === "days") this.days = Number(v) || 30; else if (k === "move") { this.move = v as "safe"; this.why = ""; }
    else if (k === "credit") {
      const sku = this.pick, w = this.why, code = this.h.code?.() ?? ""; if (!sku || !w) { bad(sku ? "tl_why_reason" : "tl_why_item"); return; }
      this.ask((yes) => { const r = T.noReceipt(sku, 1000, code, by, this.t(`tp_r_${w}`), yes); if (!r.ok) return r; this.h.gaveCredit?.(code, r.amount ?? 0, sku, 1000, w); this.pick = ""; this.why = ""; this.gave = r.amount ?? 0; return r; }, "tp_ok_credit", () => ({ x: this.h.money(this.gave), c: tpCode(code) }));
    } else if (k === "usecredit") {
      const c = this.h.digits(this.typed).replace(/\D/g, ""), n = Math.min(T.stored[c] ?? 0, C.due()); if (!n) { bad("tl_why_card"); return; } const r = T.pay(C.id, T.gifts[c] ? "gift_card" : "store_credit", n, { card: c }); if (!r.ok) { bad(r.why); return; }
      this.view = ""; this.typed = ""; this.part = ""; this.h.usedCredit?.(c, n);
    } else if (k === "keep") {
      const id = C.id, n = this.typedSum(); if (!n) return; if (n >= C.due()) { bad("tl_why_over"); return; } const r = T.layby(id, n, this.h.now() + this.days * 86_400); if (!r.ok) { bad(r.why); return; }
      this.h.later?.took(id, n); C.id = ""; this.sum = ""; this.view = ""; this.note = { ok: true, text: this.t("tp_ok_later", { x: this.h.money(T.due(id)), d: this.day(T.sale(id)!.layby!.until) }) };
    } else if (k === "pays") { this.sale = v; this.view = "pays"; this.sum = ""; }
    else if (k === "layin") {
      const id = this.sale, n = this.typedSum(T.due(id)); if (!n) return; const r = T.pay(id, "cash", n); if (!r.ok) { bad(r.why); return; } this.h.later?.took(id, n); this.sum = "";
      if (T.due(id) === 0 && T.hand(id).ok) { this.h.later?.ended(id, "done", T.sale(id)!.total!.total); this.sale = ""; this.view = "keep"; this.note = { ok: true, text: this.t("tp_later_done") }; } else this.note = { ok: true, text: `${this.t("tp_left")}: ${this.h.money(T.due(id))}` };
    } else if (k === "layoff") {
      const id = this.sale; this.ask((yes) => { const r = T.layOff(id, by, yes); if (r.ok) { this.h.later?.ended(id, "back", r.amount ?? 0); this.sale = ""; this.view = "keep"; } return r; }, "tp_ok_back");
    } else if (k === "moveit") {
      if (this.move === "open") { const w = this.why; if (!w) { bad("tl_why_reason"); return; } const r = T.move("open_drawer", 0, by, this.t(`tp_r_${w}`)); if (r.ok) { this.h.drawer?.moved("in", 0, `tp_r_${w}`); this.why = ""; this.note = { ok: true, text: this.t("tp_ok_held") }; } else bad(r.why); return; }
      const m = this.move, n = this.typedSum(), w = m === "safe" ? "tp_d_safe" : `tp_r_${this.why}`; if (!n) return; if (m !== "safe" && !this.why) { bad("tl_why_reason"); return; } if (m !== "in" && n > (this.h.drawer?.cash() ?? 0)) { this.note = { ok: false, text: this.t("tp_why_drawer") }; return; }
      this.ask((yes) => { const r = T.move(m, n, by, this.t(w), yes); if (r.ok) { this.h.drawer?.moved(m, n, w); this.sum = ""; this.why = ""; } return { ...r, amount: n }; }, "tp_ok_held");
    }
  }
  /** The amount typed on a step; all of it when nothing is typed and there is one; 0, and why, when it makes no sense. */
  private typedSum(all = 0): number { const x = this.h.digits(this.sum.trim()).replace(",", "."), d = this.h.keys ? 0 : this.h.decimals(), m = /^(\d{1,12})(?:\.(\d+))?$/.exec(x); if (!x && all) return all; if (!m || (m[2]?.length ?? 0) > d) return this.no("tl_why_amount"); return Number(m[1]) * 10 ** d + Number((m[2] ?? "").padEnd(d, "0") || "0") || this.no("tl_why_amount"); }

  /** What is paid already, what is left, and store credit as one more way: also for a device with its own list of ways. */
  paidHtml(): string {
    const s = this.cart.sale(), had = s?.pays.filter((p) => p.state !== "failed") ?? [], due = this.cart.due(); if (!s || due <= 0) return "";
    return `${had.length ? `<ul class="tp-gave">${had.map((p) => `<li><span>${tpEsc(this.t(p.way === "gift_card" ? "tp_gift" : p.way === "store_credit" ? "tp_credit" : `method_${p.way}`))}</span><span>${tpEsc(this.h.money(p.amount))}</span></li>`).join("")}</ul><p class="tp-label">${tpEsc(this.t("tp_left"))}: ${tpEsc(this.h.money(due))}</p>` : ""}${this.h.usedCredit && !this.fixed ? `<div class="tp-row">${this.btn("open:credit", this.t("tp_cards_use"))}${this.shop.payHtml()}</div>` : ""}`;
  }
  /** On the payment step: what is paid already, what is left, and paying only a part of it now. */
  payHtml(): string {
    const C = this.cart, s = C.sale(), due = C.due(), d = this.h.decimals(), plain = d ? (due / 10 ** d).toFixed(d) : String(due); if (!s || due <= 0) return "";
    return `<div class="tp-pay">${this.say()}${this.paidHtml()}${this.fixed ? "</div>" : this.h.keys ? `<div class="tp-field"><span>${tpEsc(this.t("tp_part"))}</span><output aria-live="polite">${tpEsc(this.h.money(this.part ? Number(this.part) : due))}</output></div></div>` : `<label class="tp-field"><span>${tpEsc(this.t("tp_part"))}</span><input id="tpPart" data-tp="part" inputmode="decimal" autocomplete="off" value="${tpEsc(this.part)}" aria-label="${tpEsc(this.t("tp_part"))}" placeholder="${tpEsc(plain)}"></label></div>`}`;
  }
  /** What the next way pays: the part typed, or all that is left; 0 when the typed amount makes no sense. */
  takes(): number {
    if (this.fixed) return Math.min(this.fixed, this.cart.due()); const due = this.cart.due(), x = this.h.digits(this.part.trim()).replace(",", "."), d = this.h.keys ? 0 : this.h.decimals(); if (!x) return due; const m = /^(\d{1,12})(?:\.(\d+))?$/.exec(x); if (!m || (m[2]?.length ?? 0) > d) return this.no("tl_why_amount");
    const n = Number(m[1]) * 10 ** d + Number((m[2] ?? "").padEnd(d, "0") || "0"); return n <= 0 ? this.no("tl_why_amount") : n > due ? this.no("tl_why_over") : n;
  }
  /** The device's own number keys: the second person's PIN, or the part to pay; false when neither is asked. */
  key(k: string, paying = false): boolean { if (this.view === "yes" && this.boss) { for (const c of k === "clear" ? ["clear"] : k) if (this.view === "yes") this.pinKey(c); return true; } const cut = (s: string, most: number): string => (k === "clear" ? s.slice(0, -1) : (s + k).slice(0, most));
    if (this.view === "line1") { this.note = null; this.sell.qty = cut(this.sell.fresh && k !== "clear" ? "" : this.sell.qty, 4).replace(/^0+/, ""); this.sell.fresh = false; return true; }
    if (["later", "pays", "drawer", "any", "tipown", "itemform", "gift", "price"].includes(this.view)) { this.note = null; this.sum = cut(this.sum, 9).replace(/^0+/, ""); return true; } if (this.view === "credit") { this.note = null; this.typed = cut(this.typed, 10); return true; }
    if (this.view === "foreign") { this.note = null; this.shop.f["given"] = cut(this.shop.f["given"] ?? "", 9).replace(/^0+/, ""); return true; }
    if (this.view === "orders" && this.online?.typing()) { this.note = null; this.online.code = cut(this.online.code, 6); return true; }
    if (!paying || this.view || this.fixed) return false; this.note = null; this.part = k === "clear" ? this.part.slice(0, -1) : (this.part + k).replace(/^0+/, "").slice(0, 9); return true; }
  /** Back: one step, as the button on the step does. */
  back(): boolean { return !!this.view && this.act(this.view === "yes" ? "tp:no" : "tp:close"); }
  private no(why: string): number { this.note = { ok: false, text: this.whyText(why) }; return 0; }
  /** A part was taken: the next one starts from what is left. */
  took(): void { this.part = ""; this.fixed = 0; this.note = null; }
  /** A manager or the owner, never the person who asks, with their own PIN on this device. */
  private yesHtml(head: string): string {
    const S = this.h.staff; if (!this.boss) return `<div class="tp-step">${head}<p class="tp-note">${tpEsc(this.t("tp_why_manager"))}</p>${staffPicker(S.staff.filter((x) => (x.role === "manager" || x.role === "owner") && x.person !== this.h.who()), this.t, this.h.icon)}</div>`;
    const m = S.find(this.boss), wait = Math.max(0, Math.ceil(((S.waitUntil.get(this.boss) ?? 0) - this.h.now() * 1000) / 1000));
    return `<div class="tp-step">${head}<div data-fit-pin>${pinPad({ entered: this.pin.length, length: S.lengthOf(this.boss), wrong: S.wrong.get(this.boss) ?? 0, waitLeft: wait, pictures: false, sound: false, title: this.t("dk_pin_for", { name: m?.name ?? "" }) }, this.t, this.h.icon)}</div></div>`;
  }
  /** Does it; when a second person must agree, their PIN is asked first and then it is done with their yes. */
  /** Another part of the till asks for the same second person. */
  second(run: (yes?: string) => TlRes, done: string): void { this.view = ""; this.ask(run, done); }
  /** One guest's bill: the payment step takes exactly this and asks for no other amount. */
  asks(amount: number): void { this.fixed = amount; this.part = ""; this.note = null; }
  asked(): number { return this.fixed; }
  /** Only this much is paid now; the rest stays to pay. */
  pays(amount: number): void { this.fixed = amount; }
  private ask(run: (yes?: string) => TlRes, done: string, v?: () => Record<string, string | number>): void {
    const r = run(); if (!r.ok && (r.why === "tl_why_manager")) { this.next = run; this.done = done; this.words = v; this.from = this.view; this.view = "yes"; this.boss = ""; this.pin = ""; this.note = null; return; } this.after(r, done, v);
  }
  private words?: (() => Record<string, string | number>) | undefined; private gave = 0; /** A picture was kept: the item's step stays open. */ private stays = false;
  private after(r: TlRes & { amount?: number }, done: string, v?: () => Record<string, string | number>): void { this.note = r.ok ? { ok: true, text: this.t(done, v?.() ?? { x: this.h.money(r.amount ?? 0) }) } : { ok: false, text: this.whyText(r.why) }; if (r.ok && (done === "tp_ok_discount" || done === "tp_swap_now")) this.view = ""; const back = this.view === "itemform" && !this.stays; this.stays = false; if (r.ok && back) { this.view = "item"; this.sum = ""; } }
  private checked(on: boolean): void { if (this.blocked()) return; this.view = ""; this.on = on && !!this.cart.sale()?.lines.length; }
  private pinKey(k: string): void {
    const S = this.h.staff; if (k === "clear") this.pin = this.pin.slice(0, -1); else if (/^\d$/.test(k)) this.pin = (this.pin + k).slice(0, S.lengthOf(this.boss)); if (this.pin.length < S.lengthOf(this.boss)) return;
    const r = S.signIn(this.boss, this.pin, this.h.now() * 1000); this.pin = ""; if (!r.ok || r.view === "limited") return; const run = this.next, yes = this.boss; this.next = null; this.boss = ""; this.view = this.from; if (run) this.after(run(yes), this.done, this.words);
  }
  /** Handles every act of this part; false when the act is not its own. A PIN key counts only while a second person is asked. */
  act(a: string): boolean {
    if (this.view === "yes") { if (a.startsWith("staff:pick:")) { this.boss = a.slice(11); this.pin = ""; return true; } if (a.startsWith("pin:")) { const k = a.slice(4); if (k === "ok" || k === "clear" || /^\d$/.test(k)) this.pinKey(k); return true; } }
    if (!a.startsWith("tp:")) return false; const [, k = "", v = ""] = a.split(":"), C = this.cart, by = this.h.who(); this.note = null;
    if (k === "hold") { if (C.hold()) { this.view = ""; this.note = { ok: true, text: this.t("tp_ok_held") }; } else this.note = { ok: false, text: this.refused() }; }
    else if (k === "open") { this.view = v as TpView; if (v === "drawer" && this.h.drawer?.auto && !C.till.shift()) C.float(0); this.why = ""; this.typed = ""; this.sale = ""; this.bp = 1000; this.sum = ""; this.pick = ""; this.move = "safe"; this.sell.start(v); this.day_.start(v); if (v === "gift") this.club.start(); if (TV_VIEWS[v]) this.shop.start(); this.online?.shut(); }
    else if (k === "line1") { this.line = v; this.view = "line1"; this.sell.start("line1", v); }
    else if (k === "close") { if (this.view === "back" && this.sale) this.sale = ""; else if (this.view === "orders" && this.online?.back()) { /* back to the list */ } else this.view = this.view === "nopaper" ? "back" :  this.view === "pays" ? "keep" : ["cut", "code", "held", "self", "back", "later", "keep", "drawer", "note", "buyer", "tiles", "how", "notax", "swap", "sales", "holdname", "outs", "newbuyer", "item", "itemform", "gift", "club", "orders", "empties", "seller"].includes(this.view) ? "more" : ["cancel", "company"].includes(this.view) ? "sales" : ""; }
    else if (k === "no") { this.stays = false; this.view = this.from; this.next = null; this.boss = ""; this.pin = ""; }
    else if (k === "fetch") { if (C.takeBack(v)) this.view = ""; else this.note = { ok: false, text: this.refused() }; }
    else if (k === "bring") { const x = this.others().find((y) => String(y.n) === v); if (x && C.bring(x.till, a.split(":")[3] ?? "")) this.view = ""; else this.note = { ok: false, text: x ? this.refused() : this.whyText("tl_why_state") }; }
    else if (k === "self") { const [, , , id = "", yes = ""] = a.split(":"), x = this.h.selfs?.().find((y) => String(y.n) === v), r = x ? x.self.answer(id, yes === "1", by) : { ok: false, why: "tl_why_state" }; this.note = r.ok ? { ok: true, text: this.t("tp_ok_held") } : { ok: false, text: this.whyText(r.why) }; }
    else if (k === "teach" || k === "unteach") { const E = this.h.eye; if (E && k === "unteach") E.eye.forget(v); else if (E) { const p = E.look(v), r = p ? E.eye.teach(v, p) : { ok: false }; this.note = r.ok ? null : { ok: false, text: this.t("slf_l_empty") }; } }
    else if (k === "age") { const r = C.till.age(C.id, v as "id_seen", by); if (!r.ok) this.note = { ok: false, text: this.whyText(r.why) }; this.checked(v !== "refused"); }
    else if (k === "pic") this.pics?.act(v, a.split(":").slice(3).join(":"));
    else if (k === "out") { C.remove(v); this.checked(true); }
    else if (k === "line") this.line = v; else if (k === "bp") this.bp = Number(v) || 0; else if (k === "why") this.why = v; else if (k === "sale") { this.sale = v; this.why = ""; if (a.endsWith(":back")) this.view = "back"; }
    else if (k === "give") { const id = C.id, L = C.sale()?.lines ?? [], l = L.some((x) => x.id === this.line) ? this.line : (L[0]?.id ?? ""), bp = this.bp, why = this.t(`tp_r_${this.why}`); if (!this.why) this.note = { ok: false, text: this.t("tp_why_reason") }; else this.ask((yes) => C.till.discount(id, l, bp, by, why, yes), "tp_ok_discount"); }
    else if (k === "usecode") { const r = C.till.code(C.id, this.typed); if (r.ok) { this.view = ""; this.note = { ok: true, text: this.t("tp_ok_code") }; } else this.note = { ok: false, text: this.whyText(r.why) }; }
    else if (k === "take") { const id = this.sale, s = C.till.sale(id), l = s?.lines.find((x) => x.id === v), w = this.why; if (!s || !l || !w) this.note = { ok: false, text: this.t("tp_why_reason") }; else { const q = Math.min(1000, l.qty - (s.back[v] ?? 0)); this.ask((yes) => { const r = C.till.giveBack(id, { [v]: q }, by, this.t(`tp_r_${w}`), yes); if (r.ok) this.h.gaveBack?.(id, l.sku, q, r.amount ?? 0, w); return r; }, "tp_ok_back"); } }
    else { const x = this.sell.act(k, v, this.line, by); if (x?.pick) { this.tap(x.pick.item, x.pick.qty); return true; } const y: ReturnType<TillDay["act"]> = x ? null : this.day_.act(k, v, a.split(":")[3] ?? "") ?? this.club.act(k, v) ?? this.shop.act(k, v, a.split(":")[3] ?? "") ?? this.online?.act(k, v) ?? null; if (y) { if (!y.r.ok) { if (y.r.why) this.note = { ok: false, text: this.whyText(y.r.why) }; if (y.view === "" && k === "opt") this.view = ""; } else if (y.view !== undefined) { this.view = y.view as TpView; this.sum = ""; if (y.said) this.note = { ok: true, text: this.t(y.said) }; } return true; }
      if (!x) this.moreAct(k, v, by); else if (!x.r.ok) { if (x.r.why) this.note = { ok: false, text: this.whyText(x.r.why) }; } else if (x.shut) { this.view = ""; this.sum = ""; } }
    return true;
  }
  /** The small picture beside an item's name; "" when it has none. customer: only one the cloud checked. */
  pic(sku: string, customer = false): string { return this.pics?.tile(sku, customer) ?? ""; }
  /** A picture file was chosen (data-tpfile); true when it was this part's. */
  file(el: HTMLInputElement): boolean { const k = el.dataset["tpfile"]; if (k === undefined || !this.pics) return false; const f = el.files?.[0]; if (f) this.pics.file(k, f, f.name); el.value = ""; return true; }
  /** Typing in this part (data-tp); true when it was its own. */
  input(key: string, value: string): boolean { if (key === "part") { this.part = value.slice(0, 20); return true; } if (key === "sum") { this.sum = value.slice(0, 20); return true; } if (key !== "code") return this.sell.input(key, value) || this.day_.input(key, value) || this.club.input(key, value) || this.shop.input(key, value) || !!this.online?.input(key, value); this.typed = value.slice(0, 24); return true; }
}
