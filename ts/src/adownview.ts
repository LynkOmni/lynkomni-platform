/** Files of products and sales, figures of the business's own, the details on its invoices, the products of an ad by a rule, and the owner's locks by
 *  website, country and person (LynkAds, EVERY OPTION piece 3), on ts/src/adown.ts. Drawn only here, inside Your ads. In real use
 *  services/ad_own.py and services/ad_world.py keep and do it all. Words adp_ow_. */
import { AD_BRING } from "./adown.generated.js";
import { adBillWrong, adGoodsFile, adMadeWrong, adSalesFile, adTable } from "./adown.js";
import type { AoBad, AoBill, AoFigure, AoGood, AoHow, AoKind, AoPart, AoSale } from "./adown.js";
import { noticeHtml } from "./errorbox.js";
import { uploadHtml } from "./placeholder.js";
import { readXlsx, splitCsv } from "./statements.js";

export interface AoLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: string; btn: { primary: string; secondary: string } }
/** In the business's own currency, as its till writes it. */
export const adOwnMoney = (locale: string, currency: string, minor: number, decimals: number): string => new Intl.NumberFormat(locale, { style: "currency", currency }).format(minor / 10 ** decimals);
const AO_COL: Readonly<Record<AoKind, readonly string[]>> = { goods: ["adp_ow_c_code", "adp_name", "adp_price", "adp_ow_c_left"], sales: ["adp_ow_c_order", "adp_ow_c_day", "adp_ow_c_amount", "adp_ow_c_ad"] };
const AO_WHY: Readonly<Record<string, readonly [string, string]>> = { many: ["", "adp_ow_e_many"], column: ["", "adp_ow_e_column"], name: ["adp_name", "adp_ow_e_none"], price: ["adp_price", "adp_ow_e_read"], amount: ["adp_ow_c_amount", "adp_ow_e_read"], stock: ["adp_ow_c_left", "adp_ow_e_read"], twice: ["", "adp_ow_e_twice"], number: ["adp_ow_c_order", "adp_ow_e_none"], day: ["adp_ow_c_day", "adp_ow_e_read"], old: ["", "adp_ow_e_old"], code: ["adp_ow_c_ad", "adp_ow_e_code"], had: ["", "adp_ow_e_had"] };
export interface AoHost { may: () => boolean; practice: () => boolean; today: () => number; currency: () => string; decimals: (currency: string) => number; /** what may stand in the column with the ad */ codes: () => Record<string, string>; had: () => string[]; sold: (rows: readonly AoSale[]) => void; log: (type: string, payload: Record<string, unknown>) => void }

export class AdOwnPage {
  goods: AoGood[] = []; first = "day"; private text: Record<AoKind, string> = { goods: "", sales: "" }; private read: { kind: AoKind; good: (AoGood | AoSale)[]; bad: AoBad[]; person: number; file: boolean } | null = null; private filed = false; private unreadable = "";
  constructor(private h: AoHost) {}
  private btn(L: AoLook, act: string, word: string, main = false, say = "", v: Record<string, string | number> = {}): string { return `<button type="button" class="${main ? L.btn.primary : L.btn.secondary}" data-act="adp:${act}"${say ? ` aria-label="${L.esc(`${L.t(word, v)}: ${say}`)}"` : ""}>${L.esc(L.t(word, v))}</button>`; }
  private part(L: AoLook, kind: AoKind): string {
    const { t, esc } = L, num = (n: number): string => new Intl.NumberFormat(L.locale).format(n), id = `adOw_${kind}`, r = this.read?.kind === kind ? this.read : null, word = kind === "goods" ? "adp_ow_goods" : "adp_ow_sales", cur = this.h.currency();
    const rows = r ? `<div aria-live="polite">${r.file ? uploadHtml(t("adp_ow_file"), 0, "queued", t) : ""}${r.bad.length ? noticeHtml(t, { level: "warning", text: t("adp_ow_bad", { n: num(r.bad.length) }) }) : ""}${r.person ? `<p class="sv-note">${esc(t("adp_ow_person"))}</p>` : ""}${r.bad.length ? `<ul class="sv-rows">${r.bad.slice(0, 20).map(([n, why]) => `<li><span class="sv-main"><span class="sv-nm">${n ? esc(t("adp_ow_line", { n: num(n) })) : esc(t(word))}</span><span class="sv-sub">${AO_WHY[why]![0] ? `${esc(t(AO_WHY[why]![0]))}: ` : ""}${esc(t(AO_WHY[why]![1], { n: num(AD_BRING.sales.back) }))}</span></span></li>`).join("")}</ul>` : ""}
      ${r.good.length ? `<ul class="sv-rows">${r.good.slice(0, 5).map((g) => `<li><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc("name" in g ? g.name : g.id)}</span></span><strong>${"name" in g ? (g.cents === null ? "–" : esc(adOwnMoney(L.locale, cur, g.cents, this.h.decimals(cur)))) : g.value === null ? "–" : esc(adOwnMoney(L.locale, cur, g.value, this.h.decimals(cur)))}</strong></li>`).join("")}</ul>${r.good.length > 5 ? `<p class="sv-note">${esc(t("adp_ow_more", { n: num(r.good.length - 5) }))}</p>` : ""}<p class="sv-btns">${this.btn(L, `o_ow_use:${kind}`, kind === "goods" ? "adp_ow_use" : "adp_ow_count", true, "", { n: num(r.good.length) })}</p>` : ""}</div>` : "";
    return `<h2>${esc(t(word))}</h2><p class="sv-note">${esc(t(kind === "goods" ? "adp_ow_goods_h" : "adp_ow_sales_h"))}</p>${kind === "goods" && this.goods.length ? `<p><strong>${esc(t("adp_ow_have", { n: num(this.goods.length) }))}</strong></p><p class="sv-btns">${this.btn(L, "o_ow_none", "adp_c_remove", false, t(word))}</p>` : ""}${this.h.may() ? `<p class="sv-note">${esc(t("adp_ow_cols"))} ${esc(AO_COL[kind].map((c, i) => `${num(i + 1)}. ${t(c)}`).join(" · "))}. ${esc(t("adp_ow_money", { n: cur }))}</p>
      ${kind === "sales" ? `<label class="sv-field" for="adOwFirst"><span>${esc(t("adp_ow_c_day"))}</span><select id="adOwFirst" data-in="adp:o_ow_first">${([["day", "adp_ow_dmy"], ["month", "adp_ow_mdy"]] as const).map(([k, w]) => `<option value="${k}"${k === this.first ? " selected" : ""}>${esc(t(w))}</option>`).join("")}</select></label>` : ""}
      <p class="sv-btns"><label class="${L.btn.secondary} bd-upload" for="${id}F"><span>${esc(t("adp_ow_file"))}</span></label><input class="bd-file" id="${id}F" type="file" accept=".csv,.tsv,.txt,.xlsx" data-file="adp:own_${kind}"></p><label class="sv-field" for="${id}"><span>${esc(t("adp_m_title"))}</span><textarea id="${id}" rows="4" dir="auto" data-in="adp:o_ow_${kind}" data-draft="adp:o_ow_${kind}" placeholder="${esc(kind === "goods" ? `A1; ${t("adp_x_bread")}; 2.50; 12` : "1001; 2026-12-01; 25.00; out0.meta")}">${esc(this.text[kind])}</textarea></label>
      ${this.unreadable === kind ? noticeHtml(t, { level: "error", text: t("adp_ow_e_file"), how: t("adp_m_title"), field: id }) : ""}<p class="sv-btns">${this.btn(L, `o_ow_see:${kind}`, "adp_ch_see", !r)}</p>${rows}` : ""}`;
  }
  html(L: AoLook): string { return `${this.h.practice() ? `<p class="sv-note sv-sample">${L.esc(L.t("adp_o_practice"))}</p>` : ""}${this.part(L, "goods")}${this.part(L, "sales")}`; }
  input(w: string, v: string): "typed" | "" { const k = w.slice(5); if (k === "goods" || k === "sales") { this.text[k] = v; if (this.read?.kind === k) this.read = null; return "typed"; } if (k === "first") { this.first = v; return "typed"; } return ""; }
  /** Rows of a chosen file: an Excel file by its bytes, any other as text with columns. */
  async file(kind: AoKind, bytes: Uint8Array): Promise<void> {
    this.unreadable = ""; this.read = null; this.filed = true;
    try { if (bytes[0] === 0x50 && bytes[1] === 0x4b) this.look(kind, await readXlsx(bytes)); else { const s = new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\ufeff/, ""); if (s.includes("\u0000")) throw new Error("bytes"); this.look(kind, splitCsv(s)); } } catch { this.unreadable = kind; }
  }
  private look(kind: AoKind, rows: string[][]): void {
    const dec = this.h.decimals(this.h.currency()), [good, bad] = kind === "goods" ? adGoodsFile(rows, dec) : adSalesFile(rows, this.h.codes(), this.h.had(), this.h.today(), dec, this.first === "day"); if (!rows.length) { this.unreadable = kind; return; } this.read = { kind, good, bad, person: adTable(kind, rows)[2], file: this.filed };
  }
  /** "" done, a word to say, null when it is not of this page. */
  act(w: string, v: string): "" | "adp_ok_kept" | null {
    if (!w.startsWith("o_ow_") || !["o_ow_see", "o_ow_use", "o_ow_none"].includes(w)) return null; if (!this.h.may()) return ""; const kind: AoKind = v === "sales" ? "sales" : "goods";
    if (w === "o_ow_none") { this.goods = []; this.h.log("adown.goods", { products: 0 }); return "adp_ok_kept"; }
    if (w === "o_ow_see") { this.filed = false; this.unreadable = ""; this.read = null; this.look(kind, splitCsv(this.text[kind])); return ""; }
    const r = this.read; if (!r || r.kind !== kind || !r.good.length) return "";
    if (kind === "goods") { this.goods = r.good as AoGood[]; this.h.log("adown.goods", { products: r.good.length }); } else { this.h.sold(r.good as AoSale[]); this.h.log("adown.sales", { sales: r.good.length }); }
    this.read = null; this.text[kind] = ""; return "adp_ok_kept";
  }
}

// ---- a figure of its own
const AO_PART: Readonly<Record<AoPart, string>> = { spent: "adp_spent", results: "adp_o_results", seen: "adp_w_seen", clicks: "adp_clicks" }, AO_HOW: Readonly<Record<AoHow, string>> = { per: "adp_ow_per", share: "adp_ow_share", less: "adp_ow_minus" };
export class AdFigurePage {
  list: AoFigure[] = []; f: AoFigure = { name: "", a: "clicks", how: "per", b: "results" };
  constructor(private log: (type: string, payload: Record<string, unknown>) => void) {}
  html(L: AoLook): string {
    const { t, esc } = L, pick = (k: "a" | "how" | "b", word: string, all: Readonly<Record<string, string>>): string => `<label class="sv-field" for="adOwF_${k}"><span>${esc(t(word))}</span><select id="adOwF_${k}" data-in="adp:o_of_${k}">${Object.entries(all).map(([x, w]) => `<option value="${x}"${x === this.f[k] ? " selected" : ""}>${esc(t(w))}</option>`).join("")}</select></label>`;
    return `<details class="ad-how"><summary>${esc(t("adp_ow_fig"))}</summary><p class="sv-note">${esc(t("adp_ow_fig_h"))}</p>${this.list.length ? `<ul class="sv-rows">${this.list.map((m, i) => `<li><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(m.name)}</span><span class="sv-sub">${esc(t(AO_PART[m.a]))} · ${esc(t(AO_HOW[m.how]))} · ${esc(t(AO_PART[m.b]))}</span></span><button type="button" class="${L.btn.secondary}" data-act="adp:o_of_off:${i}" aria-label="${esc(`${t("adp_c_remove")}: ${m.name}`)}">${esc(t("adp_c_remove"))}</button></li>`).join("")}</ul>` : ""}
      ${this.list.length < AD_BRING.figure.most ? `<label class="sv-field" for="adOwF_name"><span>${esc(t("adp_name"))}</span><input class="text" id="adOwF_name" maxlength="${AD_BRING.figure.letters}" data-in="adp:o_of_name" placeholder="${esc(t("adp_ow_fig_x"))}" value="${esc(this.f.name)}" autocomplete="off"></label><div class="ad-rule">${pick("a", "adp_ow_a", AO_PART)}${pick("how", "adp_ow_how", AO_HOW)}${pick("b", "adp_ow_b", AO_PART)}</div><p class="sv-btns"><button type="button" class="${L.btn.secondary}" data-act="adp:o_of_add">${esc(t("adp_save"))}</button></p>` : ""}</details>`;
  }
  input(w: string, v: string): "typed" | "" { const k = w.slice(5); if (k === "name" || k === "a" || k === "how" || k === "b") { (this.f as unknown as Record<string, string>)[k] = v; return "typed"; } return ""; }
  act(w: string, v: string): "" | [string, string] | null {
    if (w === "o_of_off") { this.list.splice(Number(v), 1); this.log("adown.figure", { n: this.list.length }); return ""; } if (w !== "o_of_add") return null;
    const bad = adMadeWrong(this.f, this.list.map((m) => m.name)); if (bad) return bad === "name" ? ["adOwF_name", "adp_e_name"] : bad === "twice" ? ["adOwF_name", "adp_wh_e_twice"] : ["adOwF_b", "adp_ow_e_pair"];
    this.list.push({ ...this.f, name: this.f.name.trim() }); this.f.name = ""; this.log("adown.figure", { n: this.list.length }); return "";
  }
}

// ---- the details on the invoices
export class AdBillPage {
  now: AoBill | null = null; open = false; f: AoBill = { name: "", address: "", country: "", tax: "" }; private bad: (keyof AoBill)[] = [];
  constructor(private h: { countries: () => readonly string[]; home: () => string; name: () => string; may: () => boolean; log: (type: string, payload: Record<string, unknown>) => void }) {}
  html(L: AoLook & { country: (code: string) => string }): string {
    const { t, esc } = L, b = this.now, e = (k: keyof AoBill, word: string): string => (this.bad.includes(k) ? noticeHtml(t, { level: "error", text: t(word), field: `adBill_${k}`, fix: { label: t("adp_edit"), focus: `adBill_${k}` } }) : "");
    const box = (k: "name" | "tax", word: string, hint: string): string => `<label class="sv-field" for="adBill_${k}"><span>${esc(t(word))}</span><input class="text" id="adBill_${k}" maxlength="${AD_BRING.bill[k]}" data-in="adp:bill_${k}" placeholder="${esc(hint)}" value="${esc(this.f[k])}" autocomplete="off" dir="auto"></label>`;
    return `<h2>${esc(t("adp_ow_bill"))}</h2><p class="sv-note">${esc(t("adp_ow_bill_h"))}</p>${b && !this.open ? `<address class="ad-bill" dir="auto" data-names="off"><strong>${esc(b.name)}</strong><br>${esc(b.address).replace(/\n/g, "<br>")}<br>${esc(L.country(b.country))}${b.tax ? `<br>${esc(t("adp_ow_tax"))}: <bdi>${esc(b.tax)}</bdi>` : ""}</address>` : ""}${!this.h.may() ? "" : this.open ? `${box("name", "adp_ow_bill_name", t("adp_ow_bill_x"))}${e("name", "adp_ow_e_bill")}<label class="sv-field" for="adBill_address"><span>${esc(t("adp_ow_address"))}</span><textarea id="adBill_address" rows="3" dir="auto" maxlength="${AD_BRING.bill.address}" data-in="adp:bill_address" data-draft="adp:bill_address" placeholder="${esc(t("adp_ow_address_x"))}">${esc(this.f.address)}</textarea></label>${e("address", "adp_ow_e_address")}
      <label class="sv-field" for="adBill_country"><span>${esc(t("adp_country"))}</span><select id="adBill_country" data-in="adp:bill_country">${this.h.countries().map((c): [string, string] => [c, L.country(c)]).sort((x, y) => x[1].localeCompare(y[1], L.locale)).map(([c, n]) => `<option value="${esc(c)}"${c === this.f.country ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>${e("country", "adp_e_countries")}${box("tax", "adp_ow_tax", "123456789")}${e("tax", "adp_ow_e_tax")}<p class="sv-btns"><button type="button" class="${L.btn.primary}" data-act="adp:bill_save">${esc(t("adp_save"))}</button><button type="button" class="${L.btn.secondary}" data-act="adp:bill_close">${esc(t("adp_ch_close"))}</button></p>` : `<p class="sv-btns"><button type="button" class="${L.btn.secondary}" data-act="adp:bill_open">${esc(t("adp_edit"))}</button></p>`}`;
  }
  input(w: string, v: string): boolean { const k = w.slice(5) as keyof AoBill; if (!w.startsWith("bill_") || !(k in this.f)) return false; this.f[k] = v; return true; }
  act(w: string): boolean | "kept" {
    if (!w.startsWith("bill_")) return false; if (!this.h.may()) return true; this.bad = [];
    if (w === "bill_open") { this.f = this.now ? { ...this.now } : { name: this.h.name(), address: "", country: this.h.home(), tax: "" }; this.open = true; return true; } if (w === "bill_close") { this.open = false; return true; }
    this.bad = adBillWrong(this.f, this.h.countries()); if (this.bad.length) return true; this.now = { name: this.f.name.trim(), address: this.f.address.trim(), country: this.f.country, tax: this.f.tax.trim() }; this.open = false; this.h.log("adown.bill", {}); return "kept";
  }
}
