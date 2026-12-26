/** LynkAssist's map (MAP; catalog/assist.v1.json map_ask and map_area_draft; catalog/connections.v1.json assist-map): a question in the
 *  person's own words becomes an answer from places the business already knows and larger towns, with what it is based on, or a draft of a
 *  day plan or an area that waits until a person saves it. It never guesses a place, never says where a person is now, and keeps nothing
 *  of the question. */
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";
import { mqRead } from "./mapask.js";
import type { MapLand } from "./mapplace.js";
import { mpFold } from "./mapgeo.js";
import { mrRound } from "./maproad.js";
import type { MrRound } from "./maproad.js";

export interface AmPlace { name: string; at: LocPlace; /** The business's own place, or a larger town of the map. */ own: boolean }
export type AmAnswer =
  | { kind: "none" } | { kind: "one"; at: AmPlace; near: (AmPlace & { m: number })[] }
  | { kind: "area"; at: AmPlace; m: number; inside: (AmPlace & { m: number })[] } | { kind: "plan"; stops: AmPlace[]; round: MrRound };
export interface AmPlan { id: string; name: string; kind: "plan" | "area"; places: AmPlace[]; m: number; by: string; day: string }
/** The most stops of one day, the most places told as near, the largest area. Working values. */
const AM_STOPS = 20, AM_NEAR = 5, AM_AREA_M = 500_000;

export class LiveAskMap {
  readonly saved: AmPlan[] = []; private n = 0;
  constructor(private land: () => MapLand, private known: () => readonly { name: string; at: LocPlace }[], private town: (name: string) => LocPlace | null) {}
  private find(raw: string): AmPlace | null { const k = mpFold(raw), o = k && this.known().find((x) => mpFold(x.name) === k); if (o) return { ...o, own: true }; const t = this.town(raw.trim()); return t ? { name: raw.trim(), at: t, own: false } : null; }
  ask(text: string, locale: string, now: number): AmAnswer {
    const got = new Map<string, AmPlace>(), r = mqRead(text, { locale, modes: [], name: (x) => { const p = this.find(x); if (p) got.set(p.name, p); return p?.name ?? null; } }), named = [...new Set(r.places)].flatMap((n) => { const p = got.get(n); return p ? [p] : []; });
    const by = (c: AmPlace): (AmPlace & { m: number })[] => this.known().filter((x) => mpFold(x.name) !== mpFold(c.name)).map((x) => ({ ...x, own: true, m: locDistanceM(c.at, x.at) })).sort((a, b) => a.m - b.m || (a.name < b.name ? -1 : 1));
    if (!named.length) return { kind: "none" }; const c = named[0]!;
    if (named.length === 1) { const m = r.m; return m !== null && m > 0 && m <= AM_AREA_M ? { kind: "area", at: c, m, inside: by(c).filter((x) => x.m <= m) } : { kind: "one", at: c, near: by(c).slice(0, AM_NEAR) }; }
    const stops = named.slice(0, AM_STOPS), round = mrRound(this.land(), stops.map((s) => s.at), now); return { kind: "plan", stops: round.order.map((i) => stops[i]!), round };
  }
  /** Only a person saves a draft, with a name of their own. */
  save(a: AmAnswer, name: string, by: string, day: string): { ok: true; id: string } | { ok: false; why: "cpq_why_name" | "so_none" | "ow_why_double" } {
    if (a.kind !== "plan" && a.kind !== "area") return { ok: false, why: "so_none" }; const n = name.trim(); if (!n || !by) return { ok: false, why: "cpq_why_name" };
    if (this.saved.some((x) => mpFold(x.name) === mpFold(n))) return { ok: false, why: "ow_why_double" };
    const id = `m${++this.n}`; this.saved.push({ id, name: n, kind: a.kind, places: a.kind === "plan" ? a.stops : [a.at, ...a.inside.map(({ m: _m, ...p }) => p)], m: a.kind === "plan" ? a.round.m : a.m, by, day }); return { ok: true, id };
  }
  drop(id: string): boolean { const i = this.saved.findIndex((x) => x.id === id); if (i < 0) return false; this.saved.splice(i, 1); return true; }
}
