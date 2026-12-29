/** Two people, or one person without internet, changed the same LynkLayout (SEAT points 28 and 48; section 8; blueprint 64.12.12; catalog/shared.v1.json offline_clash "layout"):
 *  what only one of them changed is kept, both new parts stay, and the same part changed by both is a question for a person, never a silent loss. The port of merge() in
 *  core/layouts.py; contract/vectors/layouts.v1.json proves the two agree. */
import type { PpBook } from "./placeplan.js";

export type PmKind = "part" | "section" | "guest" | "seat" | "name" | "kind" | "answers" | "priv" | "most" | "floors" | "kept" | "feet";
export interface PmClash { what: PmKind; id: string; /** Which side took it away, when one did. */ gone: "" | "mine" | "theirs" }
const pmSame = (a: unknown, b: unknown): boolean => {
  if (a === b) return true; if (typeof a !== "object" || typeof b !== "object" || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>, k = Object.keys(x).filter((i) => x[i] !== undefined); return k.length === Object.keys(y).filter((i) => y[i] !== undefined).length && k.every((i) => pmSame(x[i], y[i]));
};
const pmCopy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T, PM_WHOLE = ["name", "kind", "answers", "priv", "most", "floors", "kept", "feet"] as const;

/** Both added something under the same id: mine gets the next free number, everywhere it is named. */
function pmApart(base: PpBook, mine: PpBook, theirs: PpBook): PpBook {
  const m = pmCopy(mine), to = new Map<string, string>(), all = [...base.parts, ...base.sections, ...base.guests, ...mine.parts, ...mine.sections, ...mine.guests, ...theirs.parts, ...theirs.sections, ...theirs.guests].map((x) => Number(/\d+$/.exec(x.id)?.[0] ?? 0)); let n = Math.max(0, ...all);
  for (const k of ["parts", "sections", "guests"] as const) { const b = new Set(base[k].map((x) => x.id)), t = new Map<string, unknown>(theirs[k].map((x) => [x.id, x])); for (const x of m[k]) if (!b.has(x.id) && t.has(x.id) && !pmSame(x, t.get(x.id))) to.set(x.id, `${x.id.replace(/\d+$/, "")}${++n}`); }
  if (!to.size) return m; const w = (i: string): string => to.get(i) ?? i;
  for (const p of m.parts) { p.id = w(p.id); p.section = w(p.section); } for (const s of m.sections) s.id = w(s.id); for (const g of m.guests) { g.id = w(g.id); if (g.near) g.near = g.near.map(w); if (g.apart) g.apart = g.apart.map(w); } m.at_table = Object.fromEntries(Object.entries(m.at_table).map(([a, b]) => [w(a), w(b)])); return m;
}
export function ppMerge(base: PpBook, mine_: PpBook, theirs: PpBook, /** What a person decided for each clash, as "part:p2". */ keep: Readonly<Record<string, "mine" | "theirs">> = {}): { book: PpBook; clashes: PmClash[] } {
  const mine = pmApart(base, mine_, theirs), out = pmCopy(theirs), clashes: PmClash[] = [];
  const one = <T>(what: PmKind, id: string, b: T | undefined, m: T | undefined, t: T | undefined): T | undefined => {
    if (pmSame(m, t) || pmSame(m, b)) return t; if (pmSame(t, b)) return m; const said = keep[`${what}:${id}`]; if (said) return said === "mine" ? m : t;
    clashes.push({ what, id, gone: m === undefined ? "mine" : t === undefined ? "theirs" : "" }); return t ?? m;
  };
  const each = <T extends { id: string }>(what: PmKind, b: readonly T[], m: readonly T[], t: readonly T[]): T[] => { const B = new Map(b.map((x) => [x.id, x])), M = new Map(m.map((x) => [x.id, x])), T_ = new Map(t.map((x) => [x.id, x])); return [...new Set([...T_.keys(), ...M.keys()])].map((i) => one(what, i, B.get(i), M.get(i), T_.get(i))).filter((x): x is T => x !== undefined).map(pmCopy); };
  out.parts = each("part", base.parts, mine.parts, theirs.parts); out.sections = each("section", base.sections, mine.sections, theirs.sections); out.guests = each("guest", base.guests, mine.guests, theirs.guests);
  const here = new Set(out.sections.map((s) => s.id)); for (const p of out.parts) if (p.kind !== "thing" && !here.has(p.section)) { const s = [...mine.sections, ...theirs.sections, ...base.sections].find((x) => x.id === p.section); if (s) { out.sections.push(pmCopy(s)); here.add(s.id); } }
  const seats: Record<string, string> = {}, ids = new Set(out.parts.map((p) => p.id)), who = new Set(out.guests.map((g) => g.id)); for (const g of new Set([...Object.keys(theirs.at_table), ...Object.keys(mine.at_table)])) { const v = one("seat", g, base.at_table[g], mine.at_table[g], theirs.at_table[g]); if (v !== undefined && ids.has(v) && who.has(g)) seats[g] = v; } out.at_table = seats;
  const o = out as unknown as Record<string, unknown>, get = (x: PpBook, k: string): unknown => (x as unknown as Record<string, unknown>)[k]; for (const k of PM_WHOLE) { const v = one(k, "", get(base, k), get(mine, k), get(theirs, k)); if (v === undefined) delete o[k]; else o[k] = pmCopy(v); }
  out.ok = mine.ok && theirs.ok && !clashes.length; return { book: out, clashes };
}
