/** Trust and safety in LynkChat (CHAT, locked 25 December 2026; improvements 44, 45, 48, 49, 51 to 53, 57, 59, 62, 63, 66 to 69, 71 and
 *  74; rules in catalog/chat-world.v1.json trust). A warning is never an accusation and always gives its reason; facts (was a payment
 *  really confirmed?) weigh more than words. Offers go only to people who said yes, at a fair hour in their own place, within the weekly
 *  limit. A person sees, copies and deletes what a business knows about them. An outside tool's message arrives once, however often it
 *  is sent. Whether a sender is limited for good is decided by a person at LynkOmni, and someone else hears the appeal. No customer's
 *  words are kept here. Times are whole minutes since 1970 (UTC). */
import { CHAT_WORLD } from "./chatworld.generated.js";
import type { CwPlan, CwRes } from "./chatreach.js";
import { localTime } from "./chatdeal.js";
import { skeleton } from "./usernames.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const TRU = CHAT_WORLD.trust;
type TrList = "paid" | "out" | "rush" | "secret";
const trWords = TRU.scam.words as unknown as Record<string, Record<TrList, readonly string[]>>;
const trPlain = (s: string): string => ` ${s.normalize("NFKC").toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ")} `;

// ---- 49. the scam shield -----------------------------------------------------------------------------------------------------------
export type TrReason = keyof typeof TRU.scam.weights;
export interface TrMessage { text: string; lang: string; from: "customer" | "business"; name?: string; senderDays: number }
/** What LynkChat itself knows about the chat: whether the payment partner confirmed a payment, and the real shops' names. */
export interface TrFacts { confirmed: boolean | null; shops?: readonly string[]; knownHosts?: readonly string[] }
export interface TrVerdict { warn: boolean; reasons: TrReason[]; points: number }
export function scam(m: TrMessage, f: TrFacts): TrVerdict {
  const t = trPlain(m.text), w = [...new Set([m.lang, m.lang.split("-")[0]!, "en"])].map((l) => trWords[l]).filter(Boolean) as Record<TrList, readonly string[]>[], says = (k: TrList): boolean => w.some((x) => x[k].some((p) => t.includes(p)));
  const reasons: TrReason[] = [];
  if (m.from === "customer" && says("paid")) { reasons.push("claims_paid"); if (f.confirmed === false) reasons.push("no_payment"); }
  if (says("out")) reasons.push("pay_outside");
  if (says("secret")) reasons.push("asks_secret");
  if (says("rush")) reasons.push("rush");
  if (m.name) { const mine = skeleton(m.name.replace(/[\s._-]/g, "")); if ((f.shops ?? []).some((s) => s !== m.name && skeleton(s.replace(/[\s._-]/g, "")) === mine)) reasons.push("copied_name"); }
  if ([...t.matchAll(/https?:\/\/([^\s/?#]+)/g)].some((x) => { const h = x[1]!; return h !== "lynkomni.com" && !h.endsWith(".lynkomni.com") && !(f.knownHosts ?? []).includes(h); })) reasons.push("link_outside");
  if (m.senderDays < 7) reasons.push("new_sender");
  const points = reasons.reduce((s, r) => s + TRU.scam.weights[r], 0); return { warn: points >= TRU.scam.warn_at, reasons, points };
}

// ---- 52. new senders, 44 and 45. news and offers, 57. the fair hour -----------------------------------------------------------------
export interface TrSender { id: string; since: number; marks: string[]; reached: Map<number, Set<string>>; sent: number; bad: number; state: "ok" | "held" | "limited"; decidedBy: string | null; appeal: "none" | "open" | "kept" | "lifted" }
export interface TrYes { person: string; zone: string; child: boolean; news: Set<string>; offers: Set<string>; got: Map<string, number[]>; since: number }
/** The minute (UTC) an offer may reach someone: now, or the end of the quiet hours where they are. */
export function fairHour(at: number, zone: string): number {
  const quiet = (t: number): boolean => { const m = localTime(t, zone).minute; return m >= TRU.quiet_from || m < TRU.quiet_to; }; if (!quiet(at)) return at;
  const m = localTime(at, zone).minute; let t = at + (m < TRU.quiet_to ? TRU.quiet_to - m : 1440 - m + TRU.quiet_to); const l = localTime(t, zone).minute; t += TRU.quiet_to - l; return t;   // a clock change in the night is put right
}
const TR_PLAN = CHAT_WORLD.team.planned;
/** The minute (UTC) at which the clock of a place shows this day and hour (wall: whole minutes since 1970 on that clock). */
export function atPlace(wall: number, zone: string): number { let at = wall; for (let i = 0; i < 3; i++) { const l = localTime(at, zone); at = wall - (Date.parse(`${l.day}T00:00:00Z`) / 60_000 + l.minute - at); } return at; }
/** wall and now on the business's own clock. */
export const plannedWhy = (text: string, wall: number, now: number, waiting: number): string => (!text.trim() ? "empty" : [...text.trim()].length > TR_PLAN.chars ? "long" : waiting >= TR_PLAN.max ? "many" : wall <= now ? "past" : wall - now > TR_PLAN.days_max * 1440 ? "far" : "");
/** The places where the planned hour has come, and whether it has come everywhere on earth. */
export const placesDue = (wall: number, zones: Iterable<string>, now: number): [string[], boolean] => [[...new Set(zones)].filter((z) => atPlace(wall, z) <= now).sort(), now >= wall + TR_PLAN.zones_after];
export interface TrPlan { id: string; by: string; what: "news" | "offers"; text: string; wall: number; state: "waiting" | "going" | "sent" | "stopped"; sent: number; /** Where it went out already. */ done: string[] }
export class Senders {
  all = new Map<string, TrSender>(); people = new Map<string, TrYes>(); private written = new Map<string, Set<string>>();
  /** marks are fingerprints of the owner, the device and the payout place: never the things themselves. */
  add(id: string, marks: string[], at: number): TrSender { const s: TrSender = { id, since: at, marks: [...marks], reached: new Map(), sent: 0, bad: 0, state: "ok", decidedBy: null, appeal: "none" }; this.all.set(id, s); return s; }
  /** Accounts that share an owner, a device or a payout place, through any number of steps, count as one sender. */
  linked(id: string): string[] {
    const out = new Set([id]); for (let grew = true; grew;) { grew = false; const marks = new Set([...out].flatMap((x) => this.all.get(x)?.marks ?? [])); for (const s of this.all.values()) if (!out.has(s.id) && s.marks.some((m) => marks.has(m))) { out.add(s.id); grew = true; } } return [...out].sort();
  }
  person(p: { person: string; zone: string; child?: boolean }, at: number): TrYes { const x: TrYes = { person: p.person, zone: p.zone, child: !!p.child, news: new Set(), offers: new Set(), got: new Map(), since: at }; this.people.set(p.person, x); return x; }
  /** Someone wrote first: the business may answer them, which is never a yes to offers. */
  wrote(person: string, business: string): void { (this.written.get(business) ?? this.written.set(business, new Set()).get(business)!).add(person); }
  /** Following gives news in its own place; a yes to offers is a separate yes. Both are the person's own and end in one tap. */
  follow(person: string, business: string, what: "news" | "offers", yes: boolean): CwRes { const p = this.people.get(person); if (!p) return { ok: false, why: "person" }; if (yes && p.child) return { ok: false, why: "child" }; if (yes) p[what].add(business); else p[what].delete(business); return { ok: true }; }
  daily(id: string, at: number): number | null { const days = Math.floor((at - (this.all.get(id)?.since ?? at)) / 1440); let n: number | null = 0; for (const l of TRU.sender_levels) if (days >= l.after_days) n = l.new_people_a_day; return n; }
  /** May this business write first to this person? Only someone who wrote before or said yes; new people count against the day's limit of every linked account together. */
  mayStart(id: string, person: string, at: number): CwRes {
    const s = this.all.get(id); if (!s) return { ok: false, why: "sender" }; const group = this.linked(id); if (group.some((g) => this.all.get(g)!.state !== "ok")) return { ok: false, why: "held" };
    const p = this.people.get(person); if (!this.written.get(id)?.has(person) && !p?.offers.has(id) && !p?.news.has(id)) return { ok: false, why: "no_yes" };
    const day = Math.floor(at / 1440), max = this.daily(id, at), used = new Set(group.flatMap((g) => [...(this.all.get(g)!.reached.get(day) ?? [])])); if (!used.has(person) && max !== null && used.size >= max) return { ok: false, why: "limit" };
    (s.reached.get(day) ?? s.reached.set(day, new Set()).get(day)!).add(person); s.sent++; return { ok: true };
  }
  /** A list is loaded by the business, one of its other accounts or an outside tool: only people who already said yes here are kept. A list
   *  where nearly nobody did is held, with every linked account, until a person looks. */
  bringList(id: string, people: readonly string[]): { may: string[]; refused: number; held: boolean } {
    const group = this.linked(id), may = people.filter((x) => { const p = this.people.get(x); return !!p && !p.child && p.offers.has(id); }), refused = people.length - may.length, held = people.length >= 1000 && refused * 10 > people.length * 9;
    if (held) for (const g of group) { const s = this.all.get(g)!; if (s.state === "ok") s.state = "held"; } return { may: held ? [] : may, refused, held };
  }
  /** Reports and stops: too many hold the sender, and only a person decides what follows. */
  report(id: string): void { const s = this.all.get(id); if (!s) return; s.bad++; if (s.state === "ok" && s.bad >= TRU.bad_min && s.bad * 10000 > s.sent * TRU.bad_share_bp) s.state = "held"; }
  decide(id: string, staff: string, limit: boolean): CwRes { const s = this.all.get(id); if (!s || s.state !== "held") return { ok: false, why: "state" }; for (const g of this.linked(id)) { const x = this.all.get(g)!; if (x.state === "held") { x.state = limit ? "limited" : "ok"; x.decidedBy = staff; if (!limit) x.bad = 0; } } return { ok: true }; }
  askAgain(id: string): CwRes { const s = this.all.get(id); if (!s || s.state !== "limited" || s.appeal !== "none") return { ok: false, why: "state" }; s.appeal = "open"; return { ok: true }; }
  /** Someone else hears the appeal, never the person who decided. */
  hear(id: string, staff: string, lift: boolean): CwRes { const s = this.all.get(id); if (!s || s.appeal !== "open") return { ok: false, why: "state" }; if (staff === s.decidedBy) return { ok: false, why: "same_person" }; s.appeal = lift ? "lifted" : "kept"; if (lift) { s.state = "ok"; s.bad = 0; } return { ok: true }; }
  /** An offer to many: each person at most once, only with their yes, within their week's limit from every business of LynkOmni together, at a fair hour of their own. */
  offer(id: string, offerId: string, plan: CwPlan, at: number, places?: readonly string[]): { send: { person: string; at: number }[]; why: Record<string, number> } {
    const send: { person: string; at: number }[] = [], why: Record<string, number> = {}, no = (k: string): void => { why[k] = (why[k] ?? 0) + 1; }, max = CHAT_WORLD.plans[plan].offer_people, hours = new Map<string, number>();
    if (this.linked(id).some((g) => this.all.get(g)?.state !== "ok")) return { send, why: { held: 1 } };
    for (const p of this.people.values()) {
      if (places && !places.includes(p.zone)) continue; if (!p.offers.has(id)) { no("no_yes"); continue; } if (p.child) { no("child"); continue; } if (this.offered.has(`${offerId}|${p.person}`)) { no("once"); continue; }
      const when = hours.get(p.zone) ?? hours.set(p.zone, fairHour(at, p.zone)).get(p.zone)!, week = [...p.got.values()].flat().filter((t) => when - t < 7 * 1440).length; if (week >= TRU.offers_per_week) { no("weekly"); continue; } if (send.length >= max) { no("plan"); continue; }
      this.offered.add(`${offerId}|${p.person}`); (p.got.get(id) ?? p.got.set(id, []).get(id)!).push(when); send.push({ person: p.person, at: when });
    }
    return { send, why };
  }
  /** News goes to its own place, never as a message: only the people who follow see it, and nobody is counted by name. */
  posts: { id: string; by: string; text: string; at: number; /** Shown in a place from this hour of its own clock. */ wall?: number }[] = [];
  // ---- news and offers planned for a later time (team.planned)
  plans: TrPlan[] = [];
  /** wall and here on the business's own clock. */
  planLater(id: string, what: "news" | "offers", text: string, wall: number, here: number): CwRes {
    const why = this.all.get(id)?.state !== "ok" ? "held" : plannedWhy(text, wall, here, this.plans.filter((p) => p.by === id && (p.state === "waiting" || p.state === "going")).length); if (why) return { ok: false, why };
    const n = `pn-${this.plans.length + 1}`; this.plans.push({ id: n, by: id, what, text: text.trim(), wall, state: "waiting", sent: 0, done: [] }); return { ok: true, id: n };
  }
  stopPlan(id: string, plan: string): CwRes { const p = this.plans.find((x) => x.id === plan && x.by === id); if (!p || p.state === "sent" || p.state === "stopped") return { ok: false, why: "state" }; p.state = "stopped"; this.posts = this.posts.filter((x) => x.id !== p.id || p.done.length > 0); return { ok: true }; }
  /** From the clock: each planned one goes out in the places where its hour has come. A clock that runs twice sends once. */
  planTick(plan: CwPlan, now: number): { plan: string; send: { person: string; at: number }[] }[] {
    const out: { plan: string; send: { person: string; at: number }[] }[] = [];
    for (const p of this.plans) {
      if (p.state !== "waiting" && p.state !== "going") continue; const zones = [...this.people.values()].filter((x) => x[p.what].has(p.by)).map((x) => x.zone), [due, all] = placesDue(p.wall, zones, now), fresh = due.filter((z) => !p.done.includes(z));
      if (fresh.length && this.linked(p.by).every((g) => this.all.get(g)?.state === "ok")) {
        if (p.what === "offers") { const r = this.offer(p.by, p.id, plan, now, fresh); p.sent += r.send.length; if (r.send.length) out.push({ plan: p.id, send: r.send }); }
        else { if (!this.posts.some((x) => x.id === p.id)) this.posts.push({ id: p.id, by: p.by, text: p.text, at: now, wall: p.wall }); p.sent += [...this.people.values()].filter((x) => x.news.has(p.by) && fresh.includes(x.zone)).length; }
        p.done.push(...fresh); p.state = "going";
      }
      if (all) p.state = "sent";
    }
    return out;
  }
  post(id: string, text: string, at: number): CwRes & { readers?: number } { if (!text.trim()) return { ok: false, why: "empty" }; if (this.all.get(id)?.state !== "ok") return { ok: false, why: "held" }; const n = `nw-${this.posts.length + 1}`; this.posts.push({ id: n, by: id, text: text.trim(), at }); return { ok: true, id: n, readers: [...this.people.values()].filter((p) => p.news.has(id)).length }; }
  /** What a person sees in the news place: only of the businesses they follow, newest first. */
  newsFor(person: string, now = Infinity): { by: string; text: string; at: number }[] { const p = this.people.get(person); return p ? this.posts.filter((x) => p.news.has(x.by) && (x.wall === undefined || now === Infinity || atPlace(x.wall, p.zone) <= now)).map((x) => ({ by: x.by, text: x.text, at: x.at })).reverse() : []; }
  private offered = new Set<string>();
  /** Counted in real sales: paid orders the payment partner confirmed, within a week of the offer, each order once. */
  results(sent: readonly { person: string; at: number; version?: string }[], sales: readonly { order: string; person: string; paidAt: number | null; amount: number }[]): Record<string, { sent: number; buyers: number; amount: number }> {
    const o: Record<string, { sent: number; buyers: number; amount: number }> = {}, by = new Map(sent.map((s) => [s.person, s])), orders = new Set<string>(), buyers = new Set<string>();
    for (const s of sent) (o[s.version ?? "one"] ??= { sent: 0, buyers: 0, amount: 0 }).sent++;
    for (const x of sales) { const s = by.get(x.person); if (!s || x.paidAt === null || x.paidAt < s.at || x.paidAt - s.at > 7 * 1440 || orders.has(x.order)) continue; orders.add(x.order); const r = o[s.version ?? "one"]!; r.amount += x.amount; if (!buyers.has(x.person)) { buyers.add(x.person); r.buyers++; } } return o;
  }
}

// ---- 51. what a business knows about me ---------------------------------------------------------------------------------------------
export type TrKeep = (typeof TRU.keep_reasons)[number];
/** Every place that keeps something about a person joins with what it has and its own way to delete it. */
export interface TrPlace { name: string; list(person: string): { id: string; business: string; kind: string; at: number; keep: TrKeep | null }[]; remove(person: string, ids: readonly string[]): number }
export class MyData {
  places: TrPlace[] = []; waiting = new Map<string, Set<string>>();
  know(person: string, business?: string): { place: string; id: string; business: string; kind: string; at: number; keep: TrKeep | null }[] { return this.places.flatMap((p) => p.list(person).filter((x) => !business || x.business === business).map((x) => ({ place: p.name, ...x }))); }
  /** Deletes in every place; what the law, an open order or a disagreement still needs stays with its reason and goes when the reason ends. */
  forget(person: string, business?: string): { removed: number; kept: { place: string; id: string; business: string; why: TrKeep }[]; left: number } {
    let removed = 0; const kept: { place: string; id: string; business: string; why: TrKeep }[] = [];
    for (const p of this.places) { const all = p.list(person).filter((x) => !business || x.business === business); removed += p.remove(person, all.filter((x) => !x.keep).map((x) => x.id)); for (const x of p.list(person)) if (x.keep && (!business || x.business === business)) kept.push({ place: p.name, id: x.id, business: x.business, why: x.keep }); }
    if (kept.length) this.waiting.set(person, new Set(kept.map((k) => `${k.place}|${k.id}`))); else this.waiting.delete(person);
    return { removed, kept, left: this.know(person, business).length - kept.length };
  }
  /** Looks again: an order that has closed since lets its words go, without the person asking twice. Only what they asked for. */
  later(): number { let n = 0; for (const [person, ids] of [...this.waiting]) { for (const p of this.places) { const go = p.list(person).filter((x) => !x.keep && ids.has(`${p.name}|${x.id}`)).map((x) => x.id); n += p.remove(person, go); for (const g of go) ids.delete(`${p.name}|${g}`); } if (!ids.size) this.waiting.delete(person); } return n; }
}

// ---- 48. outside tools, 62. another assistant ---------------------------------------------------------------------------------------
const trHmac = (secret: string, text: string): string => {
  let k = shaUtf8(secret); if (k.length > 64) k = sha256(k); const pad = (x: number): Uint8Array => Uint8Array.from({ length: 64 }, (_, i) => (k[i] ?? 0) ^ x), join = (a: Uint8Array, b: Uint8Array): Uint8Array => { const o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
  return shaHex(sha256(join(pad(0x5c), sha256(join(pad(0x36), shaUtf8(text))))));
};
export const outsideSign = (secret: string, id: string, at: number, body: string): string => trHmac(secret, `${at}.${id}.${body}`);
/** The door for a business's own tools. Its signature proves who sends; its own number for a message makes a thousand deliveries one; each business has its own pace, so a faulty tool slows nobody else. */
export class OutsideDoor {
  private keys = new Map<string, string>(); private seen = new Map<string, Map<string, { print: string; id: string }>>(); private pace = new Map<string, { from: number; n: number }>(); private n = 0;
  constructor(private deliver: (business: string, to: string, text: string, at: number) => string | null) {}
  key(business: string, secret: string): void { this.keys.set(business, secret); }
  take(business: string, m: { id: string; to: string; text: string; at: number; sign: string }, now: number): CwRes & { again?: boolean; wait?: number } {
    const secret = this.keys.get(business); if (!secret) return { ok: false, why: "signature" }; const body = JSON.stringify([m.to, m.text]), want = outsideSign(secret, m.id, m.at, body);
    let diff = want.length ^ m.sign.length; for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ (m.sign.charCodeAt(i) || 0);   // the same time for every wrong signature
    if (diff) return { ok: false, why: "signature" }; if (Math.abs(now - m.at) > TRU.signature_minutes) return { ok: false, why: "old" };
    const seen = this.seen.get(business) ?? this.seen.set(business, new Map()).get(business)!, print = shaHex(sha256(shaUtf8(body))), had = seen.get(m.id);
    if (had) return had.print === print ? { ok: true, id: had.id, again: true } : { ok: false, why: "other_words" };
    const p = this.pace.get(business); if (!p || now > p.from) this.pace.set(business, { from: now, n: 0 }); const q = this.pace.get(business)!; if (q.n >= TRU.outside_per_minute) return { ok: false, why: "slow_down", wait: 1 };
    const id = this.deliver(business, m.to, m.text, now); if (!id) return { ok: false, why: "person" }; q.n++; this.n++; seen.set(m.id, { print, id }); return { ok: true, id };
  }
}
/** Another company's assistant writes for a real person: always marked, within a day's limit, and it never agrees, pays, signs or gives a contact. */
export class Helpers {
  private all = new Map<string, { person: string; name: string; on: boolean; day: number; n: number }>();
  allow(id: string, person: string, name: string, child = false): CwRes { if (child) return { ok: false, why: "child" }; if (!name.trim()) return { ok: false, why: "empty" }; this.all.set(id, { person, name: name.trim(), on: true, day: 0, n: 0 }); return { ok: true, id }; }
  stop(id: string, person: string): CwRes { const h = this.all.get(id); if (!h || h.person !== person) return { ok: false, why: "missing" }; h.on = false; return { ok: true }; }
  /** What a helper does in a chat: writing goes in with its mark; anything binding waits for the person's own yes. */
  may(id: string, act: "write" | (typeof TRU.helper_never)[number], at: number): CwRes & { mark?: string; asks?: string } {
    const h = this.all.get(id); if (!h || !h.on) return { ok: false, why: "missing" }; if ((TRU.helper_never as readonly string[]).includes(act)) return { ok: false, why: "person_only", asks: h.person };
    const d = Math.floor(at / 1440); if (h.day !== d) { h.day = d; h.n = 0; } if (h.n >= TRU.helper_a_day) return { ok: false, why: "limit" }; h.n++; return { ok: true, mark: h.name };
  }
}

// ---- 53, 59, 63, 66 to 69, 71 and 74 ------------------------------------------------------------------------------------------------
export const childMay = (what: string): boolean => !(TRU.children_never as readonly string[]).includes(what);
export type TrStrict = keyof typeof TRU.strict;
/** The stricter chats of clinics, banks, schools and betting shops: who may read and what may never be written. The time chats are kept is the country's law, unknown until its lawyer confirms it. */
export function strict(kind: TrStrict, who: string, what?: string): CwRes { const r = TRU.strict[kind]; if (!(r.readers as readonly string[]).includes(who)) return { ok: false, why: "reader" }; return what && (r.never as readonly string[]).includes(what) ? { ok: false, why: "never_here" } : { ok: true }; }
export interface TrMsg { id: string; by: string; kind: "text" | "photo" | "file" | "price" | "agreement" | "payment"; text: string; at: number; removed?: boolean }
/** Taken back for a short time, by its writer only: "message removed" stays in its place for both. */
export function trTakeBack(m: TrMsg, who: string, at: number): CwRes { if (m.by !== who) return { ok: false, why: "not_yours" }; if ((TRU.never_taken_back as readonly string[]).includes(m.kind)) return { ok: false, why: "stays" }; if (m.removed) return { ok: true }; if (at - m.at > TRU.take_back_minutes) return { ok: false, why: "too_late" }; m.removed = true; m.text = ""; return { ok: true }; }
/** A picture from someone the person has never answered stays covered until they choose to see it. */
export const picture = (o: { answeredBefore: boolean; flagged: boolean; opened: boolean }): "shown" | "covered" => (o.opened || (o.answeredBefore && !o.flagged) ? "shown" : "covered");
/** Where I am, for a set time and one of three reasons; it ends by itself and can be stopped at once. The place itself is never kept here. */
export function place(reason: string, minutes: number, at: number): CwRes & { ends?: number } { if (!(TRU.place_reasons as readonly string[]).includes(reason)) return { ok: false, why: "reason" }; return (TRU.place_minutes as readonly number[]).includes(minutes) ? { ok: true, ends: at + minutes } : { ok: false, why: "time" }; }
/** Old photos and videos that can go; orders, bills and agreements always stay. */
export function tidy<M extends { id: string; kind: string; at: number; kb: number; kept?: boolean }>(msgs: readonly M[], before: number): { ids: string[]; kb: number } { const go = msgs.filter((m) => ["photo", "video"].includes(m.kind) && m.at < before && !m.kept); return { ids: go.map((m) => m.id), kb: go.reduce((s, m) => s + m.kb, 0) }; }

/** Who is signed in on which device, for people and staff. */
export class Devices {
  on = new Map<string, { who: string; device: string; at: number }>(); drafts = new Map<string, { conv: string; step: string; at: number; device: string }>(); staff = new Map<string, { business: string; name: string; ended: number | null }>(); private lost = new Set<string>();
  signIn(who: string, device: string, at: number): CwRes { if (this.lost.has(device)) return { ok: false, why: "lost" }; this.on.set(device, { who, device, at }); return { ok: true }; }
  may(device: string): boolean { return this.on.has(device) && !this.lost.has(device); }
  /** The step of a sale is kept with the chat, not with the phone, so another device goes on from it. */
  step(device: string, conv: string, step: string, at: number): CwRes { if (!this.may(device)) return { ok: false, why: "lost" }; this.drafts.set(conv, { conv, step, at, device }); return { ok: true }; }
  goOn(device: string, conv: string): string | null { const d = this.drafts.get(conv); return this.may(device) && d && this.on.get(device)!.who === (this.owner.get(conv) ?? "") ? d.step : null; }
  owner = new Map<string, string>();
  /** A phone is lost: from any other device of the same person, everything on it closes in one step, whatever it still has open. */
  lostPhone(from: string, lost: string): CwRes { const a = this.on.get(from), b = this.on.get(lost); if (!a || !b || a.who !== b.who || from === lost) return { ok: false, why: "device" }; this.on.delete(lost); this.lost.add(lost); return { ok: true }; }
  hire(id: string, business: string, name: string): void { this.staff.set(id, { business, name, ended: null }); }
  /** "Is this person really from the shop?" One plain yes or no; nothing else about the staff member. */
  isStaff(id: string, business: string): boolean { const s = this.staff.get(id); return !!s && s.business === business && s.ended === null; }
}
/** A business closes for good: every customer with an open chat is told once, in their language, and each open order and payment goes to a named place. Nothing closes while one has nowhere to go. */
export function closeBusiness(chats: readonly { id: string; person: string; lang: string; open: boolean; order?: string | null; money?: number }[], goes: Record<string, string>): { ok: boolean; told: { person: string; lang: string; chats: string[] }[]; moved: { order: string; to: string }[]; stuck: string[] } {
  const open = chats.filter((c) => c.open), stuck = open.filter((c) => (c.order || (c.money ?? 0) > 0) && !goes[c.order ?? c.id]).map((c) => c.id); if (stuck.length) return { ok: false, told: [], moved: [], stuck };
  const told = new Map<string, { person: string; lang: string; chats: string[] }>(); for (const c of open) (told.get(c.person) ?? told.set(c.person, { person: c.person, lang: c.lang, chats: [] }).get(c.person)!).chats.push(c.id);
  return { ok: true, told: [...told.values()], moved: open.filter((c) => c.order || (c.money ?? 0) > 0).map((c) => ({ order: c.order ?? c.id, to: goes[c.order ?? c.id]! })), stuck: [] };
}
