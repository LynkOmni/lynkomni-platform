/** What a hotel's and a host's desks keep together beside the bookings (section 8; catalog/desk-records.v1.json; services/desk_records.py): bills, rooms, taxes, homes, shares. The page
 *  works by its own engine, also without internet. After each act this finds what changed, keeps it on the device until the cloud has it, and brings in what other desks changed. A record
 *  that somebody else changed meanwhile is never written over: the cloud's one is shown, and the page is told. A provider's yes is written by the cloud alone. */
import { DESK_RECORDS } from "./deskrecords.generated.js";
import type { DkCall } from "./deskcloud.js";
import { keepValue, keptValue } from "./storage.js";

const DR_SEP = "\u001f", DR_BLOCK = 1_000_000;
type DrEngine = Record<string, unknown>;
interface DrRow { c: string; id: string; v: number; data: unknown }
interface DrOut { c: string; id: string; v: number; by: string; data: unknown }
export interface DrBook { by: string; renamed: ReadonlyMap<string, string>; open: (id: string) => boolean }
export interface DrHost { /** What could not stand, and why. */ refused: (c: string, why: string) => void; keep?: (s: string | null) => void; kept?: () => string | null; /** This device's own name, made once. */ device?: () => string }

/** Lists by name (a Map) and sets travel under a word of their own. */
const drOut = (x: unknown): unknown => (x instanceof Map ? { $map: [...x].map(([k, v]) => [k, drOut(v)]) } : x instanceof Set ? { $set: [...x].map(drOut) } : Array.isArray(x) ? x.map(drOut) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).map(([k, v]) => [k, drOut(v)])) : x);
const drIn = (x: unknown): unknown => (Array.isArray(x) ? x.map(drIn) : x && typeof x === "object" ? ("$map" in x ? new Map((x as { $map: [unknown, unknown][] }).$map.map(([k, v]) => [k, drIn(v)])) : "$set" in x ? new Set((x as { $set: unknown[] }).$set.map(drIn)) : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, drIn(v)]))) : x);
/** The same text whatever order the fields came in, to see whether two are the same. */
const drText = (x: unknown): string => JSON.stringify(x, (_k, v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const drId = (r: Record<string, unknown>, f: readonly string[]): string => f.map((k) => String(r[k])).join(DR_SEP);

/** One record into the engine: put in, put in the place of the one it was, or taken away when `data` is null. */
export function drPut(app: string, e: object, c: string, id: string, data: unknown): void {
  const s = DESK_RECORDS.apps[app]?.[c], h = (e as DrEngine)[c]; if (!s) return; const x = drIn(data);
  if (h instanceof Map) { if (data === null) h.delete(id); else h.set(id, x); return; }
  const l = h as Record<string, unknown>[], at = l.findIndex((r) => drId(r, s.id!) === id); if (data === null) { if (at >= 0) l.splice(at, 1); } else if (at >= 0) l[at] = x as Record<string, unknown>; else l.push(x as Record<string, unknown>);
}

export class DeskRecords {
  /** The number of changes of the cloud this desk has. */ private n = 0; private known = new Map<string, { v: number; text: string | null }>(); private wait = new Map<string, DrOut>(); /** This device's own block of numbers. */ private desk = 0; private ready = false;
  constructor(private app: string, private e: object, private book: DrBook, private h: DrHost) {
    try { const k = JSON.parse(h.kept?.() ?? "null") as { desk: number; wait: DrOut[] } | null; if (k && Array.isArray(k.wait)) { this.desk = k.desk; for (const w of k.wait) { this.wait.set(this.key(w.c, w.id), w); drPut(app, e, w.c, w.id, w.data); this.known.set(this.key(w.c, w.id), { v: w.v, text: null }); } } } catch { /* unreadable: nothing waits */ }
    this.count();
  }
  private key(c: string, id: string): string { return `${c}${DR_SEP}${id}`; }
  get waits(): number { return this.wait.size; }
  waiting(c: string, id: string): boolean { return this.wait.has(this.key(c, id)); }
  private get spec(): Record<string, { kind: string; id?: string[] }> { return DESK_RECORDS.apps[this.app]!; }
  /** New names (gr…, ag…, dm…) come from this device's own block, so two desks without internet never give one name to two things. */
  private count(): void { if (!this.desk) return; let top = this.desk * DR_BLOCK; for (const [c, s] of Object.entries(this.spec)) if (s.kind === "list") for (const r of (this.e as DrEngine)[c] as Record<string, unknown>[]) { const m = /^[a-z]+(\d+)$/.exec(String(r["id"] ?? "")), k = m ? Number(m[1]) : 0; if (k > top && k < (this.desk + 1) * DR_BLOCK) top = k; } const now = (this.e as { n: number }).n; (this.e as { n: number }).n = now > top && now < (this.desk + 1) * DR_BLOCK ? now : top; }
  private *rows(): Generator<[string, string, unknown]> {
    for (const [c, s] of Object.entries(this.spec)) { const h = (this.e as DrEngine)[c]; if (h instanceof Map) for (const [k, v] of h) yield [c, String(k), drOut(v)]; else for (const r of h as Record<string, unknown>[]) yield [c, drId(r, s.id!), drOut(r)]; }
  }
  /** Rooms and services keep short names in the cloud too, so each is followed once only, before anything of the cloud with the same name comes in. */ private moved = new Set<string>();
  /** A booking made here has the cloud's own id once the cloud answered: every record follows it. */
  private follow(): void {
    const l = new Map([...this.book.renamed].filter(([k]) => k.startsWith("bk") || !this.moved.has(k))); for (const k of l.keys()) this.moved.add(k); if (!l.size) return; const one = (s: string): string => { const p = s.split(/([|\u001f])/), q = p.map((x) => l.get(x) ?? x); return q.join(""); };
    const deep = (x: unknown): unknown => (typeof x === "string" ? one(x) : x instanceof Set ? new Set([...x].map(deep)) : x instanceof Map ? new Map([...x].map(([k, v]) => [typeof k === "string" ? one(k) : k, deep(v)])) : Array.isArray(x) ? x.map(deep) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, deep(v)])) : x);
    for (const c of Object.keys(this.spec)) {
      const h = (this.e as DrEngine)[c]; if (h instanceof Map) { for (const [k, v] of [...h]) { const k2 = one(String(k)), v2 = deep(v); if (k2 !== k) h.delete(k); if (k2 !== k || drText(drOut(v2)) !== drText(drOut(v))) h.set(k2, v2); } }
      else { const a = h as Record<string, unknown>[]; a.forEach((r, i) => { const r2 = deep(r) as Record<string, unknown>; if (drText(drOut(r2)) !== drText(drOut(r))) a[i] = r2; }); }
    }
    for (const [k, w] of [...this.wait]) { const id = one(w.id), k2 = this.key(w.c, id), was = this.known.get(k); this.wait.delete(k); this.wait.set(k2, { ...w, id, data: deep(w.data) }); if (k2 !== k && was) { this.known.delete(k); this.known.set(k2, was); } }
  }
  /** After every act of the page: what changed goes on the list, and on the device. */
  note(): void {
    const seen = new Set<string>(), by = this.book.by; let any = false;
    const put = (k: string, w: DrOut): void => { const had = this.wait.get(k); if (had && drText(had.data) === drText(w.data)) return; this.wait.set(k, w); any = true; };
    for (const [c, id, data] of this.rows()) { const k = this.key(c, id), was = this.known.get(k); seen.add(k); if (was?.text === drText(data)) { if (this.wait.delete(k)) any = true; } else put(k, { c, id, v: was?.v ?? 0, by, data }); }
    for (const [k, was] of this.known) if (!seen.has(k) && was.text !== null) { const [c = "", ...r] = k.split(DR_SEP); put(k, { c, id: r.join(DR_SEP), v: was.v, by, data: null }); }
    for (const [k, w] of this.wait) if (w.data !== null && !seen.has(k)) { this.wait.delete(k); any = true; }                                   // made here and taken away again before the cloud saw it
    if (any) this.store();
  }
  private store(): void { this.h.keep?.(this.wait.size || this.desk ? JSON.stringify({ desk: this.desk, wait: [...this.wait.values()] }) : null); }
  /** Whether a record speaks of a booking the cloud has not answered yet: it waits for that one. */
  private early(w: DrOut): boolean { const t = JSON.stringify([w.id, w.data]); return [...t.matchAll(/[a-z]{2}\d+/g)].some((m) => this.book.open(m[0])); }
  private take(r: DrRow): void { drPut(this.app, this.e, r.c, r.id, r.data); this.known.set(this.key(r.c, r.id), { v: r.v, text: r.data === null ? null : drText(r.data) }); }
  /** Sends what waits, then takes what is new. Called by ts/src/deskcloud.ts after the acts. False when the cloud said no to the whole. */
  async send(ask: DkCall): Promise<boolean> {
    if (!this.desk) { const r = await ask("desk", { app: this.app, device: this.h.device?.() ?? drDevice() }); if (!r.ok) return r.why === "not_allowed"; this.desk = Number(r["desk"]); this.count(); this.store(); }
    this.follow(); if (this.ready) this.note();
    for (;;) {
      const l = [...this.wait.values()].filter((w) => !this.early(w)).slice(0, DESK_RECORDS.most); if (!l.length) break; const r = await ask("write", { app: this.app, list: l }); if (!r.ok) return false;
      for (const d of r["done"] as (DrRow & { ok: boolean; why?: string })[]) {
        const k = this.key(d.c, d.id), w = l.find((x) => x.c === d.c && x.id === d.id), now = this.wait.get(k); if (!w) continue; if (now && drText(now.data) === drText(w.data)) this.wait.delete(k); else if (now) now.v = d.v;
        if (d.ok) this.known.set(k, { v: d.v, text: w.data === null ? null : drText(w.data) }); else { this.wait.delete(k); this.take({ c: d.c, id: d.id, v: d.v ?? 0, data: d.data ?? null }); this.h.refused(d.c, d.why ?? ""); }
      } this.store();
    }
    const x = await ask("read", { app: this.app, since: this.n }); if (!x.ok) return false;
    for (const r of x["rows"] as DrRow[]) if (!this.wait.has(this.key(r.c, r.id))) this.take(r); this.n = Number(x["n"]); this.count(); this.ready = true; return true;
  }
}
const drDevice = (): string => [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join("");
/** What waits stays on this device only, under the desk's own key (catalog/storage.v1.json desk_waiting). */
export const drBox = (business: string, app: string): Pick<DrHost, "keep" | "kept"> => { const k = `lynkomni.desk.v1.${business}.${app}`; return { keep: (s) => keepValue(k, s), kept: () => keptValue(k) }; };
