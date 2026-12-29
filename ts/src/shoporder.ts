/** One order of a thing booked on LynkBooking (section 8; blueprint 64.12.12): a car, a tour, a table, a visit or a place, with what was added to it, the cover, a
 *  code, and every way to pay: now, there, later, together with others or through a licensed lender. The booking itself stays in its service's own engine, behind the
 *  door that service hands in; this only knows the money. Whole minor units; an amount counts only on the provider's answer, once for each reference. */
export type SoHow = "now" | "there" | "later";
export interface SoLine { what: "base" | "tax" | "extra" | "cover" | "code"; tag: string; n: number; amount: number }
export interface SoExtra { kind: string; n: number; amount: number }
export interface SoRes { ok: boolean; why?: string; id?: string; ask?: number; wait?: boolean }
/** A change the customer looks at before the yes: what it costs, and what comes back. */
export interface SoNext { tag: string; base: SoLine[]; extras: SoExtra[]; at: number; was: number; now: number; ask: number; free: boolean; paying: boolean; /** Does it in the service's own engine, once. */ apply: () => string | null }
export interface SoOrder {
  id: string; svc: string; shop: string; /** The booking or bookings in the service's own engine. */ refs: string[]; payer: string; at: number; made: number; until: number; base: SoLine[]; extras: SoExtra[]; cover: { amount: number; insurer: string } | null; off: { ref: string; amount: number } | null; how: SoHow; due: number | null;
  state: "held" | "paying" | "booked" | "ended" | "cancelled"; codes: { name: string; code: string }[]; paid: { amount: number; ref: string; how: "card" | "gift"; t: number }[]; fee: number; owed: number; back: { amount: number; ref: string; t: number }[]; parts: { who: string; amount: number; ref: string }[]; lender: string; next: SoNext | null; asked: "" | "sent" | "no"; log: { t: number; what: string }[];
}
export interface SoDoor {
  /** The whole of it is paid, or need not be paid online: books it for good. The codes, or why it is gone. */ book: (o: SoOrder, paid: boolean) => { name: string; code: string }[] | string;
  /** Lets go of what was held or booked. */ let: (o: SoOrder) => void; /** What the business keeps of the base when it is cancelled now. */ fee: (o: SoOrder) => number;
}
const soNo = (why: string): SoRes => ({ ok: false, why }), soSum = (l: readonly number[]): number => l.reduce((n, x) => n + x, 0), SO_DAY = 86_400;

export class LiveShopOrders {
  orders: SoOrder[] = []; private n = 0; private seen = new Set<string>();
  constructor(private now: () => number, private door: SoDoor, private p = "sh") {}
  get(id: string): SoOrder | undefined { return this.orders.find((o) => o.id === id); }
  lines(o: Pick<SoOrder, "base" | "extras" | "cover" | "off">): SoLine[] { return [...o.base, ...o.extras.map((e): SoLine => ({ what: "extra", tag: e.kind, n: e.n, amount: e.amount })), ...(o.cover ? [{ what: "cover" as const, tag: o.cover.insurer, n: 1, amount: o.cover.amount }] : []), ...(o.off ? [{ what: "code" as const, tag: o.off.ref, n: 1, amount: -o.off.amount }] : [])]; }
  /** Never below nothing: a code is worth at most what there is to pay. */
  total(o: Pick<SoOrder, "base" | "extras" | "cover" | "off">): number { return Math.max(0, soSum(this.lines(o).map((l) => l.amount))); }
  paidIn(o: SoOrder): number { return soSum(o.paid.map((x) => x.amount)); }
  private in(o: SoOrder): number { return this.paidIn(o) - soSum(o.back.map((x) => x.amount)); }
  private say(o: SoOrder, what: string): void { o.log.push({ t: this.now(), what }); }
  /** What still has to be paid to have it in full. */
  open(o: SoOrder): number { return Math.max(0, this.total(o) - this.in(o) + o.owed); }

  start(x: Pick<SoOrder, "svc" | "shop" | "refs" | "payer" | "at" | "until" | "base" | "how"> & Partial<Pick<SoOrder, "extras" | "cover" | "off" | "due">>): SoRes {
    if (!x.payer.trim()) return soNo("customer"); if (![...x.base, ...(x.extras ?? [])].every((l) => Number.isSafeInteger(l.amount))) return soNo("not_whole"); if (x.how === "later" && !(x.due && x.due > this.now())) return soNo("too_near"); const id = `${this.p}${++this.n}`, t = this.now();
    this.orders.push({ extras: [], cover: null, off: null, due: null, ...x, id, made: t, state: "held", codes: [], paid: [], fee: 0, owed: 0, back: [], parts: [], lender: "", next: null, asked: "", log: [{ t, what: "made" }] }); return { ok: true, id };
  }
  private late(o: SoOrder): boolean { if (o.state === "held" && this.now() >= o.until) this.end(o); return o.state === "ended"; }
  private end(o: SoOrder): void { this.door.let(o); o.state = "ended"; o.owed = this.in(o); this.say(o, "ended"); }
  private keep(o: SoOrder, paid: boolean): SoRes { const c = this.door.book(o, paid); if (typeof c === "string") { this.end(o); return soNo(c); } o.codes = c; o.state = "booked"; this.say(o, "booked"); return { ok: true, id: o.id }; }
  /** Paying there or later: booked at once, and nothing is taken now. */
  book(id: string): SoRes { const o = this.get(id); if (!o || o.state !== "held" || (o.how === "now" && this.total(o))) return soNo("not_now"); return this.late(o) ? soNo("over") : this.keep(o, false); }
  /** The amount for the payment step. While it is asked nobody else pays the same. */
  pay(id: string): SoRes { const o = this.get(id); if (!o) return soNo("no_order"); if (o.next?.paying) return { ok: true, id, ask: o.next.ask }; if (this.late(o)) return soNo("over"); if (o.parts.length || !["held", "booked"].includes(o.state)) return soNo("not_now"); const ask = this.open(o); if (!ask) return soNo("not_now"); if (o.state === "held") o.state = "paying"; return { ok: true, id, ask }; }
  notPaid(id: string): void { const o = this.get(id); if (o?.next?.paying) o.next.paying = false; else if (o?.state === "paying") { o.state = "held"; o.lender = ""; } }
  /** Each their part, to the smallest unit; the first pays what does not divide. */
  share(id: string, who: readonly string[]): SoRes { const o = this.get(id), n = who.length; if (!o || o.state !== "held" || o.paid.length || o.parts.length || n < 2 || n > 20 || new Set(who).size !== n) return soNo("not_now"); if (this.late(o)) return soNo("over"); const all = this.total(o), each = Math.floor(all / n); if (each < 1) return soNo("not_whole"); o.parts = who.map((w, i) => ({ who: w, amount: i ? each : all - each * (n - 1), ref: "" })); return { ok: true, id }; }
  lend(id: string, lender: string): SoRes { const o = this.get(id); if (!o || !lender.trim() || o.paid.length) return soNo("not_now"); const r = this.pay(id); if (r.ok) o.lender = lender; return r; }
  lent(id: string, yes: boolean, ref: string): SoRes { const o = this.get(id); if (!o?.lender || o.state !== "paying") return soNo("not_now"); if (yes) return this.paid(id, this.total(o), ref); o.lender = ""; o.state = "held"; return { ok: true, id }; }
  /** The provider's answer. Money that comes when it is over is owed back in full. */
  paid(id: string, amount: number, ref: string, x: { how?: "card" | "gift"; who?: string } = {}): SoRes {
    const o = this.get(id); if (!o) return soNo("no_order"); if (!ref || !Number.isSafeInteger(amount) || amount < 1) return soNo("not_whole"); if (this.seen.has(ref)) return { ok: true, id }; const t = this.now(), put = (): void => { this.seen.add(ref); o.paid.push({ amount, ref, how: x.how ?? "card", t }); };
    if (o.next?.paying) { if (amount !== o.next.ask) return soNo("part"); put(); return this.done(o); } const p = o.parts.length ? o.parts.find((q) => q.who === x.who) : null; if (o.parts.length && (!p || p.ref || p.amount !== amount)) return soNo("part"); put(); if (p) p.ref = ref; this.late(o); if (["ended", "cancelled"].includes(o.state)) { o.owed = this.in(o) - o.fee; return soNo("over"); }
    if (o.state === "booked") { this.level(o); return { ok: true, id }; } return this.in(o) < this.total(o) ? { ok: true, id } : this.keep(o, true);
  }
  private level(o: SoOrder): void { o.owed = Math.max(0, this.in(o) - this.total(o)); }
  /** Ends what nobody paid in time: a hold, and a booking whose later day has come. */
  tick(): string[] { const t = this.now(), out: string[] = []; for (const o of this.orders) { if (o.state === "held" && t >= o.until) { this.end(o); out.push(o.id); } else if (o.state === "booked" && o.how === "later" && o.due !== null && t >= o.due && this.open(o)) { this.door.let(o); o.state = "cancelled"; o.owed = this.in(o); this.say(o, "not_paid"); out.push(o.id); } } return out; }

  // ---- after booking
  /** The new price beside the old one. Nothing changes before the yes to exactly this price. */
  look(id: string, x: Partial<Pick<SoNext, "base" | "extras" | "at">> & Pick<SoNext, "tag" | "apply" | "free">): SoRes {
    const o = this.get(id); if (!o || o.state !== "booked" || o.next?.paying || o.at <= this.now()) return soNo("not_now"); const next = { base: x.base ?? o.base, extras: x.extras ?? o.extras, cover: o.cover, off: o.off }, was = this.total(o), now = this.total(next), owes = o.how === "now" || this.in(o) > 0;
    o.asked = ""; o.next = { tag: x.tag, base: next.base, extras: next.extras, at: x.at ?? o.at, was, now, ask: owes ? Math.max(0, now - was) : 0, free: x.free, paying: false, apply: x.apply }; return { ok: true, id };
  }
  drop(id: string): void { const o = this.get(id); if (o?.next && !o.next.paying) o.next = null; }
  yes(id: string, now: number): SoRes { const o = this.get(id), x = o?.next; if (!o || !x || x.paying) return soNo("not_now"); if (x.now !== now) return soNo("changed"); if (!x.free) { o.asked = "sent"; return { ok: true, id, wait: true }; } if (x.ask) { x.paying = true; return { ok: true, id, ask: x.ask }; } return this.done(o); }
  /** The business's answer to a change that was not free any more. */
  says(id: string, ok: boolean): SoRes { const o = this.get(id); if (!o?.next || o.asked !== "sent") return soNo("not_now"); if (!ok) { o.asked = "no"; o.next = null; return { ok: true, id }; } o.asked = ""; o.next.free = true; return this.yes(id, o.next.now); }
  private done(o: SoOrder): SoRes { const x = o.next!; o.next = null; const why = x.apply(); if (why) { o.asked = "no"; this.level(o); return soNo(why); } o.base = x.base; o.extras = x.extras; o.at = x.at; this.say(o, x.tag); this.level(o); return { ok: true, id: o.id }; }
  /** Something extra for the people who did it, afterwards and only if the customer wants to: once, and it is asked for like every other payment. */
  thanks(id: string, amount: number): SoRes { const o = this.get(id); if (!o || o.state !== "booked" || o.at > this.now() || o.next || this.now() > o.at + 14 * SO_DAY || o.extras.some((e) => e.kind === "thanks")) return soNo("not_now"); if (!Number.isSafeInteger(amount) || amount < 1) return soNo("not_whole"); const was = this.total(o), extras = [...o.extras, { kind: "thanks", n: 1, amount }]; o.next = { tag: "thanks", base: o.base, extras, at: o.at, was, now: was + amount, ask: amount, free: true, paying: true, apply: () => null }; return { ok: true, id, ask: amount }; }
  /** What cancelling costs now, line by line: what is added comes back in full until a day before, the cover within two weeks. */
  cancelling(id: string): { fee: number; extras: number; cover: number; back: number } | null {
    const o = this.get(id), t = this.now(); if (!o || o.state !== "booked" || o.at <= t) return null; const fee = Math.min(this.door.fee(o), soSum(o.base.map((l) => l.amount))), more = soSum(o.extras.map((e) => e.amount)), extras = t <= o.at - SO_DAY ? more : 0, cover = o.cover && t < o.made + 14 * SO_DAY ? o.cover.amount : 0, kept = fee + more - extras + (o.cover?.amount ?? 0) - cover; return { fee, extras, cover, back: Math.max(0, this.in(o) - o.owed - kept) };
  }
  cancel(id: string, back: number): SoRes { const o = this.get(id), c = this.cancelling(id); if (!o || !c) return soNo("not_now"); if (c.back !== back) return soNo("changed"); this.door.let(o); o.state = "cancelled"; o.owed += back; o.fee = this.in(o) - o.owed; this.say(o, "cancelled"); return { ok: true, id }; }
  /** The provider confirmed that money went back. Never more than is owed. */
  refunded(id: string, amount: number, ref: string): SoRes { const o = this.get(id); if (!o || !ref || !Number.isSafeInteger(amount) || amount < 1) return soNo("not_whole"); if (o.back.some((b) => b.ref === ref)) return { ok: true, id }; if (amount > o.owed) return soNo("more_than_owed"); o.back.push({ amount, ref, t: this.now() }); o.owed -= amount; return { ok: true, id }; }
}
