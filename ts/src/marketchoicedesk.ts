/** The shop's own table of an item's sizes, colours and other choices, with its size guide (rules: ts/src/marketchoice.ts), in the shared
 *  editable table. The cloud (services/market.py put_choices) keeps it; every problem stands on its own row. Words: web/market (mkd_o_). */
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { MARKET } from "./market.generated.js";
import { mkProductCode } from "./market.js";
import { chMeasured, chProblem } from "./marketchoice.js";
import type { ChChart, ChUnit } from "./marketchoice.js";
import { CWH_KIND, CWH_MEASURE, cwhUnit } from "./marketchoiceview.js";
import type { CwLook } from "./marketchoiceview.js";

export interface CwRow { id: string; pick: Record<string, string>; price: number; stock: number | null; code: string }
export interface CwItem { id: string; title: string; kinds: string[]; rows: CwRow[]; chart: ChChart | null }
export type CwAsk = { what: "choices"; item: CwItem };
export interface CwDeskLook { t: CwLook["t"]; esc: CwLook["esc"]; num: CwLook["num"]; lang: string; money: CwLook["money"]; parse: (text: string) => number | null; decimals: number; online: boolean }
const CWH_WHY: Record<string, string> = { value: "mkd_o_e_value", twice: "mkd_o_e_twice", price: "mkd_o_e_price", stock: "mkd_o_e_stock", number: "mkd_o_e_number", code: "mkd_o_e_code" };

/** Choices of the shop's items: a list, and one item at a time in the shared editable table. */
export class ChoiceDesk {
  open = ""; told: { level: "success" | "error"; text: string; how?: string } | null = null; tried = false;
  private title = ""; private kinds: string[] = ["size"]; private grid = new DataGrid("mko", [], 0); private bad: (string | null)[] = []; private measures: string[] = []; private guide = new DataGrid("mkg", [], 0); private guideBad: (string | null)[] = []; private unit: ChUnit = "cm";
  constructor(readonly items: CwItem[], private readonly currency: string) {}
  private cols(o: CwDeskLook): GridCol[] { return [...this.kinds.map((k): GridCol => ({ key: k, label: CWH_KIND[k] ?? "mko_style", kind: "text", ...(k === "size" ? { eg: "M" } : {}) })), { key: "price", label: "mk_price", kind: "amount", eg: o.num(25) }, { key: "stock", label: "in_stock", kind: "amount", eg: "10" }, { key: "code", label: "barcode", kind: "text", eg: "4006381333931" }]; }
  private guideCols(): GridCol[] { return [{ key: "size", label: "mko_size", kind: "text", eg: "M" }, ...this.measures.map((m): GridCol => ({ key: m, label: CWH_MEASURE[m] ?? "mko_m_length", kind: "amount" }))]; }
  /** The table keeps what was typed when a kind of choice joins or leaves. */
  private again(o: CwDeskLook, rows = this.grid.rows): void { const c = this.cols(o); this.grid = new DataGrid("mko", c, 0); this.grid.rows = (rows.length ? rows : [{}, {}]).map((r) => ({ id: "", ...Object.fromEntries(c.map((x) => [x.key, ""])), ...r })); }
  private guideAgain(rows = this.guide.rows): void { const c = this.guideCols(); this.guide = new DataGrid("mkg", c, 0); this.guide.rows = (rows.length ? rows : [{}, {}]).map((r) => ({ ...Object.fromEntries(c.map((x) => [x.key, ""])), ...r })); }
  private plain(minor: number, o: CwDeskLook): string { return (minor / 10 ** o.decimals).toFixed(o.decimals); }
  private show(id: string, o: CwDeskLook): void {
    const x = this.items.find((y) => y.id === id); this.open = id; this.tried = false; this.told = null; this.bad = []; this.guideBad = []; this.title = x?.title ?? ""; this.kinds = [...(x?.kinds ?? ["size"])]; this.measures = [...(x?.chart?.measures ?? [])];
    this.again(o, (x?.rows ?? []).map((r) => ({ id: r.id, ...r.pick, price: this.plain(r.price, o), stock: r.stock === null ? "" : String(r.stock), code: r.code })));
    this.guideAgain(Object.entries(x?.chart?.rows ?? {}).map(([size, mm]) => ({ size, ...Object.fromEntries(mm.map((n, i) => [this.measures[i]!, String(chMeasured(n, this.unit) / 10)])) })));
  }
  html(o: CwDeskLook): string {
    const { t, esc } = o, said = this.told ? noticeHtml(t, { level: this.told.level, text: this.told.text, ...(this.told.how ? { how: this.told.how } : {}) } as Parameters<typeof noticeHtml>[1]) : "", off = o.online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`;
    if (!this.open) {
      const list = this.items.map((x) => { const p = x.rows.map((r) => r.price), a = Math.min(...p), b = Math.max(...p), left = x.rows.filter((r) => r.stock === 0).length; return `<li><button type="button" class="rowbtn" data-act="ms:o:open:${esc(x.id)}"><span class="main"><span class="nm" data-names="off">${esc(x.title)}</span><span class="sub">${esc(`${t("mko_n", { n: o.num(x.rows.length) })} · ${a === b ? o.money(a, this.currency) : `${o.money(a, this.currency)} – ${o.money(b, this.currency)}`}`)}</span>${left ? `<span class="sub">${esc(`${t("mk_out")}: ${o.num(left)}`)}</span>` : ""}</span></button></li>`; }).join("");
      return `${said}<section class="card"><h2>${esc(t("mkd_o_tab"))}</h2><p>${esc(t("mkd_o_note"))}</p><div class="ms-acts"><button type="button" class="primary inline" data-act="ms:o:open:new"><span>${esc(t("mkd_o_add"))}</span></button></div></section>${list ? `<ul class="list card" data-order="alpha" data-label=".nm">${list}</ul>` : ""}`;
    }
    const kinds = MARKET.choices.kinds.map((k) => { const on = this.kinds.includes(k), full = !on && this.kinds.length >= MARKET.choices.most_kinds; return `<label><input type="checkbox" data-act="toggle:ms:o:kind:${k}"${on ? " checked" : ""}${full ? ` disabled data-why="${esc(t("mkd_o_most", { n: o.num(MARKET.choices.most_kinds) }))}"` : ""}><span>${esc(t(CWH_KIND[k]!))}</span></label>`; }).join("");
    const ms = MARKET.choices.measures.map((m) => { const on = this.measures.includes(m), full = !on && this.measures.length >= MARKET.choices.most_measures; return `<label><input type="checkbox" data-act="toggle:ms:o:measure:${m}"${on ? " checked" : ""}${full ? ` disabled data-why="${esc(t("mkd_o_most", { n: o.num(MARKET.choices.most_measures) }))}"` : ""}><span>${esc(t(CWH_MEASURE[m]!))}</span></label>`; }).join("");
    const g = this.grid.html(t, esc, "ms:o", this.tried ? this.bad : []), noName = this.tried && !this.title.trim(), none = this.tried && !this.kinds.length;
    return `<button type="button" class="ghost inline" data-act="ms:o:close"><span>${esc(t("nv_back"))}</span></button>${said}<section class="card" data-form><label class="ms-field" for="choTitle"><span>${esc(t("mkd_o_name"))}</span><input class="text" id="choTitle" data-must type="text" dir="auto" maxlength="80" autocomplete="off" data-in="ms:o-title" placeholder="${esc(t("mko_x_shirt"))}" value="${esc(this.title)}"></label>${noName ? noticeHtml(t, { level: "error", text: t("mk_need"), field: "choTitle", how: t("mkd_o_name") }) : ""}
      <fieldset class="ms-choose" data-order="fixed" data-why="most_used"><legend>${esc(t("mkd_o_kinds"))}</legend>${kinds}</fieldset>${none ? noticeHtml(t, { level: "error", text: t("mk_need"), how: t("mkd_choose") }) : ""}
      <h3>${esc(t("mkd_o_tab"))}</h3><div class="of-phone">${g}</div></section>
      ${this.kinds.includes("size") ? `<section class="card"><h3>${esc(t("mko_guide"))}</h3><p class="sub">${esc(t("mkd_o_guide"))}</p><fieldset class="ms-choose" data-order="fixed" data-why="most_used"><legend class="sr-only">${esc(t("mko_guide"))}</legend>${ms}</fieldset>${this.measures.length ? `<div class="ms-tabs" role="group" aria-label="${esc(t("mko_guide"))}">${(["cm", "in"] as const).map((u) => `<button type="button" class="pk-chip" data-act="ms:o:unit:${u}" aria-pressed="${u === this.unit}">${esc(cwhUnit(u, o.lang))}</button>`).join("")}</div><div class="of-phone">${this.guide.html(t, esc, "ms:o", this.tried ? this.guideBad : [])}</div>` : ""}</section>` : ""}
      <div class="ms-acts"><button type="button" class="primary inline" data-send data-act="ms:o:save"${off}><span>${esc(t("mkd_o_save"))}</span></button></div>`;
  }
  input(k: string, v: string): void { if (k === "title") this.title = v; else if (!this.grid.input(k, v)) this.guide.input(k, v); }
  /** Whole millimetres from what was typed in the chosen unit, or null. */
  private mm(text: string): number | null { const m = /^\s*(\d{1,4})(?:[.,](\d{1,2}))?\s*$/.exec(text); if (!m) return null; const hundredths = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")), n = this.unit === "cm" ? Math.floor((hundredths + 5) / 10) : Math.floor((hundredths * 254 + 500) / 1000); return n > 0 && n <= MARKET.choices.measure_most_mm ? n : null; }
  act(rest: string, o: CwDeskLook): CwAsk | null {
    const [what = "", id = ""] = rest.split(":");
    if (this.grid.act(rest) >= 0 || this.guide.act(rest) >= 0) return null;
    if (what === "open") { this.show(id, o); return null; }
    if (what === "close") { this.open = ""; this.told = null; return null; }
    if (what === "kind") { this.kinds = this.kinds.includes(id) ? this.kinds.filter((k) => k !== id) : MARKET.choices.kinds.filter((k) => k === id || this.kinds.includes(k)); this.again(o); return null; }
    if (what === "measure") { this.measures = this.measures.includes(id) ? this.measures.filter((k) => k !== id) : MARKET.choices.measures.filter((k) => k === id || this.measures.includes(k)); this.guideAgain(); return null; }
    if (what === "unit") { const to = id === "in" ? "in" : "cm"; const turn = (v: string): string => { const n = this.mm(v); return n === null ? v : String(chMeasured(n, to) / 10); }; this.guide.rows = this.guide.rows.map((r) => ({ ...r, ...Object.fromEntries(this.measures.map((m) => [m, turn(r[m] ?? "")])) })); this.unit = to; return null; }
    return what === "save" && o.online ? this.save(o) : null;
  }
  private save(o: CwDeskLook): CwAsk | null {
    this.tried = true; this.told = null; const rows = this.grid.filled(); if (rows.length) this.grid.rows = rows;
    const picks = this.grid.rows.map((r) => Object.fromEntries(this.kinds.map((k) => [k, (r[k] ?? "").trim()]))), prices = this.grid.rows.map((r) => o.parse(r["price"] ?? "")), stock = this.grid.rows.map((r) => ((r["stock"] ?? "").trim() === "" ? null : /^\d{1,7}$/.test((r["stock"] ?? "").trim()) ? Number(r["stock"]) : NaN));
    this.bad = this.grid.rows.map((_, i) => (prices[i] === null ? CWH_WHY["price"]! : Number.isNaN(stock[i]) ? CWH_WHY["stock"]! : (this.grid.rows[i]!["code"] ?? "").trim() && !mkProductCode(this.grid.rows[i]!["code"]) ? CWH_WHY["code"]! : null));
    for (let i = 0; i < picks.length; i++) { const no = chProblem(this.kinds, picks.slice(0, i + 1)); if (no && no.row === i && CWH_WHY[no.why]) this.bad[i] = CWH_WHY[no.why]!; }
    const gr = this.measures.length && this.kinds.includes("size") ? this.guide.filled() : []; if (gr.length) this.guide.rows = gr;
    const sizes = picks.map((p) => (p["size"] ?? "").toLowerCase()); this.guideBad = gr.map((r) => (!sizes.includes((r["size"] ?? "").trim().toLowerCase()) || this.measures.some((m) => this.mm(r[m] ?? "") === null) ? CWH_WHY["number"]! : null));
    if (!this.title.trim() || !this.kinds.length || this.bad.some(Boolean) || this.guideBad.some(Boolean)) return null;
    const chart: ChChart | null = gr.length ? { measures: [...this.measures], rows: Object.fromEntries(gr.map((r) => [(r["size"] ?? "").trim(), this.measures.map((m) => this.mm(r[m] ?? "")!)])) } : null;
    return { what: "choices", item: { id: this.open, title: this.title.trim(), kinds: [...this.kinds], chart, rows: this.grid.rows.map((r, i) => ({ id: r["id"] ?? "", pick: picks[i]!, price: prices[i]!, stock: stock[i]!, code: (r["code"] ?? "").trim() })) } };
  }
  /** The cloud kept it (the host puts it into `items`); the list shows it. */
  kept(o: CwDeskLook): void { this.open = ""; this.tried = false; this.told = { level: "success", text: o.t("mkd_o_saved") }; }
}
