/** LynkStock's supplier account (enterprise step 11; catalog/sourcing.v1.json supplier_account): what a supplier does for itself beyond
 *  its registration and bids. It uploads its catalogue for a purchase agreement, lets a buyer fill a basket in its own shop, says what
 *  it ships, turns what it shipped into an invoice and bids in live reverse auctions. It stands on the sourcing engine
 *  (ts/src/sourcelive.ts) and the supplier portal's people, rights and log (ts/src/supportal.ts), and needs no books: LynkAcc takes the
 *  invoices as draft bills only through its own inbox door (EInvoiceInbox of ts/src/billsinlive.ts), handed in by the host.
 *  Money is whole minor units, quantities whole thousandths, days YYYY-MM-DD and auction times YYYY-MM-DDTHH:MM in UTC. */
import { SOURCING } from "./sourcing.generated.js";
import { mulDiv } from "./books.js";
import { srcDayOk } from "./sourcelive.js";
import type { EventLine, LiveSourcing } from "./sourcelive.js";
import type { LiveSupplierPortal } from "./supportal.js";

const SAC = SOURCING.supplier_account;
export interface AcRes { ok: boolean; why?: string; id?: string; value?: number }
export interface AcRow { item: string; name: string; unit: string; price: number; lead_days: number; min_qty: number }
export interface AcProblem { row: number; item: string; why: string }
export interface AcCatalogue { id: string; reg: string; agreement: string; person: string; day: string; rows: AcRow[]; state: (typeof SAC.catalogue.states)[number]; by: string | null; answer: string }
/** What an upload changes against the catalogue it would replace. change is in basis points of the old price. */
export interface AcDiff { added: string[]; removed: string[]; changed: { item: string; from: number; to: number; change: number; flagged: boolean }[]; outside: string[] }
export interface AcVisit { id: string; agreement: string; by: string; started: string; state: "open" | "back" | "ordered"; lines: { item: string; qty: number; price: number; why: string }[]; release: string | null }
export interface AcShip { id: string; release: string; reg: string; person: string; day: string; arrives: string; ref: string; lines: { sku: string; qty: number }[] }
export interface AcInvoice { id: string; release: string; reg: string; person: string; number: string; date: string; currency: string; lines: { sku: string; qty: number; price: number }[]; net: number; taxBp: number; total: number; state: (typeof SAC.invoice.states)[number]; by: string | null; answer: string }
/** An invoice as LynkAcc's inbox takes it (the shape of BiEDoc in ts/src/billsinlive.ts). The order is named
 *  beside it, not on the lines: quantities, prices and accepted goods were matched here already, and LynkAcc does not hold these orders. */
export interface AcBill { id: string; supplier_tax_id: string; number: string; date: string; currency: string; net: number; tax_bp: number; total: number; order: string; lines: { item: string; po: string; qty: number; price: number }[] }
export interface AcAuction {
  id: string; title: string; lines: EventLine[]; currency: string; starts: string; ends: string; ceiling: number; step: number; target: number; shows: (typeof SAC.auction.shows)[number];
  near: number; extend: number; maxExtensions: number; extensions: number; invited: string[]; by: string; closedBy: string | null; cancelled: string; event: string | null;
  bids: { reg: string; prices: number[]; total: number; at: string; n: number }[];
}
/** What one supplier sees of an auction: its own bids, its rank and, if chosen, the best total. Never a name, never how many others. */
export interface AcAuctionView { id: string; title: string; state: AcAuctionState; starts: string; ends: string; lines: readonly EventLine[]; ceiling: number; step: number; currency: string; mine: { total: number; prices: readonly number[]; at: string } | null; rank: number | null; best: number | null; next: number }
export type AcAuctionState = (typeof SAC.auction.states)[number];

/** One supplier's account beyond its portal page: frozen copies, for this supplier alone. */
export interface AcSupplierView {
  agreements: readonly { id: string; live: number; day: string; waiting: boolean; answer: string }[];
  orders: readonly { id: string; lines: readonly { sku: string; ordered: number; shipped: number; invoiced: number; price: number }[]; open: boolean; billable: boolean }[];
  ships: readonly { id: string; release: string; day: string; arrives: string; ref: string; qty: number }[];
  invoices: readonly { id: string; number: string; release: string; date: string; net: number; total: number; state: AcInvoice["state"]; answer: string }[];
  auctions: readonly AcAuctionView[];
}
/** Rows of a catalogue from a table (a CSV or spreadsheet file). Columns are matched by the register's names in the first row when it
 *  has them, and otherwise taken in the register's order. A number that cannot be read stays unread, so its row is reported. */
export function acRowsFrom(table: readonly (readonly string[])[], money: (s: string) => number | null, qty: (s: string) => number | null): AcRow[] {
  const cols = SAC.catalogue.columns as readonly string[], clean = (s: string | undefined): string => (s ?? "").trim(), first = (table[0] ?? []).map((c) => clean(c).toLowerCase().replace(/[\s-]+/g, "_"));
  const named = first.includes("item") && first.includes("price"), at = (k: string): number => (named ? first.indexOf(k) : cols.indexOf(k));
  const whole = (s: string): number => (s === "" ? 0 : /^\d+$/.test(s) ? Number(s) : NaN);
  return table.slice(named ? 1 : 0).filter((r) => r.some((c) => clean(c))).map((r) => { const g = (k: string): string => { const i = at(k); return i < 0 ? "" : clean(r[i]); };
    return { item: g("item"), name: g("name"), unit: g("unit"), price: money(g("price")) ?? NaN, lead_days: whole(g("lead_days")), min_qty: g("min_qty") === "" ? 0 : qty(g("min_qty")) ?? NaN }; });
}

const acTimeOk = (s: string): boolean => /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(s) && srcDayOk(s.slice(0, 10));
export const acAddMinutes = (s: string, n: number): string => new Date(Date.parse(`${s}:00Z`) + n * 60000).toISOString().slice(0, 16);
const acMinutes = (a: string, b: string): number => Math.round((Date.parse(`${b}:00Z`) - Date.parse(`${a}:00Z`)) / 60000);
const acWhole = (n: unknown, min: number): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= min;

export class LiveSupplierAccount {
  catalogues: AcCatalogue[] = []; visits: AcVisit[] = []; ships: AcShip[] = []; invoices: AcInvoice[] = []; auctions: AcAuction[] = [];
  private n = 0;
  /** now: the time in UTC, to the minute (YYYY-MM-DDTHH:MM). */
  constructor(readonly src: LiveSourcing, readonly portal: LiveSupplierPortal, private now: () => string) {}
  private id = (p: string): string => `${p}-${1000 + ++this.n}`;
  private decides = (by: string): boolean => !this.src.people.length || ["owner", "manager"].includes(this.src.people.find((p) => p.id === by)?.role ?? "");
  private onTeam = (by: string): boolean => !this.portal.person(by) && (!this.src.people.length || this.src.people.some((p) => p.id === by));

  // ---- catalogues ----------------------------------------------------------------------------------------------------------------
  /** Every problem in an upload, row by row (the first row is 1). An empty list means it may be sent. */
  checkRows(agreement: string, rows: readonly AcRow[]): AcProblem[] {
    const a = this.src.agreement(agreement), out: AcProblem[] = [], seen = new Set<string>();
    if (!a) return [{ row: 0, item: "", why: "su_why_not_yours" }];
    if (!rows.length || rows.length > SAC.catalogue.max_rows) return [{ row: 0, item: "", why: "su_why_rows" }];
    rows.forEach((r, i) => {
      const item = r.item.trim(), bad = (why: string): void => { out.push({ row: i + 1, item, why }); };
      if (!item || !r.name.trim() || !r.unit.trim()) bad("su_why_row_fill");
      if (item && seen.has(item)) bad("su_why_row_twice"); seen.add(item);
      if (!acWhole(r.price, 1)) bad("su_why_row_price");
      if (!acWhole(r.lead_days, 0) || r.lead_days > SAC.catalogue.max_lead_days || !acWhole(r.min_qty, 0)) bad("su_why_row_numbers");
      const l = a.lines.find((x) => x.sku === item);
      if (l && acWhole(r.price, 1) && r.price > l.price) bad("su_why_row_above");
      if (l && r.unit.trim() && r.unit.trim() !== l.unit) bad("su_why_row_unit");
    });
    return out;
  }
  /** Sends a whole catalogue for one of the supplier's own agreements. Nothing is kept while a single row is wrong. */
  upload(person: string, reg: string, agreement: string, rows: readonly AcRow[]): AcRes & { problems?: AcProblem[] } {
    const may = this.portal.allowed(person, reg, "documents", "catalogue", agreement); if (!may.ok) return may;
    if (this.src.agreement(agreement)?.reg !== reg) return { ok: false, why: "su_why_not_yours" };
    const problems = this.checkRows(agreement, rows); if (problems.length) return { ok: false, why: "su_why_catalogue", problems };
    for (const c of this.catalogues) if (c.agreement === agreement && c.state === "waiting") c.state = "replaced";
    const id = this.id("CAT");
    this.catalogues.push({ id, reg, agreement, person, day: this.src.today(), rows: rows.map((r) => ({ ...r, item: r.item.trim(), name: r.name.trim(), unit: r.unit.trim() })), state: "waiting", by: null, answer: "" });
    return { ok: true, id };
  }
  live = (agreement: string): AcCatalogue | undefined => this.catalogues.find((c) => c.agreement === agreement && c.state === "live");
  diff(id: string): AcDiff | null {
    const c = this.catalogues.find((x) => x.id === id); if (!c) return null;
    const old = this.live(c.agreement)?.rows ?? [], a = this.src.agreement(c.agreement)!;
    return {
      added: c.rows.filter((r) => !old.some((o) => o.item === r.item)).map((r) => r.item), removed: old.filter((o) => !c.rows.some((r) => r.item === o.item)).map((o) => o.item),
      changed: c.rows.flatMap((r) => { const o = old.find((x) => x.item === r.item); if (!o || o.price === r.price) return []; const change = mulDiv(r.price - o.price, 10000, o.price); return [{ item: r.item, from: o.price, to: r.price, change, flagged: Math.abs(change) > SAC.catalogue.flag_change_bps }]; }),
      outside: c.rows.filter((r) => !a.lines.some((l) => l.sku === r.item)).map((r) => r.item),
    };
  }
  /** Accepts a catalogue (checked again, as the agreement may have changed) or turns it down with a reason. A lower price than agreed
   *  asks for a change order, which someone else approves; until then orders keep the agreed price. */
  decideCatalogue(by: string, id: string, yes: boolean, reason = ""): AcRes & { changes?: string[] } {
    const c = this.catalogues.find((x) => x.id === id); if (!c || c.state !== "waiting") return { ok: false, why: "su_why_state" };
    if (!this.portal.staffMay(by, c.reg, "catalogue_decided", id)) return { ok: false, why: "su_why_staff" };
    if (!yes) { if (!reason.trim()) return { ok: false, why: "su_why_reason" }; c.state = "turned_down"; c.by = by; c.answer = reason.trim(); return { ok: true, id }; }
    if (this.checkRows(c.agreement, c.rows).length) return { ok: false, why: "su_why_catalogue" };
    const before = this.live(c.agreement); if (before) before.state = "replaced";
    c.state = "live"; c.by = by;
    const a = this.src.agreement(c.agreement)!, changes: string[] = [];
    for (const r of c.rows) {
      const l = a.lines.find((x) => x.sku === r.item);
      if (!l || r.price >= l.price || this.src.changes.some((x) => x.agreement === a.id && x.sku === r.item && x.field === "price" && x.state === "waiting" && x.value === r.price)) continue;
      const q = this.src.askChange(a.id, "price", r.price, by, c.id, r.item); if (q.ok) changes.push(q.id!);
    }
    return { ok: true, id, changes };
  }
  /** What a buyer finds: accepted catalogues of eligible suppliers with an agreement in force; only agreed items may be ordered. */
  search(words: string): { item: string; name: string; unit: string; price: number; lead_days: number; min_qty: number; agreement: string; reg: string; orderable: boolean }[] {
    const w = words.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return this.catalogues.filter((c) => c.state === "live").flatMap((c) => {
      const a = this.src.agreement(c.agreement)!; if (!this.src.inForce(a) || !this.src.eligible(a.reg)) return [];
      return c.rows.filter((r) => w.every((x) => `${r.item} ${r.name}`.toLowerCase().includes(x))).map((r) => { const l = a.lines.find((x) => x.sku === r.item); return { ...r, price: l?.price ?? r.price, agreement: a.id, reg: a.reg, orderable: !!l }; });
    }).sort((x, y) => Number(y.orderable) - Number(x.orderable) || x.item.localeCompare(y.item) || x.price - y.price);
  }

  // ---- a visit to the supplier's own shop --------------------------------------------------------------------------------------------
  startVisit(agreement: string, by: string): AcRes {
    const a = this.src.agreement(agreement); if (!a || !this.onTeam(by)) return { ok: false, why: "so_why_role" };
    if (!this.src.inForce(a)) return { ok: false, why: "sr_why_not_in_force" };
    if (!this.src.eligible(a.reg)) return { ok: false, why: "sr_why_not_eligible" };
    const id = this.id("VIS"); this.visits.push({ id, agreement, by, started: this.now(), state: "open", lines: [], release: null }); return { ok: true, id };
  }
  // PLACEHOLDER: a real shop's connection is ledger later item supplier_shop_connection; until then only the labelled sample calls this.
  /** CLOUD ONLY: the basket the supplier's shop sends back, once and in time. Each line says why it cannot be ordered, if it cannot. */
  basketBack(id: string, lines: readonly { item: string; qty: number; price: number }[]): AcRes {
    const v = this.visits.find((x) => x.id === id); if (!v || v.state !== "open") return { ok: false, why: "su_why_state" };
    if (acMinutes(v.started, this.now()) > SAC.shop_visit.minutes) return { ok: false, why: "su_why_visit_old" };
    const a = this.src.agreement(v.agreement)!;
    v.lines = lines.map((l) => { const g = a.lines.find((x) => x.sku === l.item); return { ...l, why: !g ? "sr_why_not_agreed" : !acWhole(l.qty, 1) || !acWhole(l.price, 1) ? "su_why_row_numbers" : l.price > g.price ? "su_why_row_above" : "" }; });
    v.state = "back"; return { ok: true, id, value: v.lines.filter((l) => !l.why).length };
  }
  /** Orders the lines that may be ordered, through the ordinary release order (agreed prices, cap and standing checked there). */
  orderBasket(id: string, due: string, by: string): AcRes {
    const v = this.visits.find((x) => x.id === id); if (!v || v.state !== "back") return { ok: false, why: "su_why_state" };
    if (!this.onTeam(by)) return { ok: false, why: "so_why_role" };
    const sum = new Map<string, number>(); for (const l of v.lines) if (!l.why) sum.set(l.item, (sum.get(l.item) ?? 0) + l.qty);
    const r = this.src.release(v.agreement, [...sum].map(([sku, qty]) => ({ sku, qty })), due, by); if (!r.ok) return r;
    v.state = "ordered"; v.release = r.id!; return r;
  }

  // ---- ship notices and invoices ------------------------------------------------------------------------------------------------------
  private mine(release: string, reg: string) { const r = this.src.releases.find((x) => x.id === release); return r && this.src.agreement(r.agreement)?.reg === reg ? r : null; }
  shipped = (release: string, sku: string): number => this.ships.filter((s) => s.release === release).reduce((s, x) => s + x.lines.filter((l) => l.sku === sku).reduce((a, l) => a + l.qty, 0), 0);
  invoiced = (release: string, sku?: string): number => this.invoices.filter((i) => i.release === release && i.state !== "turned_down").reduce((s, x) => s + x.lines.filter((l) => !sku || l.sku === sku).reduce((a, l) => a + l.qty, 0), 0);
  shipNotice(person: string, reg: string, release: string, o: { day: string; arrives: string; ref: string; lines: { sku: string; qty: number }[] }): AcRes {
    const may = this.portal.allowed(person, reg, "confirm", "ship", release); if (!may.ok) return may;
    const r = this.mine(release, reg); if (!r) return { ok: false, why: "su_why_not_yours" };
    if (!srcDayOk(o.day) || !srcDayOk(o.arrives) || o.day < r.day || o.arrives < o.day) return { ok: false, why: "su_why_date" };
    if (!o.lines.length || new Set(o.lines.map((l) => l.sku)).size !== o.lines.length || o.lines.some((l) => !acWhole(l.qty, 1))) return { ok: false, why: "sr_why_lines" };
    for (const l of o.lines) { const ordered = r.lines.filter((x) => x.sku === l.sku).reduce((s, x) => s + x.qty, 0); if (!ordered || this.shipped(release, l.sku) + l.qty > ordered) return { ok: false, why: "su_why_ship_more" }; }
    const id = this.id("SHN"); this.ships.push({ id, release, reg, person, day: o.day, arrives: o.arrives, ref: o.ref.trim(), lines: o.lines.map((l) => ({ ...l })) }); return { ok: true, id };
  }
  /** What a supplier may invoice now: shipped and not invoiced yet, at the order's own prices. */
  toInvoice(release: string): { sku: string; qty: number; price: number }[] {
    const r = this.src.releases.find((x) => x.id === release); if (!r) return [];
    return r.lines.filter((l, i) => r.lines.findIndex((x) => x.sku === l.sku) === i).map((l) => ({ sku: l.sku, price: l.price, qty: this.shipped(release, l.sku) - this.invoiced(release, l.sku) })).filter((l) => l.qty > 0);
  }
  /** Turns the order into an invoice. Quantities may be lowered, never raised; prices are the order's and are never typed. */
  invoice(person: string, reg: string, release: string, o: { number: string; date: string; taxBp: number; qty?: Record<string, number> }): AcRes {
    const may = this.portal.allowed(person, reg, "confirm", "invoice", release); if (!may.ok) return may;
    const r = this.mine(release, reg); if (!r) return { ok: false, why: "su_why_not_yours" };
    const number = o.number.trim(); if (!number) return { ok: false, why: "su_why_fill" };
    if (this.invoices.some((i) => i.reg === reg && i.number.toLowerCase() === number.toLowerCase() && i.state !== "turned_down")) return { ok: false, why: "su_why_number_twice" };
    if (!srcDayOk(o.date) || o.date < r.day || o.date > this.src.today()) return { ok: false, why: "su_why_date" };
    if (!acWhole(o.taxBp, 0) || o.taxBp > 10000) return { ok: false, why: "su_why_tax" };
    const open = this.toInvoice(release); if (!open.length) return { ok: false, why: "su_why_nothing_shipped" };
    if (o.qty && Object.keys(o.qty).some((k) => !open.some((l) => l.sku === k))) return { ok: false, why: "su_why_invoice_more" };
    const lines = open.map((l) => ({ ...l, qty: o.qty ? o.qty[l.sku] ?? 0 : l.qty }));
    if (lines.some((l, i) => !acWhole(l.qty, 0) || l.qty > open[i]!.qty)) return { ok: false, why: "su_why_invoice_more" };
    const kept = lines.filter((l) => l.qty > 0); if (!kept.length) return { ok: false, why: "sr_why_lines" };
    const net = kept.reduce((s, l) => s + mulDiv(l.qty, l.price, 1000), 0), id = this.id("SIV");
    this.invoices.push({ id, release, reg, person, number, date: o.date, currency: this.src.reg(reg)!.currency, lines: kept, net, taxBp: o.taxBp, total: net + mulDiv(net, o.taxBp, 10000), state: "held", by: null, answer: "" });
    this.recheck(); return { ok: true, id, value: net };
  }
  /** Moves held invoices on once enough goods were accepted, oldest first. Accepted goods are counted once, by order. */
  recheck(): void {
    for (const r of this.src.releases) {
      let good = r.received.reduce((s, g) => s + g.good, 0);
      for (const i of this.invoices.filter((x) => x.release === r.id && x.state !== "turned_down")) { good -= i.lines.reduce((s, l) => s + l.qty, 0); if (good < 0) break; if (i.state === "held") i.state = "sent"; }
    }
  }
  turnDownInvoice(by: string, id: string, reason: string): AcRes {
    const i = this.invoices.find((x) => x.id === id); if (!i || !["held", "sent"].includes(i.state)) return { ok: false, why: "su_why_state" };
    if (!this.portal.staffMay(by, i.reg, "invoice_turned_down", id)) return { ok: false, why: "su_why_staff" };
    if (!reason.trim()) return { ok: false, why: "su_why_reason" };
    i.state = "turned_down"; i.by = by; i.answer = reason.trim(); this.recheck(); return { ok: true, id };
  }
  /** LynkAcc's inbox door: every sent invoice is handed over once, and then becomes a draft bill a person confirms there. */
  receive(): AcBill[] {
    this.recheck();
    return this.invoices.filter((i) => i.state === "sent").map((i) => { i.state = "taken"; return { id: i.id, supplier_tax_id: this.src.reg(i.reg)!.tax_id, number: i.number, date: i.date, currency: i.currency, net: i.net, tax_bp: i.taxBp, total: i.total, order: i.release, lines: i.lines.map((l) => ({ item: l.sku, po: "", qty: l.qty, price: l.price })) }; });
  }

  // ---- reverse auctions ---------------------------------------------------------------------------------------------------------------
  auction = (id: string): AcAuction | undefined => this.auctions.find((a) => a.id === id);
  auctionState(a: AcAuction): AcAuctionState { const t = this.now(); return a.cancelled ? "cancelled" : a.event ? "closed" : t < a.starts ? "planned" : t < a.ends ? "live" : "ended"; }
  createAuction(o: Pick<AcAuction, "title" | "lines" | "starts" | "ends" | "ceiling" | "step" | "target" | "shows" | "near" | "extend" | "maxExtensions" | "invited">, by: string): AcRes {
    const m = SAC.auction;
    if (!this.onTeam(by)) return { ok: false, why: "so_why_role" };
    if (!o.title.trim()) return { ok: false, why: "sr_why_title" };
    if (!o.lines.length || o.lines.some((l) => !l.sku.trim() || !acWhole(l.qty, 1))) return { ok: false, why: "sr_why_lines" };
    if (!acTimeOk(o.starts) || !acTimeOk(o.ends) || o.starts <= this.now() || o.ends <= o.starts || acMinutes(o.starts, o.ends) > m.max_minutes) return { ok: false, why: "sr_why_auction_times" };
    if (!acWhole(o.ceiling, 1) || !acWhole(o.step, 1) || !acWhole(o.target, 1) || o.step >= o.ceiling || o.target > o.ceiling) return { ok: false, why: "sr_why_auction_money" };
    if (!(m.shows as readonly string[]).includes(o.shows) || !acWhole(o.near, 0) || !acWhole(o.extend, 0) || !acWhole(o.maxExtensions, 0) || o.maxExtensions > m.max_extensions || o.near > 60 || o.extend > 60) return { ok: false, why: "sr_why_auction_extend" };
    const regs = [...new Set(o.invited.map((k) => this.src.reg(k)?.id ?? ""))];
    if (regs.length < m.min_invited) return { ok: false, why: "sr_why_invite_more" };
    if (regs.some((k) => !this.src.eligible(k))) return { ok: false, why: "sr_why_not_eligible" };
    const cur = new Set(regs.map((k) => this.src.reg(k)!.currency)); if (cur.size !== 1) return { ok: false, why: "sr_why_auction_currency" };
    const id = this.id("AUC");
    this.auctions.push({ ...o, id, title: o.title.trim(), lines: o.lines.map((l) => ({ ...l, sku: l.sku.trim() })), currency: [...cur][0]!, invited: regs, by, extensions: 0, closedBy: null, cancelled: "", event: null, bids: [] });
    return { ok: true, id };
  }
  /** Each supplier's last bid, best first; equal totals rank by who bid first. For the business only. */
  ranking(a: AcAuction): AcAuction["bids"] { return a.invited.flatMap((r) => { const b = a.bids.filter((x) => x.reg === r).pop(); return b ? [b] : []; }).sort((x, y) => x.total - y.total || x.n - y.n); }
  auctionBid(person: string, reg: string, id: string, prices: readonly number[]): AcRes & { rank?: number; ends?: string } {
    const may = this.portal.allowed(person, reg, "bid", "auction_bid", id); if (!may.ok) return may;
    const a = this.auction(id); if (!a || !a.invited.includes(reg)) return { ok: false, why: "sr_why_not_invited" };
    if (this.auctionState(a) !== "live") return { ok: false, why: "sr_why_auction_not_live" };
    if (!this.src.eligible(reg)) return { ok: false, why: "sr_why_not_eligible" };
    if (prices.length !== a.lines.length || prices.some((p) => !acWhole(p, 1))) return { ok: false, why: "sr_why_bid_lines" };
    const total = a.lines.reduce((s, l, i) => s + mulDiv(l.qty, prices[i]!, 1000), 0), last = a.bids.filter((b) => b.reg === reg).pop();
    if (total > (last ? last.total - a.step : a.ceiling)) return { ok: false, why: last ? "sr_why_auction_step" : "sr_why_auction_ceiling" };
    const lead = this.ranking(a)[0]?.reg, t = this.now();
    a.bids.push({ reg, prices: [...prices], total, at: t, n: a.bids.length + 1 });
    const rank = this.ranking(a).findIndex((b) => b.reg === reg) + 1;
    if (rank === 1 && lead !== reg && a.extend && acMinutes(t, a.ends) <= a.near && a.extensions < a.maxExtensions) { a.ends = acAddMinutes(a.ends, a.extend); a.extensions += 1; }
    return { ok: true, id, value: total, rank, ends: a.ends };
  }
  auctionFor(person: string, reg: string, id: string): AcAuctionView | AcRes {
    const may = this.portal.allowed(person, reg, "view", "auction_view", id); if (!may.ok) return may;
    const a = this.auction(id); if (!a || !a.invited.includes(reg)) return { ok: false, why: "sr_why_not_invited" };
    const rk = this.ranking(a), i = rk.findIndex((b) => b.reg === reg), m = i < 0 ? null : rk[i]!;
    return Object.freeze({ id: a.id, title: a.title, state: this.auctionState(a), starts: a.starts, ends: a.ends, lines: Object.freeze(a.lines.map((l) => Object.freeze({ ...l }))), ceiling: a.ceiling, step: a.step, currency: a.currency,
      mine: m ? Object.freeze({ total: m.total, prices: Object.freeze([...m.prices]), at: m.at }) : null, rank: i < 0 ? null : i + 1, best: a.shows === "rank_and_best" ? rk[0]?.total ?? null : null, next: m ? m.total - a.step : a.ceiling });
  }
  /** Everything this supplier may see and do here; one logged look. */
  viewFor(person: string, reg: string): AcSupplierView | AcRes {
    const may = this.portal.allowed(person, reg, "view", "account_view", reg); if (!may.ok) return may;
    this.recheck();
    const S = this.src, ags = S.agreements.filter((a) => a.reg === reg);
    return Object.freeze({
      agreements: Object.freeze(ags.map((a) => { const mine = this.catalogues.filter((c) => c.agreement === a.id), live = this.live(a.id), last = mine[mine.length - 1]; return Object.freeze({ id: a.id, live: live?.rows.length ?? 0, day: live?.day ?? "", waiting: mine.some((c) => c.state === "waiting"), answer: last?.state === "turned_down" ? last.answer : "" }); })),
      orders: Object.freeze(S.releases.filter((r) => ags.some((a) => a.id === r.agreement)).map((r) => {
        const lines = r.lines.filter((l, i) => r.lines.findIndex((x) => x.sku === l.sku) === i).map((l) => Object.freeze({ sku: l.sku, price: l.price, ordered: r.lines.filter((x) => x.sku === l.sku).reduce((n, x) => n + x.qty, 0), shipped: this.shipped(r.id, l.sku), invoiced: this.invoiced(r.id, l.sku) }));
        return Object.freeze({ id: r.id, lines: Object.freeze(lines), open: lines.some((l) => l.shipped < l.ordered), billable: lines.some((l) => l.invoiced < l.shipped) }); })),
      ships: Object.freeze(this.ships.filter((x) => x.reg === reg).map((x) => Object.freeze({ id: x.id, release: x.release, day: x.day, arrives: x.arrives, ref: x.ref, qty: x.lines.reduce((n, l) => n + l.qty, 0) }))),
      invoices: Object.freeze(this.invoices.filter((x) => x.reg === reg).map((x) => Object.freeze({ id: x.id, number: x.number, release: x.release, date: x.date, net: x.net, total: x.total, state: x.state, answer: x.answer }))),
      auctions: Object.freeze(this.auctions.filter((a) => a.invited.includes(reg)).map((a) => this.auctionFor(person, reg, a.id) as AcAuctionView)),
    });
  }
  cancelAuction(id: string, by: string, reason: string): AcRes {
    const a = this.auction(id); if (!a || ["closed", "cancelled"].includes(this.auctionState(a))) return { ok: false, why: "acl_why_state" };
    if (!this.decides(by) || !this.onTeam(by)) return { ok: false, why: "so_why_role" };
    if (!reason.trim()) return { ok: false, why: "so_why_reason" };
    a.cancelled = reason.trim(); return { ok: true, id };
  }
  /** After the end, the last bids join the sourcing engine as an opened event. A target not met needs an owner's or manager's reason. */
  closeAuction(id: string, by: string, reason = ""): AcRes & { met?: boolean } {
    const a = this.auction(id); if (!a || this.auctionState(a) !== "ended") return { ok: false, why: "sr_why_auction_running" };
    if (!this.decides(by) || !this.onTeam(by)) return { ok: false, why: "so_why_role" };
    const rk = this.ranking(a); if (!rk.length) return { ok: false, why: "sr_why_auction_no_bids" };
    const met = rk[0]!.total <= a.target; if (!met && !reason.trim()) return { ok: false, why: "sr_why_auction_target" };
    const r = this.src.fromAuction({ title: a.title, lines: a.lines, day: a.ends.slice(0, 10), invited: a.invited, bids: rk.map((b) => ({ reg: b.reg, lines: b.prices.map((price) => ({ price })), at: b.at.slice(0, 10), version: a.bids.filter((x) => x.reg === b.reg).length })) }, by);
    if (!r.ok) return r;
    a.event = r.id!; a.closedBy = by; return { ok: true, id: r.id, met };
  }
}
