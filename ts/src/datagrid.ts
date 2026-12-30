/** Editable tables for typing data straight in (owner rule 2026-12-02): rows and cells a person types into, adds and removes,
 *  or fills at once by pasting rows copied from a spreadsheet (tab or comma separated). The grid only holds what was typed; the
 *  service checks every row with its own rules before anything is saved and the problem of each row is shown on that row. One
 *  part for every service that needs it (LynkAcc journal lines, opening balances and bank lines first). Words: of_grid_* in
 *  web/office. Acts and inputs carry the host's prefix, so the host routes them as its own. */

import { calParse, calPlace, calToday } from "./calendar.js";
import { hintFor } from "./hints.js";
import type { HintKind } from "./hints.js";

/** A column. hint is a word key (an example in the reader's language); format is a hint that is a format, the same in every
 *  language (an email, a phone number, a country code: example gives the page's own country code). rest marks a last
 *  column whose value may hold a comma (two numbers of a place): a pasted line's remaining cells all go into it. */
export interface GridCol { key: string; label: string; kind: "text" | "amount" | "date" | "choice"; options?: readonly [string, string][]; hint?: string; format?: HintKind; example?: string; /** an example that is the same in every language (a number, a time) */ eg?: string; long?: boolean; rest?: true }   // long: a whole sentence, shown on several lines so it can be read
export type GridRow = Record<string, string>;
type Tf = (key: string, vars?: Record<string, string | number>) => string;

export class DataGrid {
  rows: GridRow[];
  constructor(readonly id: string, readonly cols: readonly GridCol[], start = 2, private fill: GridRow = {}) {
    this.rows = Array.from({ length: start }, () => this.blank());
  }
  private blank(): GridRow { return Object.fromEntries(this.cols.map((c) => [c.key, this.fill[c.key] ?? ""])); }
  /** A row nothing was typed in: every typing cell empty or as it started (a choice alone does not count as typing). */
  private isBlank(r: GridRow): boolean { return this.cols.every((c) => c.kind === "choice" || (r[c.key] ?? "").trim() === "" || (r[c.key] ?? "") === (this.fill[c.key] ?? "")); }
  /** Rows with anything typed in them (a row left as it started counts as empty). */
  filled(): GridRow[] { return this.rows.filter((r) => this.cols.some((c) => (r[c.key] ?? "").trim() !== "" && (r[c.key] ?? "") !== (this.fill[c.key] ?? ""))); }
  reset(start = 2): void { this.rows = Array.from({ length: start }, () => this.blank()); }
  /** Rows pasted from a spreadsheet: one row per line, cells by tab (or comma when there is no tab), in column order. A choice
   *  cell takes the option whose value or label matches. Returns how many rows were added. */
  paste(text: string): number {
    const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim());
    let n = 0;
    for (const line of lines) {
      const cells = line.includes("\t") ? line.split("\t") : line.split(",");
      const row = this.blank();
      this.cols.forEach((c, i) => {
        const v = (c.rest ? cells.slice(i).join(",") : cells[i] ?? "").trim();
        if (!v) return;
        row[c.key] = c.kind === "choice" ? (c.options?.find(([val, lab]) => val === v || lab === v || lab.startsWith(`${v} `))?.[0] ?? row[c.key]!) : c.kind === "date" ? calParse(v, "day", calPlace.of?.().locale ?? "en-GB", calToday(), true) ?? v : v;   // a spreadsheet writes dates its own way
      });
      const emptyAt = this.rows.findIndex((r) => this.isBlank(r));
      if (emptyAt >= 0) this.rows[emptyAt] = row; else this.rows.push(row);
      n++;
    }
    if (n) { const kept = this.rows.filter((r) => !this.isBlank(r)); if (kept.length) this.rows = kept; }   // a paste leaves no empty starting rows between its lines
    return n;
  }
  /** The table: one typing box per cell, Remove on each row, Add a row, and the paste box. problems[i] is row i's word key. */
  html(t: Tf, esc: (s: string) => string, prefix: string, problems: readonly (string | null)[] = []): string {
    const box = (c: GridCol, r: number): string => {
      const id = `dg-${this.id}-${r}-${c.key}`, v = this.rows[r]![c.key] ?? "", label = `${t(c.label)} · ${t("of_grid_row", { n: r + 1 })}`;
      if (c.kind === "choice" && !(c.options ?? []).some(([val]) => val === v) && (c.options ?? []).length) { this.rows[r]![c.key] = (c.options ?? []).some(([val]) => val === this.fill[c.key]) ? this.fill[c.key]! : c.options![0]![0]; }   // what shows is what is saved
      if (c.kind === "choice") return `<select id="${id}" aria-label="${esc(label)}" data-in="${prefix}:${this.id}:${r}:${c.key}">${(c.options ?? []).map(([val, lab]) => `<option value="${esc(val)}"${val === this.rows[r]![c.key] ? " selected" : ""}>${esc(lab)}</option>`).join("")}</select>`;
      const mode = c.kind === "amount" ? "decimal" : c.kind === "date" ? "numeric" : "text";
      const eg = r !== 0 ? "" : c.eg ? c.eg : c.hint ? t(c.hint) : c.format ? hintFor(c.format, t, undefined, c.example) : "";
      if (c.long) return `<textarea id="${id}" class="dg-long" rows="${Math.min(5, Math.max(2, Math.ceil(v.length / 18)))}" aria-label="${esc(label)}" data-in="${prefix}:${this.id}:${r}:${c.key}" autocomplete="off"${eg ? ` placeholder="${esc(t("of_grid_eg", { x: eg }))}"` : ""}>${esc(v)}</textarea>`;
      return `<input id="${id}" aria-label="${esc(label)}" data-in="${prefix}:${this.id}:${r}:${c.key}"${c.kind === "date" ? ' data-date="day"' : ""} inputmode="${mode}" autocomplete="off" value="${esc(v)}"${eg ? ` placeholder="${esc(t("of_grid_eg", { x: eg }))}"` : ""}>`;   // examples only on the first row, marked as examples, so an empty table never looks like real lines
    };
    const rows = this.rows.map((_, r) => {
      const why = problems[r];
      return `<tr${why ? ' class="dg-bad"' : ""}>${this.cols.map((c) => `<td data-label="${esc(t(c.label))}">${box(c, r)}</td>`).join("")}<td class="dg-act"><button class="link" data-act="${prefix}:${this.id}:del:${r}" aria-label="${esc(t("of_grid_remove", { n: r + 1 }))}"${this.rows.length <= 1 ? ' disabled data-why="of_grid_last"' : ""}>${esc(t("of_grid_remove_short"))}</button></td></tr>${why ? `<tr class="dg-why"><td colspan="${this.cols.length + 1}">${esc(t("of_grid_row", { n: r + 1 }))}: ${esc(t(why))}</td></tr>` : ""}`;
    }).join("");
    return `<div class="dg-wrap${this.cols.length >= 5 || this.cols.length + this.cols.filter((c) => c.long).length >= 6 ? " dg-many" : ""}"><table class="of-table dg"><thead><tr>${this.cols.map((c) => `<th>${esc(t(c.label))}</th>`).join("")}<th><span class="sr-only">${esc(t("of_col_action"))}</span></th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="acl-acts"><button class="secondary" data-act="${prefix}:${this.id}:add">${esc(t("of_grid_add"))}</button></div>
      <details class="dg-paste"${this.pasted ? " open" : ""}><summary>${esc(t("of_grid_paste"))}</summary><label class="of-field" for="dg-${this.id}-paste"><span>${esc(t("of_grid_paste_how"))}</span><textarea id="dg-${this.id}-paste" rows="3" data-draft data-in="${prefix}:${this.id}:paste" placeholder="${esc(this.cols.some((c) => c.eg) ? this.cols.map((c) => c.eg ?? (c.hint ? t(c.hint) : "")).join(", ") : t("of_grid_paste_hint"))}"></textarea></label>
      <div class="acl-acts"><button class="secondary" data-act="${prefix}:${this.id}:fill">${esc(t("of_grid_fill"))}</button></div></details>`;
  }
  private pasted = "";
  /** A press inside this grid (rest is what follows the host's prefix); returns the rows added by a paste, or -1 when not this grid's. */
  act(rest: string): number {
    const [id, what = "", n = ""] = rest.split(":");
    if (id !== this.id) return -1;
    if (what === "add") this.rows.push(this.blank());
    else if (what === "del") { const i = Number(n); if (this.rows.length > 1 && i >= 0 && i < this.rows.length) this.rows.splice(i, 1); }
    else if (what === "fill") { const added = this.paste(this.pasted); this.pasted = ""; return added; }
    return 0;
  }
  /** Typing inside this grid; returns false when it was not this grid's. */
  input(rest: string, value: string): boolean {
    const [id, r = "", key = ""] = rest.split(":");
    if (id !== this.id) return false;
    if (r === "paste") { this.pasted = value; return true; }
    const row = this.rows[Number(r)];
    if (row && this.cols.some((c) => c.key === key)) row[key] = value.replace(/\s*\n\s*/g, " ");
    return true;
  }
}
