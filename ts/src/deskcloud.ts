/** LynkBooking at a desk of the business (section 8; BOOKING UPDATE, master blueprint 64): the Business app, the front desk, the ticket checker, the kiosk and the board on the live
 *  bookings of services/bookings.py. The device runs the same engine on its own copy, so selling, letting in, moving and cancelling go on without internet. Each act is kept here in
 *  its order, with its time and who did it, until the cloud has it; the same act sent twice counts once. The cloud answers each one, and then its own list takes the place of the copy.
 *  A sale that met another one is never dropped: it waits for a manager. A name typed here goes to the cloud's vault, never into an event. */
import type { WkPeople } from "./whodesk.js";
import { LiveBookingPlus } from "./bookplus.js";
import type { BpGift, BpKind, BpPass, BpReview, BpRules, BtLine, BtTalk } from "./bookplus.js";
import type { BdAnswer, BdHouse, BdPage, BdWish } from "./bookcloud.js";
import { LiveBooking } from "./booklive.js";
import type { Bk, BkAsk, BkDoor, BkDoors, BkQuote, BkRes, BkSource } from "./booklive.js";
import type { PhCard } from "./photoedit.js";
import type { SkGroup, SkPick, SkWrong } from "./stayask.js";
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
  /** What was made here and has the cloud's own id now, and what the cloud has not answered yet. */
  get renamed(): ReadonlyMap<string, string> { return this.called; }
  get names(): [string, string][] { return [...this.made]; }
  /** After a restart: what was made here before it, by the act that made it. */
  again(l: readonly [string, string][]): void { for (const [id, k] of l) this.made.set(id, k); }
  open(id: string): boolean { return this.made.has(id) || this.fresh.has(id); }
  /** The act that made this, while the cloud has not answered it. */
  from(id: string): string | undefined { return this.made.get(id); }
  get selling(): string[] { return [...this.fresh].filter((x) => super.get(x)?.state === "held"); }
  /** A sale, once it is one: with the money that was taken for it. */
  private sold(id: string, by: string): void {
    const b = this.get(id); if (!b || b.state === "held" || b.state === "released" || !this.fresh.delete(id)) return;
    this.tell("sell", by, { service: b.service, ask: b.ask, customer: b.customer }, id, b.digest); for (const f of this.later.get(id) ?? []) f(); this.later.delete(id); for (const p of b.paid) if (!/^(pass|gift):/.test(p.ref)) this.tell("cash", by, { id, amount: p.amount, ref: p.ref });
  }
  private later = new Map<string, (() => void)[]>();
  /** An act of ts/src/bookplus.ts on this desk. On a place that is held here and not sold yet it is told right after the sale. */
  more<T extends BkRes>(op: string, by: string, a: Record<string, unknown>, f: () => T, id?: string): T {
    return this.one(f, (r) => { if (!r.ok) return; const say = (): void => this.tell(op, by, a, id ? undefined : r.id); if (id && this.fresh.has(id)) { this.later.set(id, [...(this.later.get(id) ?? []), say]); this.sold(id, by); } else say(); });
  }
  /** Who stands at this desk now: acts the engine itself needs nobody for are still somebody's. */
  by = "";

  override addPlace(name: string, zone: string, by: string): BkRes { return this.act("add_place", by, { name, zone }, () => super.addPlace(name, zone, by)); }
  override addUnit(x: Parameters<LiveBooking["addUnit"]>[0]): BkRes { const { by, ...a } = x; return this.act("add_unit", by, a, () => super.addUnit(x)); }
  override addService(x: Parameters<LiveBooking["addService"]>[0]): BkRes { const { by, ...a } = x; return this.act("add_service", by, a, () => super.addService(x)); }
  override addSession(x: Parameters<LiveBooking["addSession"]>[0]): BkRes { const { by, ...a } = x; return this.act("add_session", by, a, () => super.addSession(x)); }
  override setAdds(service: string, adds: Parameters<LiveBooking["setAdds"]>[1], by: string): BkRes { return this.act("adds", by, { service, adds }, () => super.setAdds(service, adds, by)); }
  override offer(service: string, svc: string | null, needs: readonly string[], by: string): BkRes { return this.act("offer", by, svc === null ? { service, on: false } : { service, svc, needs }, () => super.offer(service, svc, needs, by)); }
  override block(x: Parameters<LiveBooking["block"]>[0]): ReturnType<LiveBooking["block"]> { const { by, ...a } = x; return this.act("block", by, a, () => super.block(x)); }
  override hold(service: string, a: BkAsk, x: { customer: string; source: BkSource; first?: boolean; for_s?: number }): BkRes & { quote?: BkQuote } { const r = super.hold(service, a, x); if (r.ok) this.fresh.add(r.id!); return r; }
  override book(id: string): ReturnType<LiveBooking["book"]> { return this.one(() => super.book(id), (r) => { if (!r.ok) return; if (this.fresh.has(id)) this.sold(id, this.by); else this.tell("book", this.by, { id }, undefined, r.code ? this.get(id)!.digest : undefined); }); }
  override paid(id: string, amount: number, ref: string): ReturnType<LiveBooking["paid"]> { return this.one(() => super.paid(id, amount, ref), (r) => { if (this.fresh.has(id)) this.sold(id, this.by); else if (r.ok) this.tell("cash", this.by, { id, amount, ref }, undefined, r.code ? this.get(id)!.digest : undefined); }); }
  override refunded(id: string, amount: number, ref: string): BkRes { return this.act("cash_back", this.by, { id, amount, ref }, () => super.refunded(id, amount, ref), id); }
  override answer(id: string, yes: boolean, by: string): ReturnType<LiveBooking["answer"]> { return this.act("answer", by, { id, yes }, () => super.answer(id, yes, by), id); }
  override cancel(id: string, by: "customer" | "business", who: string): ReturnType<LiveBooking["cancel"]> { return this.act("cancel", who, { id }, () => super.cancel(id, by, who), id); }
  override callOff(session: string, by: string): ReturnType<LiveBooking["callOff"]> { return this.act("call_off", by, { session }, () => super.callOff(session, by)); }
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

/** Passes, gifts, rules, questions and answers at a desk: the page's engine, each act told to the cloud. A gift's code leaves only as its digest; words go as they are and are kept in the vault. */
export class DeskPlus extends LiveBookingPlus {
  /** The averages the cloud counted: a desk has only the newest reviews. */ counted: Record<string, { n: number; tenths: number | null }> = {}; /** Uses left as the cloud counted them, with the uses this desk knew then. */ private left = new Map<string, number>();
  constructor(private at: DeskBooking, private dg: (code: string) => string) { super(at, dg); }
  whole(x: DkMore): void {
    this.wrongs = x.wrongs ?? []; this.groups = x.groups ?? []; this.wishes = x.wishes ?? []; this.photos = x.photos ?? [];
    const map = <T>(o: Record<string, T>): Map<string, T> => new Map(Object.entries(o)); this.ways.clear(); for (const [k, w] of Object.entries(x.ways ?? {})) this.ways.set(k, w); this.locks.clear(); for (const [k, w] of Object.entries(x.locks ?? {})) this.locks.set(k, w); this.stops.clear(); for (const b of x.stops ?? []) this.stops.add(b); this.whos.clear(); for (const [b, w] of Object.entries(x.whos ?? {})) this.whos.set(b, w); this.talks.clear(); for (const [b, l] of Object.entries(x.talks ?? {})) this.talks.set(b, l); this.keepFree.clear(); for (const [k, n] of Object.entries(x.deposits ?? {})) this.keepFree.set(k, n); this.rules = map(x.rules); this.last = map(x.last); this.pages = map(x.pages ?? {}); this.houses = map(x.houses ?? {}); this.asks = x.asks ?? []; this.forms = map(x.forms); this.gifts = x.gifts; this.reviews = x.reviews; this.counted = x.stars; this.passes = x.passes; this.kinds = x.kinds; this.left.clear();
    for (const p of x.passes) this.left.set(p.id, p.left - super.usesLeft(p.id)); this.answers = new Map(Object.entries(x.answers).map(([b, a]) => [b, new Map(Object.entries(a).map(([n, r]) => [Number(n), r]))]));
  }
  override usesLeft(id: string): number { return Math.max(0, super.usesLeft(id) + (this.left.get(id) ?? 0)); }
  override stars(service: string): { n: number; tenths: number | null } { return this.counted[service] ?? { n: 0, tenths: null }; }
  override setWay(unit: string, way: string, by: string): BkRes { return this.at.more("room_way", by, { unit, way }, () => super.setWay(unit, way, by)); }
  override setLock(unit: string, lock: string, by: string): BkRes { return this.at.more("room_lock", by, { unit, lock }, () => super.setLock(unit, lock, by)); }
  override stopKey(id: string, on: boolean, by: string): BkRes { return this.at.more("key_stop", by, { id, on }, () => super.stopKey(id, on, by), id); }
  override say(id: string, words: string, key: string, by: string, lang = "en", from: BtLine["from"] = "desk"): BkRes { return this.at.more("talk", by, { id, words, key, lang }, () => { const r = super.say(id, words, key, by, lang, from), l = this.talks.get(id)?.list.at(-1); if (r.ok && l?.key === key) l.waits = true; return r; }, id); }
  override heard(id: string, by: string): BkRes { return this.at.more("talk_read", by, { id }, () => super.heard(id, by), id); }
  override setKeep(service: string, amount: number, by: string): BkRes { return this.at.more("deposit_rule", by, { service, amount }, () => super.setKeep(service, amount, by)); }
  override setRules(service: string, rules: BpRules, by: string): BkRes { return this.at.more("rules", by, { service, rules }, () => super.setRules(service, rules, by)); }
  override setLast(service: string, within_s: number, bp: number, by: string): BkRes { return this.at.more("last", by, { service, within_s, bp }, () => super.setLast(service, within_s, bp, by)); }
  override readCalendar(unit: string, site: string, text: string, by: string): ReturnType<LiveBookingPlus["readCalendar"]> { return this.at.more("calendar", by, { unit, site, text }, () => super.readCalendar(unit, site, text, by)); }
  override setHouse(place: string, house: BdHouse, by: string): BkRes { return this.at.more("house", by, { place, house }, () => super.setHouse(place, house, by)); }
  override setPage(service: string, page: BdPage, by: string): BkRes { return this.at.more("page", by, { service, page }, () => super.setPage(service, page, by)); }
  override answerFirst(id: string, words: string, by: string): BkRes { return this.at.more("answer_first", by, { id, words }, () => super.answerFirst(id, words, by)); }
  override answerWrong(order: string, words: string, by: string): BkRes { return this.at.more("wrong_answer", by, { order, words }, () => super.answerWrong(order, words, by)); }
  override groupOffer(id: string, each: number, rooms: readonly SkPick[], now: number, by: string): BkRes { return this.at.more("group_offer", by, { group: id, each, rooms, now }, () => super.groupOffer(id, each, rooms, now, by)); }
  override groupNo(id: string, by: string): BkRes { return this.at.more("group_no", by, { group: id }, () => super.groupNo(id, by)); }
  override wishYes(id: string, total: number, words: string, by: string): BkRes { return this.at.more("wish_yes", by, { wish: id, total, words }, () => super.wishYes(id, total, words, by)); }
  override wishNo(id: string, words: string, by: string): BkRes { return this.at.more("wish_no", by, { wish: id, words }, () => super.wishNo(id, words, by)); }
  override setForm(service: string, form: readonly { q: string; must: boolean }[], by: string): BkRes { return this.at.more("form", by, { service, form }, () => super.setForm(service, form, by)); }
  override sellPass(x: Parameters<LiveBookingPlus["sellPass"]>[0]): BkRes { const { by, ...a } = x; return this.at.more("pass_sell", by, a, () => super.sellPass(x)); }
  override setKind(x: Omit<BpKind, "id">, by: string): BkRes { return this.at.more("pass_kind", by, { ...x }, () => super.setKind(x, by)); }
  override endKind(id: string, by: string): BkRes { return this.at.more("pass_kind", by, { off: id }, () => super.endKind(id, by)); }
  override passPaid(id: string, amount: number, ref: string): BkRes { return this.at.more("pass_cash", this.at.by, { pass: id, amount, ref }, () => super.passPaid(id, amount, ref), undefined); }
  override usePass(id: string, pass: string): BkRes & { code?: string } { return this.at.more("use_pass", this.at.by, { id, pass }, () => super.usePass(id, pass), id); }
  override gift(x: { amount: number; currency: string; days: number; code: string }): BkRes { return this.at.more("gift_sell", this.at.by, { amount: x.amount, currency: x.currency, days: x.days, code: this.dg(x.code) }, () => super.gift(x)); }
  override giftPaid(id: string, amount: number, ref: string): BkRes { return this.at.more("gift_cash", this.at.by, { gift: id, amount, ref }, () => super.giftPaid(id, amount, ref)); }
  override useGift(id: string, code: string, rest?: string): BkRes & { code?: string; rest?: number } { return this.at.more("use_gift", this.at.by, { id, code: this.dg(code), ...(rest?.trim() ? { rest: this.dg(rest) } : {}) }, () => super.useGift(id, code, rest), id); }
  override giftBack(id: string, code: string): BkRes { return this.at.more("gift_back", this.at.by, { id, code: this.dg(code) }, () => super.giftBack(id, code), id); }
  override answer(id: string, n: number, words: string, who: string): BkRes { return this.at.more("answer_for", this.at.by, { id, n, words }, () => super.answer(id, n, words, who), id); }
  override reply(id: string, words: string, by: string): BkRes { return this.at.more("reply", by, { id, words }, () => super.reply(id, words, by), id); }
}
interface DkMore { photos?: PhCard[]; wishes?: BdWish[]; wrongs?: SkWrong[]; groups?: SkGroup[]; pages?: Record<string, BdPage>; houses?: Record<string, BdHouse>; asks?: LiveBookingPlus["asks"]; talks?: Record<string, BtTalk>; whos?: Record<string, WkPeople>; ways?: Record<string, string>; locks?: Record<string, string>; stops?: string[]; deposits?: Record<string, number>; rules: Record<string, BpRules>; last: Record<string, { within_s: number; bp: number }>; forms: Record<string, { q: string; must: boolean }[]>; passes: (BpPass & { left: number })[]; kinds: BpKind[]; gifts: BpGift[]; reviews: BpReview[]; answers: Record<string, Record<string, string>>; stars: Record<string, { n: number; tenths: number | null }> }
export class DeskCloud {
  /** The records of a hotel or a host beside the bookings (ts/src/deskrecords.ts): sent after the acts, so that each has the cloud's own booking. */ beside: { send: () => Promise<boolean> }[] = []; jobs: DkAct[] = []; loaded = false; /** The identity check of the owner is done: paid offers are shown to customers. */ checked = false; private busy = false; readonly book: DeskBooking; readonly plus: DeskPlus;
  constructor(business: string, people: readonly { id: string; role: string }[], code: () => string, private call: DkCall, private h: DkHost) {
    this.book = new DeskBooking(people, h.now, { code, digest: dkDigest(business) }, (op, by, a, digest) => { const key = (h.key ?? dkKey)(); this.jobs.push({ key, t: h.now(), by, op, a, ...(digest ? { digest } : {}) }); this.store(); queueMicrotask(() => void this.flush()); return key; }); this.plus = new DeskPlus(this.book, dkDigest(business));
    try { const l = JSON.parse(h.kept?.() ?? "{}") as { jobs?: DkAct[]; made?: [string, string][] }; if (Array.isArray(l.jobs)) { this.jobs = l.jobs.filter((j) => j && typeof j.op === "string" && typeof j.key === "string"); this.book.again((l.made ?? []).filter(([, k]) => this.jobs.some((j) => j.key === k))); } } catch { /* unreadable: nothing waits */ }
  }
  /** One question that never waits here: a photo, which is only ever added with internet. */
  ask(op: string, a: Record<string, unknown>): Promise<BdAnswer> { return this.call(op, a); }
  get waits(): number { return this.jobs.length; }
  /** Whether something about this booking has not reached the cloud yet. */
  waiting(id: string): boolean { const k = this.book.from(id), b = this.book.get(id); return this.jobs.some((j) => (!!k && (j.key === k || j.a["id"] === `key:${k}`)) || j.a["id"] === id || (!!b && j.a["id"] === b.id) || (j.op === "door" && !!b?.digest && j.a["digest"] === b.digest)); }
  private store(): void { this.h.keep?.(this.jobs.length ? JSON.stringify({ jobs: this.jobs, made: this.book.names }) : null); }
  /** Sends what waits, in its order, then takes the cloud's list. Called by itself after each act, and by the page when the connection is back or some seconds went by. */
  async flush(): Promise<boolean> {
    if (this.busy) return false; this.busy = true; if (this.jobs.length) this.store();
    try {
      while (this.jobs.length) {
        const l = this.jobs.slice(0, DK_MOST), r = await this.call("acts", { list: l }); if (!r.ok) { this.h.refused("", r.why ?? ""); return false; }
        const done = new Map((r["done"] as { key: string; ok: boolean; why: string | null; id: string | null; clash: boolean }[]).map((x) => [x.key, x])); this.jobs = this.jobs.filter((j) => !done.has(j.key)); this.store();
        for (const j of l) { const x = done.get(j.key); if (!x) continue; this.book.known(j.key, x.id); if (!x.ok) this.h.refused(j.op, x.why ?? ""); else if (x.clash) this.h.refused(j.op, "clash"); }
      }
      const x = await this.call("desk", {}); if (!x.ok) { this.h.refused("", x.why ?? ""); return false; }
      if (!this.jobs.length) { this.book.whole(x as unknown as Parameters<LiveBooking["whole"]>[0], this.book.selling); this.plus.whole(x["plus"] as DkMore); this.loaded = true; } this.checked = x["checked"] === true; for (const r of this.beside) if (!(await r.send())) return false; return true;
    } catch { return false; } finally { this.busy = false; this.h.after(); }
  }
}
