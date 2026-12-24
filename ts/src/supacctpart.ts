/** What a supplier does on its account page (enterprise step 11, Johnny's STK-03): reading a catalogue file, sending the catalogue, a ship
 *  notice, an invoice or a bid through the engine ts/src/supacclive.ts. The page itself is drawn only by ts/src/supacctpage.ts. */
import { SOURCING } from "./sourcing.generated.js";
import { parseAmount } from "./enterprise.js";
import { glDecimals } from "./glcore.js";
import { readXlsx, splitCsv } from "./statements.js";
import { acRowsFrom } from "./supacclive.js";
import type { AcProblem, AcRow, AcSupplierView, LiveSupplierAccount } from "./supacclive.js";
import { SK_COLS, skSupplierHtml } from "./supacctpage.js";
import type { SuLook } from "./supplierpage.js";
import { DataGrid } from "./datagrid.js";

export interface SkSaid { ok: boolean; text: string; vars?: Record<string, string | number> }
export class SkSupplierPart {
  f: Record<string, string> = {}; grid = new DataGrid("skc", SK_COLS, 2); note: SkSaid | null = null;
  chosen: { agreement: string; name: string; rows: AcRow[] } | null = null; problems: AcProblem[] = [];
  private money = (cur: string) => (s: string): number | null => parseAmount(s.trim(), glDecimals(cur) ?? 2);
  private qty = (s: string): number | null => parseAmount(s.trim(), 3);

  html(v: AcSupplierView, L: SuLook, cur: string): string { return skSupplierHtml(v, L, cur, this); }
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
