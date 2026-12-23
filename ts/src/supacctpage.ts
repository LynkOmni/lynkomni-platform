/** The supplier's own account beyond its portal page, as the supplier sees it (enterprise step 11, Johnny's STK-03;
 *  catalog/sourcing.v1.json supplier_account): sending a catalogue (typed, pasted or from a file), saying what it ships, turning what it
 *  shipped into an invoice and bidding in a live auction. Drawn only here, from an AcSupplierView (frozen copies for this supplier
 *  alone). Words live in web/portal (prefix su_) with the shared table's of_grid_ words. Acts are `${prefix}sk...`. */
import { SOURCING } from "./sourcing.generated.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { glDecimals } from "./glcore.js";
import { readXlsx, splitCsv } from "./statements.js";
import { uploadHtml } from "./placeholder.js";
import { acRowsFrom } from "./supacclive.js";
import type { AcProblem, AcRow, AcSupplierView, LiveSupplierAccount } from "./supacclive.js";
import { suMay } from "./supplierpage.js";
import type { SuLook } from "./supplierpage.js";

const skpEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A quantity in whole thousandths, as a number of units. */
export const skQty = (q: number): string => { const f = q % 1000; return f ? `${Math.trunc(q / 1000)}.${String(f).padStart(3, "0").replace(/0+$/, "")}` : String(q / 1000); };
export interface SkSaid { ok: boolean; text: string; vars?: Record<string, string | number> }
const SK_COLS: GridCol[] = [{ key: "item", label: "su_col_item", kind: "text", hint: "su_hint_item" }, { key: "name", label: "su_f_item_name", kind: "text", hint: "su_hint_item_name" }, { key: "unit", label: "su_f_unit", kind: "text", hint: "su_hint_unit" },
  { key: "price", label: "su_col_price", kind: "amount", hint: "su_hint_price" }, { key: "lead_days", label: "su_f_lead", kind: "amount", hint: "su_hint_lead" }, { key: "min_qty", label: "su_f_min", kind: "amount", hint: "su_hint_min" }];

export class SkSupplierPart {
  f: Record<string, string> = {}; grid = new DataGrid("skc", SK_COLS, 2); note: SkSaid | null = null;
  private chosen: { agreement: string; name: string; rows: AcRow[] } | null = null; private problems: AcProblem[] = [];
  private money = (cur: string) => (s: string): number | null => parseAmount(s.trim(), glDecimals(cur) ?? 2);
  private qty = (s: string): number | null => parseAmount(s.trim(), 3);

  html(v: AcSupplierView, L: SuLook, cur: string): string {
    const t = L.t, p = `${L.prefix}sk`, m = (n: number): string => skpEsc(L.money(n, cur));
    const btn = (act: string, word: string, cls = "secondary"): string => `<button class="${cls}" data-act="${skpEsc(`${p}:${act}`)}">${skpEsc(t(word))}</button>`;
    const field = (key: string, label: string, eg: string, mode = "text", say = ""): string => { const id = `skp_${key.replace(/[^\w]/g, "_")}`; return `<label class="of-field" for="${id}"><span>${skpEsc(say || t(label))}</span><input id="${id}" data-in="${skpEsc(`${p}:f:${key}`)}" inputmode="${mode}" autocomplete="off" value="${skpEsc(this.f[key] ?? "")}" placeholder="${skpEsc(t("su_eg", { x: eg }))}"></label>`; };
    const table = (head: string[], rows: string[][], num: number[] = []): string => { const h = head.map((x) => t(x)); return `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${skpEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${skpEsc(h[i])}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; };
    const section = (title: string, rule: string, body: string): string => `<section class="of-form"><h2>${skpEsc(t(title))}</h2><p class="note">${skpEsc(t(rule))}</p>${body}</section>`;
    const none = `<p class="note">${skpEsc(t("su_none"))}</p>`, no = (s: string): string => `<span dir="ltr">${skpEsc(s)}</span>`;

    // Catalogue.
    const cats = v.agreements.map((a) => [no(a.id), skpEsc(a.live ? t("su_cat_live", { n: a.live, day: a.day }) : t("su_cat_none")), `<strong>${skpEsc(a.waiting ? t("su_ss_waiting") : a.answer ? t("su_ss_turned_down") : a.live ? t("su_ss_accepted") : t("su_cat_none"))}</strong>${a.answer ? `<br><span class="note">${skpEsc(a.answer)}</span>` : ""}`]);
    const ag = this.f["agreement"] ?? v.agreements[0]?.id ?? "", canDocs = suMay(L.role, "documents");
    const bad = this.problems.length ? `<div class="of-bad-rows">${table(["su_col_row", "su_col_item", "su_col_problem"], this.problems.slice(0, 20).map((x) => [String(x.row || ""), no(x.item), skpEsc(t(x.why))]))}${this.problems.length > 20 ? `<p class="note">${skpEsc(t("su_more_problems", { n: this.problems.length - 20 }))}</p>` : ""}</div>` : "";
    const file = this.chosen ? `<div>${uploadHtml(this.chosen.name, 100, "queued", t)}<p class="note">${skpEsc(t("su_rows_read", { n: this.chosen.rows.length }))}</p></div>` : "";
    const catForm = v.agreements.length && canDocs ? `<label class="of-field" for="skAg"><span>${skpEsc(t("su_f_agreement"))}</span><select id="skAg" data-in="${skpEsc(p)}:f:agreement">${v.agreements.map((a) => `<option value="${skpEsc(a.id)}"${a.id === ag ? " selected" : ""}>${skpEsc(a.id)}</option>`).join("")}</select></label>
      <label class="of-field" for="skFile"><span>${skpEsc(t("su_cat_file"))}</span><input id="skFile" type="file" accept=".csv,.xlsx" data-file="${skpEsc(L.prefix)}catfile:${skpEsc(ag)}"></label><p class="note">${skpEsc(t("su_cat_columns"))}</p>${file}
      <h3>${skpEsc(t("su_cat_type"))}</h3>${this.grid.html(t, skpEsc, p)}${bad}<div class="acl-acts">${btn(`upload:${ag}`, "su_cat_send", "primary")}</div>` : "";

    // Orders: what ships, and what may be invoiced.
    const canDo = suMay(L.role, "confirm");
    const orders = v.orders.map((o) => {
      const rows = o.lines.map((l) => [no(l.sku), skpEsc(skQty(l.ordered)), skpEsc(skQty(l.shipped)), skpEsc(skQty(l.invoiced)), m(l.price)]);
      const ship = canDo && o.open ? `<details${Object.keys(this.f).some((k) => k.startsWith(`ship:${o.id}`) && this.f[k]) ? " open" : ""}><summary>${skpEsc(t("su_ship"))}</summary><div class="acl-form">${o.lines.filter((l) => l.shipped < l.ordered).map((l) => field(`ship:${o.id}:q:${l.sku}`, "", skQty(l.ordered - l.shipped), "decimal", t("su_f_ship_qty", { sku: l.sku }))).join("")}${field(`ship:${o.id}:day`, "su_f_ship_day", "2026-12-31", "numeric")}${field(`ship:${o.id}:arrives`, "su_f_arrives", "2026-12-31", "numeric")}${field(`ship:${o.id}:ref`, "su_f_tracking", "TRK-204")}</div><div class="acl-acts">${btn(`ship:${o.id}`, "su_ship_send", "primary")}</div></details>` : "";
      const inv = canDo && o.billable ? `<details${Object.keys(this.f).some((k) => k.startsWith(`inv:${o.id}`) && this.f[k]) ? " open" : ""}><summary>${skpEsc(t("su_make_invoice"))}</summary><p class="note">${skpEsc(t("su_make_invoice_how"))}</p><div class="acl-form">${field(`inv:${o.id}:no`, "su_f_invoice_no", "INV-204")}${field(`inv:${o.id}:day`, "su_f_invoice_day", "2026-12-31", "numeric")}${field(`inv:${o.id}:tax`, "su_f_tax", "20", "decimal")}</div><div class="acl-acts">${btn(`invoice:${o.id}`, "su_send_invoice", "primary")}</div></details>` : "";
      return `<div class="of-form"><h3>${no(o.id)}</h3>${table(["su_col_item", "su_col_ordered", "su_col_shipped", "su_col_invoiced", "su_unit_price"], rows, [1, 2, 3, 4])}${ship}${inv}</div>`;
    }).join("");
    const ships = v.ships.length ? table(["su_col_no", "su_col_order", "su_f_ship_day", "su_f_arrives", "su_col_qty", "su_f_tracking"], v.ships.map((s) => [no(s.id), no(s.release), skpEsc(s.day), skpEsc(s.arrives), skpEsc(skQty(s.qty)), no(s.ref || "–")]), [4]) : "";
    const invs = v.invoices.length ? table(["su_f_invoice_no", "su_col_order", "su_f_invoice_day", "su_col_net", "su_col_total", "su_col_state"], v.invoices.map((i) => [no(i.number), no(i.release), skpEsc(i.date), m(i.net), m(i.total), `<strong>${skpEsc(t(`su_is_${i.state}`))}</strong>${i.answer ? `<br><span class="note">${skpEsc(i.answer)}</span>` : ""}`]), [3, 4]) : "";

    // Auctions.
    const auc = v.auctions.map((a) => {
      const live = a.state === "live" && suMay(L.role, "bid");
      const tiles = [["su_au_rank", a.rank ? String(a.rank) : t("su_au_no_bid")], ["su_au_mine", a.mine ? L.money(a.mine.total, cur) : t("su_au_no_bid")], ...(a.best !== null ? [["su_au_best", L.money(a.best, cur)]] : []), ["su_au_next", L.money(Math.max(0, a.next), cur)]] as [string, string][];
      const rows = a.lines.map((l, i) => [no(l.sku), skpEsc(`${skQty(l.qty)} ${l.unit}`), live ? `<input id="skBid_${skpEsc(a.id)}_${i}" aria-label="${skpEsc(t("su_f_price_for", { sku: l.sku }))}" data-in="${skpEsc(p)}:f:bid:${skpEsc(a.id)}:${i}" inputmode="decimal" autocomplete="off" value="${skpEsc(this.f[`bid:${a.id}:${i}`] ?? "")}" placeholder="${skpEsc(t("su_eg", { x: "14.00" }))}">` : a.mine ? m(a.mine.prices[i]!) : skpEsc(t("su_no_bid"))]);
      return `<div class="of-form"><h3>${skpEsc(a.title)} ${no(a.id)}</h3><p class="note"><strong>${skpEsc(t(`su_as_${a.state}`))}</strong> · ${skpEsc(t("su_au_times", { from: a.starts.replace("T", " "), to: a.ends.replace("T", " ") }))}</p><div class="gl-tiles">${tiles.map(([k, x]) => `<div class="gl-tile"><span class="note">${skpEsc(t(k))}</span><strong>${skpEsc(x)}</strong></div>`).join("")}</div>${table(["su_col_item", "su_col_qty", "su_col_price"], rows)}${live ? `<div class="acl-acts">${btn(`bid:${a.id}`, "su_au_bid", "primary")}</div>` : ""}</div>`;
    }).join("");
    return `<div class="of-col">${section("su_catalogue", "su_catalogue_rule", (cats.length ? table(["su_f_agreement", "su_cat_now", "su_col_state"], cats) : none) + catForm)}
      ${section("su_orders", "su_orders_rule", orders || none)}${ships ? section("su_ships", "su_ships_rule", ships) : ""}${invs ? section("su_invoices", "su_invoices_rule", invs) : ""}
      ${section("su_auctions", "su_auctions_rule", auc || none)}</div>`;
  }
  /** A catalogue file: read here, checked row by row, and sent only with the button. Its kind comes from its bytes. */
  async file(A: LiveSupplierAccount, agreement: string, bytes: Uint8Array, name: string, cur: string): Promise<SkSaid> {
    this.chosen = null; this.problems = [];
    try {
      const zip = bytes[0] === 0x50 && bytes[1] === 0x4b, table = zip ? await readXlsx(bytes) : bytes.subarray(0, 4096).includes(0) ? [] : splitCsv(new TextDecoder().decode(bytes));
      const rows = acRowsFrom(table, this.money(cur), this.qty); if (!rows.length) return { ok: false, text: "su_why_file" };
      this.chosen = { agreement, name, rows }; this.problems = A.checkRows(agreement, rows);
      return this.problems.length ? { ok: false, text: "su_why_catalogue" } : { ok: true, text: "su_ok_file", vars: { n: rows.length } };
    } catch { return { ok: false, text: "su_why_file" }; }
  }
  input(key: string, value: string): boolean {
    if (key.startsWith("f:")) { this.f[key.slice(2)] = value; if (key === "f:agreement") { this.chosen = null; this.problems = []; return true; } return false; }
    return this.grid.input(key, value) && false;
  }
  /** What the supplier pressed; null when it is not this part's. An empty text means nothing to say. */
  act(parts: readonly string[], A: LiveSupplierAccount, me: string, reg: string, cur: string): SkSaid | null {
    const [head = "", k = "", v = ""] = parts, f = this.f; if (head !== "sk") return null;
    const said = (r: { ok: boolean; why?: string }, word: string, vars: Record<string, string | number> = {}): SkSaid => (r.ok ? { ok: true, text: word, vars } : { ok: false, text: r.why ?? "su_why_state" });
    const clear = (start: string): void => { for (const x of Object.keys(f)) if (x.startsWith(start)) delete f[x]; };
    if (k === this.grid.id) { this.grid.act(parts.slice(1).join(":")); return { ok: true, text: "" }; }
    if (k === "upload") {
      const typed = acRowsFrom(this.grid.filled().map((r) => (SOURCING.supplier_account.catalogue.columns as readonly string[]).map((c) => r[c] ?? "")), this.money(cur), this.qty);
      const rows = this.chosen?.agreement === v ? [...this.chosen.rows, ...typed] : typed, r = A.upload(me, reg, v, rows);
      this.problems = r.problems ?? []; if (r.ok) { this.chosen = null; this.grid.reset(2); }
      return said(r, "su_ok_catalogue");
    }
    if (k === "ship") {
      const pre = `ship:${v}:`, lines = Object.keys(f).filter((x) => x.startsWith(`${pre}q:`) && f[x]!.trim()).map((x) => ({ sku: x.slice(pre.length + 2), qty: this.qty(f[x]!) ?? NaN }));
      const r = A.shipNotice(me, reg, v, { day: (f[`${pre}day`] ?? "").trim(), arrives: (f[`${pre}arrives`] ?? "").trim(), ref: f[`${pre}ref`] ?? "", lines }); if (r.ok) clear(pre); return said(r, "su_ok_shipped");
    }
    if (k === "invoice") {
      const pre = `inv:${v}:`, tax = parseAmount((f[`${pre}tax`] ?? "").trim() || "0", 2);
      const r = A.invoice(me, reg, v, { number: f[`${pre}no`] ?? "", date: (f[`${pre}day`] ?? "").trim(), taxBp: tax ?? NaN }); if (r.ok) clear(pre);
      return said(r, A.invoices.find((x) => x.id === r.id)?.state === "held" ? "su_ok_invoice_held" : "su_ok_invoice");
    }
    if (k === "bid") {
      const a = A.auction(v), prices = (a?.lines ?? []).map((_, i) => this.money(cur)(f[`bid:${v}:${i}`] ?? "") ?? NaN), r = A.auctionBid(me, reg, v, prices);
      if (r.ok) clear(`bid:${v}:`); return said(r, "su_ok_au_bid", { n: r.rank ?? 0 });
    }
    return null;
  }
}
