/** What every sale meets at a till, beside the tiles (used only by ts/src/tillpart.ts): finding an item, any amount without an item, how
 *  many, a note, the customer, the shop's own first tiles and a tip of any size. Nothing is chosen in advance; a sale never needs a name;
 *  a note and a name stay with the sale on the device and are never in an event. Words: web/pos (prefix tp_); acts tp:…; typing data-tp. */
import { TS_NOTE_MOST } from "./tilllive.js";
import type { TcItem, TillCart } from "./tillcart.js";
import type { TlRes } from "./tilllive.js";

type TsT = (k: string, v?: Record<string, string | number>) => string;
export interface TsBuyer { id: string; name: string; /** The shop's own price group they belong to. */ group?: string }
export interface TsHost {
  /** The goods without an item of their own, one for each kind the shop sells: its number and the word for the kind. */ kinds?: () => readonly (readonly [string, string])[];
  /** Customers this shop already knows; a device with its own list leaves it out. */ buyers?: () => readonly TsBuyer[];
  /** This device keeps the note of the whole sale on a page of its own. */ ownNote?: boolean;
  /** Tips are part of this shop's plan. */ tips?: () => boolean;
}
export interface TsUi { t: TsT; money: (n: number) => string; name: (sku: string) => string; digits: (s: string) => string; letters: () => boolean; icon: (id: string) => string; btn: (act: string, word: string, kind?: "primary" | "ghost" | "link", off?: string, name?: string) => string; chips: (act: string, list: readonly (readonly [string, string])[], on: string) => string; sum: (word: string, eg: number) => string; typed: () => number }
const tseEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Letters as they are compared: no accents, one case, one space. */
export const tsPlain = (s: string): string => s.normalize("NFD").replace(/\p{Mn}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
export const TS_TIPS = [0, 5, 10, 15] as const;
/** "24 x bread" is twenty-four of whatever matches bread. */
export function tsAsk(text: string): { n: number; words: string } { const m = /^(\d{1,4})\s*[x×*]\s*(.*)$/i.exec(text.trim()); return m && Number(m[1]) > 0 ? { n: Number(m[1]), words: tsPlain(m[2]!) } : { n: 1, words: tsPlain(text) }; }

export class TillSell {
  find = ""; qty = ""; note = ""; tip = 0; own = 0; stars: string[] = []; private kind = "";
  /** The first number key replaces how many there were. */
  fresh = false;
  constructor(private readonly cart: TillCart, private readonly h: TsHost, private readonly u: TsUi) {}
  private t: TsT = (k, v) => this.u.t(k, v);
  /** A new sale, Lock, another person: what was typed goes; the shop's own first tiles stay. */
  shut(): void { this.find = ""; this.qty = ""; this.note = ""; this.kind = ""; this.tip = 0; this.own = 0; }

  // ------------------------------------------------------------------ the tiles
  /** The items the shop put first, in its own order, then the rest as they were. */
  order<T extends { id: string }>(list: readonly T[]): T[] { const at = (x: T): number => { const i = this.stars.indexOf(x.id); return i < 0 ? this.stars.length : i; }; return [...list].sort((a, b) => at(a) - at(b)); }
  /** Beside the kinds of goods: finding an item, any amount, and what the device adds. */
  toolsHtml(more = ""): string { return `<div class="tp-tools">${this.u.letters() ? this.tool("find", "ui-search", "tp_find") : ""}${this.h.kinds ? this.tool("any", "ui-plus", "tp_any") : ""}${more}</div>`; }
  private tool(view: string, icon: string, word: string): string { return `<button type="button" class="tp-tool" data-act="tp:open:${view}">${this.u.icon(icon)}<span>${tseEsc(this.t(word))}</span></button>`; }
  private hits(): { n: number; list: TcItem[] } {
    const { n, words } = tsAsk(this.u.digits(this.find)), all = this.cart.goods().filter((g) => !this.cart.till.stopped[g.id] && !this.cart.till.outs[g.id]); if (!words) return { n, list: this.order(all).slice(0, 12) };
    const parts = words.split(" "), list = all.filter((g) => { const name = tsPlain(this.u.name(g.id)); return parts.every((p) => name.includes(p)) || (/^\d+$/.test(words) && !!g.barcode?.includes(words)); }); return { n, list: this.order(list).sort((a, b) => Number(tsPlain(this.u.name(b.id)).startsWith(words)) - Number(tsPlain(this.u.name(a.id)).startsWith(words))).slice(0, 12) };
  }
  foundHtml(): string { const { n, list } = this.hits(); return list.length ? `<ul class="tp-list">${list.map((g) => { const q = g.scale ? 1 : n, w = this.u.name(g.id); return `<li><span><strong>${tseEsc(w)}</strong><br><small>${tseEsc(this.u.money(g.price))}</small></span>${this.u.btn(`add:${g.id}`, q > 1 ? `${this.t("tp_add")} × ${q}` : this.t("tp_add"), "ghost", "", w)}</li>`; }).join("")}</ul>` : `<p class="tp-note">${tseEsc(this.t("tp_none_found"))}</p>`; }

  // ------------------------------------------------------------------ one line of the basket
  /** The name of a line: pressing it opens how many, its note and taking it off. Its note shows under it. */
  lineHtml(l: { line?: string; note?: string; chosen?: readonly string[] }, name: string): string { const w = `<span class="nm">${tseEsc(name)}</span>${l.chosen?.length ? `<small class="tp-said">${tseEsc(l.chosen.join(", "))}</small>` : ""}${l.note ? `<small class="tp-said">${tseEsc(l.note)}</small>` : ""}`; return l.line ? `<button type="button" class="tp-ln" data-act="tp:line1:${l.line}">${w}</button>` : w; }
  start(view: string, line = ""): void { const s = this.cart.sale(), l = s?.lines.find((x) => x.id === line); this.find = ""; this.kind = ""; this.qty = ""; const K = this.h.kinds?.() ?? []; if (K.length === 1) this.kind = K[0]![0]; this.note = view === "line1" ? s?.notes?.[line] ?? "" : s?.notes?.[""] ?? ""; if (l && l.qty % 1000 === 0) this.qty = String(l.qty / 1000); this.fresh = !!this.qty; }
  private noteField(): string { const w = tseEsc(this.t("tp_note")); return this.u.letters() ? `<label class="tp-field"><span>${w}</span><input id="tpNote" data-tp="note" maxlength="${TS_NOTE_MOST}" autocomplete="off" value="${tseEsc(this.note)}" aria-label="${w}" placeholder="${tseEsc(this.t("tp_note_eg"))}"></label>` : ""; }
  html(view: string, line: string): string {
    const s = this.cart.sale();
    if (view === "find") { const w = tseEsc(this.t("tp_find")); return `<label class="tp-field"><span>${w}</span><input id="tpFind" type="search" data-tp="find" data-recents autocomplete="off" spellcheck="false" value="${tseEsc(this.find)}" aria-label="${w}" placeholder="${tseEsc(this.t("tp_find_eg"))}"></label><div id="tpFound" aria-live="polite">${this.foundHtml()}</div>`; }
    if (view === "any") { const K = this.h.kinds?.() ?? [];  return `${this.u.sum("tp_part", 1500)}<p class="tp-label">${tseEsc(this.t("tp_any_kind"))}</p>${this.u.chips("kind", K, this.kind)}<div class="tp-row">${this.u.btn("anyadd", this.t("tp_add"), "primary", this.kind ? "" : "tp_why_item")}</div>`; }
    if (view === "line1") {
      const l = s?.lines.find((x) => x.id === line); if (!l) return ""; const whole = l.qty % 1000 === 0, w = tseEsc(this.t("tp_qty"));
      return `<p><strong>${tseEsc(this.u.name(l.sku))}</strong> · ${tseEsc(this.u.money(l.unit + l.extra))}</p>${whole ? this.u.letters() ? `<label class="tp-field"><span>${w}</span><input id="tpQty" data-tp="qty" inputmode="numeric" autocomplete="off" value="${tseEsc(this.qty)}" aria-label="${w}" placeholder="24"></label>` : `<div class="tp-pay"><div class="tp-field"><span>${w}</span><output aria-live="polite">${tseEsc(this.qty || "0")}</output></div></div>` : ""}${this.noteField()}<div class="tp-row">${this.u.btn("lineok", this.t("tp_d_do"), "primary")}${this.u.btn(`lineoff:${l.id}`, this.t("tp_take_out"))}${l.hand_bp === 10_000 ? "" : this.u.btn("open:free", this.t("tb_house"))}${this.u.btn("open:price", this.t("tp_price_own"))}</div>`;
    }
    if (view === "note") return `${this.noteField()}<div class="tp-row">${this.u.btn("noteok", this.t("tp_d_do"), "primary")}</div>`;
    if (view === "buyer") { const B = this.h.buyers?.() ?? [], on = s?.buyer?.id ?? ""; return `<p class="tp-note">${tseEsc(this.t("tp_buyer_rule"))}</p><ul class="tp-list">${B.map((b) => `<li><span><strong>${tseEsc(b.name)}</strong></span>${b.id === on ? this.u.btn("buyer:", this.t("tp_take_out"), "ghost", "", b.name) : this.u.btn(`buyer:${b.id}`, this.t("tp_add"), "ghost", "", b.name)}</li>`).join("")}</ul>`; }
    if (view === "tiles") return `<p class="tp-note">${tseEsc(this.t("tp_tiles_rule"))}</p><ul class="tp-list">${this.order(this.cart.goods()).map((g) => { const i = this.stars.indexOf(g.id), w = this.u.name(g.id); return `<li><span>${i < 0 ? "" : `<strong>${i + 1}.</strong> `}${tseEsc(w)}</span><span class="tp-two">${i > 0 ? this.u.btn(`up:${g.id}`, this.t("tp_up"), "ghost", "", w) : ""}${this.u.btn(`star:${g.id}`, this.t(i < 0 ? "tp_first" : "tp_take_out"), "ghost", "", w)}</span></li>`; }).join("")}</ul>`;
    return `${this.u.sum("tp_tip_own", 500)}<div class="tp-row">${this.u.btn("tipok", this.t("tp_d_do"), "primary")}</div>`;
  }
  /** What the menu offers more: the customer, a note on the sale, and the shop's own first tiles. */
  menuHtml(basket: boolean): string { const has = !!this.cart.sale()?.lines.length; if (!basket) return this.u.btn("open:tiles", this.t("tp_tiles")); return `${has && this.h.buyers ? this.u.btn("open:buyer", this.t("tp_buyer")) : ""}${has && !this.h.ownNote && this.u.letters() ? this.u.btn("open:note", this.t("tp_note")) : ""}`; }
  /** Under the lines of the basket: who buys, and the note of the sale. */
  saidHtml(): string { const s = this.cart.sale(), n = s?.notes?.[""]; return `${s?.buyer ? `<p class="tp-said">${tseEsc(this.t("tp_buyer"))}: ${tseEsc(s.buyer.name)}</p>` : ""}${n ? `<p class="tp-said">${tseEsc(this.t("tp_note"))}: ${tseEsc(n)}</p>` : ""}`; }

  // ------------------------------------------------------------------ a tip
  /** The tip on what is paid now: the amount typed, or a part of it. */
  tipOn(amount: number): number { return !this.h.tips?.() ? 0 : this.own || Math.round((amount * this.tip) / 100); }
  /** Takes the tip once: an amount typed goes with the first payment, a percent with each one. */
  tipTake(amount: number): number { const n = this.tipOn(amount); this.own = 0; return n; }
  tipHtml(amount: number): string {
    if (!this.h.tips?.()) return ""; const n = this.tipOn(amount);
    return `<div class="tp-tips"><p class="tp-label">${tseEsc(this.t("tip"))}</p><div class="tp-chips">${TS_TIPS.map((p) => `<button type="button" class="tp-chip" data-act="tp:tip:${p}" aria-pressed="${!this.own && this.tip === p}">${p}%</button>`).join("")}<button type="button" class="tp-chip" data-act="tp:open:tipown" aria-pressed="${!!this.own}">${tseEsc(this.own ? this.u.money(this.own) : this.t("tp_tip_own"))}</button></div>${n ? `<p class="tp-label" aria-live="polite">${tseEsc(this.t("tp_tip_with", { x: this.u.money(amount + n) }))}</p>` : ""}<small>${tseEsc(this.t("tips_belong"))}</small></div>`;
  }

  // ------------------------------------------------------------------ acts
  /** null: not an act of this part. shut: the step is done. */
  act(k: string, v: string, line: string, by: string): { r: TlRes; shut?: boolean; pick?: { item: TcItem; qty: number } } | null {
    const C = this.cart, T = C.till, ok: TlRes = { ok: true }, was = (why: string): { r: TlRes } => ({ r: { ok: false, why } });
    if (k === "add") { const g = C.goods().find((x) => x.id === v); if (!g) return was("tl_why_item"); const n = g.scale ? 1000 : this.hits().n * 1000; if (g.choices?.length) return { r: ok, pick: { item: g, qty: n } }; C.add(g, n); return C.why ? was(C.why) : { r: ok, shut: true }; }
    if (k === "kind") { this.kind = v; return { r: ok }; }
    if (k === "anyadd") { if (!this.h.kinds?.().some(([x]) => x === this.kind)) return was("tl_why_item"); const n = this.u.typed(); if (!n) return { r: { ok: false, why: "" } }; const r = C.any(this.kind, n); return { r, shut: r.ok }; }
    if (k === "less" || k === "plus") { const l = C.sale()?.lines.find((x) => x.id === v); if (!l) return was("tl_why_state"); return { r: k === "plus" ? T.more(C.id, v, 1000) : T.less(C.id, v, l.qty % 1000 ? l.qty : Math.min(1000, l.qty), by) }; }
    if (k === "lineoff") { const l = C.sale()?.lines.find((x) => x.id === v); if (!l) return was("tl_why_state"); return { r: T.less(C.id, v, l.qty, by), shut: true }; }
    if (k === "lineok") {
      const l = C.sale()?.lines.find((x) => x.id === line); if (!l) return was("tl_why_state"); const d = this.u.digits(this.qty.trim()), n = l.qty % 1000 ? l.qty : /^\d{1,4}$/.test(d) ? Number(d) * 1000 : 0; if (!n) return was("tl_why_amount");
      if (n !== l.qty) { const r = n > l.qty ? T.more(C.id, line, n - l.qty) : T.less(C.id, line, l.qty - n, by); if (!r.ok) return { r }; } return { r: T.note(C.id, line, this.note), shut: true };
    }
    if (k === "noteok") return { r: T.note(C.id, "", this.note), shut: true };
    if (k === "buyer") { const b = this.h.buyers?.().find((x) => x.id === v) ?? null; if (v && !b) return was("tl_why_person"); return { r: T.buyer(C.id, b), shut: true }; }
    if (k === "star") { this.stars = this.stars.includes(v) ? this.stars.filter((x) => x !== v) : C.goods().some((g) => g.id === v) ? [...this.stars, v] : this.stars; return { r: ok }; }
    if (k === "up") { const i = this.stars.indexOf(v); if (i > 0) { const s = [...this.stars]; [s[i - 1], s[i]] = [s[i]!, s[i - 1]!]; this.stars = s; } return { r: ok }; }
    if (k === "tip") { this.tip = TS_TIPS.find((p) => String(p) === v) ?? 0; this.own = 0; return { r: ok }; }
    if (k === "tipok") { const n = this.u.typed(); if (!n) return { r: { ok: false, why: "" } }; this.own = n; return { r: ok, shut: true }; }
    return null;
  }
  input(key: string, value: string): boolean {
    if (key === "note") { this.note = value.slice(0, TS_NOTE_MOST); return true; } if (key === "qty") { this.qty = value.slice(0, 4); return true; } if (key !== "find") return false;
    this.find = value.slice(0, 60); const box = typeof document === "undefined" ? null : document.getElementById("tpFound"); if (box) box.innerHTML = this.foundHtml(); return true;
  }
}
