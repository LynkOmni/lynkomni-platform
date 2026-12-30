/** Selling courses on the Storefront (build section 7, blueprint 78.8; rules in catalog/academy.v1.json market). A course is looked at by a
 *  person at LynkOmni who does not sell it before it goes on sale; the buyer sees a free preview, the full price and the money-back
 *  rule first; a payment or a refund counts only on the provider's answer, written by the cloud alone, and paid but not opened is
 *  owed back in full; seats, gifts and sponsored places open for one person each, once. Money is whole minor units; LynkOmni's
 *  share is the seller's Storefront plan's and goes back with a refund. The academy that opens the course is a door handed in. */
import { ACADEMY_RULES, ACADEMY_SHARE_BPS } from "./academy.generated.js";
import { acPrint, acTidy } from "./academy.js";
import type { AcRes } from "./academylive.js";
import { dayNumber, fromDayNumber } from "./books.js";

const ASH = ACADEMY_RULES.market;
export type AsState = (typeof ASH.states)[number];
export type AsReason = (typeof ASH.refuse_reasons)[number];
export interface AsOffer { id: string; seller: string; course: string; title: string; about: string; currency: string; price: number; previews: number; words: boolean; rights: boolean; adult: boolean; state: AsState; refused: AsReason[]; checked: string | null; refundDays: number }
export type AsPay = "waiting" | "paid" | "failed" | "refund_due" | "refunded";
export interface AsOrder { id: string; offer: string; buyer: string; kind: "self" | "seats" | "gift" | "sponsor"; places: number; amount: number; currency: string; share: number; day: string; state: AsPay; ref: string | null; opened: { person: string; day: string }[]; codes: { digest: string; person: string | null; until: string }[]; why: string; /** The seller's code used for it. */ code?: string }
/** A seller's own code: a part off, in ten-thousandths, until its last day, for as many people as it says. */
export interface AsCode { offer: string; digest: string; bp: number; until: string; left: number }
export interface AsRating { offer: string; person: string; stars: number; words: string; day: string; shown: boolean }
/** The academy: opens a course for a person, and how much of it they have seen, in ten-thousandths. */
export interface AsDoor { open(person: string, course: string, day: string): AcRes; seen(person: string, course: string): number; close(person: string, course: string): void }
const asNo = (why: string): AcRes => ({ ok: false, why });

export class LiveCourseShop {
  offers: AsOffer[] = []; orders: AsOrder[] = []; ratings: AsRating[] = []; codes: AsCode[] = []; reports: { offer: string; person: string; why: string; day: string }[] = []; private n = 0;
  constructor(public door: AsDoor, public plan: keyof typeof ACADEMY_SHARE_BPS = "free", public capMinor: number | null = null) {}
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

  /** A code of the seller's own. The price others pay stays what it is. */
  addCode(seller: string, id: string, code: string, bp: number, until: string, left: number, day: string): AcRes {
    const o = this.offer(id), c = code.trim().toUpperCase(), K = ASH.codes; if (!o || o.seller !== seller) return asNo("offer"); if (!/^[A-Z0-9]+$/.test(c) || c.length < K.letters[0]! || c.length > K.letters[1]!) return asNo("code");
    if (!Number.isInteger(bp) || bp < K.least_bp || bp > K.most_bp || !Number.isInteger(left) || left < 1 || left > K.most_left || until < day || dayNumber(until) - dayNumber(day) > K.most_days) return asNo("limits");
    const digest = acPrint("code", id, c); if (this.codes.some((x) => x.digest === digest)) return asNo("same"); this.codes.push({ offer: id, digest, bp, until, left }); return { ok: true, id: digest };
  }
  /** What a typed code does on that day: how much comes off, or why it does not count. */
  codeFor(id: string, code: string, day: string): { bp: number } | { why: "unknown" | "over" | "used_up" } { const x = this.codes.find((y) => y.offer === id && y.digest === acPrint("code", id, code.trim().toUpperCase())); return !x ? { why: "unknown" } : day > x.until ? { why: "over" } : x.left < 1 ? { why: "used_up" } : { bp: x.bp }; }
  /** The full amount: the price for each place less the code's part, rounded down for the buyer. */
  total(id: string, places: number, code: string, day: string): { full: number; off: number; pay: number } { const o = this.offer(id)!, full = o.price * places, c = code ? this.codeFor(id, code, day) : null, off = c && "bp" in c ? Math.ceil((o.price * c.bp) / 10000) * places : 0; return { full, off, pay: full - off }; }
  /** Once for each person; a person at LynkOmni looks, and the seller is never told who. */
  report(person: string, id: string, why: string, day: string): AcRes { const o = this.offer(id); if (!o || o.seller === person) return asNo("own"); if (this.reports.some((x) => x.offer === id && x.person === person)) return asNo("same"); this.reports.push({ offer: id, person, why, day }); return { ok: true, id }; }

  /** An order for oneself, for seats, as a gift or for sponsored places. saw: the total the buyer was shown; another total is asked again, never charged. */
  buy(buyer: string, id: string, saw: number, day: string, o: { kind?: AsOrder["kind"]; places?: number; codes?: readonly string[]; /** The seller's own code. */ code?: string } = {}): AcRes {
    const f = this.offer(id); if (!f || f.state !== "on_sale") return asNo("state"); const kind = o.kind ?? "self", places = kind === "self" || kind === "gift" ? 1 : o.places ?? 1; if (!Number.isInteger(places) || places < 1 || places > ASH.most_places) return asNo("places");
    if (this.total(id, places, o.code ?? "", day).pay !== saw) return asNo("price_changed");
    if (kind === "self" && this.orders.some((x) => x.offer === id && x.kind === "self" && x.buyer === buyer && (x.state === "paid" || x.state === "waiting"))) return asNo("have");
    if (kind === "gift" || kind === "sponsor") { if ((o.codes?.length ?? 0) !== places || new Set(o.codes).size !== places) return asNo("codes"); }
    const x: AsOrder = { id: this.id("order"), offer: id, buyer, kind, places, amount: saw, currency: f.currency, share: this.share(saw), day, state: "waiting", ref: null, opened: [], codes: (o.codes ?? []).map((c) => ({ digest: acPrint("gift", c), person: null, until: fromDayNumber(dayNumber(day) + ASH.gift_days) })), why: "", ...(o.code && this.total(id, places, o.code, day).off ? { code: acPrint("code", id, o.code.trim().toUpperCase()) } : {}) };
    this.orders.push(x); if (saw === 0) this.answer(x.id, true, "free", day); return { ok: true, id: x.id };
  }
  /** The provider's answer, written by the cloud alone; the same answer twice changes nothing. Money that came for a course that cannot open is owed back in full. */
  answer(id: string, paid: boolean, ref: string, day: string): AsPay | null {
    const x = this.order(id); if (!x) return null; if (x.state !== "waiting" && !(x.state === "failed" && paid)) return x.state;
    x.ref = ref; if (!paid) { x.state = "failed"; return x.state; } x.state = "paid"; const own = x.code ? this.codes.find((y) => y.digest === x.code) : undefined; if (own && own.left > 0) own.left--;
    if (x.kind === "self") { const r = this.open(x, x.buyer, day); if (!r.ok) { x.state = x.amount ? "refund_due" : "failed"; x.why = r.why ?? ""; } }
    return x.state;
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
    const each = x.amount / x.places, kept = x.opened.filter((p) => x.kind !== "self" || this.door.seen(p.person, o.course) > ASH.refund_most_bp).length; return each * (x.places - kept);
  }
  askBack(buyer: string, id: string, day: string): AcRes { const x = this.order(id); if (!x || x.buyer !== buyer) return asNo("state"); const m = this.back(id, day); if (!m) return asNo("too_late"); x.state = "refund_due"; x.why = String(m); if (x.kind === "self") for (const p of x.opened) this.door.close(p.person, this.offer(x.offer)!.course); x.codes = x.codes.filter((c) => c.person); return { ok: true, id }; }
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
