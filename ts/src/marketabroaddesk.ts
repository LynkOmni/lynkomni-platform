/** The shop's side of selling to other countries (rules: ts/src/marketabroad.ts; the cloud: services/market_abroad.py): the countries it
 *  also sends to with its fee and days, and what customs asks about each item, both in the shared editable table. Words: web/market (mkd_a_). */
import { DataGrid, type GridCol, type GridRow } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { noticeHtml } from "./errorbox.js";
import { MAB, mabFacts, mabRows, type MabFacts, type MabRow } from "./marketabroad.js";

/** items: only goods that may travel. ready: the partner that guarantees the import costs is signed here. */
export interface AbdDesk { home: string; currency: string; ready: boolean; rows: MabRow[]; items: { id: string; name: string; category: string }[]; facts: Record<string, MabFacts> }
export type AbdAsk = { what: "abroad"; rows: MabRow[] } | { what: "abroad_facts"; facts: Record<string, MabFacts> };
export interface AbdLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number, d?: number) => string; parse: (s: string) => number | null; decimals: number; online: boolean; countries: readonly { code: string; name: string }[] }
const ABD_ROW = { country: "mkd_a_e_country", fee: "mkd_o_e_price", days: "mkd_a_e_days" } as const, ABD_FACT: Record<string, string> = { kind: "mkd_a_e_kind", what: "mkd_a_e_what", origin: "mkd_choose", grams: "mkd_a_e_grams", code: "mkd_a_e_code" };

export class AbroadDesk {
  private to: DataGrid | null = null; private facts: DataGrid | null = null; private toBad: (string | null)[] = []; private factBad: (string | null)[] = []; private told = false;
  constructor(readonly d: AbdDesk) {}
  private plain(n: number | null, dec: number): string { return n === null ? "" : (n / 10 ** dec).toFixed(dec).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, ""); }
  private lands(o: AbdLook, home: boolean): [string, string][] { return [["", "–"], ...o.countries.filter((c) => /^[A-Z]{2}$/.test(c.code) && (home || c.code !== this.d.home)).map((c): [string, string] => [c.code, c.name]).sort((a, b) => a[1].localeCompare(b[1]))]; }
  private grids(o: AbdLook): [DataGrid, DataGrid] {
    if (!this.to || !this.facts) {
      const a: GridCol[] = [{ key: "to", label: "fd_country", kind: "choice", options: this.lands(o, false) }, { key: "fee", label: "mkd_a_fee", kind: "amount", eg: o.num(15) }, { key: "more", label: "mkd_a_more", kind: "amount", eg: o.num(5) }, { key: "from", label: "mkd_a_from", kind: "amount", eg: "6" }, { key: "until", label: "mkd_a_to", kind: "amount", eg: "12" }];
      const b: GridCol[] = [{ key: "item", label: "mkd_o_name", kind: "choice", options: this.d.items.map((x) => [x.id, x.name]) }, { key: "what", label: "mkd_a_what", kind: "text", long: true }, { key: "origin", label: "mkd_a_made", kind: "choice", options: this.lands(o, true) }, { key: "grams", label: "mkd_a_grams", kind: "amount", eg: "600" }, { key: "code", label: "mkd_a_code", kind: "text", eg: "6105.10" }];
      this.to = new DataGrid("mab", a, this.d.rows.length ? 0 : 1); this.facts = new DataGrid("maf", b, 0);
      if (this.d.rows.length) this.to.rows = this.d.rows.map((r) => ({ to: r.to, fee: this.plain(r.fee, o.decimals), more: this.plain(r.more, o.decimals), from: String(r.days[0] ?? ""), until: String(r.days[1] ?? "") }));
      this.facts.rows = this.d.items.map((x) => { const f = this.d.facts[x.id]; return { item: x.id, what: f?.what ?? "", origin: f?.origin ?? (/^[A-Z]{2}$/.test(this.d.home) ? this.d.home : ""), grams: f?.grams ? String(f.grams) : "", code: f?.code ?? "" }; });
    }
    return [this.to, this.facts];
  }
  private whole(v: string | undefined): number | null { const n = (v ?? "").trim() ? parseAmount(v!, 0) : null; return n; }
  private rows(o: AbdLook, all: readonly GridRow[]): MabRow[] { return all.map((r) => ({ to: r["to"] ?? "", fee: o.parse(r["fee"] ?? ""), more: (r["more"] ?? "").trim() ? o.parse(r["more"]!) : 0, days: [this.whole(r["from"]) ?? -1, this.whole(r["until"]) ?? -1] })); }
  html(o: AbdLook): string {
    const { t, esc } = o, [a, b] = this.grids(o), off = o.online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`, save = (k: string): string => `<div class="ms-acts"><button type="button" class="primary inline" data-act="ms:a:${k}" data-send${off}>${esc(t("mkd_o_save"))}</button></div>`;
    return `${this.told ? noticeHtml(t, { level: "success", text: t("mkd_o_saved") }) : ""}${this.d.ready ? "" : noticeHtml(t, { level: "info", text: t("mko_a_soon") })}<section class="card" data-form><h2>${esc(t("mkd_a_tab"))}</h2><p>${esc(t("mkd_a_note"))}</p>${a.html(t, esc, "ms:a", this.toBad.map((x) => x))}${save("rows")}</section>
      <section class="card" data-form><h2>${esc(t("mkd_a_facts"))}</h2><p>${esc(t("mkd_a_facts_note"))}</p>${this.d.items.length ? `${b.html(t, esc, "ms:a", this.factBad)}${save("facts")}` : `<p class="sub">${esc(t("mkd_a_e_kind"))}</p>`}</section>`;
  }
  input(k: string, v: string): boolean { this.told = false; for (const g of [this.to, this.facts]) if (g && (k === `${g.id}:paste` || k.startsWith(`${g.id}:`))) g.input(k, v); return false; }
  act(rest: string, o: AbdLook): AbdAsk | null {
    const [a, b] = this.grids(o), what = rest.split(":")[0]!; this.told = false;
    if (what === "mab" || what === "maf") { (what === "mab" ? a : b).act(rest); return null; }
    if (!o.online) return null;
    if (what === "rows") {
      const full = a.filled(), rows = this.rows(o, full), bad = mabRows(rows, this.d.home); this.toBad = a.rows.map((r) => { const i = full.indexOf(r), w = i < 0 ? null : bad[i]!; return w ? ABD_ROW[w] : null; });
      return bad.some(Boolean) ? null : { what: "abroad", rows };
    }
    if (what === "facts") {
      const out: Record<string, MabFacts> = {}; this.factBad = b.rows.map((r) => {
        const x = this.d.items.find((y) => y.id === r["item"]); if (!x || !((r["what"] ?? "").trim() || (r["grams"] ?? "").trim() || (r["code"] ?? "").trim())) return null;       // a line nobody filled in is an item sold only at home
        const f: MabFacts = { what: (r["what"] ?? "").trim(), origin: r["origin"] ?? "", grams: this.whole(r["grams"]), code: (r["code"] ?? "").trim() }, why = mabFacts(x.category, f)[0]; if (!why) out[x.id] = f; return why ? ABD_FACT[why]! : null;
      });
      return this.factBad.some(Boolean) ? null : { what: "abroad_facts", facts: out };
    }
    return null;
  }
  kept(): void { this.told = true; this.toBad = []; this.factBad = []; }
}
export const abdMay = (category: string): boolean => (MAB.categories as readonly string[]).includes(category);
