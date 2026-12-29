/** LynkMap's pages and the cloud (MAP; section 7B): the page's side of the one door, services/map_door.py. Whatever changes in the places and areas on this device is found by
 *  comparing them with what the cloud last had, so no page has to remember to send it. It is shown at once and waits here until the cloud has it, also without internet; the newest
 *  state of a place replaces one not sent yet, and the same one sent twice is one place. When somebody else changed it meanwhile, theirs is kept and the person is told. What the
 *  cloud refuses is said, and its list comes back as it is there. Held against the real door by contract/vectors/map-door.v1.json. */
import type { LiveMap, MpArea, MpSpot } from "./maplive.js";
import { mpAreaM2 } from "./mapgeo.js";
import type { LocPlace } from "./location.js";
import type { MoAsk, MoThing } from "./mapopened.js";
import type { MpPerson } from "./mappeople.js";
import type { MfPrice } from "./mapfuel.js";
import { keepValue, keptValue } from "./storage.js";

export type McAnswer = { ok: boolean; why?: string } & Record<string, unknown>;
/** One question to the cloud. It throws when there is no connection. */
export type McCall = (op: string, a: Record<string, unknown>) => Promise<McAnswer>;
export interface McJob { op: "put" | "remove" | "put_area" | "remove_area"; key: string; a: Record<string, unknown>; name: string; /** The device's own count of the place when it was put here. */ lv: number }
export interface McHost { now: () => number; after: () => void; /** The cloud said no, with its reason and what it was about. */ refused: (why: string, name: string) => void; /** Somebody else changed it first; theirs is shown now. */ changed: (name: string) => void; keep?: (s: string | null) => void; kept?: () => string | null; key?: () => string }
interface McThere { id: string; places: McPlace[]; areas: McArea[] }
type McPlace = { place_id: string; kind: MpSpot["kind"]; public: boolean; version: number; name: string; at: LocPlace; landmark: string } & Partial<Pick<MpSpot, "nicknames" | "gate" | "floor" | "note" | "hours" | "biz">>;
type McArea = { area_id: string; kind: MpArea["kind"]; name: string; points: LocPlace[]; price_minor: number | null; currency: string | null; state: string; version: number };
/** What waits is kept for one person of one business, never for all who use this device. */
export const mcBox = (who: string): Pick<McHost, "keep" | "kept"> => { const k = `lynkomni.map.wait.v1.${who}`; return { keep: (s) => keepValue(k, s), kept: () => keptValue(k) }; };
const mcKey = (): string => [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join("");
const mcMore = (p: MpSpot): Record<string, unknown> => ({ ...(p.nicknames.length ? { nicknames: p.nicknames } : {}), ...(p.gate ? { gate: p.gate } : {}), ...(p.floor ? { floor: p.floor } : {}), ...(p.note ? { note: p.note } : {}), ...(p.hours ? { hours: p.hours } : {}), ...(p.biz ? { biz: p.biz } : {}) });

export class MapCloudSide {
  jobs: McJob[] = []; loaded = false; tier = ""; private busy = false;
  /** What the cloud has of each place and area of this device: the page's word for it, the cloud's id and version, and the device's own count then. */
  private had = new Map<string, { key: string; id: string; v: number; lv: number; area: boolean }>();
  constructor(private call: McCall, private live: LiveMap, private h: McHost) {
    try { const l = JSON.parse(h.kept?.() ?? "[]") as McJob[]; if (Array.isArray(l)) this.jobs = l.filter((j) => j && typeof j.op === "string" && typeof j.key === "string" && !!j.a); } catch { /* unreadable: nothing waits */ }
    for (const j of this.jobs) this.again(j);
  }
  /** What waited since the page was open last stands on the map again before the cloud answers. */
  private again(j: McJob): void {
    const a = j.a, id = (a["id"] as string | undefined) ?? j.key; if (j.op === "remove" || j.op === "remove_area") return; this.had.set(id, { key: j.key, id: (a["id"] as string | undefined) ?? "", v: Number(a["v"] ?? 0), lv: j.lv, area: j.op === "put_area" });
    if (j.op === "put") this.live.places.push({ ...mcSpot({ place_id: id, kind: a["kind"] as MpSpot["kind"], public: a["public"] === true, version: 0, name: j.name, at: a["at"] as LocPlace, landmark: String(a["landmark"] ?? ""), ...(a["more"] as object) }, Number(a["t"] ?? 0)), v: j.lv }); else { const x = a["x"] as Record<string, unknown>; this.live.areas.push(mcArea({ ...(x as unknown as McArea), area_id: id })); }
  }
  get waits(): number { return this.jobs.length; }
  private store(): void { this.h.keep?.(this.jobs.length ? JSON.stringify(this.jobs) : null); }
  private put(j: McJob): void { const i = this.jobs.findIndex((x, n) => x.key === j.key && !(this.busy && n === 0)); const was = i >= 0 ? this.jobs.splice(i, 1)[0]! : null; if (was && (j.op === "remove" || j.op === "remove_area") && !j.a["id"] && !this.busy) return; this.jobs.push(j); }
  /** Finds what changed on this device since the last look and sends it; nothing changed, nothing is sent. */
  look(): void {
    const n = this.jobs.length, before = JSON.stringify(this.jobs), here = new Set<string>();
    for (const p of this.live.places) { here.add(p.id); const x = this.had.get(p.id); if (x && x.lv === p.v) continue; const key = x?.key ?? (this.h.key ?? mcKey)(); this.had.set(p.id, { key, id: x?.id ?? "", v: x?.v ?? 0, lv: p.v, area: false }); this.put({ op: "put", key, name: p.name, lv: p.v, a: { kind: p.kind, name: p.name, at: p.at, landmark: p.landmark ?? "", public: p.public, t: this.h.now(), more: mcMore(p), ...(x?.id ? { id: x.id } : {}) } }); }
    for (const a of this.live.areas) { here.add(a.id); if (this.had.has(a.id)) continue; const key = (this.h.key ?? mcKey)(); this.had.set(a.id, { key, id: "", v: 0, lv: 1, area: true }); this.put({ op: "put_area", key, name: a.name, lv: 1, a: { x: { name: a.name, kind: a.kind, points: a.points, price_minor: a.price?.minor ?? null, currency: a.price?.currency ?? null } } }); }
    for (const [id, x] of [...this.had]) if (!here.has(id)) { this.had.delete(id); this.put({ op: x.area ? "remove_area" : "remove", key: x.key, name: "", lv: 0, a: x.id ? { id: x.id } : {} }); }
    if (n !== this.jobs.length || before !== JSON.stringify(this.jobs)) { this.store(); void this.flush(); } else if (n) void this.flush();
  }
  async flush(): Promise<void> {
    if (this.busy) return; this.busy = true; let had = false;
    try {
      while (this.jobs.length) {
        const j = this.jobs[0]!, e = [...this.had].find(([, x]) => x.key === j.key), x = e?.[1], id = (j.a["id"] as string | undefined) ?? (x?.id || this.gone.get(j.key));
        if (!id && (j.op === "remove" || j.op === "remove_area")) { this.jobs.shift(); this.store(); continue; }                          // it never reached the cloud
        const r = await this.call(j.op, { ...j.a, ...(j.op === "put" || j.op === "put_area" ? { key: j.key } : {}), ...(id ? { id } : {}), ...(j.op === "put" && id && x?.v ? { v: x.v } : {}) }); this.jobs.shift(); had = true; this.store();
        if (!r.ok) { this.h.refused(r.why ?? "", j.name); continue; }
        if (typeof r["id"] === "string") { this.gone.set(j.key, r["id"]); if (x) { x.id = r["id"]; x.v = Number(r["v"]); } }
        const c = r["clash"] as McPlace | undefined; if (c && e) { const p = this.live.place(e[0]); this.jobs = this.jobs.filter((q) => q.key !== j.key); this.store(); if (p) { Object.assign(p, mcSpot(c, p.seen_at), { id: p.id, v: p.v }); this.had.set(e[0], { ...x!, lv: p.v }); } this.h.changed(c.name); }
      }
    } catch { /* no connection: all of it waits */ } finally { this.busy = false; }
    if (had && !this.jobs.length) await this.load(); else this.h.after();
  }
  private gone = new Map<string, string>();
  /** The cloud's own list. Something that still waits here stays as it is on this device. */
  async load(): Promise<void> {
    let r: McAnswer; try { r = await this.call("list", {}); } catch { this.h.after(); return; } if (!r.ok) { this.h.refused(r.why ?? "", ""); return; } const L = r as unknown as McThere & { tier: string }, held = new Set(this.jobs.map((j) => j.key)); this.tier = L.tier;
    const mine = new Map([...this.had].filter(([, x]) => x.id).map(([i, x]) => [x.id, i])), waits = (i: string): boolean => held.has(this.had.get(i)?.key ?? ""), next = new Map([...this.had].filter(([i]) => waits(i)));
    const places = this.live.places.filter((p) => waits(p.id)), has = new Set(places.map((p) => p.id));
    for (const c of L.places) { const i = mine.get(c.place_id) ?? c.place_id; if (has.has(i) || held.has(this.keyOf(c.place_id))) continue; const was = this.live.place(i), p = { ...mcSpot(c, was?.seen_at ?? this.h.now()), id: i, v: was?.v ?? 1, photo: was?.photo ?? null }; places.push(p); next.set(i, { key: this.had.get(i)?.key ?? c.place_id, id: c.place_id, v: c.version, lv: p.v, area: false }); }
    const areas = this.live.areas.filter((a) => waits(a.id)), seen = new Set(areas.map((a) => a.id)); for (const c of L.areas) { const i = mine.get(c.area_id) ?? c.area_id; if (c.state !== "on" || seen.has(i) || held.has(this.keyOf(c.area_id))) continue; areas.push({ ...mcArea(c), id: i }); next.set(i, { key: this.had.get(i)?.key ?? c.area_id, id: c.area_id, v: c.version, lv: 1, area: true }); }
    this.live.places.splice(0, this.live.places.length, ...places); this.live.areas.splice(0, this.live.areas.length, ...areas); this.had = next; this.loaded = true; this.h.after();
  }
  private keyOf(id: string): string { return [...this.gone].find(([, i]) => i === id)?.[0] ?? id; }
}
/** What a litre costs at filling stations, and telling it. */
export const mcFuel = (call: McCall): { ask: (at: readonly LocPlace[], fuel: string, currency: string) => Promise<readonly (MfPrice | null)[]>; tell: (at: LocPlace, fuel: string, minor: number, currency: string) => Promise<boolean> } => ({
  ask: async (at, fuel, currency) => ((await call("fuel_prices", { at, fuel, currency }))["prices"] as (MfPrice | null)[] | undefined) ?? [],
  tell: async (at, fuel, minor, currency) => (await call("fuel_tell", { at, fuel, minor, currency })).ok,
});
/** What somebody shared with this person, and who shows them where they are: asked when they look, never kept here. The name beside a note or a place is the account's own; the cloud writes it. */
export const mcShared = (call: McCall): { open: (code: string) => Promise<MoThing | null>; ask: (code: string, a: MoAsk) => Promise<MoThing | null>; people: () => Promise<readonly MpPerson[]> } => {
  const open = async (code: string): Promise<MoThing | null> => ((await call("open_any", { code }))["thing"] as MoThing | null | undefined) ?? null;
  return {
    open, people: async () => ((await call("shows_me", {}))["people"] as MpPerson[] | undefined) ?? [],
    ask: async (code, a) => { const r = await (a.op === "vote" ? call("list_vote", { code, item: a.item, on: a.on }) : a.op === "add" ? call("list_add", { code, name: a.name, at: a.at }) : a.op === "note" ? call("list_note", { code, item: a.item, text: a.text }) : call("list_note_off", { id: a.id })); return r.ok ? open(code) : null; },
  };
};
const mcSpot = (c: McPlace, seen: number): MpSpot => ({ id: c.place_id, kind: c.kind, name: c.name, names: {}, nicknames: c.nicknames ?? [], at: c.at, gate: c.gate ?? null, floor: c.floor ?? null, landmark: c.landmark || null, note: c.note ?? null, photo: null, hours: c.hours ?? null, seen_at: seen, public: c.public, by: "me", v: 1, from: "cloud", ...(c.biz ? { biz: c.biz } : {}) });
const mcArea = (c: McArea): MpArea => ({ id: c.area_id, name: c.name, kind: c.kind, points: c.points, price: c.price_minor !== null && c.currency ? { minor: c.price_minor, currency: c.currency } : null, m2: mpAreaM2(c.points) });
