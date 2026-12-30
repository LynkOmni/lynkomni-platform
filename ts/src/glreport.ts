/** LynkAcc's reports, drill-through, views, bulk actions and imports for enterprise step 2c (catalog/gl.v1.json reports, imports,
 *  views). Every report run keeps its parameters and a fingerprint of its figures so it can be run again and shown unchanged
 *  (GL-016); every figure opens its account, journal, documents, approval and audit links (GL-015); each role opens its own
 *  dashboard, people save views, bulk actions show a preview, run once and undo as one step (UX-001); every bulk import is a dry
 *  run with row errors first, keyed so the same rows never join twice, and undone as one (MDM-004). Figures come only from the
 *  books (ts/src/acclive.ts); this module keeps the runs, budgets, views and logs. LiveBooks holds one GlReports as books.reps. */
import { GL } from "./gl.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { budgetVsActual } from "./books.js";
import type { LiveBooks } from "./acclive.js";

export const GL_REPORT_KINDS: readonly string[] = GL.reports.kinds;
export const GL_COMPARISONS: readonly string[] = GL.reports.comparisons;
export const GL_IMPORT_KINDS: readonly string[] = GL.imports.kinds;
export const GL_DASHBOARDS = GL.views.dashboards as unknown as Record<string, readonly string[]>;
const RP_KEEP_RUNS = GL.reports.keep_runs;
const RP_UNDO_DAYS = GL.views.undo_days;
const RP_IMPORT_UNDO_DAYS = GL.imports.undo_days;
const RP_MAX_VIEWS = GL.views.max_saved_views;
const RP_BULK_MAX = GL.views.bulk_max;

export interface RepResult { ok: boolean; why: string | null; id: string | null }
const rNo = (why: string): RepResult => ({ ok: false, why, id: null });
const rYes = (id: string): RepResult => ({ ok: true, why: null, id });

/** Everything a report needs to be run again exactly. */
export interface ReportParams { report: string; from: string; to: string; compare: string; ledger: string; account: string }
export interface ReportRow { key: string; amount: number; compare: number | null }
export interface ReportFigures { rows: ReportRow[]; total: number; compareTotal: number | null; from: string; to: string; cFrom: string | null; cTo: string | null }
export interface ReportRun { id: string; params: ReportParams; hash: string; by: string; at: string }
export interface SavedView { id: string; owner: string; name: string; page: string; filters: Record<string, string> }
/** One bulk action: what it did to each record, so it can be undone as one step. */
export interface BulkOp { id: string; kind: string; by: string; at: string; items: string[]; undone: { by: string; at: string } | null }
/** One import: its kind, the key (fingerprint of its rows), what joined, and whether it was undone. */
/** A report a person puts together: lines of accounts, a sum since the last heading, a sum of all, or one line as a share of another. */
export interface OwnReport { id: string; name: string; by: string; at: string; basis: "books" | "cash"; step: number; n: number; rows: { kind: "head" | "accounts" | "sum" | "all" | "share"; label: string; codes?: string[]; a?: number; b?: number }[] }
/** A note beside a figure: which report, which period, which line. */
export interface FigNote { key: string; text: string; by: string; at: string }
export interface ImportLog { id: string; kind: string; key: string; ids: string[]; by: string; at: string; undone: { by: string; at: string } | null }

const RP_DAY = 86400000;
const rpDayNo = (d: string): number => Math.floor(Date.parse(`${d.slice(0, 10)}T00:00:00Z`) / RP_DAY);
const rpDayOf = (n: number): string => new Date(n * RP_DAY).toISOString().slice(0, 10);
const rpOkDay = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && rpDayOf(rpDayNo(d)) === d;
/** The same days one year earlier (29 February becomes 28 February). */
const rpLastYear = (d: string): string => { const y = Number(d.slice(0, 4)) - 1, md = d.slice(5); const t = `${String(y).padStart(4, "0")}-${md}`; return rpOkDay(t) ? t : `${String(y).padStart(4, "0")}-02-28`; };

/** The comparison period for a period: the same number of days just before it, or the same days a year earlier. */
export function comparePeriod(from: string, to: string, how: string): [string, string] | null {
  if (how === "previous_period") { const n = rpDayNo(to) - rpDayNo(from) + 1; return [rpDayOf(rpDayNo(from) - n), rpDayOf(rpDayNo(from) - 1)]; }
  if (how === "same_period_last_year") return [rpLastYear(from), rpLastYear(to)];
  return null;
}

/** The figures of one report from the books, whole minor units, with the comparison beside each row when asked. */
export function reportFigures(B: LiveBooks, p: ReportParams, budgets: Record<string, number> = {}): ReportFigures | null {
  if (!GL_REPORT_KINDS.includes(p.report) || !rpOkDay(p.from) || !rpOkDay(p.to) || p.to < p.from || !GL_COMPARISONS.includes(p.compare)) return null;
  const keep = B.readLedger; B.readLedger = p.ledger || null;
  try {
    const chart = B.chart(), type = (c: string): string => chart[c]?.type ?? "";
    const before = (d: string): string => rpDayOf(rpDayNo(d) - 1);
    // a period's movements never count the year-end close (it only moves the year's result into equity), as in LynkAcc's statements
    const notClose = (e: { kind: string }): boolean => e.kind !== "adj_year_end";
    const moves = (from: string, to: string, close = false): Record<string, number> => { const a = B.rawTb(to, close ? undefined : notClose), b = B.rawTb(before(from), close ? undefined : notClose), out: Record<string, number> = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const v = (a[k] ?? 0) - (b[k] ?? 0); if (v) out[k] = v; } return out; };
    const bal = (to: string): Record<string, number> => B.rawTb(to);
    const pick = (from: string, to: string): Record<string, number> => {
      // a trial balance shows each account as debit (plus) or credit (minus), so its total is the difference between them: nothing
      if (p.report === "trial_balance") { const t = bal(to), out: Record<string, number> = {}; for (const [k, v] of Object.entries(t)) out[k] = (["asset", "expense"].includes(type(k)) !== !!chart[k]?.contra) ? v : -v; return out; }
      if (p.report === "balance_sheet") { const t = bal(to), out: Record<string, number> = {}; for (const [k, v] of Object.entries(t)) if (["asset", "liability", "equity"].includes(type(k))) out[k] = v; const m = moves(`${to.slice(0, 4)}-01-01`, to, true); out["profit"] = Object.entries(m).reduce((s, [k, v]) => s + (type(k) === "income" ? (chart[k]?.contra ? -v : v) : type(k) === "expense" ? (chart[k]?.contra ? v : -v) : 0), 0); return out; }
      if (p.report === "profit_and_loss") { const m = moves(from, to), out: Record<string, number> = {}; for (const [k, v] of Object.entries(m)) if (type(k) === "income" || type(k) === "expense") out[k] = v; return out; }
      if (p.report === "ledger") { const out: Record<string, number> = {}; for (const l of B.ledger(p.account)) if (l.date >= from && l.date <= to) out[l.id] = (out[l.id] ?? 0) + l.amount; return out; }
      if (p.report === "journals") { const out: Record<string, number> = {}; for (const e of B.entries) if (e.date >= from && e.date <= to && B.inLedger(e)) out[e.id] = e.lines.reduce((s, [, d]) => s + d, 0); return out; }
      const m = moves(from, to), act: Record<string, number> = {};   // budget against actual
      for (const [k, v] of Object.entries(m)) if (type(k) === "expense" || type(k) === "income") act[k] = v;
      const out: Record<string, number> = {}; for (const r of budgetVsActual(budgets, act)) out[r.key] = r.actual; return out;
    };
    const now = pick(p.from, p.to), cp = p.report === "budget_vs_actual" ? null : comparePeriod(p.from, p.to, p.compare), then = cp ? pick(cp[0], cp[1]) : null;
    const keys = [...new Set([...Object.keys(now), ...(then ? Object.keys(then) : []), ...(p.report === "budget_vs_actual" ? Object.keys(budgets) : [])])];
    if (p.report === "ledger" || p.report === "journals") keys.sort((a, b) => { const x = B.entries.find((e) => e.id === a), y = B.entries.find((e) => e.id === b); return (x?.date ?? "").localeCompare(y?.date ?? "") || (x?.no ?? 0) - (y?.no ?? 0); });
    else keys.sort((a, b) => a === "profit" ? 1 : b === "profit" ? -1 : a.localeCompare(b));
    const rows = keys.map((k) => ({ key: k, amount: now[k] ?? 0, compare: p.report === "budget_vs_actual" ? budgets[k] ?? 0 : then ? then[k] ?? 0 : null })).filter((r) => r.amount || r.compare);
    // a contra account (sales returns, for example) grows against its type, so it is taken off rather than added
    const signed = (r: ReportRow, v: number): number => p.report === "profit_and_loss" ? ((type(r.key) === "income") !== !!chart[r.key]?.contra ? v : -v) : v;
    const total = p.report === "trial_balance" || p.report === "ledger" || p.report === "journals" ? rows.reduce((s, r) => s + r.amount, 0) : rows.reduce((s, r) => s + signed(r, r.amount), 0);
    const compareTotal = rows.some((r) => r.compare !== null) ? rows.reduce((s, r) => s + signed(r, r.compare ?? 0), 0) : null;
    return { rows, total, compareTotal, from: p.from, to: p.to, cFrom: cp?.[0] ?? null, cTo: cp?.[1] ?? null };
  } finally { B.readLedger = keep; }
}
/** The fingerprint of a report's figures: the same parameters on unchanged books give the same fingerprint. */
export const figuresHash = (f: ReportFigures): string => shaHex(sha256(shaUtf8(JSON.stringify(f))));

/** Drill-through (GL-015): one journal with the source documents kept with it, its approval steps and its audit links. */
export function journalTrail(B: LiveBooks, entryId: string) {
  const e = B.entries.find((x) => x.id === entryId);
  if (!e) return null;
  return { entry: e, attached: B.docs[entryId] ?? [], stored: B.ctl.docs.filter((d) => d.record === entryId && !d.deleted), history: e.hist ?? [], audit: B.gl.audit.filter((a) => a.ref === entryId) };
}

export class GlReports {
  runs: ReportRun[] = []; budgets: Record<string, Record<string, number>> = {}; views: SavedView[] = []; bulk: BulkOp[] = []; imports: ImportLog[] = [];
  private seq = 0;
  now: () => string = () => new Date().toISOString().slice(0, 19) + "Z";
  private next = (p: string): string => `${p}${++this.seq}`;

  /** Runs a report and keeps its parameters and fingerprint (the newest runs are kept, up to the register's number). */
  run(B: LiveBooks, p: ReportParams, by: string): { run: ReportRun; figures: ReportFigures } | null {
    const f = reportFigures(B, p, this.budgets[p.from.slice(0, 4)] ?? {});
    if (!f) return null;
    const run = { id: this.next("rr"), params: { ...p }, hash: figuresHash(f), by, at: this.now() };
    this.runs.push(run); if (this.runs.length > RP_KEEP_RUNS) this.runs = this.runs.slice(-RP_KEEP_RUNS);
    return { run, figures: f };
  }
  /** Runs a kept report again with exactly its parameters and says whether the figures are the same as then. */
  again(B: LiveBooks, id: string): { figures: ReportFigures; same: boolean; run: ReportRun } | null {
    const run = this.runs.find((r) => r.id === id);
    const f = run ? reportFigures(B, run.params, this.budgets[run.params.from.slice(0, 4)] ?? {}) : null;
    return run && f ? { figures: f, same: figuresHash(f) === run.hash, run } : null;
  }
  /** A year's budget for one account, whole minor units. */
  setBudget(year: string, account: string, amount: number): RepResult {
    if (!/^\d{4}$/.test(year)) return rNo("acl_why_date");
    if (!Number.isSafeInteger(amount) || amount < 0) return rNo("acl_why_amount");
    (this.budgets[year] ??= {})[account] = amount;
    return rYes(`${year}:${account}`);
  }

  // ---- saved views (UX-001) ---------------------------------------------------------------------------------------------------
  saveView(o: { owner: string; name: string; page: string; filters: Record<string, string> }): RepResult {
    const name = o.name.trim();
    if (!name) return rNo("gl_why_view_name");
    const mine = this.views.filter((v) => v.owner === o.owner);
    const old = mine.find((v) => v.name.toLowerCase() === name.toLowerCase() && v.page === o.page);
    if (old) { old.filters = { ...o.filters }; return rYes(old.id); }
    if (mine.length >= RP_MAX_VIEWS) return rNo("gl_why_too_many");
    const id = this.next("sv"); this.views.push({ id, owner: o.owner, name, page: o.page, filters: { ...o.filters } });
    return rYes(id);
  }
  viewsOf(owner: string, page?: string): SavedView[] { return this.views.filter((v) => v.owner === owner && (!page || v.page === page)); }
  removeView(id: string, owner: string): RepResult { const n = this.views.length; this.views = this.views.filter((v) => !(v.id === id && v.owner === owner)); return n === this.views.length ? rNo("acl_why_state") : rYes(id); }

  // ---- bulk actions (UX-001) ---------------------------------------------------------------------------------------------------
  /** Keeps a bulk action that has run, with every record it changed, so it can be undone as one step. */
  logBulk(kind: string, items: readonly string[], by: string): RepResult {
    if (!items.length) return rNo("gl_why_bulk_empty");
    if (items.length > RP_BULK_MAX) return rNo("gl_why_bulk_max");
    const id = this.next("bk"); this.bulk.push({ id, kind, by, at: this.now(), items: [...items], undone: null });
    return rYes(id);
  }
  mayUndoBulk(id: string, today: string): string | null {
    const b = this.bulk.find((x) => x.id === id);
    if (!b || b.undone) return "acl_why_state";
    return rpDayNo(today) - rpDayNo(b.at) > RP_UNDO_DAYS ? "gl_why_undo_late" : null;
  }
  markBulkUndone(id: string, by: string): void { const b = this.bulk.find((x) => x.id === id); if (b) b.undone = { by, at: this.now() }; }

  // ---- imports (MDM-004) --------------------------------------------------------------------------------------------------------
  /** The key of an import: its kind and the fingerprint of its rows. */
  static key(kind: string, rows: readonly (readonly string[])[]): string { return `${kind}:${shaHex(sha256(shaUtf8(JSON.stringify(rows))))}`; }
  seenImport(key: string): ImportLog | null { return this.imports.find((i) => i.key === key && !i.undone) ?? null; }
  logImport(kind: string, key: string, ids: readonly string[], by: string): RepResult {
    if (!GL_IMPORT_KINDS.includes(kind)) return rNo("acl_why_state");
    if (this.seenImport(key)) return rNo("gl_why_same_rows");
    const id = this.next("im"); this.imports.push({ id, kind, key, ids: [...ids], by, at: this.now(), undone: null });
    return rYes(id);
  }
  mayUndoImport(id: string, today: string, used: (x: string) => boolean): string | null {
    const i = this.imports.find((x) => x.id === id);
    if (!i || i.undone) return "acl_why_state";
    if (rpDayNo(today) - rpDayNo(i.at) > RP_IMPORT_UNDO_DAYS) return "gl_why_undo_late";
    return i.ids.some(used) ? "gl_why_undo_used" : null;
  }
  markImportUndone(id: string, by: string): void { const i = this.imports.find((x) => x.id === id); if (i) i.undone = { by, at: this.now() }; }

  own: OwnReport[] = []; figNotes: FigNote[] = []; aims: Record<string, { most: boolean; value: number }> = {}; year: { limit: number | null; out: string[]; count: "paid" | "billed" } = { limit: null, out: [], count: "paid" };
  /** Keeps a report a person put together; a report with the same id is replaced only by the person who made it. */
  saveOwn(o: Omit<OwnReport, "id" | "by" | "at">, by: string, id = ""): RepResult {
    if (!o.name.trim()) return rNo("cpq_why_name"); if (!o.rows.some((r) => r.kind === "accounts" && r.codes?.length)) return rNo("ak_why_rows"); if (o.rows.some((r) => !r.label.trim())) return rNo("ak_why_label");
    if (o.rows.some((r, i) => r.kind === "share" && ![r.a, r.b].every((x) => x !== undefined && x >= 0 && x < i && ["accounts", "sum", "all"].includes(o.rows[x]!.kind)))) return rNo("ak_why_share"); if (![1, 3, 12].includes(o.step) || !Number.isInteger(o.n) || o.n < 1 || o.n > 12) return rNo("acl_why_state");
    const was = this.own.find((x) => x.id === id); if (id && (!was || was.by !== by)) return rNo("ak_why_not_yours"); if (this.own.some((x) => x.id !== id && x.name.trim().toLowerCase() === o.name.trim().toLowerCase())) return rNo("ak_why_same_name");
    const r: OwnReport = { ...o, name: o.name.trim(), rows: o.rows.map((x) => ({ ...x, label: x.label.trim() })), id: id || this.next("or"), by, at: this.now() }; this.own = was ? this.own.map((x) => (x.id === id ? r : x)) : [...this.own, r]; return rYes(r.id);
  }
  dropOwn(id: string, by: string): RepResult { const r = this.own.find((x) => x.id === id); if (!r) return rNo("acl_why_state"); if (r.by !== by) return rNo("ak_why_not_yours"); this.own = this.own.filter((x) => x.id !== id); return rYes(id); }
  noteFigure(key: string, text: string, by: string): RepResult { if (!text.trim()) return rNo("ad_why_note"); this.figNotes.push({ key, text: text.trim().slice(0, 500), by, at: this.now() }); return rYes(key); }
  dropFigNote(i: number, by: string): RepResult { const n = this.figNotes[i]; if (!n) return rNo("acl_why_state"); if (n.by !== by) return rNo("ad_why_own_note"); this.figNotes.splice(i, 1); return rYes(n.key); }
  toJSON(): unknown { return { own: this.own, figNotes: this.figNotes, aims: this.aims, year: this.year, runs: this.runs, budgets: this.budgets, views: this.views, bulk: this.bulk, imports: this.imports, seq: this.seq }; }
  load(d: Record<string, unknown>): void {
    const self = this as unknown as Record<string, unknown>;
    for (const k of ["runs", "views", "bulk", "imports", "own", "figNotes"]) if (Array.isArray(d[k])) self[k] = d[k];
    if (d["budgets"] && typeof d["budgets"] === "object") this.budgets = d["budgets"] as Record<string, Record<string, number>>;
    if (d["aims"] && typeof d["aims"] === "object") this.aims = d["aims"] as GlReports["aims"]; if (d["year"] && typeof d["year"] === "object") this.year = d["year"] as GlReports["year"];
    if (Number.isSafeInteger(d["seq"])) this.seq = d["seq"] as number;
  }
}

/** One role's dashboard (UX-001): the figures and waiting work that role acts on, from the books, each with the page it opens. */
export function dashboard(B: LiveBooks, role: string, user: string, today: string): { id: string; value: number; money: boolean; page: string }[] {
  const s = B.summary(), month = today.slice(0, 7), lastMonth = (() => { const y = +month.slice(0, 4), m = +month.slice(5); return m === 1 ? `${y - 1}-12` : `${String(y).padStart(4, "0")}-${String(m - 1).padStart(2, "0")}`; })();
  const tasks = B.ctl.calendar(lastMonth).filter((t) => !t.done), year = B.report(today), from = `${today.slice(0, 4)}-01-01`;
  const profit = reportFigures(B, { report: "profit_and_loss", from, to: today, compare: "none", ledger: "", account: "" })?.total ?? year.profit;
  const all: Record<string, { value: number; money: boolean; page: string }> = {
    cash: { value: s.cash + s.bank + s.mobile, money: true, page: "acc_bank" },
    owed_by_customers: { value: s.owed_by_customers, money: true, page: "acc_receivables" },
    owed_to_suppliers: { value: s.owed_to_suppliers, money: true, page: "acc_bills" },
    profit: { value: profit, money: true, page: "acc_reports" },
    waiting_approvals: { value: s.to_approve + B.drafts.filter((d) => d.state === "submitted").length, money: false, page: "acc_drafts" },
    close_tasks: { value: tasks.length, money: false, page: "acc_periods" },
    unmatched_lines: { value: B.bank.filter((l) => !l.matched.length && !l.reversedWith).length, money: false, page: "acc_reconcile" },
    overdue_bills: { value: B.payables(today).filter((x) => x.late > 0).length, money: false, page: "acc_bills" },
    drafts: { value: B.drafts.filter((d) => d.state === "draft").length, money: false, page: "acc_drafts" },
    suspense: { value: s.suspense, money: true, page: "acc_periods" },
    my_drafts: { value: B.drafts.filter((d) => d.by === user && (d.state === "draft" || d.state === "submitted")).length, money: false, page: "acc_drafts" },
    my_tasks: { value: tasks.filter((t) => t.owner === user).length, money: false, page: "acc_periods" },
  };
  return (GL_DASHBOARDS[role] ?? GL_DASHBOARDS["staff"] ?? []).map((id) => ({ id, ...all[id]! }));
}
