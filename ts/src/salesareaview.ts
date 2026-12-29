/** LynkStat's Sales by area on screen (MAP): the areas on LynkMap with a heat map of what was sold, the same as a table that can be printed
 *  or sent, and a table for sales that are not in LynkInv. Rules: ts/src/salesareas.ts. Words: web/office (sla_). The host binds data-act
 *  (of:sla:...) and data-in (of:sla:...). */
import { DataGrid } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { noticeHtml } from "./errorbox.js";
import { INV_DECIMALS } from "./invlive.js";
import type { LiveInvoices } from "./invlive.js";
import type { LocPlace } from "./location.js";
import { mwLand } from "./mapworld.js";
import type { PlaceBook } from "./placebook.js";
import { PlaceMap } from "./placemap.js";
import type { PlShow } from "./placemap.js";
import { slReport } from "./salesareas.js";
import type { SlReport, SlSale } from "./salesareas.js";
import { STATS } from "./stats.generated.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface SlCtx { t: Tf; money: (n: number) => string; icon: (id: string) => string; places: PlaceBook; currency: () => string; inv: () => LiveInvoices | null }
export const SLA_PAGES = ["stat_areas"] as const;
/** The farthest a customer may be from a larger town and still count as near it (a working value). */
const SL_NEAR_M = 100_000, SL_LEAST = STATS.public.min_group;
const slEsc = (s: unknown): string => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const slTown = (at: LocPlace): { name: string; at: LocPlace } | null => { const t = mwLand().town(at, SL_NEAR_M); return t ? { name: t.name, at: t.at } : null; };
/** Invented rows of the sample: how many customers a town has and what the first one bought, in whole units. */
const SL_SAMPLE: readonly [string, number, number][] = [["Nairobi", 9, 4200], ["Kigali", 7, 3100], ["Kampala", 6, 2600], ["Mombasa", 5, 1500], ["Arusha", 2, 900]];

export class SalesAreaView {
  note: { ok: boolean; text: string } | null = null; sampleOn = false; typed: SlSale[] = [];
  private g = new DataGrid("sl", [{ key: "customer", label: "of_customer", kind: "text", hint: "of_hint_customer" }, { key: "place", label: "sla_col_town", kind: "text", eg: "Nairobi" }, { key: "net", label: "of_col_amount", kind: "amount", eg: "1200" }], 1);
  private r: SlReport | null = null; private map: PlaceMap;
  constructor(private c: SlCtx) { this.map = new PlaceMap((k, v) => this.t(k, v), "of:sla", "slMap", () => c.places, () => this.show()); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private T = (k: string, v?: Record<string, string | number>): string => slEsc(this.c.t(k, v));
  /** Everything invoiced and not only drafted, in the books' own currency, and the rows put in here. */
  sales(): SlSale[] {
    const L = this.c.inv(); return [...(L ? L.invoices.filter((i) => i.no).map((i) => { const n = L.customer(i.customer)?.name ?? i.customer; return { customer: n, place: n, net: i.base.net }; }) : []), ...this.typed];
  }
  private pct = (bp: number | null): string => (bp === null ? "–" : `${(bp / 100).toFixed(1)}%`);
  private show(): PlShow | null {
    const r = this.r; if (!r || r.few) return null;
    return { title: "sla_title", rule: "sla_rule", heat: r.heat.map((h) => ({ at: h.at, n: 1, w: h.w })), marks: [...r.areas.map((a) => ({ key: a.name, place: a.name, at: a.at, text: String(a.customers), name: `${a.name}: ${this.t("sla_n", { n: a.customers })}, ${this.c.money(a.net)}` })), ...r.unplaced.map((n) => ({ key: "", place: n, text: "", name: n }))],
      card: (key) => { const a = r.areas.find((x) => x.name === key); return a ? `<p><strong>${slEsc(a.name)}</strong> · ${this.T("sla_n", { n: a.customers })} · ${slEsc(this.c.money(a.net))} · ${this.pct(a.share)}</p>` : ""; } };
  }
  draw(): string {
    const all = this.sales(), r = this.r = slReport(all, (n) => this.c.places.get(n)?.at ?? null, slTown, SL_LEAST), row = (name: string, n: number, net: number, bp: number | null): string => `<tr><td data-label="${this.T("gv_col_area")}">${slEsc(name)}</td><td class="of-num" data-label="${this.T("of_fig_customers")}">${n}</td><td class="of-num" data-label="${this.T("of_fig_sales")}">${slEsc(this.c.money(net))}</td><td class="of-num" data-label="${this.T("sc_col_share")}">${this.pct(bp)}</td></tr>`;
    const table = r.few ? "" : `<section class="of-form"><h2>${this.T("of_page_stat_areas")}</h2><table class="of-table of-stack"><thead><tr><th>${this.T("gv_col_area")}</th><th class="of-num">${this.T("of_fig_customers")}</th><th class="of-num">${this.T("of_fig_sales")}</th><th class="of-num">${this.T("sc_col_share")}</th></tr></thead><tbody>${r.areas.map((a) => row(a.name, a.customers, a.net, a.share)).join("")}${r.other ? row(this.t("sla_other"), r.other.customers, r.other.net, r.other.share) : ""}${row(this.t("of_total"), r.customers, r.total, r.total > 0 ? 10_000 : null)}</tbody></table><p class="note">${this.T("sla_other_why", { n: SL_LEAST })}</p></section>`;
    const says = this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") }) : "";
    const empty = r.few ? `<div class="of-empty"><p>${this.T(all.length ? "sla_few" : "so_none", { n: SL_LEAST })}</p>${all.length ? "" : `<div class="acl-acts"><button class="secondary" data-act="of:sla:sample">${this.T("so_load_sample")}</button></div>`}</div>` : "";
    return `<h1>${this.T("of_page_stat_areas")}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${this.T("so_sample_on")}</span></p>` : ""}${says}${empty}${this.map.html()}${table}
      <section class="of-form"><h2>${this.T("sla_add")}</h2><p class="note">${this.T("sla_add_rule")}</p>${this.g.html(this.c.t, slEsc, "of:sla:grid")}<div class="acl-acts"><button class="primary" data-act="of:sla:save">${this.T("crl_check_add")}</button></div></section>`;
  }
  private save(): void {
    const d = INV_DECIMALS[this.c.currency()] ?? 2, keep: typeof this.g.rows = []; let n = 0, why = "";
    for (const x of this.g.filled()) { const net = parseAmount(x["net"] ?? "", d), customer = (x["customer"] ?? "").trim(), place = (x["place"] ?? "").trim(); if (!customer || !place) why ||= "sla_why_names"; else if (net === null) why ||= "sla_why_amount"; if (!customer || !place || net === null) { keep.push(x); continue; } this.typed.push({ customer, place, net }); n++; }
    if (keep.length) this.g.rows = keep; else this.g.reset(1); this.note = why ? { ok: false, text: this.t(why) } : n ? { ok: true, text: this.t("crl_added", { n }) } : { ok: false, text: this.t("sla_why_names") };
  }
  /** Invented sales, put in the way a person would, and said to be a sample. */
  sample(): void {
    const per = 10 ** (INV_DECIMALS[this.c.currency()] ?? 2); let k = 0; this.sampleOn = true;
    for (const [town, n, first] of SL_SAMPLE) for (let i = 0; i < n; i++) this.typed.push({ customer: `${this.t("of_customer")} ${++k}`, place: town, net: (first - i * 130) * per });
  }
  act(a: string, who = "u-owner"): boolean {
    if (!a.startsWith("of:sla:")) return false; const k = a.slice(7); if (!k.startsWith("grid")) this.note = null;
    const m = this.map.act(a, who); if (m) this.note = m.note; else if (k === "sample") this.sample(); else if (k === "save") this.save(); else if (k.startsWith("grid:")) this.g.act(k.slice(5)); return true;
  }
  input(key: string, v: string): boolean { if (!key.startsWith("of:sla:")) return false; if (!this.map.input(key, v) && key.startsWith("of:sla:grid:")) this.g.input(key.slice(12), v); return true; }
  reset(): void { this.note = null; }
}
