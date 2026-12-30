/** LynkBooking's customer page on the live bookings, to try without a server (section 8): a practice cloud inside the page. It answers the calls of services/bookings.py with the same engine
 *  (ts/src/booklive.ts; contract/vectors/booking-door.v1.json holds page and cloud to the same answers), takes a moment like a real connection, and throws when there is none. Everything on the page
 *  is the page of a real business: ts/src/bookcust.ts with ts/src/bookcloud.ts. Nothing here is real and nothing leaves the device. */
import { BookCloud } from "./bookcloud.js";
import type { BdAnswer, BdHost, BdKeep, BdRoom } from "./bookcloud.js";
import { LiveFind } from "./bookfind.js";
import type { BfListing } from "./bookfind.js";
import { LiveBooking } from "./booklive.js";
import type { Bk, BkAsk } from "./booklive.js";
import type { HtTax } from "./hotellive.js";
import type { LiveBookingPlus } from "./bookplus.js";

/** Each business of the sample town is one of its own, by its handle; a full stop would end its name in an id. */
const prOf = (l: BfListing): string => l.handle.replace(/\./g, "-");
export interface PrHost { me: string; /** The business of the sample, who answers a message after a moment, and what it says. */ by: string; hello: () => string; now: () => number; online: () => boolean; /** The sandbox partner says no. */ fails: () => boolean; code: () => string; digest: (x: string) => string; plus: LiveBookingPlus; /** What a town asks of a stay. */ taxes?: readonly HtTax[]; listings: readonly BfListing[]; /** The way to a room, in words, and its name. */ rooms: (b: Bk) => BdRoom[]; /** What a stay asks to keep free on the card. */ keep: (service: string) => number; page: BdHost; /** What the cloud heard and said, for the list beside the phone. */ heard: (op: string, ok: boolean) => void }

export class PracticeCloud {
  readonly C: BookCloud; private came = new Map<string, { as: string; parts: Record<string, number> }>(); readonly F: LiveFind; private copy: LiveBooking; private read = new Map<string, number>(); private doors = new Map<string, NonNullable<BdRoom["key"]>>(); private keeps = new Map<string, NonNullable<BdKeep["now"]>>(); private once = new Map<string, string>(); private parts = new Map<string, { who: string; amount: number; paid: boolean }[]>(); private holds = new Map<string, string>(); private rated = new Set<string>();
  constructor(private E: LiveBooking, private h: PrHost) {
    this.copy = new LiveBooking([], h.now, { code: () => "", digest: (x) => x }); this.F = new LiveFind(this.copy);
    this.C = new BookCloud(async (m, op, a) => { await new Promise((r) => setTimeout(r, op === "look" || op === "mine" ? 150 : 450)); if (!h.online()) throw new Error("offline"); const r = this.answer(m, op, a); if (op !== "look" && op !== "mine" && op !== "said") h.heard(op, r.ok); return structuredClone(r); }, h.page, this.copy);
  }
  private mine(id: unknown): Bk { const b = this.E.get(String(id)); if (!b || b.customer !== this.h.me) throw new Error("offline"); return b; }
  private answer(m: string, op: string, a: Record<string, unknown>): BdAnswer {
    const E = this.E, P = this.h.plus, me = this.h.me, t = this.h.now(), ask = a["ask"] as BkAsk, svc = String(a["service"] ?? ""), L = this.h.listings.filter((l) => l.source === "direct"), here = new Set(L.filter((l) => prOf(l) === m).map((l) => l.service));
    if (op === "shelf") return { ok: true, more: false, rows: L.filter((l) => !a["svc"] || l.svc === a["svc"]).map((l) => ({ listing: `${prOf(l)}/${l.id}`, business: prOf(l), service: l.service, svc: l.svc, needs: l.needs, name: l.name, handle: l.handle, what: l.name, stars: l.stars, ...(l.at ? { at: l.at } : {}) })) };
    if (op === "look") {
      const theirs = E.bookings.filter((b) => b.customer !== me && ["held", "asked", "confirmed", "checked_in"].includes(b.state) && b.to > t), S = E.services.filter((s) => here.has(s.id)), used = new Set(S.flatMap((s) => s.needs.flat())), by = <T>(m: ReadonlyMap<string, T>): Record<string, T> => Object.fromEntries(m), stars = Object.fromEntries(S.map((s) => [s.id, P.stars(s.id)]));
      return { ok: true, places: E.places, units: E.units.filter((u) => used.has(u.id)), services: S, sessions: E.sessions.filter((x) => here.has(x.service) && x.from > t).map((x) => { const on = theirs.filter((b) => b.session === x.id); return { ...x, taken: on.reduce((n, b) => n + b.guests, 0), gone: on.flatMap((b) => b.seats) }; }), busy: theirs.flatMap((b) => b.units.filter((u) => used.has(u)).map((unit) => ({ unit, from: b.from, to: b.to }))), more: { rules: by(P.rules), last: by(P.last), forms: by(P.forms), stars, ...(L.some((l) => prOf(l) === m && ["hotel", "accommodation"].includes(l.svc)) && this.h.taxes ? { taxes: Object.fromEntries(E.places.map((p) => [p.id, this.h.taxes])) } : {}), passes: P.kinds.filter((k) => k.services.some((x) => here.has(x))), deposits: Object.fromEntries(S.map((s) => [s.id, this.h.keep(s.id)]).filter(([, n]) => n)) } };
    }
    if (op === "mine") return { ok: true, asks: [], passes: P.passes.filter((p) => p.customer === me && p.services.some((x) => here.has(x)) && p.paid && P.usesLeft(p.id) > 0).map((p) => ({ id: p.id, name: p.name, services: p.services, left: P.usesLeft(p.id), until: p.paid!.t + p.days * 86400 })), bookings: E.bookings.filter((b) => b.customer === me && here.has(b.service) && (b.state !== "released" || b.owed_back > 0)).map(({ customer: _c, digest: _d, ...b }) => ({ ...b, shared: b.state === "held" ? this.parts.get(b.id) ?? [] : [], reviewed: this.rated.has(b.id), talk: { list: P.talks.get(b.id)?.list ?? [], new: (P.talks.get(b.id)?.list ?? []).filter((x) => x.from === "desk").length - (this.read.get(b.id) ?? 0), open: P.talkOpen(b.id) }, rooms: b.state === "checked_in" ? this.h.rooms(this.E.get(b.id)!).map((r) => (r.id ? { ...r, key: this.doors.get(`${b.id}|${r.id}`) ?? "ready" } : r)) : [], ...(this.h.keep(b.service) ? { deposit: { amount: this.h.keep(b.service), ready: true, now: this.keeps.get(b.id) ?? null } } : {}) })) };
    if (op === "talk" || op === "talk_read") { const b = this.mine(a["booking"]); if (op === "talk_read") { this.read.set(b.id, (P.talks.get(b.id)?.list ?? []).filter((x) => x.from === "desk").length); return { ok: true }; } const r = P.say(b.id, String(a["words"]), String(a["key"]), me, "en", "guest"); if (r.ok) setTimeout(() => { P.say(b.id, this.h.hello(), `h${String(a["key"])}`, this.h.by); void this.C.paid(b.id); }, 4000); return { ...r }; }
    if (op === "hold") { const k = String(a["key"]), had = this.once.get(k); if (had) return { ok: true, id: had }; const r = E.hold(svc, ask, { customer: me, source: a["source"] as "lynkbooking" }); if (r.id) this.once.set(k, r.id); return { ...r }; }
    if (op === "wait") return { ...E.wait(svc, ask, me) };
    if (op === "said") return { ok: true, said: P.reviews.filter((r) => r.words && E.get(r.booking)?.service === svc).map((r) => ({ key: r.booking, stars: r.stars, words: r.words, reply: r.reply, t: r.t, ...(this.came.get(r.booking)?.as ? { as: this.came.get(r.booking)!.as } : {}) })) };
    if (op === "said_bad") return { ok: true };
    if (op === "pass_buy") { const r = P.buyKind(String(a["kind"]), me); return { ...r, pay: this.h.code() }; }
    if (op === "gift_buy") { const code = this.h.code(), r = P.gift({ amount: a["amount"] as number, currency: E.services[0]!.currency, days: 365, code }); return { ...r, pay: this.h.code(), gift_code: code }; }
    const b = this.mine(a["booking"]); switch (op) {
      case "book": return { ...E.book(b.id), id: b.id }; case "cancel": return { ...E.cancel(b.id, "customer", me) }; case "change": return { ...E.change(b.id, ask, me) }; case "coming": return { ...E.coming(b.id, me) }; case "self_in": return { ...E.selfIn(b.id, me) }; case "dispute": return { ...E.dispute(b.id, me) };
      case "pay": return { ok: true, pay: this.h.code(), until: b.until ?? t + 900, parts: [] };
      case "share": { const n = Math.max(1, a["n"] as number), each = Math.floor(b.quote.total / n), l = Array.from({ length: n }, (_, i) => ({ who: String(i + 1), amount: i ? each : b.quote.total - each * (n - 1), paid: false })); this.parts.set(b.id, l); return { ok: true, pay: this.h.code(), until: t + 7200, parts: l }; }
      case "use_pass": return { ...P.usePass(b.id, String(a["pass"])) }; case "use_gift": { const gift = this.h.code(), r = P.useGift(b.id, String(a["code"]), gift); return { ...r, ...(r.rest ? { gift } : {}) }; }
      case "review": { const r = P.review(b.id, a["stars"] as number, String(a["words"] ?? "") || null, me); if (r.ok) { this.rated.add(b.id); if (a["as"] || a["parts"]) this.came.set(b.id, { as: String(a["as"] ?? ""), parts: (a["parts"] ?? {}) as Record<string, number> }); } return { ...r }; }
      case "open_room": { const u = String(a["unit"]), k = `${b.id}|${u}`; if (b.state !== "checked_in" || !b.units.includes(u)) return { ok: false, why: "state" }; this.doors.set(k, "asked"); setTimeout(() => this.doors.set(k, this.h.fails() ? "no" : "open"), 1200); return { ok: true }; }
      case "deposit_ask": { const code = this.h.code(); this.holds.set(code, b.id); this.keeps.set(b.id, { amount: this.h.keep(b.service), state: "asked", taken: 0 }); return { ok: true, hold: code, amount: this.h.keep(b.service) }; }
      default: return { ok: false, why: "none" };
    }
  }

  // ---- the payment partner's own answers: only they make anything paid or set aside
  async paid(booking: string, amount: number, reference: string): Promise<Bk | undefined> { if (!this.h.fails()) { const r = this.E.paid(booking, amount, reference); if (r.code) this.h.page.code(booking, r.code); } return this.C.paid(booking); }
  /** One friend's part; the booking is booked when everybody has paid. */
  async partPaid(booking: string, reference: string, own = false): Promise<boolean> { const l = this.parts.get(booking), p = own ? l?.[0] : l?.find((x, i) => !x.paid && (i > 0 || l.length === 1)); if (!l || !p || p.paid || this.h.fails()) return false; p.paid = true; if (l.every((x) => x.paid)) { const r = this.E.paid(booking, l.reduce((n, x) => n + x.amount, 0), reference); if (r.code) this.h.page.code(booking, r.code); } await this.C.paid(booking); return true; }
  async kept(code: string): Promise<void> { const b = this.holds.get(code), k = b && this.keeps.get(b); if (b && k) { this.keeps.set(b, { ...k, state: this.h.fails() ? "refused" : "held" }); await this.C.paid(b); } }
  /** Money back only when the partner says that it went. */
  async back(booking: string): Promise<void> { const b = this.E.get(booking); if (b?.owed_back && !this.h.fails()) { this.E.refunded(booking, b.owed_back, `back-${booking}-${b.back.length}`); const k = this.keeps.get(booking); if (k?.state === "held") this.keeps.set(booking, { ...k, state: "freed" }); await this.C.paid(booking); } }
}
/** Opened once the later part has arrived. */
export const pqOpen = (E: LiveBooking, h: PrHost): PracticeCloud => new PracticeCloud(E, h);
