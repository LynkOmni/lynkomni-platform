/** Which layout is used where (LynkLayout, locked as SEAT by the owner, 25 December 2026; section 8; blueprint 64.12.12; catalog/layouts.v1.json): a provider's first, then the
 *  user's own, then one made here. A vehicle's seats are entered once and stay; a hall keeps its layout and lends it out; one hall has another layout for each of its hours; and a
 *  sold place never goes away unnoticed. It brings in no service: each one hands its own word for the thing it lays out, and takes the seats from here. */
import { LAYOUTS } from "./layouts.generated.js";
import { PlacePlan } from "./placeplan.js";
import type { PpBook, PpMark, PpPart, PpPlace } from "./placeplan.js";

export type LlMay = (typeof LAYOUTS.in_use.hire)[number];
export interface LlRes { ok: boolean; why?: "not_allowed" | "not_confirmed" | "fixed" | "locked" | "sold" | "reason" | "busy" | "none" | "only"; /** The places that would be gone. */ gone?: string[]; plan?: PlacePlan }
export interface LlHours { name: string; from: number; to: number; ready: number; plan: PlacePlan }
export interface LlUse {
  service: string; ref: string; name: string; plan: PlacePlan; /** Who set it, when nobody may simply change it. */ set_by: { by: "provider" | "user"; who: string } | null; may: Set<string>;
  hours: LlHours[]; log: { t: number; by: string; why: string; book: string }[];
}
const llNo = (why: NonNullable<LlRes["why"]>, gone?: string[]): LlRes => ({ ok: false, why, ...(gone ? { gone } : {}) });
/** Whether something is built with its seats, as a bus and a boat are. */
export const llBuilt = (P: PlacePlan): boolean => (LAYOUTS.in_use.built as readonly string[]).includes(P.kind);
/** What everybody may see of a layout: no guest, no table of a guest, no answer and no note of its maker. */
export function llPublic(P: PlacePlan): PlacePlan { const b = JSON.parse(P.book) as PpBook; return PlacePlan.from(JSON.stringify({ ...b, guests: [], at_table: {}, answers: {}, most: 0, priv: false })); }
/** The names of places that have somebody and would not be there any more. */
export function llGone(next: PlacePlan, sold: Iterable<string>): string[] { const there = new Map([...next.names()].map(([i, w]) => [w, i])), marks = new Map(next.places().map((x) => [x.id, x.mark])); return [...sold].filter((s) => { const i = there.get(s); return !i || marks.get(i) === "closed"; }); }

export class LiveLayouts {
  readonly uses = new Map<string, LlUse>();
  constructor(private people: readonly { id: string; role: string }[], private now: () => number) {}
  private key(service: string, ref: string): string { return `${service}:${ref}`; }
  private may(by: string): boolean { return (LAYOUTS.in_use.may_change as readonly string[]).includes(this.people.find((p) => p.id === by)?.role ?? ""); }
  of(service: string, ref: string): LlUse | null { return this.uses.get(this.key(service, ref)) ?? null; }
  /** The version that comes after the one in use, with the names of its places kept. */
  next(service: string, ref: string, sent: PlacePlan): PlacePlan { const P = sent.again(); P.keep_names(this.of(service, ref)?.plan ?? null); return P; }
  private put(service: string, ref: string, name: string, P: PlacePlan, set_by: LlUse["set_by"], by: string, why: string): LlUse {
    const was = this.of(service, ref), plan = P.again(), u: LlUse = { service, ref, name, plan, set_by, may: was?.may ?? new Set(), hours: was?.hours ?? [], log: was?.log ?? [] }; plan.b.ok = true; if (set_by) plan.fixed = { by: set_by.by, who: set_by.who }; u.log.push({ t: this.now(), by, why, book: plan.book }); this.uses.set(this.key(service, ref), u); return u;
  }
  /** Used from now on. Only a confirmed layout is used; what is built with its seats is locked at once. */
  use(service: string, ref: string, name: string, sent: PlacePlan, by: string): LlRes {
    const was = this.of(service, ref), P = this.next(service, ref, sent); if (!P.ok) return llNo("not_confirmed"); if (was?.set_by?.by === "provider") return llNo("fixed"); if (was?.set_by) return llNo("locked"); return { ok: true, plan: this.put(service, ref, name, P, llBuilt(P) ? { by: "user", who: by } : null, by, "").plan };
  }
  /** The provider sent its layout: shown as it arrives and never changed here. Back come the sold places that are gone, so that their people are told. */
  arrive(service: string, ref: string, name: string, who: string, sent: PlacePlan, sold: Iterable<string> = []): string[] { const P = this.next(service, ref, sent), gone = llGone(P, sold); this.put(service, ref, name, P, { by: "provider", who }, who, ""); return gone; }
  /** The provider sends none any more: then there is none, and none is made up. */
  withdraw(service: string, ref: string): boolean { const u = this.of(service, ref); return u?.set_by?.by === "provider" && this.uses.delete(this.key(service, ref)); }
  /** It stays as it is. */
  lock(service: string, ref: string, by: string): LlRes { const u = this.of(service, ref); if (!u) return llNo("none"); if (u.set_by) return llNo(u.set_by.by === "provider" ? "fixed" : "locked"); if (!this.may(by)) return llNo("not_allowed"); u.set_by = { by: "user", who: by }; u.plan.fixed = u.set_by; return { ok: true }; }
  /** Somebody else may change it too, as the one who fixed it says. */
  allow(service: string, ref: string, who: string, by: string): LlRes { const u = this.of(service, ref); if (!u) return llNo("none"); if (u.set_by?.by === "provider") return llNo("fixed"); if (u.set_by ? u.set_by.who !== by : !this.may(by)) return llNo("not_allowed"); u.may.add(who); u.plan.may.add(who); return { ok: true }; }
  /** The thing itself was changed (other seats in a bus, a wall gone from a hall). It needs a reason, and nobody loses a place unnoticed. */
  change(service: string, ref: string, sent: PlacePlan, why: string, by: string, sold: Iterable<string> = []): LlRes {
    const u = this.of(service, ref), P = this.next(service, ref, sent); if (!u) return llNo("none"); if (u.set_by?.by === "provider") return llNo("fixed"); if (!this.may(by) && !u.may.has(by)) return llNo("not_allowed"); if (!P.ok) return llNo("not_confirmed"); if (u.set_by && !why.trim()) return llNo("reason"); const gone = llGone(P, sold); if (gone.length) return llNo("sold", gone); return { ok: true, plan: this.put(service, ref, u.name, P, u.set_by, by, why.trim()).plan };
  }

  // ---- one hall, many layouts
  /** Another layout for some hours, ready in time: the hours of two never meet, the time to set up included. */
  plan_for(service: string, ref: string, name: string, from: number, to: number, P: PlacePlan, by: string, ready_min: number = LAYOUTS.in_use.setup_min): LlRes {
    const u = this.of(service, ref); if (!u) return llNo("none"); if (u.set_by?.by === "provider") return llNo("fixed"); if (!this.may(by) && !u.may.has(by)) return llNo("not_allowed"); if (!P.ok) return llNo("not_confirmed"); const ready = ready_min * 60; if (!(to > from) || u.hours.some((h) => from - ready < h.to && h.from - h.ready < to)) return llNo("busy"); const plan = P.again(); plan.b.ok = true; u.hours.push({ name, from, to, ready, plan }); u.hours.sort((a, b) => a.from - b.from); return { ok: true, plan };
  }
  /** The layout at a moment, and the next one with when its setting up begins. */
  at(service: string, ref: string, t: number): { plan: PlacePlan; name: string; next: { name: string; begin: number } | null } | null { const u = this.of(service, ref); if (!u) return null; const h = u.hours.find((x) => t >= x.from - x.ready && t < x.to), n = u.hours.find((x) => x.from - x.ready > t); return { plan: h?.plan ?? u.plan, name: h?.name ?? u.name, next: n ? { name: n.name, begin: n.from - n.ready } : null }; }

  // ---- a hall hired out
  /** The organiser starts from the hall's own layout. */
  hire(service: string, ref: string): PlacePlan | null { const u = this.of(service, ref); if (!u) return null; const p = u.plan.again(); p.b.ok = false; return p; }
  /** What the organiser made of it, held against what the owner allows. Doors, exits, toilets, walkways and walls are always the hall's. */
  hired(service: string, ref: string, P: PlacePlan, allow: ReadonlySet<LlMay>): LlRes {
    const u = this.of(service, ref); if (!u) return llNo("none"); const kind = (p: PpPart): LlMay | "hall" => (p.kind === "table" || p.kind === "area" ? "tables" : p.kind === "rows" ? "rows" : (LAYOUTS.in_use.always_owner as readonly string[]).includes(p.what) ? "hall" : "things"), bare = (l: readonly PpPart[], k: LlMay | "hall"): string => JSON.stringify(l.filter((p) => kind(p) === k).map((p) => ({ ...p, section: "" })).sort((a, b) => a.id.localeCompare(b.id)));
    for (const k of ["hall", "tables", "things", "rows"] as const) if ((k === "hall" || !allow.has(k)) && bare(u.plan.parts, k) !== bare(P.parts, k)) return llNo("only"); if (!allow.has("price")) { const old = new Map(u.plan.sections.map((s) => [s.id, s.price])), parts = new Set(u.plan.parts.map((p) => p.id)); if (P.parts.some((p) => parts.has(p.id) && p.kind !== "thing" && P.sec(p)!.price !== old.get(u.plan.part(p.id)!.section))) return llNo("only"); } return { ok: true, plan: P };
  }
}

// ---- the seats, for services that keep their own list of them
export interface LlSeat { no: string; kind: "normal" | "wheelchair" }
/** The seats of a vehicle by their names. */
export function llSeats(P: PlacePlan): LlSeat[] { const n = P.names(); return P.places().filter((x) => x.mark !== "closed").map((x) => ({ no: n.get(x.id)!, kind: x.mark === "wheelchair" ? "wheelchair" : "normal" })); }
/** A part of an event that is sold at one price: its rows, or a number of standing places. */
export interface LlBlock { id: string; name: string; part: string; kind: "seat" | "stand" | "chair"; level: number; price: number; rows: { id: string; seats: number; not: number[] }[]; room: number; mark: PpMark | "" }
/** Everything that is sold, by section, price and kind, the dearest first. A seat's name is its row and its number, the same as on the layout. */
export function llBlocks(P: PlacePlan): LlBlock[] {
  const names = P.names(), out = new Map<string, LlBlock>(), top = new Map<string, number>(), get = (section: string, price: number, kind: LlBlock["kind"], part: PpPart, mark: PpMark | "" = ""): LlBlock => { const k = [section, price, kind, kind === "stand" ? part.id : ""].join("|"); let b = out.get(k); if (!b) { b = { id: "", name: P.sections.find((s) => s.id === section)?.name || P.title(part), part: part.id, kind, level: 1, price, rows: [], room: 0, mark }; out.set(k, b); } return b; };
  const row = new Map<string, PpPlace[]>(); for (const x of P.places()) { const k = `${x.part}|${x.row}`; (row.get(k) ?? row.set(k, []).get(k)!).push(x); top.set(k, Math.max(top.get(k) ?? 0, x.no)); }
  for (const [k, l] of row) { const p = P.part(l[0]!.part)!, by = new Map<LlBlock, number[]>(); for (const x of l) if (x.mark !== "closed") { const b = get(x.section, x.price, x.mark === "wheelchair" || x.mark === "companion" ? "chair" : "seat", p, x.mark === "sofa" ? "sofa" : ""); (by.get(b) ?? by.set(b, []).get(b)!).push(x.no); } const id = names.get(l[0]!.id)!.slice(0, -String(l[0]!.no).length), n = top.get(k)!; for (const [b, on] of by) b.rows.push({ id, seats: n, not: Array.from({ length: n }, (_, i) => i + 1).filter((i) => !on.includes(i)) }); }
  for (const p of P.parts) if (p.kind === "area" && p.room) { const s = P.sec(p), price = s?.price ?? 0, chairs = Math.min(p.room, p.chairs); if (p.room > chairs) get(p.section, price, "stand", p).room = p.room - chairs; if (chairs) get(p.section, price, "chair", p).rows.push({ id: `${P.title(p)} `, seats: chairs, not: [] }); }
  const l = [...out.values()].sort((a, b) => b.price - a.price || Number(a.kind === "chair") - Number(b.kind === "chair")), prices = [...new Set(l.map((b) => b.price))], seen = new Map<string, number>(); for (const b of l) { b.level = prices.indexOf(b.price) + 1; const base = b.name || b.part, n = (seen.get(base) ?? 0) + 1; seen.set(base, n); b.id = n === 1 ? base : `${base} ${n}`; } return l;
}
