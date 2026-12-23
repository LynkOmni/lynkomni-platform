/** The supplier's own account beyond its portal page, as the supplier sees it (enterprise step 11, Johnny's STK-03;
 *  catalog/sourcing.v1.json supplier_account): sending a catalogue (typed, pasted or from a file), saying what it ships, turning what it
 *  shipped into an invoice and bidding in a live auction. Drawn only here, from an AcSupplierView (frozen copies for this supplier
 *  alone), in the person's own account (account.lynkomni.com/buyers) and in LynkStock's preview; what they press is ts/src/supacctpart.ts.
 *  Words live in web/portal (prefix su_), the shared table's words included. Acts are `${prefix}sk...`. */
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { uploadHtml } from "./placeholder.js";
import type { AcProblem, AcRow, AcSupplierView } from "./supacclive.js";
import { suMay } from "./supplierpage.js";
import type { SuLook } from "./supplierpage.js";

const skpEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A quantity in whole thousandths, as a number of units. */
export const skQty = (q: number): string => { const f = q % 1000; return f ? `${Math.trunc(q / 1000)}.${String(f).padStart(3, "0").replace(/0+$/, "")}` : String(q / 1000); };
export const SK_COLS: GridCol[] = [{ key: "item", label: "su_col_item", kind: "text", hint: "su_hint_item" }, { key: "name", label: "su_f_item_name", kind: "text", hint: "su_hint_item_name" }, { key: "unit", label: "su_f_unit", kind: "text", hint: "su_hint_unit" },
  { key: "price", label: "su_col_price", kind: "amount", hint: "su_hint_price" }, { key: "lead_days", label: "su_f_lead", kind: "amount", hint: "su_hint_lead" }, { key: "min_qty", label: "su_f_min", kind: "amount", hint: "su_hint_min" }];

/** A date with its time, kept in one left-to-right piece so it never turns round inside right-to-left text. */
export const skWhen = (s: string): string => `\u2066${s.replace("T", " ")}\u2069`;
/** The shared table's words in this page's own pack: the account site does not carry LynkStock's words. */
const SK_GRID: Record<string, string> = { of_grid_add: "su_grid_add", of_grid_eg: "su_grid_eg", of_grid_fill: "su_grid_fill", of_grid_paste: "su_grid_paste", of_grid_paste_hint: "su_grid_paste_hint", of_grid_paste_how: "su_grid_paste_how", of_grid_remove: "su_grid_remove", of_grid_remove_short: "su_grid_remove_short", of_grid_row: "su_grid_row", of_col_action: "su_grid_action", of_grid_last: "su_grid_last" };
/** What the supplier has typed or chosen so far; the host keeps it. */
export interface SkTyped { f: Record<string, string>; grid: DataGrid; chosen: { agreement: string; name: string; rows: readonly AcRow[] } | null; problems: readonly AcProblem[] }
export const skTyped = (): SkTyped => ({ f: {}, grid: new DataGrid("skc", SK_COLS, 2), chosen: null, problems: [] });

export function skSupplierHtml(v: AcSupplierView, L: SuLook, cur: string, S: SkTyped): string {
  const t = L.t, gt = (k: string, x?: Record<string, string | number>): string => t(SK_GRID[k] ?? k, x), p = `${L.prefix}sk`, m = (n: number): string => skpEsc(L.money(n, cur));
  const btn = (act: string, word: string, cls = "secondary"): string => `<button class="${cls}" data-act="${skpEsc(`${p}:${act}`)}">${skpEsc(t(word))}</button>`;
  const field = (key: string, label: string, eg: string, mode = "text", say = ""): string => { const id = `skp_${key.replace(/[^\w]/g, "_")}`; return `<label class="of-field" for="${id}"><span>${skpEsc(say || t(label))}</span><input id="${id}" data-in="${skpEsc(`${p}:f:${key}`)}" inputmode="${mode}" autocomplete="off" value="${skpEsc(S.f[key] ?? "")}" placeholder="${skpEsc(t("su_eg", { x: eg }))}"></label>`; };
  const table = (head: string[], rows: string[][], num: number[] = []): string => { const h = head.map((x) => t(x)); return `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${skpEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${skpEsc(h[i])}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; };
  const section = (title: string, rule: string, body: string): string => `<section class="of-form"><h2>${skpEsc(t(title))}</h2><p class="note">${skpEsc(t(rule))}</p>${body}</section>`;
  const none = `<p class="note">${skpEsc(t("su_none"))}</p>`, no = (s: string): string => `<span dir="ltr">${skpEsc(s)}</span>`;

  // Catalogue.
  const cats = v.agreements.map((a) => [no(a.id), skpEsc(a.live ? t("su_cat_live", { n: a.live, day: a.day }) : t("su_cat_none")), `<strong>${skpEsc(a.waiting ? t("su_ss_waiting") : a.answer ? t("su_ss_turned_down") : a.live ? t("su_ss_accepted") : t("su_cat_none"))}</strong>${a.answer ? `<br><span class="note">${skpEsc(a.answer)}</span>` : ""}`]);
  const ag = S.f["agreement"] ?? v.agreements[0]?.id ?? "", canDocs = suMay(L.role, "documents");
  const bad = S.problems.length ? `<div class="of-bad-rows">${table(["su_col_row", "su_col_item", "su_col_problem"], S.problems.slice(0, 20).map((x) => [String(x.row || ""), no(x.item), skpEsc(t(x.why))]))}${S.problems.length > 20 ? `<p class="note">${skpEsc(t("su_more_problems", { n: S.problems.length - 20 }))}</p>` : ""}</div>` : "";
  const file = S.chosen ? `<div>${uploadHtml(S.chosen.name, 100, "queued", t)}<p class="note">${skpEsc(t("su_rows_read", { n: S.chosen.rows.length }))}</p></div>` : "";
  const catForm = v.agreements.length && canDocs ? `<label class="of-field" for="skAg"><span>${skpEsc(t("su_f_agreement"))}</span><select id="skAg" data-in="${skpEsc(p)}:f:agreement">${v.agreements.map((a) => `<option value="${skpEsc(a.id)}"${a.id === ag ? " selected" : ""}>${skpEsc(a.id)}</option>`).join("")}</select></label>
    <label class="of-field" for="skFile"><span>${skpEsc(t("su_cat_file"))}</span><input id="skFile" type="file" accept=".csv,.xlsx" data-file="${skpEsc(L.prefix)}catfile:${skpEsc(ag)}"></label><p class="note">${skpEsc(t("su_cat_columns"))}</p>${file}
    <h3>${skpEsc(t("su_cat_type"))}</h3>${S.grid.html(gt, skpEsc, p)}${bad}<div class="acl-acts">${btn(`upload:${ag}`, "su_cat_send", "primary")}</div>` : "";

  // Orders: what ships, and what may be invoiced.
  const canDo = suMay(L.role, "confirm");
  const orders = v.orders.map((o) => {
    const rows = o.lines.map((l) => [no(l.sku), skpEsc(skQty(l.ordered)), skpEsc(skQty(l.shipped)), skpEsc(skQty(l.invoiced)), m(l.price)]);
    const ship = canDo && o.open ? `<details${Object.keys(S.f).some((k) => k.startsWith(`ship:${o.id}`) && S.f[k]) ? " open" : ""}><summary>${skpEsc(t("su_ship"))}</summary><div class="acl-form">${o.lines.filter((l) => l.shipped < l.ordered).map((l) => field(`ship:${o.id}:q:${l.sku}`, "", skQty(l.ordered - l.shipped), "decimal", t("su_f_ship_qty", { sku: l.sku }))).join("")}${field(`ship:${o.id}:day`, "su_f_ship_day", "2026-12-31", "numeric")}${field(`ship:${o.id}:arrives`, "su_f_arrives", "2026-12-31", "numeric")}${field(`ship:${o.id}:ref`, "su_f_tracking", "TRK-204")}</div><div class="acl-acts">${btn(`ship:${o.id}`, "su_ship_send", "primary")}</div></details>` : "";
    const inv = canDo && o.billable ? `<details${Object.keys(S.f).some((k) => k.startsWith(`inv:${o.id}`) && S.f[k]) ? " open" : ""}><summary>${skpEsc(t("su_make_invoice"))}</summary><p class="note">${skpEsc(t("su_make_invoice_how"))}</p><div class="acl-form">${field(`inv:${o.id}:no`, "su_f_invoice_no", "INV-204")}${field(`inv:${o.id}:day`, "su_f_invoice_day", "2026-12-31", "numeric")}${field(`inv:${o.id}:tax`, "su_f_tax", "20", "decimal")}</div><div class="acl-acts">${btn(`invoice:${o.id}`, "su_send_invoice", "primary")}</div></details>` : "";
    return `<div class="of-form"><h3>${no(o.id)}</h3>${table(["su_col_item", "su_col_ordered", "su_col_shipped", "su_col_invoiced", "su_unit_price"], rows, [1, 2, 3, 4])}${ship}${inv}</div>`;
  }).join("");
  const ships = v.ships.length ? table(["su_col_no", "su_col_order", "su_f_ship_day", "su_f_arrives", "su_col_qty", "su_f_tracking"], v.ships.map((s) => [no(s.id), no(s.release), skpEsc(s.day), skpEsc(s.arrives), skpEsc(skQty(s.qty)), no(s.ref || "–")]), [4]) : "";
  const invs = v.invoices.length ? table(["su_f_invoice_no", "su_col_order", "su_f_invoice_day", "su_col_net", "su_col_total", "su_col_state"], v.invoices.map((i) => [no(i.number), no(i.release), skpEsc(i.date), m(i.net), m(i.total), `<strong>${skpEsc(t(`su_is_${i.state}`))}</strong>${i.answer ? `<br><span class="note">${skpEsc(i.answer)}</span>` : ""}`]), [3, 4]) : "";

  // Auctions.
  const auc = v.auctions.map((a) => {
    const live = a.state === "live" && suMay(L.role, "bid");
    const tiles = [["su_au_rank", a.rank ? String(a.rank) : t("su_au_no_bid")], ["su_au_mine", a.mine ? L.money(a.mine.total, cur) : t("su_au_no_bid")], ...(a.best !== null ? [["su_au_best", L.money(a.best, cur)]] : []), ["su_au_next", L.money(Math.max(0, a.next), cur)]] as [string, string][];
    const rows = a.lines.map((l, i) => [no(l.sku), skpEsc(`${skQty(l.qty)} ${l.unit}`), live ? `<input id="skBid_${skpEsc(a.id)}_${i}" aria-label="${skpEsc(t("su_f_price_for", { sku: l.sku }))}" data-in="${skpEsc(p)}:f:bid:${skpEsc(a.id)}:${i}" inputmode="decimal" autocomplete="off" value="${skpEsc(S.f[`bid:${a.id}:${i}`] ?? "")}" placeholder="${skpEsc(t("su_eg", { x: "14.00" }))}">` : a.mine ? m(a.mine.prices[i]!) : skpEsc(t("su_no_bid"))]);
    return `<div class="of-form"><h3>${skpEsc(a.title)} ${no(a.id)}</h3><p class="note"><strong>${skpEsc(t(`su_as_${a.state}`))}</strong> · ${skpEsc(t("su_au_times", { from: skWhen(a.starts), to: skWhen(a.ends) }))}</p><div class="gl-tiles">${tiles.map(([k, x]) => `<div class="gl-tile"><span class="note">${skpEsc(t(k))}</span><strong>${skpEsc(x)}</strong></div>`).join("")}</div>${table(["su_col_item", "su_col_qty", "su_col_price"], rows)}${live ? `<div class="acl-acts">${btn(`bid:${a.id}`, "su_au_bid", "primary")}</div>` : ""}</div>`;
  }).join("");
  return `<div class="of-col">${section("su_catalogue", "su_catalogue_rule", (cats.length ? table(["su_f_agreement", "su_cat_now", "su_col_state"], cats) : none) + catForm)}
    ${section("su_orders", "su_orders_rule", orders || none)}${ships ? section("su_ships", "su_ships_rule", ships) : ""}${invs ? section("su_invoices", "su_invoices_rule", invs) : ""}
    ${section("su_auctions", "su_auctions_rule", auc || none)}</div>`;
}
