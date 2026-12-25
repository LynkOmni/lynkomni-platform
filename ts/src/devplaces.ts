/** Practice places (build section 11, LynkDev): the port of core/practice.py, a small made-up business of an app's own with its records,
 *  its clock and what an app would be told. Shared cases: contract/vectors/developers.v1.json practice (python3 tools/developers_vectors.py).
 *  Whole numbers only; nothing here is ever copied to a real business and nothing that looks like a real card number is kept. */
import { DEVELOPERS } from "./developers.generated.js";
import { devApi, devClean, devWrites } from "./devrules.js";

export type DevFields = Record<string, unknown>;
export interface DevRecord { id: string; kind: string; fields: DevFields; at: number; history: { at: number; by: string; did: "made" | "changed"; fields: string[] }[] }
export interface DevPlace { name: string; ahead: number; n: number; records: DevRecord[]; currency?: string }
export type DevPlaceWhy = "too_big" | "no_fields" | "practice_only" | "not_found" | "never_changes" | "unknown_scope";
interface Kind { new?: string; change?: string; fixed?: boolean }
export const DP_R = DEVELOPERS.practice, DP_KINDS = DP_R.kinds as Record<string, Kind>, DP_SAMPLES = DP_R.samples as unknown as Record<string, readonly (readonly [string, DevFields])[]>;
export const devKindRule = (kind: string): Kind => DP_KINDS[kind] ?? {};

export function devKind(scope: string): string | null { const i = scope.indexOf(":"), name = scope.slice(i + 1), j = name.lastIndexOf("."), base = name.slice(0, j); return j < 0 || (DP_R.not_records as readonly string[]).includes(base) ? null : `${scope.slice(0, i)}.${base}`; }
export function devKnownKind(kind: string): boolean { const api = kind.slice(0, kind.indexOf(".")); return !!devApi(api)?.scopes.some((s) => devKind(`${api}:${s}`) === kind); }
export const devPlaceNew = (name: string): DevPlace => ({ name, ahead: 0, n: 0, records: [] });
export const devFind = (p: DevPlace, id: string): DevRecord | undefined => p.records.find((r) => r.id === id);
/** What a request wants: a list, one record, a new one or a change. The record's number is what follows the kind of record in the address. */
export function devAsked(scope: string, method: string, path: string): { want: "list" | "one" | "make" | "change" | null; id: string | null } {
  let parts = path.split("?")[0]!.split("/").filter(Boolean); const [api = "", full = ""] = scope.split(":"), rec = full.slice(0, full.lastIndexOf("."));
  if (parts[0] === "v1") parts = parts.slice(1); if (parts[0] === api && parts[1] === rec) parts = parts.slice(1); // /v1/stock/stock/(record) and /v1/stock/(record) both name one record
  const id = parts[0] === rec ? parts[1] ?? null : null;
  if (!devWrites(scope)) return method === "GET" ? { want: id ? "one" : "list", id } : { want: null, id: null };
  return method === "POST" && !id ? { want: "make", id: null } : method === "PATCH" && id ? { want: "change", id } : { want: null, id: null };
}
/** What a typed value is: a whole number, yes or no and nothing are what they say; a list or an object is written as JSON; in double quotes it is always text. */
export function devTyped(v: string): string | number | boolean | object | null {
  if (/^[[{]/.test(v)) try { return JSON.parse(v) as object; } catch { return v; }
  if (v.length > 1 && v.startsWith('"') && v.endsWith('"')) return v.slice(1, -1);
  return /^-?(0|[1-9]\d*)$/.test(v) && Number.isSafeInteger(Number(v)) ? Number(v) : v === "true" ? true : v === "false" ? false : v === "null" ? null : v;
}
/** The same value as somebody would type it. */
export const devTypedBack = (v: unknown): string => (typeof v === "string" && (devTyped(v) !== v) ? `"${v}"` : v && typeof v === "object" ? JSON.stringify(v) : String(v));
/** 13 to 19 digits, starting as cards do, that pass the check digit every real card number passes. */
export function devLooksLikeCard(text: string): boolean {
  let run = "";
  for (const ch of `${text}.`) {
    if (ch >= "0" && ch <= "9") { run += ch; continue; }
    if ((ch === " " || ch === "-") && run) continue;
    if (run.length >= 13 && run.length <= 19 && "23456".includes(run[0]!)) { let n = 0; for (let i = 0; i < run.length; i++) { const d = Number(run[run.length - 1 - i]); n += i % 2 ? (d > 4 ? d * 2 - 9 : d * 2) : d; } if (n % 10 === 0) return true; }
    run = "";
  }
  return false;
}
/** Why these fields may not be kept: few, short, whole numbers and made up; lists and the fields inside them count too. */
export function devFieldsProblem(fields: unknown): DevPlaceWhy | null {
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) return "too_big";
  const n = Object.keys(fields).length; if (!n) return "no_fields"; if (n > DP_R.fields) return "too_big"; let left: number = DP_R.values;
  const bad = (v: unknown, deep: number): DevPlaceWhy | null => {
    if (--left < 0 || deep > DP_R.deep || v === undefined || (typeof v === "number" && !Number.isSafeInteger(v)) || (typeof v === "string" && [...v].length > DP_R.longest_text)) return "too_big";
    if (Array.isArray(v)) { for (const x of v) { const w = bad(x, deep + 1); if (w) return w; } return null; }
    if (v && typeof v === "object") { for (const [k, x] of Object.entries(v)) { const w = [...k].length > 60 ? "too_big" : devLooksLikeCard(k) ? "practice_only" : k === "barcode" && typeof x === "string" && x.length <= 13 ? null : bad(x, deep + 1); if (w) return w; } return null; }
    return (typeof v === "string" || typeof v === "number") && devLooksLikeCard(String(v)) ? "practice_only" : null;
  };
  return bad(fields, 0);
}
/** Every text in a record's fields, also inside its lists. */
export function devWordsIn(v: unknown): string[] { return typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(devWordsIn) : []; }
export type DevMade = { ok: true; record: DevRecord; names: string[] } | { ok: false; why: DevPlaceWhy };
export function devMake(p: DevPlace, kind: string, fields: DevFields, by: string, t: number): DevMade {
  const bad = devFieldsProblem(fields); if (bad) return { ok: false, why: bad }; if (p.records.length >= DP_R.records) return { ok: false, why: "too_big" };
  const at = t + p.ahead, kept = devClean(fields) as DevFields, names = Object.keys(kept).sort(), record: DevRecord = { id: `sample-${++p.n}`, kind, fields: kept, at, history: [{ at, by, did: "made", fields: names }] };
  p.records.push(record); return { ok: true, record, names };
}
/** Only what really differs is written; an issued record never changes. */
export function devChange(p: DevPlace, id: string, kind: string, fields: DevFields, by: string, t: number): DevMade {
  const r = devFind(p, id); if (!r || r.kind !== kind) return { ok: false, why: "not_found" }; if (devKindRule(kind).fixed) return { ok: false, why: "never_changes" };
  const bad = devFieldsProblem(fields); if (bad) return { ok: false, why: bad };
  const kept = devClean(fields) as DevFields, names = Object.keys(kept).filter((k) => !(k in r.fields) || JSON.stringify(r.fields[k]) !== JSON.stringify(kept[k])).sort(); if (Object.keys({ ...r.fields, ...kept }).length > DP_R.fields) return { ok: false, why: "too_big" };
  if (names.length) { Object.assign(r.fields, kept); r.history.push({ at: t + p.ahead, by, did: "changed", fields: names }); } return { ok: true, record: r, names };
}
export function devShown(r: DevRecord): DevFields { return { id: r.id, made_at: r.at, changed_at: r.history.at(-1)!.at, ...Object.fromEntries(Object.entries(r.fields).filter(([k]) => !["id", "made_at", "changed_at"].includes(k))) }; }
export function devPage(p: DevPlace, kind: string, after: string | null = null, look: (r: DevRecord) => DevFields = devShown, keep: (r: DevRecord) => boolean = () => true): { records: DevFields[]; next: string | null } | null {
  let rows = p.records.filter((r) => r.kind === kind && keep(r)); if (after !== null) { const i = rows.findIndex((r) => r.id === after); if (i < 0) return null; rows = rows.slice(i + 1); }
  const cut = rows.slice(0, DP_R.page); return { records: cut.map((r) => look(r)), next: rows.length > cut.length ? cut.at(-1)!.id : null };
}
export function devForward(p: DevPlace, seconds: number): boolean { if (!Number.isInteger(seconds) || seconds < 1 || seconds > DP_R.longest_step_days * 86400) return false; p.ahead += seconds; return true; }
/** Many records at once, all of them or none, with every problem by its row. */
export function devFill(p: DevPlace, rows: readonly unknown[], by: string, t: number): { bad: { row: number; why: DevPlaceWhy }[]; added: number } {
  let bad: { row: number; why: DevPlaceWhy }[] = [];
  rows.forEach((x, i) => { const ok = Array.isArray(x) && x.length === 2 && typeof x[0] === "string" && devKnownKind(x[0]), why = ok ? devFieldsProblem((x as unknown[])[1]) : "unknown_scope"; if (why) bad.push({ row: i + 1, why }); });
  if (!bad.length && p.records.length + rows.length > DP_R.records) bad = [{ row: DP_R.records - p.records.length + 1, why: "too_big" }];
  if (bad.length) return { bad, added: 0 };
  for (const [k, f] of rows as [string, DevFields][]) devMake(p, k, f, by, t); return { bad: [], added: rows.length };
}
/** An amount in a sample is in the money the caller names. */
export const devWithCurrency = (f: DevFields, currency: string | null): DevFields => (currency && Object.keys(f).some((k) => k.endsWith("_minor")) ? { ...f, currency } : { ...f });
export function devReset(p: DevPlace, sample: string, by: string, t: number, currency: string | null = null): boolean { const s = DP_SAMPLES[sample]; if (!s) return false; p.ahead = 0; p.n = 0; p.records = []; if (currency) p.currency = currency; devFill(p, s.map(([k, f]) => [k, devWithCurrency(f, currency)]), by, t); return true; }
/** Records this one names, and records that name it. */
export function devRelated(p: DevPlace, id: string): { id: string; kind: string; how: "names" | "named_by" }[] {
  const r = devFind(p, id); if (!r) return []; const mine = new Set(devWordsIn(r.fields));
  return p.records.filter((x) => x.id !== id && (mine.has(x.id) || devWordsIn(x.fields).includes(id))).map((x) => ({ id: x.id, kind: x.kind, how: mine.has(x.id) ? "names" : "named_by" }));
}
