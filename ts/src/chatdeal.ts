/** The whole job inside a chat (CHAT, locked 25 December 2026; improvements 9, 11 to 20, 32, 42, 60 and 70; rules in
 *  catalog/chat-world.v1.json deal): one basket both sides fill, one living card for each order, "What we agreed", fair offers, one
 *  request to several shops, sharing a bill, the refund's real steps, a plan that asks one yes for each real change, ordering again,
 *  returns and repairs, reminders, gifts and catching up. Stock, prices, bookings and the payment partner are doors handed in, so
 *  LynkChat works alone. Money is whole minor units; nothing is called paid or returned before the partner confirms it. */
import { CHAT_WORLD } from "./chatworld.generated.js";
import type { CwRes } from "./chatreach.js";

const DE = CHAT_WORLD.deal;

/** The minute (UTC) a day ends in a place: midnight at the end of `day` (YYYY-MM-DD) on that place's own clock, clock changes included. */
export function zoneDayEnd(day: string, zone: string): number {
  const next = Date.parse(`${day}T00:00:00Z`) + 86_400_000, f = zoneClock(zone); let at = next;
  for (let i = 0; i < 3; i++) at = next - (wall(f, at) - at);
  return at / 60_000;
}
const DE_CLOCKS = new Map<string, Intl.DateTimeFormat>();
const zoneClock = (zone: string): Intl.DateTimeFormat => { let f = DE_CLOCKS.get(zone); if (!f) DE_CLOCKS.set(zone, f = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })); return f; };
const wall = (f: Intl.DateTimeFormat, ms: number): number => { const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return Date.UTC(Number(p["year"]), Number(p["month"]) - 1, Number(p["day"]), Number(p["hour"]), Number(p["minute"])); };
/** The minute of the day in a place (0 to 1439) and its day there. */
export function localTime(at: number, zone: string): { minute: number; day: string } { const w = wall(zoneClock(zone), at * 60_000); return { minute: (w / 60_000) % 1440, day: new Date(w).toISOString().slice(0, 10) }; }

/** The shop's stock and prices: the one place a piece is taken. take is all or nothing, once for each key. */
export interface DeStock { price(sku: string): number | null; free(sku: string): number; take(key: string, lines: readonly { sku: string; quantity: number }[]): boolean; give(key: string): void }
export interface DeLine { sku: string; quantity: number; by: "customer" | "seller" }
export interface DeBasket { id: string; lines: Map<string, DeLine>; rev: number; refs: Set<string>; state: "open" | "agreed" | "ended" }

export class SharedBaskets {
  all = new Map<string, DeBasket>(); private n = 0;
  constructor(private stock: DeStock) {}
  open(): string { const id = `bk-${++this.n}`; this.all.set(id, { id, lines: new Map(), rev: 0, refs: new Set(), state: "open" }); return id; }
  /** Either hand changes one line. "add" always adds up, so two hands at the same second both count; "set" says what the hand had
   *  seen (rev): if that line changed meanwhile nothing is overwritten and the hand sees the newest basket first. */
  change(basket: string, by: DeLine["by"], ref: string, o: { sku: string; add?: number; set?: number; rev?: number }): CwRes & { rev?: number } {
    const b = this.all.get(basket); if (!b || b.state !== "open") return { ok: false, why: "closed" };
    if (b.refs.has(ref)) return { ok: true, rev: b.rev };
    if (this.stock.price(o.sku) === null) return { ok: false, why: "item" };
    const had = b.lines.get(o.sku), now = had?.quantity ?? 0;
    if (o.set !== undefined && o.rev !== undefined && o.rev !== b.rev && (this.seenAt.get(`${basket}|${o.sku}`) ?? 0) > o.rev) return { ok: false, why: "changed", rev: b.rev };
    const q = o.set ?? now + (o.add ?? 0); if (!Number.isInteger(q) || q < 0) return { ok: false, why: "number" };
    b.refs.add(ref); b.rev++; this.seenAt.set(`${basket}|${o.sku}`, b.rev); if (q) b.lines.set(o.sku, { sku: o.sku, quantity: q, by }); else b.lines.delete(o.sku);
    return { ok: true, rev: b.rev };
  }
  private seenAt = new Map<string, number>();
  /** What both sides see, the same for both: every line with today's price and what is really left, and the exact total. */
  see(basket: string): { lines: { sku: string; quantity: number; price: number; total: number; short: number }[]; total: number; rev: number } {
    const b = this.all.get(basket)!, lines = [...b.lines.values()].sort((x, y) => (x.sku < y.sku ? -1 : 1)).map((l) => { const price = this.stock.price(l.sku) ?? 0; return { sku: l.sku, quantity: l.quantity, price, total: price * l.quantity, short: b.state === "agreed" ? 0 : Math.max(0, l.quantity - this.stock.free(l.sku)) }; });
    return { lines, total: lines.reduce((s, l) => s + l.total, 0), rev: b.rev };
  }
  /** Both said yes to this very basket: every piece is taken at once or none is, and the sides are told which line is short. */
  agree(basket: string, rev: number): CwRes & { short?: string[] } {
    const b = this.all.get(basket); if (!b || b.state !== "open") return { ok: false, why: "closed" };
    if (rev !== b.rev) return { ok: false, why: "changed" }; if (!b.lines.size) return { ok: false, why: "empty" };
    const lines = [...b.lines.values()]; if (!this.stock.take(basket, lines)) return { ok: false, why: "short", short: lines.filter((l) => this.stock.free(l.sku) < l.quantity).map((l) => l.sku) };
    b.state = "agreed"; return { ok: true };
  }
  cancel(basket: string): void { const b = this.all.get(basket); if (!b) return; if (b.state === "agreed") this.stock.give(basket); b.state = "ended"; }
}

export interface DeTerms { what: string; price: number; currency: string; quantity: number; date: string | null; notes: string }
export interface DeAgreement { id: string; sides: [string, string]; versions: { by: string; terms: DeTerms; at: number }[]; yes: Set<string>; ends: number; endsOn: { day: string; zone: string }; state: "open" | "agreed" | "ended" | "refused"; agreedAt: number | null }
/** "What we agreed" and fair offers: one card, both say yes to the very same words, and it can be shown later. */
export class Agreements {
  all = new Map<string, DeAgreement>(); private n = 0;
  propose(by: string, to: string, terms: DeTerms, ends: { day: string; zone: string }, at: number): CwRes {
    if (by === to) return { ok: false, why: "sides" }; if (!this.good(terms)) return { ok: false, why: "terms" };
    const end = zoneDayEnd(ends.day, ends.zone); if (end <= at) return { ok: false, why: "ended" };
    const id = `ag-${++this.n}`; this.all.set(id, { id, sides: [by, to], versions: [{ by, terms: { ...terms }, at }], yes: new Set([by]), ends: end, endsOn: { ...ends }, state: "open", agreedAt: null }); return { ok: true, id };
  }
  private good(t: DeTerms): boolean { return !!t.what.trim() && Number.isInteger(t.price) && t.price >= 0 && Number.isInteger(t.quantity) && t.quantity > 0 && /^[A-Z]{3}$/.test(t.currency); }
  private live(id: string, who: string, at: number): DeAgreement | null { const a = this.all.get(id); if (!a || !a.sides.includes(who)) return null; if (a.state === "open" && at >= a.ends) a.state = "ended"; return a; }
  /** The other side answers with its own price or words; every earlier yes is gone. */
  counter(id: string, by: string, terms: DeTerms, at: number): CwRes {
    const a = this.live(id, by, at); if (!a) return { ok: false, why: "missing" }; if (a.state !== "open") return { ok: false, why: a.state };
    if (a.versions.at(-1)!.by === by) return { ok: false, why: "your_turn_done" }; if (a.versions.length >= DE.counter_rounds) return { ok: false, why: "rounds" }; if (!this.good(terms)) return { ok: false, why: "terms" };
    a.versions.push({ by, terms: { ...terms }, at }); a.yes = new Set([by]); return { ok: true };
  }
  /** version is the one on the person's screen: a yes to older words is never a yes to newer ones. */
  sayYes(id: string, who: string, version: number, at: number): CwRes {
    const a = this.live(id, who, at); if (!a) return { ok: false, why: "missing" }; if (a.state !== "open") return a.state === "agreed" ? { ok: true } : { ok: false, why: a.state };
    if (version !== a.versions.length) return { ok: false, why: "changed" };
    a.yes.add(who); if (a.sides.every((s) => a.yes.has(s))) { a.state = "agreed"; a.agreedAt = at; } return { ok: true };
  }
  refuse(id: string, who: string, at: number): CwRes { const a = this.live(id, who, at); if (!a || a.state !== "open") return { ok: false, why: a?.state ?? "missing" }; a.state = "refused"; return { ok: true }; }
  /** The price that counts now: only an agreed card has one, and it never changes. */
  price(id: string, at: number): number | null { const a = this.all.get(id); if (!a) return null; this.live(id, a.sides[0], at); return a.state === "agreed" ? a.versions.at(-1)!.terms.price : null; }
  /** Both sides, and LynkSupport when they ask for help, read the same history. */
  history(id: string, who: string): DeAgreement["versions"] | null { const a = this.all.get(id); return a && a.sides.includes(who) ? a.versions.map((v) => ({ ...v, terms: { ...v.terms } })) : null; }
}

export interface DeOffer { shop: string; lines: Map<string, { price: number; quantity: number }>; at: number }
export interface DeRequest { id: string; by: string; currency: string; items: { sku: string; quantity: number }[]; shops: string[]; offers: Map<string, DeOffer>; ends: number; chosen: string | null }
/** One request to several shops. Each shop sees only the request and its own offer: not who asks, not who else was asked, not how many. */
export class ShopRequests {
  all = new Map<string, DeRequest>(); private n = 0;
  ask(by: string, items: readonly { sku: string; quantity: number }[], shops: readonly string[], currency: string, at: number, minutes: number = DE.ask_minutes): CwRes {
    const s = [...new Set(shops)]; if (!s.length || s.length > DE.ask_shops_max || s.includes(by)) return { ok: false, why: "shops" };
    if (!items.length || items.some((i) => !Number.isInteger(i.quantity) || i.quantity <= 0) || new Set(items.map((i) => i.sku)).size !== items.length) return { ok: false, why: "items" };
    const id = `rq-${++this.n}`; this.all.set(id, { id, by, currency, items: items.map((i) => ({ ...i })), shops: s, offers: new Map(), ends: at + minutes, chosen: null }); return { ok: true, id };
  }
  offer(id: string, shop: string, lines: readonly { sku: string; price: number; quantity: number }[], at: number): CwRes {
    const r = this.all.get(id); if (!r || !r.shops.includes(shop)) return { ok: false, why: "missing" }; if (r.chosen !== null || at >= r.ends) return { ok: false, why: "late" };
    if (!lines.length || lines.some((l) => !r.items.some((i) => i.sku === l.sku && l.quantity > 0 && l.quantity <= i.quantity && Number.isInteger(l.quantity)) || !Number.isInteger(l.price) || l.price < 0) || new Set(lines.map((l) => l.sku)).size !== lines.length) return { ok: false, why: "items" };
    r.offers.set(shop, { shop, lines: new Map(lines.map((l) => [l.sku, { price: l.price, quantity: l.quantity }])), at }); return { ok: true };
  }
  /** Everything a shop may know. The person's name comes only to the shop they choose; the others learn only that it ended. */
  shopView(id: string, shop: string, at: number): { items: { sku: string; quantity: number }[]; ends: number; mine: { sku: string; price: number; quantity: number }[]; state: "open" | "chosen" | "ended"; person: string | null } | null {
    const r = this.all.get(id); if (!r || !r.shops.includes(shop)) return null;
    return { items: r.items.map((i) => ({ ...i })), ends: r.ends, mine: [...(r.offers.get(shop)?.lines ?? [])].map(([sku, l]) => ({ sku, ...l })), state: r.chosen === shop ? "chosen" : r.chosen !== null || at >= r.ends ? "ended" : "open", person: r.chosen === shop ? r.by : null };
  }
  /** Side by side, item by item, for the person who asked: what is missing says so, and only full offers are called the cheapest whole. */
  compare(id: string, who: string): { offers: { shop: string; total: number; whole: boolean; missing: { sku: string; quantity: number }[] }[]; best: { sku: string; shop: string | null; price: number | null }[]; cheapestWhole: string | null } | null {
    const r = this.all.get(id); if (!r || r.by !== who) return null;
    const offers = [...r.offers.values()].map((o) => { const missing = r.items.map((i) => ({ sku: i.sku, quantity: i.quantity - (o.lines.get(i.sku)?.quantity ?? 0) })).filter((m) => m.quantity > 0); return { shop: o.shop, total: [...o.lines.values()].reduce((s, l) => s + l.price * l.quantity, 0), whole: !missing.length, missing }; })
      .sort((a, b) => Number(b.whole) - Number(a.whole) || a.missing.length - b.missing.length || a.total - b.total || (a.shop < b.shop ? -1 : 1));
    const best = r.items.map((i) => { let b: { sku: string; shop: string | null; price: number | null } = { sku: i.sku, shop: null, price: null }; for (const o of [...r.offers.values()].sort((x, y) => (x.shop < y.shop ? -1 : 1))) { const l = o.lines.get(i.sku); if (l && l.quantity === i.quantity && (b.price === null || l.price < b.price)) b = { sku: i.sku, shop: o.shop, price: l.price }; } return b; });
    return { offers, best, cheapestWhole: offers.find((o) => o.whole)?.shop ?? null };
  }
  choose(id: string, who: string, shop: string): CwRes { const r = this.all.get(id); if (!r || r.by !== who) return { ok: false, why: "missing" }; if (r.chosen !== null) return { ok: false, why: "chosen" }; if (!r.offers.has(shop)) return { ok: false, why: "offer" }; r.chosen = shop; return { ok: true }; }
}

export type DeRefundStep = (typeof DE.refund_steps)[number];
export interface DeRefund { id: string; asked: number; currency: string; steps: { step: DeRefundStep; at: number; amount: number }[]; returned: number; refused: number; seen: Set<string> }
/** The refund in the chat is a mirror of the payment partner's record: a step shows only when the partner says so, once for each notice, in the partner's own order. */
export class RefundMirror {
  all = new Map<string, DeRefund>();
  ask(id: string, amount: number, currency: string, at: number): CwRes { if (this.all.has(id)) return { ok: true, id }; if (!Number.isInteger(amount) || amount <= 0) return { ok: false, why: "number" }; this.all.set(id, { id, asked: amount, currency, steps: [{ step: "asked", at, amount }], returned: 0, refused: 0, seen: new Set() }); return { ok: true, id }; }
  partner(id: string, notice: { ref: string; step: Exclude<DeRefundStep, "asked">; amount: number; at: number }): CwRes {
    const r = this.all.get(id); if (!r) return { ok: false, why: "missing" }; if (r.seen.has(notice.ref)) return { ok: true };
    const ends = notice.step === "returned" || notice.step === "refused"; if (!Number.isInteger(notice.amount) || notice.amount < 0 || (ends && r.returned + r.refused + notice.amount > r.asked)) return { ok: false, why: "amount" };   // never more than was asked: a person looks at it
    r.seen.add(notice.ref); r.steps.push({ step: notice.step, at: notice.at, amount: notice.amount }); r.steps.sort((a, b) => a.at - b.at || DE.refund_steps.indexOf(a.step) - DE.refund_steps.indexOf(b.step));
    if (notice.step === "returned") r.returned += notice.amount; if (notice.step === "refused") r.refused += notice.amount; return { ok: true };
  }
  state(id: string): "asked" | "with_partner" | "part_returned" | "returned" | "refused" { const r = this.all.get(id)!; if (r.returned === r.asked) return "returned"; if (r.refused === r.asked) return "refused"; return r.returned ? "part_returned" : r.steps.length > 1 ? "with_partner" : "asked"; }
  /** May anyone, a person or the assistant, say that this much has been returned? */
  maySayReturned(id: string, amount: number): boolean { const r = this.all.get(id); return !!r && amount > 0 && amount <= r.returned; }
  totals(): Record<string, { asked: number; returned: number; refused: number; waiting: number }> { const o: Record<string, { asked: number; returned: number; refused: number; waiting: number }> = {}; for (const r of this.all.values()) { const t = (o[r.currency] ??= { asked: 0, returned: 0, refused: 0, waiting: 0 }); t.asked += r.asked; t.returned += r.returned; t.refused += r.refused; t.waiting += r.asked - r.returned - r.refused; } return o; }
}

/** One step a door can take. check looks and changes nothing; do is carried out once for each key and says what it proved; undo puts it back. */
export interface DeDoor { check(args: Record<string, unknown>): { ok: boolean; why?: string; cents: number; effect: string }; do(key: string, args: Record<string, unknown>): { ok: boolean; proof?: string; why?: string }; undo?(key: string): boolean }
export interface DeStep { door: string; args: Record<string, unknown>; effect: string; cents: number; state: "waiting" | "yes" | "done" | "refused" | "failed" | "undone"; proof: string }
export interface DePlan { id: string; by: string; request: string; steps: DeStep[]; total: number; most: number | null; at: number; state: "open" | "done" | "stopped"; why: string }
/** "Say it and it is done." A plan is shown whole with its price; each real change has its own yes, asked once; a price that moved asks
 *  again; every step that is done has its proof, and nothing runs twice. A step that fails stops the rest and says what stands. */
export class Plans {
  all = new Map<string, DePlan>(); private n = 0;
  constructor(private doors: Record<string, DeDoor>, private limits: { doors: readonly string[]; most: number | null } | null = null) {}
  make(by: string, request: string, steps: readonly { door: string; args: Record<string, unknown> }[], most: number | null, at: number): CwRes & { plan?: DePlan } {
    if (!steps.length || steps.length > DE.plan_steps_max) return { ok: false, why: "steps" }; const out: DeStep[] = [];
    for (const s of steps) { const d = this.doors[s.door]; if (!d || (this.limits && !this.limits.doors.includes(s.door))) return { ok: false, why: "not_allowed" }; const c = d.check(s.args); if (!c.ok) return { ok: false, why: c.why ?? "cannot" }; out.push({ door: s.door, args: { ...s.args }, effect: c.effect, cents: c.cents, state: "waiting", proof: "" }); }
    const total = out.reduce((s, x) => s + x.cents, 0); if (most !== null && total > most) return { ok: false, why: "too_much" }; if (this.limits?.most != null && total > this.limits.most) return { ok: false, why: "owner_limit" };
    const p: DePlan = { id: `pl-${++this.n}`, by, request, steps: out, total, most, at, state: "open", why: "" }; this.all.set(p.id, p); return { ok: true, id: p.id, plan: p };
  }
  /** Only the person's own yes, given on the plan's step. */
  yes(id: string, who: string, step: number): CwRes { const p = this.all.get(id), s = p?.steps[step]; if (!p || !s || p.state !== "open") return { ok: false, why: "missing" }; if (who !== p.by) return { ok: false, why: "not_yours" }; if (s.state === "waiting") s.state = "yes"; return { ok: true }; }
  /** Runs once every step has its yes. Everything is looked at again first: if anything changed, nothing runs and only what changed is asked again. */
  run(id: string, at: number): CwRes & { changed?: number[] } {
    const p = this.all.get(id); if (!p) return { ok: false, why: "missing" }; if (p.state === "done") return { ok: true }; if (p.state === "stopped") return { ok: false, why: p.why };
    if (p.steps.some((s) => s.state === "waiting")) return { ok: false, why: "yes" }; if (at - p.at > DE.plan_minutes) { for (const s of p.steps) s.state = "waiting"; p.at = at; return { ok: false, why: "too_old" }; }
    const changed: number[] = []; p.steps.forEach((s, i) => { const c = this.doors[s.door]!.check(s.args); if (!c.ok || c.cents !== s.cents || c.effect !== s.effect) { changed.push(i); s.state = "waiting"; if (c.ok) { s.cents = c.cents; s.effect = c.effect; } } });
    p.total = p.steps.reduce((s, x) => s + x.cents, 0); if (p.most !== null && p.total > p.most) { p.state = "stopped"; p.why = "too_much"; return { ok: false, why: "too_much" }; } if (changed.length) return { ok: false, why: "changed", changed };
    for (const [i, s] of p.steps.entries()) {
      const r = this.doors[s.door]!.do(`${p.id}:${i}`, s.args); if (r.ok && r.proof) { s.state = "done"; s.proof = r.proof; continue; }
      s.state = "failed"; for (let j = i - 1; j >= 0; j--) if (this.doors[p.steps[j]!.door]!.undo?.(`${p.id}:${j}`)) p.steps[j]!.state = "undone";
      p.state = "stopped"; p.why = r.why ?? "failed"; return { ok: false, why: p.why };
    }
    p.state = "done"; return { ok: true };
  }
}

/** A bill in parts that add up exactly; the first people carry the odd cents. */
export function splitBill(total: number, people: readonly string[]): { person: string; part: number }[] | null {
  const p = [...new Set(people)]; if (!Number.isInteger(total) || total < 0 || !p.length || p.length > DE.split_people_max) return null;
  const base = Math.floor(total / p.length), over = total - base * p.length; return p.map((person, i) => ({ person, part: base + (i < over ? 1 : 0) }));
}
export interface DeCard { record: string; kind: string; step: string; at: number; version: number; amount: number | null; currency: string }
export type DeAftercare = (typeof DE.aftercare)[number];
/** The living cards and the small helpers of one chat. */
export class ChatCards {
  cards = new Map<string, DeCard>(); reminders: { id: string; person: string; message: string; at: number; done: boolean }[] = []; care: { id: string; record: string; kind: DeAftercare; receipt: string; at: number }[] = []; private n = 0;
  /** One card for each record: news about it changes the card, never adds a message; old news arriving late changes nothing. */
  card(c: DeCard): "new" | "changed" | "old" { const had = this.cards.get(c.record); if (had && c.version <= had.version) return "old"; this.cards.set(c.record, { ...c }); return had ? "changed" : "new"; }
  /** Order again: the same things at today's prices, shown first; what is no longer sold says so. */
  again(lines: readonly { sku: string; quantity: number; price: number }[], stock: DeStock): { lines: { sku: string; quantity: number; then: number; now: number }[]; gone: string[]; total: number } {
    const have = lines.filter((l) => stock.price(l.sku) !== null).map((l) => ({ sku: l.sku, quantity: l.quantity, then: l.price, now: stock.price(l.sku)! })); return { lines: have, gone: lines.filter((l) => stock.price(l.sku) === null).map((l) => l.sku), total: have.reduce((s, l) => s + l.now * l.quantity, 0) };
  }
  /** A return, a repair or a guarantee starts from the order's own card, with its receipt already attached. */
  aftercare(record: string, kind: DeAftercare, receipt: string, at: number): CwRes { if (!this.cards.has(record)) return { ok: false, why: "record" }; if (!receipt) return { ok: false, why: "receipt" }; if (this.care.some((x) => x.record === record && x.kind === kind)) return { ok: false, why: "exists" }; const id = `ac-${++this.n}`; this.care.push({ id, record, kind, receipt, at }); return { ok: true, id }; }
  remind(person: string, message: string, when: number, at: number): CwRes { if (when <= at) return { ok: false, why: "time" }; const id = `rm-${++this.n}`; this.reminders.push({ id, person, message, at: when, done: false }); return { ok: true, id }; }
  /** Each reminder comes once. */
  due(at: number): { person: string; message: string }[] { const d = this.reminders.filter((r) => !r.done && r.at <= at); for (const r of d) r.done = true; return d.map((r) => ({ person: r.person, message: r.message })); }
  /** A gift: the receiver chooses size, colour and place and never sees a price; the buyer sees what is paid and never the address. */
  gift(g: { what: string; choices: Record<string, string[]>; price: number; currency: string }, picked: Record<string, string>, place: string): { ok: boolean; receiver: { what: string; choices: Record<string, string[]> }; buyer: { what: string; price: number; currency: string; ready: boolean } } {
    const ok = !!place.trim() && Object.entries(g.choices).every(([k, v]) => v.includes(picked[k] ?? "")); return { ok, receiver: { what: g.what, choices: g.choices }, buyer: { what: g.what, price: g.price, currency: g.currency, ready: ok } };
  }
}
/** Catch me up: what was missed, from the real messages only: how many, the questions still open, the cards that moved, each with its message. */
export function catchUp(msgs: readonly { id: string; fromMe: boolean; text: string; at: number; card?: string }[], since: number): { count: number; questions: string[]; cards: string[]; first: string | null } {
  const m = msgs.filter((x) => x.at > since && !x.fromMe); return { count: m.length, questions: m.filter((x) => /[?？؟፧]\s*$/u.test(x.text.trim()) && !msgs.some((y) => y.fromMe && y.at > x.at)).map((x) => x.id), cards: [...new Set(m.flatMap((x) => (x.card ? [x.card] : [])))], first: m[0]?.id ?? null };
}
