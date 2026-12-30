/** LynkStat's own tables and reports (claude/lynkomni-options-lynkstat.md piece 1). A table a person brings in (pasted rows, CSV or
 *  Excel) keeps its rows as they came; the kind of each column is found, and every tidying is a step that is kept and done again when
 *  a newer file comes. Another table is joined by a shared column, and a new column comes from a formula. A report puts rows and columns
 *  against sums, counts, averages, the lowest, the highest, shares, running totals and the change since the one before, with days put
 *  together, filters, sorting and the first few; the rows behind every number can be opened. Numbers are whole ten-thousandths, never
 *  floats, and a value that cannot be read is counted and shown, never guessed. A table may be for some people only, some rows for some
 *  people, and a column kept from some. */
import { readAmount, readDate } from "./statements.js";
import { formulaNames } from "./stats.js";

export const SL_ONE = 10000;
export const SL_LIMITS = { tables: 50, rows: 50000, cols: 60, steps: 40, name: 60, reports: 200, dims: 3, values: 6, when: 8, groups: 500, terms: 40 } as const;
export type SlKind = "text" | "number" | "day";
export type SlCell = string | number | null;
export type SlStep =
  | { do: "rename"; col: string; name: string } | { do: "kind"; col: string; kind: SlKind } | { do: "hide"; col: string } | { do: "tidy"; col: string } | { do: "fill"; col: string; value: string } | { do: "drop_empty"; col: string } | { do: "once"; cols: string[] }
  | { do: "replace"; col: string; from: string; to: string } | { do: "split"; col: string; by: string; names: string[] } | { do: "merge"; cols: string[]; by: string; name: string } | { do: "formula"; name: string; expr: string } | { do: "join"; table: string; col: string; other: string; take: string[] };
export interface SlTable { id: string; name: string; by: string; at: string; head: string[]; kinds: SlKind[]; raw: string[][]; steps: SlStep[]; /** Who may open it; empty is everyone. */ seen: string[]; /** Rows only for some: a column and the values each person may see. */ rows: { col: string; only: Record<string, string[]> } | null; /** Columns kept from these people. */ kept: Record<string, string[]> }
export interface SlView { cols: { name: string; kind: SlKind }[]; rows: SlCell[][]; unread: number[] }
export type SlEvery = "" | "week" | "month" | "quarter" | "year";
export type SlHow = "sum" | "count" | "distinct" | "average" | "lowest" | "highest" | "share" | "running" | "change";
export const SL_HOWS: readonly SlHow[] = ["sum", "count", "distinct", "average", "lowest", "highest", "share", "running", "change"];
export const SL_PICS = ["table", "column", "bar", "line", "stacked", "ring", "scatter", "heat", "funnel", "number"] as const;
export type SlPic = typeof SL_PICS[number];
export interface SlWhen { col: string; op: "is" | "not" | "has" | "more" | "less" | "before" | "after" | "last" | "empty" | "filled"; value: string }
export interface SlRule { op: "more" | "less"; value: number; tone: "good" | "warn" | "bad" }
export interface SlReport { id: string; name: string; by: string; shared: boolean; table: string; rows: { col: string; every: SlEvery }[]; cols: { col: string; every: SlEvery } | null; values: { col: string; how: SlHow }[]; when: SlWhen[]; sort: "name" | "up" | "down"; top: number; pic: SlPic; goal: number | null; rules: SlRule[] }
export interface SlLine { key: string[]; cells: (number | null)[][]; from: number[] }
export interface SlResult { across: string[]; lines: SlLine[]; total: (number | null)[][]; used: number; more: number }
export interface SlRes { ok: boolean; why?: string; id?: string }

const slPlus = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** A typed number as whole ten-thousandths, or null when it is not one. */
export function slNumber(s: string): number | null { const a = readAmount(s.trim().replace(/%$/, "")); if (a === null) return null; const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(a); if (!m || (m[3] ?? "").replace(/0+$/, "").length > 4) return null; const v = Number(m[2]) * SL_ONE + Number((m[3] ?? "").slice(0, 4).padEnd(4, "0")); return Number.isSafeInteger(v) ? (m[1] ? -v : v) : null; }
const slHalf = (a: bigint, b: bigint): number => { const n = a < 0n ? -a : a, q = (2n * n + b) / (2n * b); return Number(a < 0n ? -q : q); };
/** The first day of the week (Monday), month, quarter or year a day falls in. */
export function slTogether(d: string, every: SlEvery): string {
  if (!every) return d; if (every === "week") return slPlus(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7)); if (every === "month") return d.slice(0, 7); if (every === "year") return d.slice(0, 4); return `${d.slice(0, 4)}-Q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}`;
}

export class LiveSheets {
  tables: SlTable[] = []; reports: SlReport[] = []; log: { at: string; who: string; what: string; of: string }[] = []; private n = 0;
  constructor(private people: () => readonly { id: string; role: string }[], private today: () => string) {}
  private leads = (who: string): boolean => ["owner", "manager"].includes(this.people().find((p) => p.id === who)?.role ?? "");
  private note(who: string, what: string, of: string): void { this.log.push({ at: this.today(), who, what, of }); }

  // ---- bringing a table in --------------------------------------------------------------------------------------------------------
  /** The kind most of a column's filled cells have; a column with anything else mixed in stays words. */
  static kindOf(cells: readonly string[]): SlKind { const L = cells.map((x) => x.trim()).filter(Boolean).slice(0, 2000); if (!L.length) return "text"; const fits = (f: (s: string) => boolean): boolean => L.filter(f).length * 20 >= L.length * 19; return fits((s) => /\d/.test(s) && !/^0\d+$/.test(s) && slNumber(s) !== null) ? "number" : fits((s) => /\d/.test(s) && readDate(s) !== null) ? "day" : "text"; }
  private shape(rows: readonly (readonly string[])[]): { head: string[]; raw: string[][] } | string {
    const R = rows.filter((r) => r.some((c) => c.trim())); if (R.length < 2) return "slt_why_rows"; if (R.length - 1 > SL_LIMITS.rows) return "slt_why_many"; const width = Math.max(...R.slice(0, 200).map((r) => r.length)); if (width > SL_LIMITS.cols) return "slt_why_many";
    const head: string[] = []; for (let i = 0; i < width; i++) { const base = (R[0]![i] ?? "").trim().slice(0, SL_LIMITS.name) || String(i + 1); let name = base, k = 2; while (head.some((h) => h.toLowerCase() === name.toLowerCase())) name = `${base} ${k++}`; head.push(name); }
    return { head, raw: R.slice(1).map((r) => head.map((_, i) => r[i] ?? "")) };
  }
  bring(name: string, rows: readonly (readonly string[])[], who: string): SlRes {
    const nm = name.trim(); if (!nm || nm.length > SL_LIMITS.name) return { ok: false, why: "crw_why_name" }; if (this.tables.some((t) => t.name.toLowerCase() === nm.toLowerCase())) return { ok: false, why: "slt_why_same" }; if (this.tables.length >= SL_LIMITS.tables) return { ok: false, why: "slt_why_tables" }; const s = this.shape(rows); if (typeof s === "string") return { ok: false, why: s };
    const id = `T${++this.n}`; this.tables.push({ id, name: nm, by: who, at: this.today(), ...s, kinds: s.head.map((_, i) => LiveSheets.kindOf(s.raw.map((r) => r[i]!))), steps: [], seen: [], rows: null, kept: {} }); this.note(who, "brought", id); return { ok: true, id };
  }
  private mine(id: string, who: string): SlTable | string { const t = this.tables.find((x) => x.id === id); return !t || !this.maySee(t, who) ? "slt_why_gone" : t.by !== who && !this.leads(who) ? "slt_why_maker" : t; }
  maySee(t: SlTable, who: string): boolean { return !t.seen.length || t.by === who || t.seen.includes(who) || this.people().find((p) => p.id === who)?.role === "owner"; }
  tablesFor = (who: string): SlTable[] => this.tables.filter((t) => this.maySee(t, who)).sort((a, b) => a.name.localeCompare(b.name));
  /** A newer file for the same table: every column it had must be there; the kept steps are done again. */
  renew(id: string, rows: readonly (readonly string[])[], who: string): SlRes & { missing?: string[] } {
    const t = this.mine(id, who); if (typeof t === "string") return { ok: false, why: t }; const s = this.shape(rows); if (typeof s === "string") return { ok: false, why: s }; const missing = t.head.filter((h) => !s.head.some((x) => x.toLowerCase() === h.toLowerCase())); if (missing.length) return { ok: false, why: "slt_why_missing", missing };
    const at = t.head.map((h) => s.head.findIndex((x) => x.toLowerCase() === h.toLowerCase())); t.raw = s.raw.map((r) => at.map((i) => r[i]!)); t.at = this.today(); this.note(who, "renewed", id); return { ok: true, id };
  }
  drop(id: string, who: string): SlRes { const t = this.mine(id, who); if (typeof t === "string") return { ok: false, why: t }; if (this.tables.some((x) => x.steps.some((s) => s.do === "join" && s.table === id)) || this.reports.some((r) => r.table === id)) return { ok: false, why: "slt_why_used" }; this.tables = this.tables.filter((x) => x !== t); this.note(who, "dropped", id); return { ok: true }; }

  // ---- steps ----------------------------------------------------------------------------------------------------------------------
  /** The table after its steps, as this person may see it. Without a person: as its maker made it. */
  view(id: string, who: string | null, upto = Infinity, inside: readonly string[] = []): SlView | null {
    const t = this.tables.find((x) => x.id === id); if (!t || (who !== null && !this.maySee(t, who)) || inside.includes(id)) return null;
    const read = (s: string, k: SlKind): SlCell | undefined => { const x = s.trim(); if (!x) return null; if (k === "text") return s; const v = k === "number" ? slNumber(x) : readDate(x); return v === null ? undefined : v; };
    let cols = t.head.map((name, i) => ({ name, kind: t.kinds[i]!, hide: false })), src: (SlCell | undefined)[][] = t.raw.map((r) => r.map((c, i) => read(c, t.kinds[i]!))); const words = t.raw, at = (n: string): number => cols.findIndex((c) => c.name.toLowerCase() === n.toLowerCase()), say = (c: SlCell | undefined): string => (c === null || c === undefined ? "" : typeof c === "number" ? slText(c) : c);
    let orig: string[][] = words;
    for (const s of t.steps.slice(0, upto)) {
      const i = "col" in s ? at(s.col) : -1; if ("col" in s && i < 0) continue;
      if (s.do === "rename") cols[i]!.name = s.name; else if (s.do === "hide") cols[i]!.hide = true;
      else if (s.do === "kind") { cols[i]!.kind = s.kind; src = src.map((r, k) => r.map((c, j) => (j === i ? read(orig[k]![j] ?? say(c), s.kind) : c))); }
      else if (s.do === "tidy") src = src.map((r) => r.map((c, j) => (j === i && typeof c === "string" && cols[i]!.kind === "text" ? c.trim().replace(/\s+/g, " ") : c)));
      else if (s.do === "fill") { const v = read(s.value, cols[i]!.kind) ?? null; src = src.map((r) => r.map((c, j) => (j === i && (c === null || c === undefined) ? v : c))); }
      else if (s.do === "drop_empty") { const keep = src.map((r) => r[i] !== null && r[i] !== undefined); src = src.filter((_, k) => keep[k]); orig = orig.filter((_, k) => keep[k]); }
      else if (s.do === "once") { const J = s.cols.map(at).filter((x) => x >= 0), seen = new Set<string>(), keep = src.map((r) => { const k = JSON.stringify((J.length ? J : r.map((_, j) => j)).map((j) => { const c = r[j]; return typeof c === "string" ? c.trim().toLowerCase() : c ?? null; })); if (seen.has(k)) return false; seen.add(k); return true; }); src = src.filter((_, k) => keep[k]); orig = orig.filter((_, k) => keep[k]); }
      else if (s.do === "replace") { const v = read(s.to, cols[i]!.kind) ?? null, f = s.from.trim().toLowerCase(); src = src.map((r, k) => r.map((c, j) => (j === i && (c === undefined ? orig[k]![j] ?? "" : say(c)).trim().toLowerCase() === f ? v : c))); }
      else {
        const add = (names: string[], kinds: SlKind[], f: (r: (SlCell | undefined)[], k: number) => (SlCell | undefined)[]): void => { cols = [...cols, ...names.map((name, k) => ({ name, kind: kinds[k]!, hide: false }))]; src = src.map((r, k) => [...r, ...f(r, k)]); orig = orig.map((r, k) => [...r, ...src[k]!.slice(-names.length).map(say)]); };
        if (s.do === "split") add(s.names, s.names.map(() => "text"), (r) => { const p = say(r[i]).split(s.by); return s.names.map((_, k) => (k === s.names.length - 1 ? p.slice(k).join(s.by) : p[k] ?? "").trim() || null); });
        else if (s.do === "merge") { const J = s.cols.map(at).filter((x) => x >= 0); add([s.name], ["text"], (r) => [J.map((j) => say(r[j])).filter(Boolean).join(s.by) || null]); }
        else if (s.do === "formula") { const N = cols.map((c, j) => ({ j, c })).filter((x) => x.c.kind === "number"), names = N.map((x) => `c${x.j + 1}`); add([s.name], ["number"], (r) => [N.some((x) => s.expr.match(new RegExp(`\\bc${x.j + 1}\\b`)) && (r[x.j] === null || r[x.j] === undefined)) ? null : slFormula(s.expr, names, Object.fromEntries(N.map((x) => [`c${x.j + 1}`, (r[x.j] as number | null | undefined) ?? 0])))]); }
        else if (s.do === "join") {
          // the columns come from the whole joined table, so every place stays the same; the values only from what this person may see of it
          const full = this.view(s.table, null, Infinity, [...inside, id]), o = this.view(s.table, who, Infinity, [...inside, id]); if (!full) continue; const T = s.take.map((n) => full.cols.find((c) => c.name.toLowerCase() === n.toLowerCase())).filter((x) => !!x), J = T.map((c) => o?.cols.findIndex((y) => y.name === c.name) ?? -1), key = o?.cols.findIndex((c) => c.name.toLowerCase() === s.other.toLowerCase()) ?? -1, by = new Map<string, SlCell[]>(); if (o && key >= 0) for (const r of o.rows) { const k = say(r[key]).trim().toLowerCase(); if (k && !by.has(k)) by.set(k, r); }
          const used = new Set(cols.map((c) => c.name.toLowerCase())), names = T.map((c) => { let nm = c.name, k = 2; while (used.has(nm.toLowerCase())) nm = `${c.name} ${k++}`; used.add(nm.toLowerCase()); return nm; }); if (names.length) add(names, T.map((c) => c.kind), (r) => { const m = by.get(say(r[i]).trim().toLowerCase()); return J.map((x) => (x < 0 ? null : m?.[x] ?? null)); });
        }
      }
    }
    if (who !== null && t.by !== who && !this.leads(who)) { const R = t.rows, i = R ? at(R.col) : -1; if (R) { const ok = new Set((R.only[who] ?? []).map((x) => x.trim().toLowerCase())); src = i < 0 ? [] : src.filter((r) => ok.has(say(r[i]).trim().toLowerCase())); } for (const [c, L] of Object.entries(t.kept)) { const j = at(c); if (j >= 0 && L.includes(who)) cols[j]!.hide = true; } }
    const J = cols.map((c, j) => (c.hide ? -1 : j)).filter((j) => j >= 0); return { cols: J.map((j) => ({ name: cols[j]!.name, kind: cols[j]!.kind })), rows: src.map((r) => J.map((j) => r[j] ?? null)), unread: J.map((j) => src.filter((r) => r[j] === undefined).length) };
  }
  addStep(id: string, s: SlStep, who: string): SlRes {
    const t = this.mine(id, who); if (typeof t === "string") return { ok: false, why: t }; if (t.steps.length >= SL_LIMITS.steps) return { ok: false, why: "slt_why_tables" }; const v = this.view(id, null)!, has = (n: string): boolean => v.cols.some((c) => c.name.toLowerCase() === n.trim().toLowerCase()), fresh = (n: string): boolean => !!n.trim() && n.trim().length <= SL_LIMITS.name && !has(n);
    if ("col" in s && !has(s.col)) return { ok: false, why: "slt_why_col" }; if (s.do === "rename" && s.name.trim().toLowerCase() !== s.col.toLowerCase() && !fresh(s.name)) return { ok: false, why: "slt_why_colname" }; if (s.do === "once" && s.cols.some((c) => !has(c))) return { ok: false, why: "slt_why_col" };
    if (s.do === "split" && (!s.by || s.names.length < 2 || s.names.length > 10 || s.names.some((n, i) => !fresh(n) || (s as { names: string[] }).names.findIndex((x) => x.toLowerCase() === n.toLowerCase()) !== i))) return { ok: false, why: "slt_why_colname" }; if (s.do === "merge" && (s.cols.length < 2 || s.cols.some((c) => !has(c)) || !fresh(s.name))) return { ok: false, why: "slt_why_colname" };
    if (s.do === "hide" && v.cols.length < 2) return { ok: false, why: "slt_why_col" }; if (s.do === "join") { const o = s.table === id ? null : this.view(s.table, who, Infinity, [id]); if (!o || this.reaches(s.table, id)) return { ok: false, why: "slt_why_join" }; const oh = (n: string): boolean => o.cols.some((c) => c.name.toLowerCase() === n.toLowerCase()); if (!oh(s.other) || !s.take.length || s.take.some((n) => !oh(n))) return { ok: false, why: "slt_why_join" }; }
    if (s.do === "formula") { if (!fresh(s.name)) return { ok: false, why: "slt_why_colname" }; const e = this.expression(id, s.expr); if (e === null) return { ok: false, why: "slt_why_formula" }; s = { ...s, expr: e }; }
    t.steps.push(structuredClone(s)); this.note(who, "step", id); return { ok: true, id };
  }
  /** One table already leads to the other by joins, so joining back would go in a circle. */
  private reaches(from: string, to: string, seen = new Set<string>()): boolean { if (from === to) return true; if (seen.has(from)) return false; seen.add(from); return (this.tables.find((t) => t.id === from)?.steps ?? []).some((s) => s.do === "join" && this.reaches(s.table, to, seen)); }
  /** A formula written with column names in square brackets, as the engine keeps it (c1, c2 … by place); null when it is not one. */
  private expression(id: string, typed: string): string | null {
    const t = this.tables.find((x) => x.id === id)!, all: string[] = []; { const v = this.view(id, null)!; const places = this.places(t); for (const c of v.cols) all.push(`${c.name}\u0000${places.get(c.name.toLowerCase()) ?? 0}\u0000${c.kind}`); }
    let bad = false; const e = typed.replace(/\[([^\]]+)\]/g, (_m, n: string) => { const f = all.map((x) => x.split("\u0000")).find((x) => x[0]!.toLowerCase() === n.trim().toLowerCase() && x[2] === "number"); if (!f) { bad = true; return "0"; } return `c${f[1]}`; }); if (bad || !/c\d/.test(e)) return null;
    const spell = (x: string): string => x.replace(/c(\d+)/g, (_m, d: string) => `c_${[...d].map((y) => "abcdefghij"[Number(y)]).join("")}`), names = all.map((x) => spell(`c${x.split("\u0000")[1]}`)); try { formulaNames(names, SL_LIMITS.terms, spell(e).replace(/\d+\.\d+/g, "1")); return e; } catch { return null; }
  }
  /** Each column's place counted from 1, hidden ones too, as formulas name them. */
  private places(t: SlTable): Map<string, number> { const m = new Map<string, number>(); let names = [...t.head]; for (const s of t.steps) { if (s.do === "rename") { const was = s.col.toLowerCase(), now = s.name; names = names.map((n) => (n.toLowerCase() === was ? now : n)); } else if (s.do === "split") names.push(...s.names); else if (s.do === "merge" || s.do === "formula") names.push(s.name); else if (s.do === "join") { const o = this.view(s.table, null, Infinity, [t.id]), used = new Set(names.map((x) => x.toLowerCase())); for (const x of s.take) { const real = o?.cols.find((c) => c.name.toLowerCase() === x.toLowerCase())?.name; if (!real) continue; let nm = real, k = 2; while (used.has(nm.toLowerCase())) nm = `${real} ${k++}`; used.add(nm.toLowerCase()); names.push(nm); } } } names.forEach((n, i) => m.set(n.toLowerCase(), i + 1)); return m; }
  undoStep(id: string, who: string): SlRes { const t = this.mine(id, who); if (typeof t === "string") return { ok: false, why: t }; if (!t.steps.length) return { ok: false, why: "slt_why_col" }; t.steps.pop(); return { ok: true, id }; }
  /** What to look at in each column: empty cells, cells that could not be read, how many different values, and numbers far from the rest. */
  look(id: string, who: string): { name: string; kind: SlKind; empty: number; unread: number; different: number; odd: number }[] {
    const v = this.view(id, who); if (!v) return []; return v.cols.map((c, i) => { const L = v.rows.map((r) => r[i]!), filled = L.filter((x) => x !== null), nums = c.kind === "number" ? (filled as number[]).slice().sort((a, b) => a - b) : [], q = (p: number): number => nums[Math.floor((nums.length - 1) * p)]!; let odd = 0; if (nums.length >= 8) { const lo = q(0.25), hi = q(0.75), w = hi - lo; odd = w ? nums.filter((x) => 2 * (lo - x) > 3 * w || 2 * (x - hi) > 3 * w).length : 0; }
      return { name: c.name, kind: c.kind, empty: L.length - filled.length - v.unread[i]!, unread: v.unread[i]!, different: new Set(filled).size, odd }; });
  }
  doubles(id: string, who: string): number { const v = this.view(id, who); return v ? v.rows.length - new Set(v.rows.map((r) => JSON.stringify(r.map((c) => (typeof c === "string" ? c.trim().toLowerCase() : c))))).size : 0; }

  // ---- who sees what --------------------------------------------------------------------------------------------------------------
  setSeen(id: string, o: { seen: string[]; rows: SlTable["rows"]; kept: Record<string, string[]> }, who: string): SlRes {
    const t = this.mine(id, who); if (typeof t === "string") return { ok: false, why: t }; const P = new Set(this.people().map((p) => p.id)), v = this.view(id, null)!, has = (n: string): boolean => v.cols.some((c) => c.name.toLowerCase() === n.toLowerCase());
    if (o.seen.some((x) => !P.has(x)) || (o.rows && !has(o.rows.col)) || Object.keys(o.kept).some((c) => !has(c))) return { ok: false, why: "slt_why_col" }; Object.assign(t, structuredClone(o)); this.note(who, "seen", id); return { ok: true, id };
  }

  // ---- reports --------------------------------------------------------------------------------------------------------------------
  reportsFor = (who: string): SlReport[] => this.reports.filter((r) => { const t = this.tables.find((x) => x.id === r.table); return !!t && this.maySee(t, who) && (r.shared || r.by === who); }).sort((a, b) => a.name.localeCompare(b.name));
  why(r: Omit<SlReport, "id" | "by">, who: string): string | null {
    const v = this.view(r.table, who); if (!v) return "slt_why_gone"; const kind = (n: string): SlKind | null => v.cols.find((c) => c.name.toLowerCase() === n.toLowerCase())?.kind ?? null; if (!r.values.length || r.values.length > SL_LIMITS.values || r.rows.length > SL_LIMITS.dims) return "slt_why_values";
    for (const d of [...r.rows, ...(r.cols ? [r.cols] : [])]) if (!kind(d.col) || (d.every && kind(d.col) !== "day")) return "slt_why_col"; for (const x of r.values) if (x.how === "count" ? x.col && !kind(x.col) : x.how === "distinct" ? !kind(x.col) : kind(x.col) !== "number") return "slt_why_values";
    if (r.when.length > SL_LIMITS.when) return "crw_why_many_when"; for (const w of r.when) { const k = kind(w.col); if (!k) return "slt_why_col"; if (["empty", "filled"].includes(w.op)) continue; if (!w.value.trim()) return "crw_why_value"; if (["more", "less"].includes(w.op) && (k !== "number" || slNumber(w.value) === null)) return "crw_why_number"; if (["before", "after"].includes(w.op) && (k !== "day" || readDate(w.value) === null)) return "crd_why_day"; if (w.op === "last" && (k !== "day" || !/^[1-9]\d{0,3}$/.test(w.value.trim()))) return "crw_why_days"; }
    return !Number.isInteger(r.top) || r.top < 0 || r.top > SL_LIMITS.groups ? "crw_why_number" : null;
  }
  keep(r: Omit<SlReport, "id" | "by"> & { id?: string }, who: string): SlRes {
    const old = r.id ? this.reports.find((x) => x.id === r.id) : undefined, name = r.name.trim(); if (r.id && (!old || (old.by !== who && !(old.shared && this.leads(who))))) return { ok: false, why: "slt_why_maker" }; if (!name || name.length > SL_LIMITS.name) return { ok: false, why: "crw_why_name" }; const why = this.why(r, who); if (why) return { ok: false, why };
    if (this.reportsFor(who).some((x) => x.id !== r.id && x.name.toLowerCase() === name.toLowerCase())) return { ok: false, why: "slt_why_same" }; if (!old && this.reports.length >= SL_LIMITS.reports) return { ok: false, why: "slt_why_tables" }; const id = old?.id ?? `R${++this.n}`, kept: SlReport = { ...structuredClone(r), id, by: old?.by ?? who, name }; if (old) Object.assign(old, kept); else this.reports.push(kept); this.note(who, "report", id); return { ok: true, id };
  }
  dropReport(id: string, who: string): SlRes { const r = this.reports.find((x) => x.id === id); if (!r || (r.by !== who && !(r.shared && this.leads(who)))) return { ok: false, why: "slt_why_maker" }; this.reports = this.reports.filter((x) => x !== r); return { ok: true }; }
  private holds(c: SlCell, w: SlWhen): boolean {
    if (w.op === "empty") return c === null; if (w.op === "filled") return c !== null; if (c === null) return w.op === "not"; const v = w.value.trim(); if (w.op === "more" || w.op === "less") { const n = slNumber(v)!; return w.op === "more" ? (c as number) > n : (c as number) < n; }
    if (w.op === "before" || w.op === "after") { const d = readDate(v)!; return w.op === "before" ? (c as string) < d : (c as string) > d; } if (w.op === "last") return (c as string) <= this.today() && (c as string) > slPlus(this.today(), -Number(v));
    if (typeof c === "number") { const n = slNumber(v), same = n !== null && n === c; return w.op === "is" ? same : w.op === "not" ? !same : slText(c).includes(v); } const a = c.trim().toLowerCase(), b = v.toLowerCase(); return w.op === "is" ? a === b : w.op === "not" ? a !== b : a.includes(b);
  }
  /** Work a report out for one person. extra: more filters on top, for example a board's one filter or a pressed part. */
  run(r: Omit<SlReport, "id" | "by">, who: string, extra: readonly SlWhen[] = []): SlResult | null {
    const v = this.view(r.table, who); if (!v || this.why(r, who)) return null; const at = (n: string): number => v.cols.findIndex((c) => c.name.toLowerCase() === n.toLowerCase()), W = [...r.when, ...extra.filter((w) => at(w.col) >= 0)].map((w) => ({ w, i: at(w.col) })), key = (row: SlCell[], d: { col: string; every: SlEvery }): string => { const c = row[at(d.col)]!; return c === null ? "" : typeof c === "number" ? slText(c) : d.every ? slTogether(c, d.every) : spelt(c.trim()); }, first = new Map<string, string>(), spelt = (x: string): string => { const k = x.toLowerCase(), f = first.get(k); if (f !== undefined) return f; first.set(k, x); return x; }; // the same word in other capitals is one
    const used = v.rows.map((row, i) => ({ row, i })).filter((x) => W.every(({ w, i }) => this.holds(x.row[i]!, w))), across = r.cols ? [...new Set(used.map((x) => key(x.row, r.cols!)))].sort(slOrder) : [""], G = new Map<string, { key: string[]; rows: { row: SlCell[]; i: number }[] }>();
    for (const x of used) { const k = r.rows.map((d) => key(x.row, d)), j = JSON.stringify(k); const g = G.get(j) ?? { key: k, rows: [] }; g.rows.push(x); G.set(j, g); }
    const all = r.values.map((x) => { const i = at(x.col); return x.how === "share" ? used.reduce((s, y) => s + BigInt((y.row[i] as number | null) ?? 0), 0n) : 0n; });
    const work = (L: { row: SlCell[] }[]): (number | null)[] => r.values.map((x, k) => { const i = x.col ? at(x.col) : -1, F = i < 0 ? [] : L.map((y) => y.row[i]!).filter((c) => c !== null); if (x.how === "count") return (i < 0 ? L.length : F.length) * SL_ONE; if (x.how === "distinct") return new Set(F.map((c) => (typeof c === "string" ? c.trim().toLowerCase() : c))).size * SL_ONE; if (!F.length) return null; const N = F as number[], sum = N.reduce((s, y) => s + BigInt(y), 0n);
      return x.how === "average" ? slHalf(sum, BigInt(N.length)) : x.how === "lowest" ? N.reduce((a, b) => (b < a ? b : a)) : x.how === "highest" ? N.reduce((a, b) => (b > a ? b : a)) : x.how === "share" ? (all[k]! === 0n ? null : slHalf(sum * 1_000_000n, all[k]!)) : Number.isSafeInteger(Number(sum)) ? Number(sum) : null; });
    let lines: SlLine[] = [...G.values()].map((g) => ({ key: g.key, from: g.rows.map((x) => x.i), cells: across.map((c) => work(r.cols ? g.rows.filter((x) => key(x.row, r.cols!) === c) : g.rows)) }));
    lines.sort((a, b) => { for (let i = 0; i < a.key.length; i++) { const k = slOrder(a.key[i]!, b.key[i]!); if (k) return k; } return 0; });
    // a running total and the change since the line before follow the order of the names, before any other sorting
    r.values.forEach((x, k) => { if (x.how !== "running" && x.how !== "change") return; across.forEach((_, c) => { let sum = 0, before: number | null = null; for (const l of lines) { const n = l.cells[c]![k]!; if (x.how === "running") { sum += n ?? 0; l.cells[c]![k] = sum; } else { l.cells[c]![k] = before === null || n === null ? null : n - before; before = n; } } }); });
    if (r.sort !== "name") { const val = (l: SlLine): number | null => (r.cols ? work(l.from.map((i) => ({ row: v.rows[i]! })))[0]! : l.cells[0]![0]!); const V = new Map(lines.map((l) => [l, val(l)])); lines = lines.map((l, i) => ({ l, i })).sort((a, b) => { const x = V.get(a.l) ?? null, y = V.get(b.l) ?? null; if (x === null || y === null) return x === y ? a.i - b.i : x === null ? 1 : -1; return (r.sort === "up" ? x - y : y - x) || a.i - b.i; }).map((x) => x.l); }
    const most = r.top || SL_LIMITS.groups, more = Math.max(0, lines.length - most), total = across.map((c) => work(r.cols ? used.filter((x) => key(x.row, r.cols!) === c) : used).map((n, k) => (["running", "change"].includes(r.values[k]!.how) ? null : n))); return { across, lines: lines.slice(0, most), total, used: used.length, more };
  }
  /** The rows behind a number, as this person may see them. */
  behind(table: string, from: readonly number[], who: string): SlView | null { const v = this.view(table, who); if (v) this.note(who, "looked", table); return v && { ...v, rows: from.map((i) => v.rows[i]!).filter(Boolean) }; }
  /** A first report for a table: its first day by month, else its shortest list of words, against its first number. */
  suggest(table: string, who: string): Omit<SlReport, "id" | "by"> | null {
    const v = this.view(table, who); if (!v) return null; const num = v.cols.filter((c, i) => c.kind === "number" && new Set(v.rows.map((r) => r[i])).size > 1).at(-1)?.name, day = v.cols.find((c) => c.kind === "day")?.name, w = v.cols.map((c, i) => ({ c, n: new Set(v.rows.map((r) => r[i])).size })).filter((x) => x.c.kind === "text" && x.n > 1 && x.n <= 50).sort((a, b) => a.n - b.n)[0]?.c.name;
    return { name: "", shared: false, table, rows: day ? [{ col: day, every: "month" }] : w ? [{ col: w, every: "" }] : [], cols: null, values: [num ? { col: num, how: "sum" } : { col: "", how: "count" }], when: [], sort: day ? "name" : "down", top: 0, pic: day ? "line" : w ? "column" : "number", goal: null, rules: [] };
  }
}
/** Whole ten-thousandths as a plain number, without zeros at the end. */
export function slText(v: number): string { const a = Math.abs(v), w = Math.trunc(a / SL_ONE), r = String(a % SL_ONE).padStart(4, "0").replace(/0+$/, ""); return `${v < 0 ? "-" : ""}${w}${r ? `.${r}` : ""}`; }
/** Names in order: numbers by size, everything else by its letters, an empty one last. */
export function slOrder(a: string, b: string): number { if (a === b) return 0; if (!a || !b) return a ? -1 : 1; const x = /^-?\d+(\.\d+)?$/.test(a), y = /^-?\d+(\.\d+)?$/.test(b); if (x && y) { const n = slNumber(a), m = slNumber(b); if (n !== null && m !== null) return n - m; } return a.localeCompare(b); }
/** A formula on whole ten-thousandths: the sign of every product and quotient is put right, so 2 × 3 is 6 and 1 ÷ 4 is 0.25. */
export function slFormula(expr: string, names: readonly string[], v: Record<string, number>): number | null {
  const T = expr.match(/c\d+|\d+(?:\.\d+)?|[-+*/()]/g) ?? []; let p = 0, zero = false; const one = BigInt(SL_ONE), rd = (n: bigint, d: bigint): bigint => BigInt(slHalf(d < 0n ? -n : n, d < 0n ? -d : d));
  const atom = (): bigint => { const t = T[p++]; if (t === "(") { const x = sum(); p++; return x; } if (t === "-") return -atom(); if (t === undefined) return 0n; return t.startsWith("c") ? BigInt(names.includes(t) ? v[t] ?? 0 : 0) : BigInt(slNumber(t) ?? 0); };
  const prod = (): bigint => { let x = atom(); while (T[p] === "*" || T[p] === "/") { const o = T[p++], y = atom(); if (o === "*") x = rd(x * y, one); else if (y === 0n) { zero = true; x = 0n; } else x = rd(x * one, y); } return x; };
  const sum = (): bigint => { let x = prod(); while (T[p] === "+" || T[p] === "-") { const o = T[p++], y = prod(); x = o === "+" ? x + y : x - y; } return x; };
  const r = sum(); return zero || !Number.isSafeInteger(Number(r)) ? null : Number(r);
}
