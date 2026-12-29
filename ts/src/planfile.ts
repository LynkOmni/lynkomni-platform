/** A layout from a file somebody kept (LynkLayout, LL; section 8): nothing of the file is trusted. Only the fields a layout has are taken, each with its own kind and limits, the
 *  same as problems() in core/layouts.py asks; anything else makes it no layout. The guests' list is taken as names only. */
import { LAYOUTS } from "./layouts.generated.js";
import type { PpBook, PpGuest, PpMark, PpPart, PpSection, PpThing } from "./placeplan.js";
import { PD_THINGS } from "./plandraw.js";

export const PF_BYTES = 4_000_000;
const PF_ID = /^[a-z]\d{1,6}$/, PF_MARKS: readonly string[] = ["wheelchair", "sofa", "closed", "gone", "kept", "companion", "poor", "women"], PF_KEY = /^\d{1,3}(-\d{1,3})?$/;
type Pf = Record<string, unknown>;
const pfNo = (): never => { throw new Error("layout"); }, pfObj = (x: unknown): Pf => (x && typeof x === "object" && !Array.isArray(x) ? (x as Pf) : pfNo()), pfList = (x: unknown, most: number): unknown[] => (Array.isArray(x) && x.length <= most ? x : pfNo());
const pfInt = (x: unknown, a: number, z: number, or?: number): number => (x === undefined && or !== undefined ? or : typeof x === "number" && Number.isInteger(x) && x >= a && x <= z ? x : pfNo()), pfText = (x: unknown, most: number): string => (x === undefined || x === null ? "" : typeof x === "string" ? x.slice(0, most) : pfNo()), pfOne = <T extends string>(x: unknown, l: readonly T[]): T => (l.includes(x as T) ? (x as T) : pfNo()), pfId = (x: unknown): string => (typeof x === "string" && PF_ID.test(x) ? x : pfNo());
function pfPart(x: unknown, sections: ReadonlySet<string>): PpPart {
  const p = pfObj(x), L = LAYOUTS.limits, kind = pfOne(p["kind"], ["rows", "table", "area", "thing"] as const), section = pfText(p["section"], 8), marks: Record<string, PpMark> = {}; if (kind !== "thing" && !sections.has(section)) pfNo(); if (section && !PF_ID.test(section)) pfNo();
  for (const [k, v] of Object.entries(p["marks"] === undefined ? {} : pfObj(p["marks"]))) { if (!PF_KEY.test(k)) pfNo(); marks[k] = pfOne(v, PF_MARKS) as PpMark; }
  const seats = pfList(p["seats"] ?? [], L.rows).map((n) => pfInt(n, 1, 200)); if (kind === "rows" && !seats.length) pfNo(); const floor = pfInt(p["floor"], 0, 11, 0);
  return { id: pfId(p["id"]), kind, name: pfText(p["name"], 60), x: pfInt(p["x"], -100000, 100000), y: pfInt(p["y"], -100000, 100000), turn: pfInt(p["turn"], 0, 359, 0), lock: p["lock"] === true, section, seats, walks: pfList(p["walks"] ?? [], 200).map((n) => pfInt(n, 1, 200)), bend: pfInt(p["bend"], -1000, 1000, 0), gap: pfInt(p["gap"], -100, 1000, 0), by: pfOne(p["by"] ?? "letter", ["letter", "number", "vehicle"] as const), from: pfInt(p["from"], 0, 10000, 0), chairs: pfInt(p["chairs"], kind === "table" ? 1 : 0, kind === "area" ? 1000000 : L.chairs, 0), shape: pfOne(p["shape"] ?? "round", ["round", "long", "bar"] as const), size: pfInt(p["size"], 10, 1000, 100), whole: p["whole"] === true, room: pfInt(p["room"], 0, 1000000, 0), w: pfInt(p["w"], 0, 100000, 0), h: pfInt(p["h"], 0, 100000, 0), what: (kind === "thing" ? pfOne(p["what"], [...PD_THINGS, "front", "object"] as readonly PpThing[]) : "") as PpThing | "", ...(p["what"] === "object" ? { obj: pfOne(p["obj"] ?? "other", LAYOUTS.objects.list.map((o) => o.id)) } : {}), marks, ...(floor ? { floor } : {}) };
}
/** The layout in a file, or null when it is none. It has to be confirmed anew before anybody uses or sells it. */
export function plfRead(text: string): PpBook | null {
  try {
    if (text.length > PF_BYTES) return null; const b = pfObj(JSON.parse(text)), ids = new Set<string>(), once = (i: string): void => { if (ids.has(i)) pfNo(); ids.add(i); }, kind = pfOne(b["kind"], Object.keys(LAYOUTS.kinds)) as PpBook["kind"], name = pfText(b["name"], 60).trim(); if (!name) return null;
    const sections = pfList(b["sections"], 2000).map((x): PpSection => { const s = pfObj(x), most = pfInt(s["most"], 0, 1000000, 0); once(pfId(s["id"])); return { id: s["id"] as string, name: pfText(s["name"], 60), colour: pfInt(s["colour"], 0, 1000, 0), price: pfInt(s["price"], 0, Number.MAX_SAFE_INTEGER, 0), ...(most ? { most } : {}) }; }), all = new Set(sections.map((s) => s.id)), parts = pfList(b["parts"], 2000).map((x) => pfPart(x, all)); for (const p of parts) once(p.id);
    const guests = pfList(b["guests"] ?? [], 5000).map((x): PpGuest => { const g = pfObj(x); once(pfId(g["id"])); return { id: g["id"] as string, name: pfText(g["name"], 80), group: pfText(g["group"], 60), need: pfText(g["need"], 80), ...(g["food"] === undefined ? {} : { food: pfText(g["food"], 80) }) }; }), who = new Set(guests.map((g) => g.id)), tables = new Set(parts.filter((p) => p.kind === "table").map((p) => p.id));
    const at_table = Object.fromEntries(Object.entries(b["at_table"] === undefined ? {} : pfObj(b["at_table"])).filter((e): e is [string, string] => who.has(e[0]) && typeof e[1] === "string" && tables.has(e[1]))), floors = pfList(b["floors"] ?? [], 12).map((x) => pfText(x, 30));
    return { kind, name, answers: {}, priv: b["priv"] === true, ok: false, parts, sections: sections.length ? sections : pfNo(), guests, at_table, most: pfInt(b["most"], 0, 1000000, 0), ...(floors.length > 1 ? { floors } : {}), ...(b["feet"] === true ? { feet: true } : {}) };
  } catch { return null; }
}
