/** LynkBooking at a desk of the business (section 8; BOOKING UPDATE, master blueprint 64): the Business app, the front desk, the ticket checker, the kiosk and the board on the live
 *  bookings of services/bookings.py. The device runs the same engine on its own copy, so selling, letting in, moving and cancelling go on without internet. Each act is kept here in
 *  its order, with its time and who did it, until the cloud has it; the same act sent twice counts once. The cloud answers each one, and then its own list takes the place of the copy.
 *  A sale that met another one is never dropped: it waits for a manager. A name typed here goes to the cloud's vault, never into an event. */
import type { BdAnswer } from "./bookcloud.js";
import { LiveBooking } from "./booklive.js";
import type { Bk, BkAsk, BkDoor, BkDoors, BkQuote, BkRes, BkSource } from "./booklive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { keepValue, keptValue } from "./storage.js";

/** One question to the cloud about this business. It throws when there is no connection. */
export type DkCall = (op: string, a: Record<string, unknown>) => Promise<BdAnswer>;
export interface DkAct { key: string; t: number; by: string; op: string; a: Record<string, unknown>; digest?: string }
export interface DkHost { now: () => number; after: () => void; /** The cloud could not let an act stand: what it was, and why. */ refused: (op: string, why: string) => void; /** What still waits, on this device only (catalog/storage.v1.json desk_waiting). */ keep?: (s: string | null) => void; kept?: () => string | null; key?: () => string }
const DK_MOST = 200, dkKey = (): string => [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join("");
export const dkBox = (business: string): Pick<DkHost, "keep" | "kept"> => { const k = `lynkomni.desk.v1.${business}`; return { keep: (s) => keepValue(k, s), kept: () => keptValue(k) }; };
/** A ticket's code as the cloud keeps it: bound to the business, however it was typed. */
export const dkDigest = (business: string) => (code: string): string => shaHex(sha256(shaUtf8(`${business}|${code.toUpperCase().replace(/[^\p{L}\p{N}]/gu, "")}`)));
type DkIn = ReturnType<LiveBooking["door"]>;

/** The engine of a desk: every act that went well is also told to `send`. */
export class DeskBooking extends LiveBooking {
  private deep = 0; /** Made here, by the act that made it. */ private made = new Map<string, string>(); /** The cloud's id of what was made here. */ private called = new Map<string, string>(); /** Held here and not sold yet. */ private fresh = new Set<string>();
  constructor(people: readonly { id: string; role: string }[], now: () => number, doors: BkDoors, private send: (op: string, by: string, a: Record<string, unknown>, digest?: string) => string) { super(people, now, doors); }
  override get(id: string): Bk | undefined { return super.get(id) ?? super.get(this.called.get(id) ?? ""); }
  private real(x: unknown): unknown { return typeof x === "string" ? (this.called.get(x) ?? (this.made.has(x) ? `key:${this.made.get(x)}` : x)) : Array.isArray(x) ? x.map((y) => this.real(y)) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).map(([k, v]) => [k, this.real(v)])) : x; }
  private tell(op: string, by: string, a: Record<string, unknown>, id?: string, digest?: string | null): void { const k = this.send(op, by, this.real(a) as Record<string, unknown>, digest ?? undefined); if (id && !this.made.has(id)) this.made.set(id, k); }
  /** One act, and nothing of the smaller ones inside it. */
  private one<T>(f: () => T, then: (r: T) => void): T { this.deep++; let r: T; try { r = f(); } finally { this.deep--; } if (!this.deep) then(r); return r; }
  private act<T extends BkRes>(op: string, by: string, a: Record<string, unknown>, f: () => T, id?: string): T { const b = id ? this.get(id) : undefined; return this.one(f, (r) => { if (r.ok && !(id && this.fresh.has(id))) this.tell(op, by, a, id ? undefined : r.id, b && (r as { code?: string }).code ? b.digest : undefined); }); }
  /** What the cloud says of an act that made something: from now on it has the cloud's id. */
  known(key: string, id: string | null): void { for (const [l, k] of this.made) if (k === key) { this.made.delete(l); if (id) this.called.set(l, id); } }
  /** The act that made this, while the cloud has not answered it. */
  from(id: string): string | undefined { return this.made.get(id); }
  get selling(): string[] { return [...this.fresh].filter((x) => super.get(x)?.state === "held"); }
  /** A sale, once it is one: with the money that was taken for it. */
  private sold(id: string, by: string): void {
    const b = this.get(id); if (!b || b.state === "held" || b.state === "released" || !this.fresh.delete(id)) return;
    this.tell("sell", by, { service: b.service, ask: b.ask, customer: b.customer }, id, b.digest); for (const p of b.paid) this.tell("cash", by, { id, amount: p.amount, ref: p.ref });
  }
  /** Who stands at this desk now: acts the engine itself needs nobody for are still somebody's. */
  by = "";

  override addPlace(name: string, zone: string, by: string): BkRes { return this.act("add_place", by, { name, zone }, () => super.addPlace(name, zone, by)); }
  override addUnit(x: Parameters<LiveBooking["addUnit"]>[0]): BkRes { const { by, ...a } = x; return this.act("add_unit", by, a, () => super.addUnit(x)); }
  override addService(x: Parameters<LiveBooking["addService"]>[0]): BkRes { const { by, ...a } = x; return this.act("add_service", by, a, () => super.addService(x)); }
  override addSession(x: Parameters<LiveBooking["addSession"]>[0]): BkRes { const { by, ...a } = x; return this.act("add_session", by, a, () => super.addSession(x)); }
  override offer(service: string, svc: string | null, needs: readonly string[], by: string): BkRes { return this.act("offer", by, svc === null ? { service, on: false } : { service, svc, needs }, () => super.offer(service, svc, needs, by)); }
  override block(x: Parameters<LiveBooking["block"]>[0]): ReturnType<LiveBooking["block"]> { const { by, ...a } = x; return this.act("block", by, a, () => super.block(x)); }
  override hold(service: string, a: BkAsk, x: { customer: string; source: BkSource; first?: boolean; for_s?: number }): BkRes & { quote?: BkQuote } { const r = super.hold(service, a, x); if (r.ok) this.fresh.add(r.id!); return r; }
  override book(id: string): ReturnType<LiveBooking["book"]> { return this.one(() => super.book(id), (r) => { if (!r.ok) return; if (this.fresh.has(id)) this.sold(id, this.by); else this.tell("book", this.by, { id }, undefined, r.code ? this.get(id)!.digest : undefined); }); }
  override paid(id: string, amount: number, ref: string): ReturnType<LiveBooking["paid"]> { return this.one(() => super.paid(id, amount, ref), (r) => { if (this.fresh.has(id)) this.sold(id, this.by); else if (r.ok) this.tell("cash", this.by, { id, amount, ref }, undefined, r.code ? this.get(id)!.digest : undefined); }); }
  override refunded(id: string, amount: number, ref: string): BkRes { return this.act("cash_back", this.by, { id, amount, ref }, () => super.refunded(id, amount, ref), id); }
  override answer(id: string, yes: boolean, by: string): ReturnType<LiveBooking["answer"]> { return this.act("answer", by, { id, yes }, () => super.answer(id, yes, by), id); }
  override cancel(id: string, by: "customer" | "business", who: string): ReturnType<LiveBooking["cancel"]> { return this.act("cancel", who, { id }, () => super.cancel(id, by, who), id); }
  override change(id: string, a: Partial<BkAsk>, who: string): ReturnType<LiveBooking["change"]> { return this.act("change", who, { id, ask: a }, () => super.change(id, a, who), id); }
  override noShow(id: string, by: string): ReturnType<LiveBooking["noShow"]> { return this.act("no_show", by, { id }, () => super.noShow(id, by), id); }
  override settle(id: string, keep: boolean, by: string): BkRes { return this.act("settle", by, { id, keep }, () => super.settle(id, keep, by), id); }
  override settleClash(id: string, how: { move: Partial<BkAsk> } | "cancel", by: string): ReturnType<LiveBooking["settleClash"]> { return this.act("clash", by, { id, how }, () => super.settleClash(id, how, by), id); }
  override toUnits(id: string, units: readonly string[], by: string): BkRes { return this.act("units", by, { id, units }, () => super.toUnits(id, units, by), id); }
  override endsAt(id: string, to: number, quote: BkQuote, by: string): ReturnType<LiveBooking["endsAt"]> { return this.act("ends_at", by, { id, to, quote }, () => super.endsAt(id, to, quote, by), id); }
  override less(id: string, amount: number, tag: string, by: string): ReturnType<LiveBooking["less"]> { return this.act("less", by, { id, amount, tag }, () => super.less(id, amount, tag, by), id); }
  override priceKept(id: string, quote: BkQuote, by: string): BkRes { return this.act("price_kept", by, { id, quote }, () => super.priceKept(id, quote, by), id); }
  override wait(service: string, a: BkAsk, customer: string): BkRes { return this.act("wait", this.by, { service, ask: a, customer }, () => super.wait(service, a, customer)); }
  override leaveWait(id: string, who: string): BkRes { return this.one(() => super.leaveWait(id, who), (r) => { if (r.ok) this.tell("leave_wait", this.by, { id }); }); }
  override selfIn(id: string, who: string): BkRes { return this.act("in", this.by, { id }, () => super.selfIn(id, who), id); }
  private came(f: () => DkIn, by: string, place: string): DkIn { return this.one(f, (r) => { const b: BkDoor = r.answer; if (b === "ok") this.tell("door", by, { digest: this.get(r.booking!)!.digest, place }); }); }
  override door(code: string, place: string, by: string): DkIn { return this.came(() => super.door(code, place, by), by, place); }
  override arrive(id: string, place: string, by: string): DkIn { return this.came(() => super.arrive(id, place, by), by, place); }
}

export class DeskCloud {
  jobs: DkAct[] = []; loaded = false; /** The identity check of the owner is done: paid offers are shown to customers. */ checked = false; private busy = false; readonly book: DeskBooking;
  constructor(business: string, people: readonly { id: string; role: string }[], code: () => string, private call: DkCall, private h: DkHost) {
    this.book = new DeskBooking(people, h.now, { code, digest: dkDigest(business) }, (op, by, a, digest) => { const key = (h.key ?? dkKey)(); this.jobs.push({ key, t: h.now(), by, op, a, ...(digest ? { digest } : {}) }); this.store(); queueMicrotask(() => void this.flush()); return key; });
    try { const l = JSON.parse(h.kept?.() ?? "[]") as DkAct[]; if (Array.isArray(l)) this.jobs = l.filter((j) => j && typeof j.op === "string" && typeof j.key === "string"); } catch { /* unreadable: nothing waits */ }
  }
  get waits(): number { return this.jobs.length; }
  /** Whether something about this booking has not reached the cloud yet. */
  waiting(id: string): boolean { const k = this.book.from(id), b = this.book.get(id); return this.jobs.some((j) => (!!k && (j.key === k || j.a["id"] === `key:${k}`)) || j.a["id"] === id || (!!b && j.a["id"] === b.id) || (j.op === "door" && !!b?.digest && j.a["digest"] === b.digest)); }
  private store(): void { this.h.keep?.(this.jobs.length ? JSON.stringify(this.jobs) : null); }
  /** Sends what waits, in its order, then takes the cloud's list. Called by itself after each act, and by the page when the connection is back or some seconds went by. */
  async flush(): Promise<boolean> {
    if (this.busy) return false; this.busy = true;
    try {
      while (this.jobs.length) {
        const l = this.jobs.slice(0, DK_MOST), r = await this.call("acts", { list: l }); if (!r.ok) { this.h.refused("", r.why ?? ""); return false; }
        const done = new Map((r["done"] as { key: string; ok: boolean; why: string | null; id: string | null; clash: boolean }[]).map((x) => [x.key, x])); this.jobs = this.jobs.filter((j) => !done.has(j.key)); this.store();
        for (const j of l) { const x = done.get(j.key); if (!x) continue; this.book.known(j.key, x.id); if (!x.ok) this.h.refused(j.op, x.why ?? ""); else if (x.clash) this.h.refused(j.op, "clash"); }
      }
      const x = await this.call("desk", {}); if (!x.ok) { this.h.refused("", x.why ?? ""); return false; }
      if (!this.jobs.length) { this.book.whole(x as unknown as Parameters<LiveBooking["whole"]>[0], this.book.selling); this.loaded = true; } this.checked = x["checked"] === true; return true;
    } catch { return false; } finally { this.busy = false; this.h.after(); }
  }
}
