/** Selling courses on the Storefront (build section 7, blueprint 78.8; rules in catalog/academy.v1.json market). A course is looked at by a
 *  person at LynkOmni who does not sell it before it goes on sale; the buyer sees a free preview, the full price and the money-back
 *  rule first; a payment or a refund counts only on the provider's answer, written by the cloud alone, and paid but not opened is
 *  owed back in full; seats, gifts and sponsored places open for one person each, once. Money is whole minor units; LynkOmni's
 *  share is the seller's Storefront plan's and goes back with a refund. The academy that opens the course is a door handed in. */
import type { SaverDoor } from "./saverdoor.js";
import { ACADEMY_RULES, ACADEMY_SHARE_BPS } from "./academy.generated.js";
import { acPrint, acTidy } from "./academy.js";
import type { AcRes } from "./academylive.js";
import { dayNumber, fromDayNumber } from "./books.js";

const ASH = ACADEMY_RULES.market;
export type AsState = (typeof ASH.states)[number];
export type AsReason = (typeof ASH.refuse_reasons)[number];
export interface AsOffer { id: string; seller: string; course: string; title: string; about: string; currency: string; price: number; previews: number; words: boolean; rights: boolean; adult: boolean; state: AsState; refused: AsReason[]; checked: string | null; refundDays: number }
export type AsPay = "waiting" | "paid" | "failed" | "refund_due" | "refunded";
export interface AsOrder { id: string; offer: string; buyer: string; kind: "self" | "seats" | "gift" | "sponsor"; places: number; amount: number; currency: string; share: number; day: string; state: AsPay; ref: string | null; opened: { person: string; day: string }[]; codes: { digest: string; person: string | null; until: string }[]; why: string;
  /** The list price of one place, the places not given back, what LynkSaver took off, and the seller's rule of that day. */
  each: number; held: number; saved: number; rule: unknown }
export interface AsRating { offer: string; person: string; stars: number; words: string; day: string; shown: boolean }
/** The academy: opens a course for a person, and how much of it they have seen, in ten-thousandths. */
export interface AsDoor { open(person: string, course: string, day: string): AcRes; seen(person: string, course: string): number; close(person: string, course: string): void }
const asNo = (why: string): AcRes => ({ ok: false, why });

export class LiveCourseShop {
  offers: AsOffer[] = []; orders: AsOrder[] = []; ratings: AsRating[] = []; private n = 0;
  constructor(public door: AsDoor, public plan: keyof typeof ACADEMY_SHARE_BPS = "free", public capMinor: number | null = null) {}
  /** Each seller's own LynkSaver rule on several courses, as a door (ts/src/saverdoor.ts, area lynkacademy.courses). */
  saver: ((seller: string) => SaverDoor | null) | null = null;
  /** The courses and seats one buyer took from one seller in this month and still has. */
  private month(buyer: string, seller: string, currency: string, day: string): AsOrder[] { return this.orders.filter((x) => x.buyer === buyer && x.currency === currency && x.day.slice(0, 7) === day.slice(0, 7) && x.held > 0 && ["paid", "refund_due", "refunded"].includes(x.state) && (x.kind === "self" || x.kind === "seats") && this.offer(x.offer)!.seller === seller); }
  private things(of: readonly AsOrder[]): { id: string; price: number }[] { return of.flatMap((x) => Array.from({ length: x.held }, (_, i) => ({ id: `${x.id}:${i}`, price: x.each }))); }
  /** What these places cost now, counted with what the buyer already took this month: the price of all together less the price of what they have. */
  price(buyer: string, id: string, day: string, kind: AsOrder["kind"] = "self", places = 1): { amount: number; saved: number; count: number; percent: number; rule: unknown } {
    const f = this.offer(id)!, list = f.price * places, plain = { amount: list, saved: 0, count: 0, percent: 0, rule: null }; const door = this.saver?.(f.seller); if (!door || !list || (kind !== "self" && kind !== "seats")) return plain;
    const had = this.things(this.month(buyer, f.seller, f.currency, day)), all = door.today(day, [...had, ...Array.from({ length: places }, (_, i) => ({ id: `new:${i}`, price: f.price }))]); if (!all) return plain;
    const amount = Math.min(list, all.pay - door.under(all.rule, had)); return amount < list ? { amount, saved: list - amount, count: all.count, percent: Math.floor(((list - amount) * 100) / list), rule: all.rule } : plain;
  }
  private id(p: string): string { this.n += 1; return `${p}-${this.n}`; }
  offer(id: string): AsOffer | undefined { return this.offers.find((o) => o.id === id); }
  order(id: string): AsOrder | undefined { return this.orders.find((o) => o.id === id); }
  /** LynkOmni's share of a sale, whole minor units, half up, never above the highest plan's cap where the provider gives it. */
  share(amount: number): number { const s = Math.floor((amount * ACADEMY_SHARE_BPS[this.plan] + 5000) / 10000); return this.plan === "max" && this.capMinor !== null ? Math.min(s, this.capMinor) : s; }

  list(seller: string, o: { course: string; title: string; about: string; currency: string; price: number; previews: number; words: boolean; rights: boolean; adult?: boolean; refundDays?: number }): AcRes {
    if (!Number.isInteger(o.price) || o.price < 0) return asNo("price"); if ((o.refundDays ?? ASH.refund_days) < ASH.refund_days) return asNo("refund");
    const id = this.id("offer"); this.offers.push({ adult: false, refundDays: ASH.refund_days, ...o, id, seller, state: "draft", refused: [], checked: null }); return { ok: true, id };
  }
  /** What the seller can already see is missing, all at once. */
  missing(id: string): (typeof ASH.review)[number][] {
    const o = this.offer(id)!, out: (typeof ASH.review)[number][] = []; if (o.previews < ASH.preview_least) out.push("preview"); if (!o.words) out.push("words"); if (!o.rights) out.push("rights"); if (o.adult) out.push("adult");
    const said = acTidy(`${o.title} ${o.about}`); if (ASH.claims_refused.some((c) => said.includes(c))) out.push("claims"); return out;
  }
  submit(seller: string, id: string): AcRes { const o = this.offer(id); if (!o || o.seller !== seller) return asNo("offer"); if (o.state !== "draft") return asNo("state"); if (this.missing(id).length) return asNo("problems"); o.state = "review"; o.refused = []; return { ok: true, id }; }
  /** A person at LynkOmni says yes, or no with every reason. */
  review(staff: string, id: string, reasons: readonly AsReason[]): AcRes { const o = this.offer(id); if (!o || o.state !== "review") return asNo("state"); if (staff === o.seller) return asNo("own"); o.checked = staff; o.refused = [...reasons]; o.state = reasons.length ? "draft" : "on_sale"; return { ok: true, id }; }
  /** Changing what a buyer reads puts the offer back to be looked at; a new price does not, and never changes an order already made. */
  edit(seller: string, id: string, x: Partial<Pick<AsOffer, "title" | "about" | "price">>): AcRes { const o = this.offer(id); if (!o || o.seller !== seller) return asNo("offer"); if (x.price !== undefined && (!Number.isInteger(x.price) || x.price < 0)) return asNo("price"); const words = (x.title !== undefined && x.title !== o.title) || (x.about !== undefined && x.about !== o.about); Object.assign(o, x); if (words && o.state === "on_sale") o.state = "draft"; return { ok: true, id }; }
  stop(seller: string, id: string): AcRes { const o = this.offer(id); if (!o || o.seller !== seller) return asNo("offer"); o.state = "stopped"; return { ok: true, id }; }

  /** An order for oneself, for seats, as a gift or for sponsored places. saw: the total the buyer was shown; another total is asked again, never charged. */
  buy(buyer: string, id: string, saw: number, day: string, o: { kind?: AsOrder["kind"]; places?: number; codes?: readonly string[] } = {}): AcRes {
    const f = this.offer(id); if (!f || f.state !== "on_sale") return asNo("state"); const kind = o.kind ?? "self", places = kind === "self" || kind === "gift" ? 1 : o.places ?? 1; if (!Number.isInteger(places) || places < 1) return asNo("places");
    const now = this.price(buyer, id, day, kind, places); if (now.amount !== saw) return asNo("price_changed");
    if (kind === "self" && this.orders.some((x) => x.offer === id && x.kind === "self" && x.buyer === buyer && (x.state === "paid" || x.state === "waiting"))) return asNo("have");
    if (kind === "gift" || kind === "sponsor") { if ((o.codes?.length ?? 0) !== places || new Set(o.codes).size !== places) return asNo("codes"); }
    const x: AsOrder = { id: this.id("order"), offer: id, buyer, kind, places, amount: saw, currency: f.currency, share: this.share(saw), day, state: "waiting", ref: null, opened: [], codes: (o.codes ?? []).map((c) => ({ digest: acPrint("gift", c), person: null, until: fromDayNumber(dayNumber(day) + ASH.gift_days) })), why: "", each: f.price, held: places, saved: now.saved, rule: now.rule };
    this.orders.push(x); if (saw === 0) this.answer(x.id, true, "free", day); return { ok: true, id: x.id };
  }
  /** The provider's answer, written by the cloud alone; the same answer twice changes nothing. Money that came for a course that cannot open is owed back in full. */
  answer(id: string, paid: boolean, ref: string, day: string): AsPay | null {
    const x = this.order(id); if (!x) return null; if (x.state !== "waiting" && !(x.state === "failed" && paid)) return x.state;
    x.ref = ref; if (!paid) { x.state = "failed"; return x.state; } x.state = "paid";
    if (x.kind === "self") { const r = this.open(x, x.buyer, day); if (!r.ok) { x.state = x.amount ? "refund_due" : "failed"; x.why = r.why ?? ""; x.held = 0; } }
    if (x.state === "paid") this.tellSaver("paid", x, x.amount, day);
    return x.state;
  }
  private tellSaver(what: "paid" | "back", x: AsOrder, pays: number, day: string): void {
    const o = this.offer(x.offer)!, door = this.saver?.(o.seller); if (!door?.tell || !x.each || (x.kind !== "self" && x.kind !== "seats")) return;
    door.tell({ what, ref: x.id, rest: this.month(x.buyer, o.seller, x.currency, x.day).filter((y) => y !== x).map((y) => y.id), things: this.things([x]), pays, saver: x.saved > 0, day, cash: false });
  }
  private open(x: AsOrder, person: string, day: string): AcRes { const r = this.door.open(person, this.offer(x.offer)!.course, day); if (r.ok) x.opened.push({ person, day }); return r; }
  /** A seat an organisation bought is given to one of its people, once each and never more than it bought. */
  giveSeat(buyer: string, id: string, person: string, day: string): AcRes { const x = this.order(id); if (!x || x.buyer !== buyer || x.kind !== "seats" || x.state !== "paid") return asNo("state"); if (x.opened.some((p) => p.person === person)) return { ok: true, id }; if (x.opened.length >= x.places) return asNo("places"); return this.open(x, person, day); }
  /** A gift or a sponsored place is opened with its code, by one person, before its last day. */
  useCode(person: string, code: string, day: string): AcRes {
    const d = acPrint("gift", code), x = this.orders.find((o) => o.codes.some((c) => c.digest === d)), c = x?.codes.find((y) => y.digest === d); if (!x || !c || x.state !== "paid") return asNo("code"); if (c.person === person) return { ok: true, id: x.id }; if (c.person) return asNo("used"); if (day > c.until) return asNo("ended");
    if (x.kind === "sponsor" && x.opened.some((p) => p.person === person)) return asNo("have"); const r = this.open(x, person, day); if (r.ok) c.person = person; return r.ok ? { ok: true, id: x.id } : r;
  }
  /** What a buyer may still have back: everything inside the refund days while most of the course is unseen; for seats and codes, those nobody opened. */
  back(id: string, day: string): number {
    const x = this.order(id); if (!x || x.state !== "paid") return 0; const o = this.offer(x.offer)!; if (dayNumber(day) - dayNumber(x.day) > o.refundDays) return 0;
    const each = x.amount / x.places, kept = x.opened.filter((p) => x.kind !== "self" || this.door.seen(p.person, o.course) > ASH.refund_most_bp).length; if (kept >= x.places) return 0;
    const of = this.month(x.buyer, o.seller, x.currency, x.day), rule = of.filter((y) => y.rule).pop()?.rule; const door = this.saver?.(o.seller); if (!door || !rule || !of.includes(x)) return each * (x.places - kept);
    const now = door.under(rule, this.things(of)), after = door.under(rule, this.things(of.map((y) => (y === x ? { ...y, held: kept } : y)))); return now - after;          // with LynkSaver: what all cost, less the price of what is kept; it may come from an earlier payment of the same month
  }
  askBack(buyer: string, id: string, day: string): AcRes { const x = this.order(id); if (!x || x.buyer !== buyer) return asNo("state"); const m = this.back(id, day); if (!m) return asNo("too_late"); const kept = x.kind === "self" ? 0 : x.opened.length; x.state = "refund_due"; x.why = String(m); x.held = kept; this.tellSaver("back", x, m, day); if (x.kind === "self") for (const p of x.opened) this.door.close(p.person, this.offer(x.offer)!.course); x.codes = x.codes.filter((c) => c.person); return { ok: true, id }; }
  /** The provider says the money went back. LynkOmni's share goes back with it, in the same proportion, never less. */
  refunded(id: string): { amount: number; share: number } | null { const x = this.order(id); if (!x || x.state !== "refund_due") return null; const amount = /^\d+$/.test(x.why) ? Number(x.why) : x.amount, share = x.amount ? Math.ceil((x.share * amount) / x.amount) : 0; x.state = "refunded"; return { amount, share }; }

  /** One rating from somebody who learned from it; asking again changes theirs. A seller can never remove one: only LynkOmni hides words that break the rules, and the stars still count. */
  rate(person: string, id: string, stars: number, words: string, day: string): AcRes { const o = this.offer(id); if (!o || person === o.seller) return asNo("own"); if (!Number.isInteger(stars) || stars < 1 || stars > 5) return asNo("stars"); if (!this.orders.some((x) => x.offer === id && x.opened.some((p) => p.person === person)) || this.door.seen(person, o.course) < ASH.rate_after_bp) return asNo("not_learned"); const r = this.ratings.find((x) => x.offer === id && x.person === person); if (r) Object.assign(r, { stars, words, day }); else this.ratings.push({ offer: id, person, stars, words, day, shown: true }); return { ok: true }; }
  hide(staff: string, id: string, person: string): AcRes { const o = this.offer(id), r = this.ratings.find((x) => x.offer === id && x.person === person); if (!o || !r) return asNo("state"); if (staff === o.seller) return asNo("own"); r.shown = false; return { ok: true }; }
  /** The average in tenths, rounded down, and only from enough people. */
  stars(id: string): { n: number; tenths: number | null } { const r = this.ratings.filter((x) => x.offer === id); return { n: r.length, tenths: r.length < ASH.ratings_shown_from ? null : Math.floor((r.reduce((n, x) => n + x.stars, 0) * 10) / r.length) }; }
  /** What the seller earned, currency by currency: sold, given back, LynkOmni's share and what is left. Never two currencies added together. */
  earned(seller: string): { currency: string; sold: number; back: number; share: number; left: number }[] {
    const m = new Map<string, { currency: string; sold: number; back: number; share: number; left: number }>();
    for (const x of this.orders) { if (this.offer(x.offer)!.seller !== seller || !["paid", "refund_due", "refunded"].includes(x.state)) continue; const r = m.get(x.currency) ?? { currency: x.currency, sold: 0, back: 0, share: 0, left: 0 }, b = x.state === "paid" ? 0 : /^\d+$/.test(x.why) ? Number(x.why) : x.amount, s = x.share - (x.amount ? Math.ceil((x.share * b) / x.amount) : 0); r.sold += x.amount; r.back += b; r.share += s; r.left += x.amount - b - s; m.set(x.currency, r); }
    return [...m.values()].sort((a, b) => (a.currency < b.currency ? -1 : 1));
  }
}
