/** What bigger shops ask of a till (used only by ts/src/tillpart.ts): another price for one line, cancelling a whole sale, empties that come
 *  back, who sold it, a gift receipt, cash in another currency at the shop's own rate, and an invoice for a company. The rules live in
 *  ts/src/tilllive.ts; anything that lowers what the shop gets needs the same second person as a discount or a return. Words: web/pos
 *  (prefix tp_); acts tp:sh…; typing data-tp="shop:…". */
import type { TillCart } from "./tillcart.js";
import type { TlRes, TlSale } from "./tilllive.js";
import type { TyUi } from "./tillday.js";

export interface TvHost {
  /** Bottles and crates this shop takes back: a word and the money for one. */ empties?: () => readonly { id: string; word: string; amount: number }[];
  /** Who can have sold it. */ sellers?: () => readonly { id: string; name: string }[];
  /** Another currency the drawer takes: how much of this shop's money one of its smallest coins is worth, as a fraction of whole numbers. */ foreign?: () => readonly { currency: string; num: number; den: number; decimals: number; rate: string }[];
  /** Cash came in worth this much; the device records it as cash and gives the change in its own money. */ foreignCash?: (worth: number) => void;
  /** Money in another currency, as this device writes it. */ inCurrency?: (n: number, currency: string) => string;
  /** The sale was cancelled as a whole. */ cancelled?: (sale: string, reason: "entered_in_error" | "customer_cancelled" | "other") => void;
  /** LynkInv is asked for one invoice for this sale. */ invoiced?: (sale: string) => void;
}
export const TV_VIEWS: Readonly<Record<string, string>> = { price: "tp_price_own", cancel: "tp_cancel", empties: "tp_empties", seller: "tp_seller", foreign: "tp_fx", company: "tp_invoice" };
const tshEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const SHOP_WHYS = [["entered_in_error", "tp_v_error"], ["customer_cancelled", "tp_v_left"], ["other", "tp_r_other"]] as const, SHOP_PRICE = ["damaged", "wrong_price", "other"] as const;

export class TillShop {
  /** The amount typed in the other currency, the company's lines, the sale asked about and why. */
  f: Record<string, string> = {}; private why = ""; private sale = ""; private currency = ""; private back: Record<string, number> = {};
  constructor(private readonly cart: TillCart, private readonly h: TvHost, private readonly u: TyUi, /** Empties count as money for this basket, under one code. */ private readonly gives: (amount: number) => void) {}
  private t(k: string, v?: Record<string, string | number>): string { return this.u.t(k, v); }
  shut(): void { this.f = {}; this.why = ""; this.sale = ""; this.currency = ""; this.back = {}; }
  start(): void { this.shut(); this.currency = this.h.foreign?.()[0]?.currency ?? ""; }
  /** A past sale was chosen on the list of sales. */
  of(sale: string): void { this.start(); this.sale = sale; const b = this.cart.till.sale(sale)?.buyer as { name?: string; company?: string; address?: string; tax_no?: string } | undefined; this.f = { company: b?.company ?? "", address: b?.address ?? "", tax_no: b?.tax_no ?? "" }; }
  private field(key: string, word: string, eg: string, mode = "text"): string { const w = tshEsc(this.t(word)); return `<label class="tp-field"><span>${w}</span><input id="tpShop-${key}" data-tp="shop:${key}" inputmode="${mode}" autocomplete="off" maxlength="${mode === "decimal" ? 12 : 120}"${mode === "decimal" ? ` data-count="off"` : ""} value="${tshEsc(this.f[key] ?? "")}" aria-label="${w}" placeholder="${tshEsc(eg)}"></label>`; }
  private whys(list: readonly (readonly [string, string])[]): string { return `<p class="tp-label">${tshEsc(this.t("tp_reason"))}</p>${this.u.chips("shwhy", list.map(([k, w]) => [k, this.t(w)] as const), this.why)}`; }
  /** The other currency in its smallest coins, or 0. */
  private typed(): number { const c = this.h.foreign?.().find((x) => x.currency === this.currency), m = /^(\d{1,9})(?:\.(\d+))?$/.exec(this.u.digits(this.f["given"] ?? "").trim().replace(",", ".")); return !c || !m || (m[2]?.length ?? 0) > c.decimals ? 0 : Number(m[1]) * 10 ** c.decimals + Number((m[2] ?? "").padEnd(c.decimals, "0") || "0"); }
  /** What that is worth here, never rounded up. */
  worth(): number { const c = this.h.foreign?.().find((x) => x.currency === this.currency), n = this.typed(); return c && n ? Number((BigInt(n) * BigInt(c.num)) / BigInt(c.den)) : 0; }
  worthHtml(): string { const w = this.worth(); return w ? `<strong>${tshEsc(this.t("tp_fx_worth", { x: this.u.money(w) }))}</strong>` : ""; }

  html(view: string, line: string): string {
    const C = this.cart, s = C.sale(), row = (a: string): string => `<div class="tp-row">${a}</div>`;
    if (view === "price") { const l = s?.lines.find((x) => x.id === line); return !l ? "" : `<p><strong>${tshEsc(this.u.name(l.sku))}</strong> · ${tshEsc(this.u.money(l.unit + l.extra))}</p>${this.u.sum("tp_price", 1500)}${this.whys(SHOP_PRICE.map((w) => [w, `tp_r_${w}`] as const))}${row(this.u.btn(`shprice:${l.id}`, this.t("tp_d_do"), "primary", this.why ? "" : "tp_why_reason"))}`; }
    if (view === "cancel") { const x = C.till.sale(this.sale); return !x ? "" : `<p><strong>${tshEsc(this.u.money(x.total?.total ?? 0))}</strong> · ${tshEsc(x.receipt)}</p>${x.cancelled ? "" : `${this.whys(SHOP_WHYS)}${row(this.u.btn("shcancel", this.t("tp_cancel"), "primary", this.why ? "" : "tp_why_reason"))}`}`; }
    if (view === "empties") { const E = this.h.empties?.() ?? [], sum = E.reduce((a, e) => a + e.amount * (this.back[e.id] ?? 0), 0); return `<ul class="tp-list">${E.map((e) => { const n = this.back[e.id] ?? 0, w = this.t(e.word); return `<li><span><strong>${tshEsc(w)}</strong><br><small>${tshEsc(this.u.money(e.amount))}</small></span><span class="tb-acts">${n ? this.u.btn(`shless:${e.id}`, "−", "ghost", "", w) : ""}<strong aria-live="polite">${n}</strong>${this.u.btn(`shmore:${e.id}`, "+", "ghost", "", w)}</span></li>`; }).join("")}</ul>${row(this.u.btn("shempties", `${this.t("tp_d_do")}${sum ? `: ${this.u.money(sum)}` : ""}`, "primary", sum ? "" : "tp_why_amount"))}`; }
    if (view === "seller") return `<div class="tp-chips">${(this.h.sellers?.() ?? []).map((p) => `<button type="button" class="tp-chip" data-act="tp:shseller:${tshEsc(p.id)}" aria-pressed="${p.id === (s?.seller ?? s?.by)}">${tshEsc(p.name)}</button>`).join("")}</div>`;
    if (view === "foreign") { const F = this.h.foreign?.() ?? [], c = F.find((x) => x.currency === this.currency); return `${F.length > 1 ? this.u.chips("shcur", F.map((x) => [x.currency, x.currency] as const), this.currency) : ""}${c ? `<p class="tp-note">${tshEsc(this.t("tp_fx_rate", { x: c.rate }))}</p>` : ""}<p class="tp-label">${tshEsc(this.t("tp_left"))}: ${tshEsc(this.u.money(C.due()))}</p>${this.u.letters() ? this.field("given", "tp_part", c && c.decimals ? "20.00" : "2000", "decimal") : `<div class="tp-pay"><div class="tp-field"><span>${tshEsc(this.t("tp_part"))}</span><output aria-live="polite">${tshEsc(this.f["given"] || "0")}</output></div></div>`}<p id="tpWorth" aria-live="polite">${this.worthHtml()}</p>${row(this.u.btn("shforeign", this.t("tp_d_do"), "primary"))}`; }
    const x = C.till.sale(this.sale); return !x ? "" : x.invoice ? `<p>${tshEsc(this.t("tp_invoice_ok"))}</p>` : `<p><strong>${tshEsc(this.u.money(x.total?.total ?? 0))}</strong> · ${tshEsc(x.receipt)}</p>${this.field("company", "tp_company", "Diallo Foods")}${this.field("address", "tp_address", "12 Market Street")}${this.field("tax_no", "tp_tax_no", "TX-40218")}${row(this.u.btn("shinvoice", this.t("tp_d_do"), "primary"))}`;
  }
  menuHtml(basket: boolean): string { return basket ? (this.h.sellers && this.cart.sale()?.lines.length ? this.u.btn("open:seller", this.t("tp_seller")) : "") : this.h.empties ? this.u.btn("open:empties", this.t("tp_empties")) : ""; }
  /** On a past sale: what else can be done with it. */
  saleHtml(x: TlSale): string { return `${this.u.btn(`again:${x.id}:gift`, this.t("tp_gift_slip"))}${this.h.invoiced && this.u.letters() ? this.u.btn(`shof:company:${x.id}`, this.t("tp_invoice")) : ""}${this.h.cancelled && !x.cancelled ? this.u.btn(`shof:cancel:${x.id}`, this.t("tp_cancel")) : ""}`; }
  payHtml(): string { return this.h.foreign?.().length && this.h.foreignCash ? this.u.btn("open:foreign", this.t("tp_fx")) : ""; }
  saidHtml(): string { const s = this.cart.sale(), who = s?.seller && this.h.sellers?.().find((p) => p.id === s.seller); return who ? `<p class="tp-said">${tshEsc(this.t("tp_seller"))}: ${tshEsc(who.name)}</p>` : ""; }

  act(k: string, v: string, x: string): { r: TlRes; view?: string; said?: string } | null {
    if (!k.startsWith("sh")) return null; const C = this.cart, T = C.till, ok: TlRes = { ok: true }, no = (why: string): { r: TlRes } => ({ r: { ok: false, why } }), by = this.u.who();
    if (k === "shwhy") { this.why = v; return { r: ok }; } if (k === "shcur") { this.currency = v; return { r: ok }; }
    if (k === "shof") { this.of(x); return { r: ok, view: v }; }
    if (k === "shprice") { const w = this.why, id = C.id; if (!w) return no("tl_why_reason"); const n = this.u.typed(); if (!n) return { r: { ok: false, why: "" } }; this.u.ask((yes) => T.priceBy(id, v, n, by, this.t(`tp_r_${w}`), yes), "tp_ok_discount"); return { r: ok }; }
    if (k === "shcancel") { const w = this.why as "other", id = this.sale; if (!w) return no("tl_why_reason"); this.u.ask((yes) => { const r = T.cancel(id, by, this.t(SHOP_WHYS.find(([y]) => y === w)![1]), yes); if (r.ok) this.h.cancelled?.(id, w); return r; }, "tp_ok_back"); return { r: ok }; }
    if (k === "shmore" || k === "shless") { this.back[v] = Math.max(0, Math.min(999, (this.back[v] ?? 0) + (k === "shmore" ? 1 : -1))); return { r: ok }; }
    if (k === "shempties") { const sum = (this.h.empties?.() ?? []).reduce((a, e) => a + e.amount * (this.back[e.id] ?? 0), 0); if (!sum) return no("tl_why_amount"); this.gives(sum); this.back = {}; return { r: ok, view: "", said: "tp_ok_held" }; }
    if (k === "shseller") return { r: T.soldBy(C.id, v), view: "" };
    if (k === "shforeign") { const w = this.worth(); if (!w) return no("tl_why_amount"); this.f = {}; this.h.foreignCash!(w); return { r: ok, view: "" }; }
    if (k === "shinvoice") { const r = T.invoiceFor(this.sale, { company: this.f["company"] ?? "", address: this.f["address"] ?? "", tax_no: this.f["tax_no"] ?? "" }); if (r.ok) this.h.invoiced?.(this.sale); return { r }; }
    return null;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("shop:")) return false; this.f[key.slice(5)] = value.slice(0, 120); if (key === "shop:given") { const box = typeof document === "undefined" ? null : document.getElementById("tpWorth"); if (box) box.innerHTML = this.worthHtml(); } return true;
  }
}
