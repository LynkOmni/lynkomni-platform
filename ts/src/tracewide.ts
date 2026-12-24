/** LynkTrace beyond the business's own walls (section 7B; rules in catalog/shipping.v1.json network, share, last_mile, fixes and
 *  tender), on LiveTrace: carriers that report their own steps, one shipment or lane shown to someone outside, delivery windows with
 *  the receiver's hand-over code, corrections a person confirms, and carriers asked for a price. Whole numbers only; times are UTC
 *  seconds. Codes are kept elsewhere (`code` answers yes or no) and a share's link only as a digest. */
import { SHIPPING } from "./shipping.generated.js";
import type { LiveTrace, TrLeg, TrRes, TrShipment, TrStep } from "./tracelive.js";

const NET = SHIPPING.network, SHARE = SHIPPING.share, MILE = SHIPPING.last_mile, FIX = SHIPPING.fixes, TENDER = SHIPPING.tender;
export interface TwCarrier { carrier: string; words: Record<string, TrStep>; by: string; stopped: boolean; /** Their own tracking page, with {ref} where their number goes. */ page?: string }
export interface TwHeld { id: string; shipment: string; carrier: string; word: string; piece: number; t: number; done: { by: string; step: TrStep | null } | null }
export type TwWhat = { shipment: string } | { from: string; to: string };
export interface TwShare { id: string; digest: string; what: TwWhat; to: string; made: number; ends: number; by: string; stopped: number | null; opened: number[] }
export interface TwSeen { ref: string; pieces: number; delivered: number; step: string; arrive: number; early: number; late: number; problem: boolean }
export interface TwWindow { id: string; from: number; to: number; room: number }
export interface TwVisit { shipment: string; window: string; moves: number; missed: number; wrong: number }
export interface TwFix { id: string; shipment: string; what: (typeof FIX.what)[number]; piece: number | null; now: string; suggest: string | null; found: number; done: { by: string; t: number; yes: boolean } | null }
export interface TwOffer { carrier: string; price: number; currency: string; arrive: number; t: number }
export interface TwTender { id: string; shipment: string; leg: number; carriers: string[]; until: number; by: string; offers: TwOffer[]; booked: { carrier: string; by: string; t: number; answer: "waiting" | "yes" | "no" } | null }

const twNo = (why: string): TrRes => ({ ok: false, why });
const twWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;

/** One slip apart: one sign changed, left out or typed twice, or two neighbours swapped. */
export function twOneSlip(a: string, b: string): boolean {
  if (a === b) return false;
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  if (l.length - s.length > 1) return false;
  let i = 0;
  while (i < s.length && s[i] === l[i]) i++;
  if (s.length < l.length) return s.slice(i) === l.slice(i + 1);
  return s.slice(i + 1) === l.slice(i + 1) || (s[i] === l[i + 1] && s[i + 1] === l[i] && s.slice(i + 2) === l.slice(i + 2));
}

export class LiveTraceWide {
  joined: TwCarrier[] = [];
  held: TwHeld[] = [];
  shares: TwShare[] = [];
  windows: TwWindow[] = [];
  visits: TwVisit[] = [];
  fixes: TwFix[] = [];
  tenders: TwTender[] = [];
  private n = 0;
  /** `code`: whether this is the receiver's hand-over code for the shipment, answered where the codes are kept. */
  /** How a delivery is handed over: LynkTrace's own hand-over, or the one that also reads seals (ts/src/tracecare.ts). */
  hand: LiveTrace["handOver"] = (id, x) => this.trace.handOver(id, x);
  constructor(public trace: LiveTrace, private code: (shipment: string, typed: string) => boolean = () => false) {}

  private may(who: string, roles: readonly string[]): boolean { const r = this.trace.people.find((p) => p.id === who)?.role; return !!r && roles.includes(r); }
  private open(s: TrShipment): boolean { return this.trace.receiverView(s.id)!.step !== "delivered"; }

  // ---- carriers that report by themselves
  join(carrier: string, words: Record<string, TrStep>, by: string): TrRes {
    if (!this.may(by, NET.join)) return twNo("not_allowed");
    if (this.trace.people.find((p) => p.id === carrier)?.role !== "carrier") return twNo("not_a_carrier");
    if (!Object.keys(words).length || !Object.values(words).every((w) => (SHIPPING.steps as readonly string[]).includes(w))) return twNo("words");
    const page = this.joined.find((c) => c.carrier === carrier)?.page;
    this.joined = [...this.joined.filter((c) => c.carrier !== carrier), { carrier, words: { ...words }, by, stopped: false, ...(page ? { page } : {}) }];
    return { ok: true };
  }
  /** The numbers carriers gave our shipments, by shipment and leg; without one, our own reference is used. */
  numbers = new Map<string, string>();
  /** Where a carrier shows its own tracking: a secure web address with {ref} in it. Empty takes it away. It is only for the business's
   *  own people, behind the leaving notice; the receiver keeps following on LynkOmni alone. */
  setPage(carrier: string, page: string, by: string): TrRes {
    const c = this.joined.find((x) => x.carrier === carrier && !x.stopped), p = page.trim();
    if (!c) return twNo("not_joined");
    if (!this.may(by, NET.join)) return twNo("not_allowed");
    if (!p) { delete c.page; return { ok: true }; }
    if (p.length > 300 || !/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+\/[^\s"'<>]*$/i.test(p) || p.split("{ref}").length !== 2) return twNo("page");
    c.page = p; return { ok: true };
  }
  setNumber(shipment: string, leg: number, number: string, by: string): TrRes {
    const s = this.trace.get(shipment), n = number.trim();
    if (!s?.legs[leg]) return twNo("no_shipment");
    if (!this.may(by, SHIPPING.roles.manage)) return twNo("not_allowed");
    if (!/^[\p{L}\p{N} ./_-]{1,40}$/u.test(n)) return twNo("number");
    this.numbers.set(`${shipment}/${leg}`, n); return { ok: true };
  }
  /** The carrier's own page for this part of the trip, or null when it has none. */
  theirPage(shipment: string, leg: number): string | null {
    const s = this.trace.get(shipment), l = s?.legs[leg], c = l && this.joined.find((x) => x.carrier === l.carrier && !x.stopped);
    return s && c?.page ? c.page.replace("{ref}", encodeURIComponent(this.numbers.get(`${shipment}/${leg}`) ?? s.ref)) : null;
  }
  unplug(carrier: string, by: string): TrRes {
    const c = this.joined.find((x) => x.carrier === carrier);
    if (!c) return twNo("not_joined");
    if (!this.may(by, NET.join)) return twNo("not_allowed");
    c.stopped = true;
    return { ok: true };
  }
  /** A step in the carrier's own word. An agreed word becomes a scan; any other waits for a person. */
  report(x: { id: string; carrier: string; ref: string; piece: number; word: string; t: number }): TrRes & { held?: boolean } {
    const c = this.joined.find((y) => y.carrier === x.carrier && !y.stopped), s = this.trace.shipments.find((y) => y.ref === x.ref);
    if (!c) return twNo("not_joined");
    if (!s || !s.legs.some((l) => l.carrier === x.carrier)) return twNo("no_shipment");      // not theirs reads the same as not there
    const id = `${x.carrier}:${x.id}`, step = Object.hasOwn(c.words, x.word) ? c.words[x.word]! : null;
    if (step) return this.trace.scan(s.id, { id, piece: x.piece, step, t: x.t, by: x.carrier });
    if (!twWhole(x.t) || x.t > this.trace.now()) return twNo("time");
    if (!s.weights[x.piece - 1]) return twNo("no_piece");
    if (!this.held.some((h) => h.id === id)) this.held.push({ id, shipment: s.id, carrier: x.carrier, word: x.word.slice(0, 80), piece: x.piece, t: x.t, done: null });
    return { ok: true, id, held: true };
  }
  /** A person says what the unknown word means (from now on for this carrier too), or that it means no step. */
  settle(id: string, step: TrStep | null, by: string): TrRes {
    const h = this.held.find((x) => x.id === id);
    if (!h || h.done) return twNo("nothing_waiting");
    if (!this.may(by, NET.join)) return twNo("not_allowed");
    if (step !== null) {
      const r = this.trace.scan(h.shipment, { id: h.id, piece: h.piece, step, t: h.t, by });
      if (!r.ok) return r;
      const c = this.joined.find((x) => x.carrier === h.carrier);
      if (c) c.words[h.word] = step;
    }
    h.done = { by, step };
    return { ok: true };
  }

  // ---- shown to someone outside
  share(x: { what: TwWhat; to: string; days: number; digest: string; by: string }): TrRes {
    if (!this.may(x.by, SHARE.give)) return twNo("not_allowed");
    if (!x.to.trim()) return twNo("who");
    if (!Number.isSafeInteger(x.days) || x.days < 1 || x.days > SHARE.days_max) return twNo("days");
    if (!/^[0-9a-f]{64}$/.test(x.digest) || this.shares.some((s) => s.digest === x.digest)) return twNo("digest");
    if ("shipment" in x.what ? !this.trace.get(x.what.shipment) : !x.what.from.trim() || !x.what.to.trim()) return twNo("no_shipment");
    const t = this.trace.now(), id = `s${++this.n}`;
    this.shares.push({ id, digest: x.digest, what: { ...x.what }, to: x.to.trim(), made: t, ends: t + x.days * 86_400, by: x.by, stopped: null, opened: [] });
    return { ok: true, id };
  }
  stopShare(id: string, by: string): TrRes {
    const s = this.shares.find((x) => x.id === id);
    if (!s) return twNo("no_share");
    if (!this.may(by, SHARE.give)) return twNo("not_allowed");
    s.stopped ??= this.trace.now();
    return { ok: true };
  }
  /** What the person outside sees now, or nothing once it ended. A lane shows only what is still on its way. */
  openShare(digest: string): readonly TwSeen[] | null {
    const x = this.shares.find((s) => s.digest === digest), now = this.trace.now();
    if (!x || x.stopped !== null || now >= x.ends) return null;
    x.opened.push(now);
    return this.seen(x.id);
  }
  /** The same view for the business itself: looking at it is not an opening. */
  seen(id: string): readonly TwSeen[] {
    const x = this.shares.find((s) => s.id === id);
    if (!x) return [];
    const w = x.what, list = "shipment" in w ? [this.trace.get(w.shipment)!] : this.trace.shipments.filter((s) => s.legs[0]!.from === w.from && s.legs.at(-1)!.to === w.to && this.open(s));
    return Object.freeze(list.map((s) => { const v = this.trace.receiverView(s.id)!; return Object.freeze({ ref: s.ref, pieces: v.pieces, delivered: v.delivered, step: v.step, ...v.arrival, problem: s.issues.some((i) => i.ended === null) }); }));
  }

  // ---- the last stretch
  offerWindow(x: { from: number; to: number; room: number; by: string }): TrRes {
    if (!this.may(x.by, SHIPPING.roles.manage)) return twNo("not_allowed");
    if (!twWhole(x.from) || !twWhole(x.to) || x.to <= x.from || x.from <= this.trace.now()) return twNo("times");
    if (!twWhole(x.room) || x.room < 1) return twNo("room");
    const id = `w${++this.n}`;
    this.windows.push({ id, from: x.from, to: x.to, room: x.room });
    return { ok: true, id };
  }
  private left(w: TwWindow): number { return w.room - this.visits.filter((v) => v.window === w.id).length; }
  /** Windows the receiver may still pick: open for choosing, with room, and not before the goods can be there. */
  windowsFor(shipment: string): TwWindow[] {
    const a = this.trace.arrival(shipment), now = this.trace.now();
    if (!a) return [];
    return this.windows.filter((w) => now <= w.from - MILE.cutoff_s && this.left(w) > 0 && w.to > a.arrive).sort((x, y) => x.from - y.from);
  }
  /** The receiver picks a window, or moves to another one. */
  pick(shipment: string, window: string): TrRes {
    const s = this.trace.get(shipment), v = this.visits.find((x) => x.shipment === shipment);
    if (!s || !this.open(s)) return twNo("no_shipment");
    if (v?.window === window) return { ok: true };
    const old = v && this.windows.find((w) => w.id === v.window), missed = !!old && v!.missed > 0 && this.trace.now() >= old.from;
    if (v && v.missed >= MILE.tries_max) return twNo("no_more_visits");
    if (v && !missed && v.moves >= MILE.moves_max) return twNo("moved_enough");
    if (old && !missed && this.trace.now() > old.from - MILE.cutoff_s) return twNo("too_late");
    if (!this.windowsFor(shipment).some((w) => w.id === window)) return twNo("not_offered");
    if (!v) this.visits.push({ shipment, window, moves: 0, missed: 0, wrong: 0 });
    else { v.window = window; if (!missed) v.moves++; }
    const i = s.issues.find((x) => x.problem === "nobody_home" && x.ended === null);         // a new time settles the missed visit
    if (i) { i.next = "new_time"; i.ended = this.trace.now(); }
    return { ok: true };
  }
  /** Nobody was home. The receiver chooses what is next; after the last visit a new time is no longer offered. */
  missed(shipment: string, by: string): TrRes & { offer?: readonly string[] } {
    const v = this.visits.find((x) => x.shipment === shipment);
    if (!v) return twNo("no_visit");
    const r = this.trace.problem(shipment, "nobody_home", by);
    if (!r.ok) return r;
    v.missed++;
    return { ok: true, ...(r.id ? { id: r.id } : {}), offer: (r.offer ?? []).filter((o) => o !== "new_time" || v.missed < MILE.tries_max) };
  }
  /** Handed over with the receiver's own code. After too many wrong ones only a person at the business can go on. */
  deliver(shipment: string, x: { pieces: readonly number[]; from: "rider" | "agency" | "carrier" | "pickup_point"; code: string; by: string }): TrRes & { left?: number } {
    const s = this.trace.get(shipment);
    if (!s) return twNo("no_shipment");
    let v = this.visits.find((y) => y.shipment === shipment);
    if (!v) { v = { shipment, window: "", moves: 0, missed: 0, wrong: 0 }; this.visits.push(v); }
    if (v.wrong >= MILE.code_tries) return twNo("code_locked");
    if (!this.code(shipment, x.code)) { v.wrong++; return { ok: false, why: "code_wrong", left: MILE.code_tries - v.wrong }; }
    const r = this.hand(shipment, { pieces: x.pieces, from: x.from, to: "receiver", method: "code", proof_ok: true, t: this.trace.now(), by: x.by });
    if (r.ok) v.wrong = 0;
    return r;
  }
  /** A new code was sent, so the wrong tries start again: by a person who manages the shipments. */
  unlock(shipment: string, by: string): TrRes {
    const v = this.visits.find((y) => y.shipment === shipment);
    if (!v) return twNo("no_visit");
    if (!this.may(by, SHIPPING.roles.manage)) return twNo("not_allowed");
    v.wrong = 0;
    return { ok: true };
  }

  // ---- missing or wrong details
  /** A reference that was typed and matches nothing: the one number of this business that is a single slip away, or none. */
  nearest(typed: string): string | null {
    const near = this.trace.shipments.map((s) => s.ref).filter((r) => twOneSlip(typed.trim().toUpperCase(), r.toUpperCase()));
    return near.length === 1 ? near[0]! : null;
  }
  private draft(x: Omit<TwFix, "id" | "found" | "done">): void {
    if (!this.fixes.some((f) => f.shipment === x.shipment && f.what === x.what && f.piece === x.piece && f.now === x.now)) this.fixes.push({ ...x, id: `f${++this.n}`, found: this.trace.now(), done: null });
  }
  /** Looks for pieces nobody scanned and legs with no word since they should have come. Each is drafted once. */
  look(): TwFix[] {
    const now = this.trace.now(), before = this.fixes.length;
    for (const s of this.trace.shipments) {
      if (!this.open(s)) continue;
      const hub = s.scans.filter((x) => x.place).at(-1)?.place ?? "";                          // where the others were seen and this one was not
      for (const p of this.trace.pieces(s.id)) if (p.missing) this.draft({ shipment: s.id, what: "scan_missing", piece: p.piece, now: hub, suggest: null });
      const i = s.legs.findIndex((l) => l.left !== null && l.came === null), l = s.legs[i];
      if (l && now > l.arrive + FIX.quiet_s && !s.scans.some((x) => x.t > l.arrive)) this.draft({ shipment: s.id, what: "no_word", piece: null, now: String(i + 1), suggest: null });
    }
    return this.fixes.slice(before);
  }
  /** A report under a number that is not known here: a correction is drafted when exactly one number is one slip away. */
  wrongNumber(typed: string): TwFix | null {
    const ref = this.nearest(typed), s = this.trace.shipments.find((x) => x.ref === ref);
    if (!s) return null;
    this.draft({ shipment: s.id, what: "number", piece: null, now: typed.trim(), suggest: s.ref });
    return this.fixes.find((f) => f.what === "number" && f.shipment === s.id && f.now === typed.trim()) ?? null;
  }
  answerFix(id: string, yes: boolean, by: string): TrRes {
    const f = this.fixes.find((x) => x.id === id);
    if (!f || f.done) return twNo("nothing_waiting");
    if (!this.may(by, FIX.confirm)) return twNo("not_allowed");
    f.done = { by, t: this.trace.now(), yes };
    return { ok: true };
  }
  /** The reference to use for a typed number: itself, or a correction a person said yes to. */
  known(typed: string): string | null {
    const t = typed.trim(), f = this.fixes.find((x) => x.what === "number" && x.now === t && x.done?.yes);
    return this.trace.shipments.some((s) => s.ref === t) ? t : f?.suggest ?? null;
  }

  // ---- asking carriers for a price
  ask(x: { shipment: string; leg: number; carriers: readonly string[]; until: number; by: string }): TrRes {
    const l = this.trace.get(x.shipment)?.legs[x.leg], list = [...new Set(x.carriers)];
    if (!l || l.left !== null) return twNo("no_leg");
    if (!this.may(x.by, TENDER.ask)) return twNo("not_allowed");
    if (!list.length || !list.every((c) => this.joined.some((j) => j.carrier === c && !j.stopped))) return twNo("not_joined");
    if (!twWhole(x.until) || x.until <= this.trace.now() || x.until > l.leave) return twNo("time");
    if (this.tenders.some((t) => t.shipment === x.shipment && t.leg === x.leg && (t.booked ? t.booked.answer !== "no" : t.until > this.trace.now()))) return twNo("already_asked");
    const id = `t${++this.n}`;
    this.tenders.push({ id, shipment: x.shipment, leg: x.leg, carriers: list, until: x.until, by: x.by, offers: [], booked: null });
    return { ok: true, id };
  }
  /** A carrier's offer; a later one takes its place until the time is over. */
  offer(id: string, x: Omit<TwOffer, "t">): TrRes {
    const t = this.tenders.find((y) => y.id === id);
    if (!t || !t.carriers.includes(x.carrier)) return twNo("no_tender");
    if (t.booked || this.trace.now() >= t.until) return twNo("closed");
    if (!twWhole(x.price) || !/^[A-Z]{3}$/.test(x.currency) || !twWhole(x.arrive) || x.arrive <= this.trace.get(t.shipment)!.legs[t.leg]!.leave) return twNo("offer");
    t.offers = [...t.offers.filter((o) => o.carrier !== x.carrier), { ...x, t: this.trace.now() }];
    return { ok: true };
  }
  /** The offers side by side, each currency apart and cheapest first, with the on-time share this business saw itself. */
  compare(id: string, by: string): { currency: string; offers: (TwOffer & { on_time_bp: number | null; legs: number })[] }[] | null {
    const t = this.tenders.find((y) => y.id === id), seen = this.trace.carriers(by);
    if (!t || !seen) return null;
    return [...new Set(t.offers.map((o) => o.currency))].sort().map((currency) => ({ currency, offers: t.offers.filter((o) => o.currency === currency).map((o) => { const c = seen.find((x) => x.carrier === o.carrier); return { ...o, on_time_bp: c?.on_time_bp ?? null, legs: c?.legs ?? 0 }; }).sort((a, b) => a.price - b.price || a.arrive - b.arrive || (a.carrier < b.carrier ? -1 : 1)) }));
  }
  book(id: string, carrier: string, by: string): TrRes {
    const t = this.tenders.find((y) => y.id === id);
    if (!t || !t.offers.some((o) => o.carrier === carrier)) return twNo("no_offer");
    if (!this.may(by, TENDER.book)) return twNo("not_allowed");
    if (t.booked && t.booked.answer !== "no") return twNo("already_booked");
    if (t.booked?.carrier === carrier) return twNo("said_no");
    if (this.trace.get(t.shipment)!.legs[t.leg]!.left !== null) return twNo("already_left");
    t.booked = { carrier, by, t: this.trace.now(), answer: "waiting" };
    return { ok: true };
  }
  /** Only the carrier's yes books it: then the leg carries its name, its price and its arrival. */
  answered(id: string, carrier: string, yes: boolean): TrRes {
    const t = this.tenders.find((y) => y.id === id);
    if (!t?.booked || t.booked.carrier !== carrier) return twNo("no_tender");
    if (t.booked.answer !== "waiting") return t.booked.answer === (yes ? "yes" : "no") ? { ok: true } : twNo("already_said");
    const legs = this.trace.get(t.shipment)!.legs, l: TrLeg = legs[t.leg]!, o = t.offers.find((x) => x.carrier === carrier)!;
    if (yes && legs[t.leg + 1] && o.arrive > legs[t.leg + 1]!.leave) return twNo("misses_next_leg");
    t.booked.answer = yes ? "yes" : "no";
    if (yes) { l.carrier = carrier; l.cost = o.price; l.currency = o.currency; l.arrive = o.arrive; }
    return { ok: true };
  }
}
