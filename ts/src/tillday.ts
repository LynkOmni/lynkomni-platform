/** What a shop needs each day at the till, beside selling (used only by ts/src/tillpart.ts): the size or kind of an item, how goods go
 *  out, a sale without tax, swapping goods in one step, finding a past sale, a name on a held basket, sold out, a new customer and an
 *  item's own price. The rules live in ts/src/tilllive.ts; money that comes back needs the same second person as ever. A customer's
 *  details stay with the shop's own list and are never in an event. Words: web/pos (prefix tp_); acts tp:…; typing data-tp="day:…". */
import { TL_HOWS } from "./tilllive.js";
import type { TcItem, TillCart } from "./tillcart.js";
import type { TlHow, TlRes, TlSale } from "./tilllive.js";
import type { TsBuyer, TsUi } from "./tillsell.js";
import { tsPlain } from "./tillsell.js";

export interface TdBuyer extends TsBuyer { phone?: string; email?: string; company?: string; address?: string; tax_no?: string }
export interface TdItem { id: string; name: string; price: number; barcode: string }
import type { TillPics } from "./tillpics.js";
export interface TyHost {
  /** How many of one size or kind the shop had when the day began; the till takes off what it sold. */ stock?: (sku: string, option: string) => number | null;
  /** A new customer joins the shop's own list; false when the list refuses it. */ newBuyer?: (b: TdBuyer) => boolean;
  /** The device's own phone and email fields. */ contact?: { html: () => string; get: () => { phone: string; email: string; ok: boolean }; clear: () => void };
  /** An item was changed, or is new (no id yet): the device writes its event and gives back the item's number. */ keepItem?: (x: TdItem, isNew: boolean) => string;
  /** Printing or sending a past sale again. */ again?: (sale: string, how: "print" | "send" | "gift") => void;
}
export interface TyUi extends TsUi { who: () => string; clock: (at: number) => string; ask: (run: (yes?: string) => TlRes & { amount?: number }, done: string, v?: () => Record<string, string | number>) => void; code: () => string; gaveCredit: (code: string, amount: number, sku: string, qty: number, why: string) => void; /** The picture of an item: the small one, and its own part of the item's step. */ pics?: () => TillPics | null }
export const TY_VIEWS: Readonly<Record<string, string>> = { pick: "tp_choose", how: "tp_how", notax: "tp_notax", swap: "tp_swap", sales: "tp_sales", holdname: "tp_hold", outs: "tp_out", newbuyer: "tp_newbuyer", item: "tp_item", itemform: "tp_item" };
const tyEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Minutes until goods are collected. */
const TY_WAITS = [15, 30, 60, 120] as const;
const TY_WHYS = ["damaged", "wrong_item", "other"] as const;

export class TillDay {
  /** The item being chosen, how many of it, and what is chosen so far. */
  private pick: { sku: string; qty: number; got: Record<string, readonly string[]> } | null = null;
  private f: Record<string, string> = {}; private sale = ""; private why = ""; private item = ""; private wait = 0;
  /** What a swap gave for the next basket, as store credit under its own code. */
  credit: { code: string; left: number } | null = null;
  constructor(private readonly cart: TillCart, private readonly h: TyHost, private readonly u: TyUi, /** What else a past sale offers. */ private readonly more: (x: TlSale) => string = () => "") {}
  private t(k: string, v?: Record<string, string | number>): string { return this.u.t(k, v); }
  shut(): void { this.pick = null; this.f = {}; this.sale = ""; this.why = ""; this.item = ""; this.credit = null; this.h.contact?.clear(); }
  start(view: string): void { if (view !== "pick" && view !== "itemform") { this.f = {}; this.sale = ""; this.why = ""; if (view === "notax") this.f["paper"] = this.cart.sale()?.no_tax ?? ""; if (view === "newbuyer") this.h.contact?.clear(); } }
  /** An item with sizes or kinds asks for them first: true when it does. */
  tap(p: TcItem, qty = 1000): boolean { if (!p.choices?.length || this.cart.till.outs[p.id]) return false; this.pick = { sku: p.id, qty, got: {} }; return true; }

  private field(key: string, word: string, eg: string, mode = "text"): string { const w = tyEsc(this.t(word)); return `<label class="tp-field"><span>${w}</span><input id="tpDay-${key}" data-tp="day:${key}" inputmode="${mode}" autocomplete="off" ${key === "find" ? 'type="search" data-recents' : mode === "numeric" ? 'maxlength="14" data-count="off"' : 'maxlength="120"'} value="${tyEsc(this.f[key] ?? "")}" aria-label="${w}" placeholder="${tyEsc(eg)}"></label>`; }
  /** How many of one size are left: what the day began with, less what this till sold or has in a basket. */
  private left(sku: string, option: string): number | null {
    const n = this.h.stock?.(sku, option) ?? null; if (n === null) return null; let gone = 0;
    for (const s of this.cart.till.sales) if (s.state !== "dropped" && !s.practice) for (const l of s.lines) if (l.sku === sku && Object.values(JSON.parse(s.names[`${l.id}/c`] ?? "{}") as Record<string, string[]>).flat().includes(option)) gone += (l.qty - (s.back[l.id] ?? 0)) / 1000; return n - gone;
  }
  private when(s: TlSale): string { return this.u.clock((s.day ?? s.at) * 1000); }
  /** A line as people say it: its name, its size or kind, and how many. */
  private line(s: TlSale, l: TlSale["lines"][number], qty = l.qty): string { const c = this.cart.picks(s, l.id); return `${this.u.name(l.sku)}${c.length ? ` (${c.join(", ")})` : ""} × ${qty / 1000}`; }
  private goods(s: TlSale): string { return s.lines.map((l) => this.line(s, l)).join(", "); }
  private found(): TlSale[] {
    const q = tsPlain(this.u.digits(this.f["find"] ?? "")), d = q.replace(/\D/g, ""); return this.cart.till.sales.filter((s) => s.state === "done" && !s.practice && (!q || tsPlain(`${s.receipt} ${this.when(s)} ${this.u.money(s.total!.total)} ${this.goods(s)}`).includes(q) || (!!d && d === q && String(s.total!.total).includes(d)))).slice(-20).reverse();
  }
  salesHtml(act: string): string { const L = this.found(); return L.length ? `<ul class="tp-list">${L.map((s) => `<li><span><strong>${tyEsc(this.u.money(s.total!.total))}</strong> · ${tyEsc(this.when(s))} · ${tyEsc(s.receipt)}<br><small>${tyEsc(this.goods(s))}</small></span>${this.u.btn(`${act}:${s.id}`, this.t("tp_open"), "ghost", "", s.receipt)}</li>`).join("")}</ul>` : `<p class="tp-note">${tyEsc(this.t("tp_none_found"))}</p>`; }
  private finder(act: string): string { return `${this.u.letters() ? this.field("find", "tp_sales", this.t("tp_sales_eg")) : ""}<div id="tpFound" data-list="${act}" aria-live="polite">${this.salesHtml(act)}</div>`; }

  html(view: string): string {
    const C = this.cart, s = C.sale(), T = C.till;
    if (view === "pick") {
      const p = this.pick, g = C.goods().find((x) => x.id === p?.sku), c = g?.choices?.find((x) => !(x.id in p!.got)); if (!p || !g || !c) return "";
      return `<p><strong>${tyEsc(this.u.name(g.id))}</strong></p><p class="tp-label">${tyEsc(this.u.name(c.id))}</p><div class="tp-menu">${c.options.map((o) => { const n = this.left(g.id, o.id); return this.u.btn(`opt:${c.id}:${o.id}`, `${this.u.name(o.id)}${o.price ? ` + ${this.u.money(o.price)}` : ""}${n === null ? "" : ` · ${this.t("tp_n_left", { n })}`}`); }).join("")}${c.least === 0 ? this.u.btn(`opt:${c.id}:`, this.t("tp_without")) : ""}</div>`;
    }
    if (view === "how") return `${this.u.chips("hows", [["", this.t("tp_none_how")], ...TL_HOWS.map((k) => [k, this.t(`tp_h_${k}`)] as const)], s?.how ?? "")}${s?.how === "collect" ? `<p class="tp-label">${tyEsc(this.t("tp_collect_when"))}</p>${this.u.chips("cwhen", TY_WAITS.map((n) => [String(n), this.t("tb_min", { n })] as const), String(this.wait))}${this.u.chips("ccar", [["", this.t("tp_collect_shop")], ["1", this.t("tp_car")]], s.collect?.car ? "1" : "")}<div class="tp-row">${this.u.btn("howok", this.t("tp_d_do"), "primary")}</div>` : ""}`;
    if (view === "notax") return `<p class="tp-note">${tyEsc(this.t("tp_notax_rule"))}</p>${this.u.letters() ? this.field("paper", "tp_paper", "A-2048") : ""}<div class="tp-row">${this.u.btn("notaxok", this.t("tp_d_do"), "primary")}${s?.no_tax ? this.u.btn("notaxoff", this.t("tp_take_out")) : ""}</div>`;
    if (view === "swap") {
      const x = this.sale ? T.sale(this.sale) : null; if (!x) return this.finder("swapof");
      return `<p class="tp-label">${tyEsc(this.t("tp_reason"))}</p>${this.u.chips("dwhy", TY_WHYS.map((w) => [w, this.t(`tp_r_${w}`)] as const), this.why)}<ul class="tp-list">${x.lines.map((l) => { const n = l.qty - (x.back[l.id] ?? 0); return `<li><span>${tyEsc(this.line(x, l, n))}</span>${n > 0 ? this.u.btn(`swapit:${l.id}`, this.t("tp_swap"), "ghost", this.why ? "" : "tp_why_reason", this.u.name(l.sku)) : ""}</li>`; }).join("")}</ul>`;
    }
    if (view === "sales") {
      const x = this.sale ? T.sale(this.sale) : null; if (!x) return this.finder("saleof");
      return `<p><strong>${tyEsc(this.u.money(x.total!.total))}</strong> · ${tyEsc(this.when(x))} · ${tyEsc(x.receipt)}</p>${x.buyer ? `<p>${tyEsc(x.buyer.name)}</p>` : ""}<ul class="tp-list">${x.lines.map((l) => `<li><span>${tyEsc(this.line(x, l))}</span><span>${tyEsc(this.u.money(x.total!.lines.find((y) => y.id === l.id)?.net ?? 0))}</span></li>`).join("")}</ul><div class="tp-row">${this.h.again ? `${this.u.btn(`again:${x.id}:print`, this.t("tp_again"), "primary")}${this.u.btn(`again:${x.id}:send`, this.t("tp_send"))}` : ""}${this.u.btn(`sale:${x.id}:back`, this.t("tp_give_back"), "ghost", x.cancelled ? "tp_why_state" : "")}${this.more(x)}</div>`;
    }
    if (view === "holdname") return `${this.field("name", "tp_name", this.t("tp_hold_eg"))}<div class="tp-row">${this.u.btn("holdit", this.t("tp_hold"), "primary")}</div>`;
    if (view === "outs") return `<ul class="tp-list">${C.goods().map((g) => { const w = this.u.name(g.id), on = !!T.outs[g.id]; return `<li><span>${tyEsc(w)}${on ? ` · <strong>${tyEsc(this.t("tp_out"))}</strong>` : ""}</span>${this.u.btn(`outs:${g.id}`, this.t(on ? "tp_on" : "tp_out"), "ghost", "", w)}</li>`; }).join("")}</ul>`;
    if (view === "newbuyer") return `<p class="tp-note">${tyEsc(this.t("tp_buyer_rule"))} ${tyEsc(this.t("tp_only_name"))}</p>${this.field("name", "tp_name", "Amara Diallo")}${this.h.contact?.html() ?? ""}${this.field("company", "tp_company", "Diallo Foods")}${this.field("address", "tp_address", "12 Market Street")}${this.field("tax_no", "tp_tax_no", "TX-40218")}<div class="tp-row">${this.u.btn("buyerok", this.t("tp_d_do"), "primary")}</div>`;
    if (view === "item") return `<div class="tp-row">${this.u.btn("itemof:", this.t("tp_new_item"), "primary")}</div><ul class="tp-list">${C.goods().map((g) => `<li><span class="tp-withpic">${this.u.pics?.()?.tile(g.id) ?? ""}<span><strong>${tyEsc(this.u.name(g.id))}</strong><br><small>${tyEsc(this.u.money(g.price))}</small></span></span>${this.u.btn(`itemof:${g.id}`, this.t("tp_change"), "ghost", "", this.u.name(g.id))}</li>`).join("")}</ul>`;
    return `${this.item ? `<p><strong>${tyEsc(this.u.name(this.item))}</strong></p>` : this.field("name", "tp_iname", "Honey 500 g")}${this.u.sum("tp_price", 1500)}${this.u.letters() ? this.field("barcode", "tp_barcode", "6001234500017", "numeric") : ""}${this.u.pics?.()?.html(this.item, this.item ? this.u.name(this.item) : this.f["name"] ?? "") ?? ""}<div class="tp-row">${this.u.btn("itemok", this.t("tp_d_do"), "primary")}</div>`;
  }
  menuHtml(basket: boolean): string {
    const has = !!this.cart.sale()?.lines.length, L = this.u.letters(), b = (v: string, w: string): string => this.u.btn(`open:${v}`, this.t(w));
    if (basket) return has ? b("how", "tp_how") + (L ? b("notax", "tp_notax") : "") : ""; return `${L && this.h.newBuyer ? b("newbuyer", "tp_newbuyer") : ""}${b("swap", "tp_swap")}${b("sales", "tp_sales")}${b("outs", "tp_out")}${L && this.h.keepItem ? b("item", "tp_item") : ""}`;
  }
  /** Under the lines of the basket: how it goes out, the tax, and what a swap takes off. */
  saidHtml(): string {
    const s = this.cart.sale(), tax = (this.cart.worked()?.tax ?? []).reduce((a, x) => a + x.tax, 0), row = (a: string): string => `<p class="tp-said">${a}</p>`;
    return `${s?.how ? row(tyEsc([this.t(`tp_h_${s.how}`), s.collect ? this.u.clock(s.collect.at * 1000) : "", s.collect?.car ? this.t("tp_car") : ""].filter(Boolean).join(" · "))) : ""}${s?.no_tax ? row(`${tyEsc(this.t("tp_notax"))}: ${tyEsc(s.no_tax)}`) : tax ? row(`${tyEsc(this.t("tp_tax_in"))}: ${tyEsc(this.u.money(tax))}`) : ""}${this.credit ? row(tyEsc(this.t("tp_swap_left", { x: this.u.money(this.credit.left) }))) : ""}`;
  }
  /** What a swap gave pays first: the code and the amount, once. */
  swapPays(): { code: string; amount: number } | null { const c = this.credit, due = this.cart.due(); if (!c || due <= 0) return null; const amount = Math.min(c.left, due); this.credit = null; return amount > 0 ? { code: c.code, amount } : null; }

  /** null: not an act of this part. view: the step that follows; "" closes. */
  act(k: string, v: string, x: string): { r: TlRes; view?: string; said?: string } | null {
    const C = this.cart, T = C.till, ok: TlRes = { ok: true }, no = (why: string): { r: TlRes } => ({ r: { ok: false, why } });
    if (k === "opt") { const p = this.pick; if (!p) return no("tl_why_state"); p.got[v] = x ? [x] : []; const g = C.goods().find((y) => y.id === p.sku); if (g?.choices?.some((c) => !(c.id in p.got))) return { r: ok }; this.pick = null; const r = C.chosen(p.sku, p.qty, p.got); return r.ok ? { r, view: "" } : { r, view: "" }; }
    if (k === "hows") { const r = T.goesOut(C.id, (v || null) as TlHow | null); return v === "collect" ? { r } : { r, view: "" }; }
    if (k === "cwhen") { this.wait = Number(v) || 0; return { r: T.collects(C.id, T.time() + this.wait * 60, !!C.sale()?.collect?.car) }; }
    if (k === "ccar") return { r: T.collects(C.id, C.sale()?.collect?.at ?? T.time() + (this.wait || TY_WAITS[0]) * 60, v === "1") };
    if (k === "howok") return { r: ok, view: "" };
    if (k === "notaxok") return { r: T.noTax(C.id, this.f["paper"] ?? "", this.u.who()), view: "" };
    if (k === "notaxoff") return { r: T.noTax(C.id, null, this.u.who()), view: "" };
    if (k === "swapof" || k === "saleof") { this.sale = v; this.why = ""; return { r: ok }; }
    if (k === "dwhy") { this.why = v; return { r: ok }; }
    if (k === "swapit") {
      const id = this.sale, s = T.sale(id), l = s?.lines.find((y) => y.id === v), w = this.why; if (!s || !l) return no("tl_why_state"); if (!w) return no("tl_why_reason");
      const code = this.credit?.code ?? this.u.code(), q = Math.min(1000, l.qty - (s.back[v] ?? 0)); let gave = 0;
      this.u.ask((yes) => { const r = T.giveBack(id, { [v]: q }, this.u.who(), this.t(`tp_r_${w}`), yes, code); if (r.ok) { gave = r.amount ?? 0; this.credit = { code, left: (this.credit?.left ?? 0) + gave }; this.u.gaveCredit(code, gave, l.sku, q, w); } return r; }, "tp_swap_now", () => ({ x: this.u.money(gave), c: code.replace(/(\d{5})(?=\d)/g, "$1 ") })); return { r: ok };
    }
    if (k === "again") { this.h.again?.(v, x === "send" ? "send" : x === "gift" ? "gift" : "print"); return { r: ok }; }
    if (k === "holdit") { const r = C.hold(this.f["name"] ?? ""); return r ? { r: ok, view: "", said: "tp_ok_held" } : no(C.why || "tl_why_state"); }
    if (k === "outs") return { r: T.outs[v] ? T.isBack(v, this.u.who()) : T.isOut(v, this.u.who()) };
    if (k === "buyerok") {
      const name = (this.f["name"] ?? "").replace(/\s+/g, " ").trim(), c = this.h.contact?.get(); if (!name) return no("tl_why_name"); if (c && !c.ok) return no("tl_why_contact"); const b: TdBuyer = { id: "", name };
      for (const [key, val] of [["phone", c?.phone], ["email", c?.email], ["company", this.f["company"]], ["address", this.f["address"]], ["tax_no", this.f["tax_no"]]] as const) if (val?.trim()) b[key] = val.trim();
      if (!this.h.newBuyer?.(b)) return no("tl_why_state"); if (C.sale()?.state === "open") T.buyer(C.id, b); this.h.contact?.clear(); return { r: ok, view: "", said: "tp_ok_held" };
    }
    if (k === "itemof") { this.item = v; this.u.pics?.()?.open(v); this.f = { barcode: C.goods().find((g) => g.id === v)?.barcode ?? "" }; return { r: ok, view: "itemform" }; }
    if (k === "itemok") {
      const id = this.item, name = id ? this.u.name(id) : (this.f["name"] ?? "").replace(/\s+/g, " ").trim(), barcode = this.u.digits(this.f["barcode"] ?? "").replace(/\s/g, ""); if (!name) return no("tl_why_item"); if (barcode && !/^[0-9]{6,14}$/.test(barcode)) return no("tl_why_code13"); if (barcode && C.goods().some((g) => g.id !== id && g.barcode === barcode)) return no("tl_why_twice"); const price = this.u.typed(); if (!price) return { r: { ok: false, why: "" } };
      this.u.ask((yes) => { const w = T.mayChange(this.u.who(), yes); if (!w.ok) return w; const n = this.h.keepItem!({ id, name, price, barcode }, !id); this.u.pics?.()?.renamed(id, n); return T.sells({ sku: n, name, ...(barcode ? { barcode } : {}) }, price); }, "tp_ok_held"); this.item = ""; return { r: ok };
    }
    return null;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("day:")) return false; const k = key.slice(4); this.f[k] = value.slice(0, 120);
    if (k === "find") { const box = typeof document === "undefined" ? null : document.getElementById("tpFound"); if (box) box.innerHTML = this.salesHtml(box.dataset["list"] ?? "saleof"); } return true;
  }
}
