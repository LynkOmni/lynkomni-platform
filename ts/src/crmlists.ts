/** LynkCRM's lists (claude/lynkomni-options-lynkcrm.md piece 2): companies, people and deals in one table that a person arranges.
 *  Choose the columns, sort by any of them, filter by several things at once (all of them or any of them, days counted from today
 *  too), and keep the arrangement as a view for oneself or for everyone. A kept view is worked out again each time, so it fills itself
 *  and never stores a list of people. Many records change at once, after a count of what will change, and the last change can be taken
 *  back where nobody changed the record since. The records stay in their own engines: each list is a source handed in, and every change
 *  goes through that engine's own rules. */
import type { LiveCRM } from "./crmlive.js";

export type ClType = "text" | "day" | "number" | "choice";
export interface ClField { id: string; label: string; type: ClType; /** What may be chosen: [value, words]. */ options?: () => [string, string][]; /** May be changed for many at once. */ change?: boolean; /** Several words with commas between: a change adds to them. */ list?: boolean; /** A typed number as this field keeps it (an amount in whole minor units). */ parse?: (s: string) => number | null; show?: (r: ClRow) => string }
export interface ClRow { id: string; name: string; v: Record<string, string | number> }
export interface ClRes { ok: boolean; why?: string; id?: number }
export interface ClSource { id: string; fields: ClField[]; start: string[]; rows: (who: string) => ClRow[]; set?: (id: string, field: string, value: string, who: string) => { ok: boolean; why?: string } }
export const CL_OPS: Record<ClType, readonly string[]> = {
  text: ["has", "is", "not", "empty", "filled"], choice: ["is", "not", "empty", "filled"], number: ["more", "less", "is", "empty"], day: ["before", "after", "is", "last", "next", "empty", "filled"],
};
export const CL_BARE = ["empty", "filled"] as const;
export interface ClWhen { field: string; op: string; value: string }
export interface ClShape { source: string; cols: string[]; sort: string; up: boolean; any: boolean; when: ClWhen[]; words: string; /** Shown in columns by this choice; "" is a table. */ board: string }
export interface ClView { id: number; name: string; by: string; shared: boolean; shape: ClShape }
export const CL_LIMITS = { when: 8, views: 50, name: 60, many: 500, days: 3660 } as const;
interface Change { n: number; source: string; field: string; by: string; rows: { id: string; from: string; to: string }[]; back: boolean }

const clDay = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const clPlus = (s: string, n: number): string => new Date(Date.parse(`${s}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const clWhole = (s: string): number | null => (/^\d{1,15}$/.test(s.trim()) ? Number(s.trim()) : null);

export class LiveCrmLists {
  views: ClView[] = []; changes: Change[] = []; private n = 0;
  constructor(private crm: LiveCRM, private today: () => string, private sources: () => readonly ClSource[]) {}
  source = (id: string): ClSource | undefined => this.sources().find((s) => s.id === id);
  private leads = (who: string): boolean => ["owner", "manager"].includes(this.crm.people.find((p) => p.id === who)?.role ?? "");
  fresh(source: string): ClShape { const s = this.source(source)!; return { source, cols: [...s.start], sort: s.start[0]!, up: true, any: false, when: [], words: "", board: "" }; }

  // ---- what a list shows ---------------------------------------------------------------------------------------------------------
  whenWhy(source: string, w: ClWhen): string | null {
    const f = this.source(source)?.fields.find((x) => x.id === w.field); if (!f || !CL_OPS[f.type].includes(w.op)) return "crw_why_when";
    if ((CL_BARE as readonly string[]).includes(w.op)) return null; const v = w.value.trim(); if (!v) return "crw_why_value";
    if (["last", "next"].includes(w.op)) { const k = clWhole(v); return k === null || k < 1 || k > CL_LIMITS.days ? "crw_why_days" : null; }
    return f.type === "day" && !clDay(v) ? "crd_why_day" : f.type === "number" && (f.parse ?? clWhole)(v) === null ? "crw_why_number" : null;
  }
  private holds(r: ClRow, w: ClWhen, f: ClField | undefined): boolean {
    const type = f?.type ?? "text", has = r.v[w.field] ?? "", none = has === "", v = w.value.trim(), d = this.today();
    if (w.op === "empty") return none; if (w.op === "filled") return !none; if (none) return w.op === "not";
    if (type === "number") { const a = Number(has), b = (f?.parse ?? clWhole)(v)!; return w.op === "more" ? a > b : w.op === "less" ? a < b : a === b; }
    const a = String(has).toLowerCase(), b = v.toLowerCase();
    if (type === "day") return w.op === "before" ? a < b : w.op === "after" ? a > b : w.op === "last" ? a <= d && a >= clPlus(d, -Number(v)) : w.op === "next" ? a >= d && a <= clPlus(d, Number(v)) : a === b;
    return w.op === "has" ? a.includes(b) : w.op === "is" ? a === b : a !== b;
  }
  /** The records a person may see, filtered and sorted as asked; records without a value come last either way. */
  rows(s: ClShape, who: string): ClRow[] {
    const src = this.source(s.source); if (!src) return []; const field = (id: string): ClField | undefined => src.fields.find((f) => f.id === id), good = s.when.filter((w) => !this.whenWhy(s.source, w)), q = s.words.trim().toLowerCase();
    const word = (r: ClRow, id: string): string | number => { const f = src.fields.find((x) => x.id === id), v = r.v[id] ?? ""; return f?.options ? f.options().find(([o]) => o === v)?.[1] ?? v : v; };
    const L = src.rows(who).filter((r) => (!q || r.name.toLowerCase().includes(q) || src.fields.some((f) => String(word(r, f.id)).toLowerCase().includes(q))) && (!good.length || (s.any ? good.some((w) => this.holds(r, w, field(w.field))) : good.every((w) => this.holds(r, w, field(w.field))))));
    return L.sort((x, y) => { const a = word(x, s.sort), b = word(y, s.sort); if ((a === "") !== (b === "")) return a === "" ? 1 : -1; const k = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b)); return (s.up ? k : -k) || x.name.localeCompare(y.name) || x.id.localeCompare(y.id); });
  }

  // ---- kept views ----------------------------------------------------------------------------------------------------------------
  viewsFor(who: string): ClView[] { return this.views.filter((v) => v.shared || v.by === who).sort((a, b) => a.name.localeCompare(b.name)); }
  private shapeWhy(s: ClShape): string | null {
    const src = this.source(s.source); if (!src || !s.cols.length || s.cols.some((c) => !src.fields.some((f) => f.id === c)) || !src.fields.some((f) => f.id === s.sort)) return "crw_why_cols";
    if (s.board && src.fields.find((f) => f.id === s.board)?.type !== "choice") return "crw_why_cols"; if (s.when.length > CL_LIMITS.when) return "crw_why_many_when"; for (const w of s.when) { const y = this.whenWhy(s.source, w); if (y) return y; } return null;
  }
  /** Keep a view under a name, or keep it again under the same number; a shared one changes only by its maker, the owner or a manager. */
  keep(o: { id?: number; name: string; shared: boolean; shape: ClShape }, who: string): ClRes {
    const name = o.name.trim(), old = o.id ? this.views.find((v) => v.id === o.id) : undefined, why = this.shapeWhy(o.shape); if (o.id && (!old || (old.by !== who && !(old.shared && this.leads(who))))) return { ok: false, why: "crw_why_view" };
    if (!name || name.length > CL_LIMITS.name) return { ok: false, why: "crw_why_name" }; if (why) return { ok: false, why };
    if (this.viewsFor(who).some((v) => v.id !== o.id && v.name.toLowerCase() === name.toLowerCase())) return { ok: false, why: "crw_why_same" }; if (!old && this.views.filter((v) => v.by === who).length >= CL_LIMITS.views) return { ok: false, why: "crw_why_views" };
    const shape = structuredClone(o.shape); if (old) { Object.assign(old, { name, shared: o.shared, shape }); return { ok: true, id: old.id }; } this.views.push({ id: ++this.n, name, by: who, shared: o.shared, shape }); return { ok: true, id: this.n };
  }
  drop(id: number, who: string): ClRes { const v = this.views.find((x) => x.id === id); if (!v || (v.by !== who && !(v.shared && this.leads(who)))) return { ok: false, why: "crw_why_view" }; this.views = this.views.filter((x) => x !== v); return { ok: true }; }

  // ---- many at once --------------------------------------------------------------------------------------------------------------
  /** Change one detail of many records; each goes through its own engine, and those refused are named with the reason. */
  many(source: string, ids: readonly string[], field: string, value: string, who: string): ClRes & { done: number; refused: { name: string; why: string }[] } {
    const none = (why: string): ClRes & { done: number; refused: { name: string; why: string }[] } => ({ ok: false, why, done: 0, refused: [] }), src = this.source(source), f = src?.fields.find((x) => x.id === field); if (!src?.set || !f?.change) return none("crw_why_field");
    const L = src.rows(who).filter((r) => ids.includes(r.id)); if (!L.length) return none("crw_why_none"); if (L.length > CL_LIMITS.many) return none("crw_why_many"); if (f.options && !f.options().some(([o]) => o === value)) return none("crw_why_value");
    const rows: Change["rows"] = [], refused: { name: string; why: string }[] = [];
    for (const r of L) { const from = String(r.v[field] ?? ""); const old = from.split(",").map((x) => x.trim()).filter(Boolean), to = f.list ? [...old, ...value.split(/[,،、，]/).map((x) => x.trim()).filter((x) => x && !old.some((y) => y.toLowerCase() === x.toLowerCase()))].join(", ") : value.trim(); if (from === to) continue; const x = src.set(r.id, field, to, who); if (x.ok) rows.push({ id: r.id, from, to: String(src.rows(who).find((y) => y.id === r.id)?.v[field] ?? to) }); else refused.push({ name: r.name, why: x.why ?? "crl_why_missing" }); }
    if (rows.length) this.changes.push({ n: ++this.n, source, field, by: who, rows, back: false }); return { ok: rows.length > 0 || !refused.length, ...(rows.length ? { id: this.n } : refused.length ? { why: refused[0]!.why } : {}), done: rows.length, refused };
  }
  /** The last change of many a person made that was not taken back. */
  last(who: string): Change | undefined { return this.changes.filter((c) => c.by === who && !c.back).at(-1); }
  /** Take it back; a record somebody changed since stays as it is now and is counted. */
  undo(n: number, who: string): ClRes & { done: number; left: number } {
    const c = this.changes.find((x) => x.n === n), src = c && this.source(c.source); if (!c || c.back || c.by !== who || !src?.set) return { ok: false, why: "crw_why_none", done: 0, left: 0 };
    const now = new Map(src.rows(who).map((r) => [r.id, String(r.v[c.field] ?? "")])); let done = 0; for (const r of c.rows) if (now.get(r.id) === r.to && src.set(r.id, c.field, r.from, who).ok) done++;
    c.back = true; return { ok: true, done, left: c.rows.length - done };
  }
}
