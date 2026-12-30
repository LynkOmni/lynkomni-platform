/** From chat to sale (CHAT 40; catalog/chat-world.v1.json): what a customer asks for in a chat becomes a lead, a quote and an order, with
 *  nothing typed twice. The records belong to the service that keeps them: LynkCRM and LynkInv come only through a door handed in
 *  (ts/src/chatdoors.ts cdRoad); without them LynkChat uses its own agreed cards (saOwn). Each step happens once however often it is
 *  pressed; the customer's yes counts only for the quote they were shown; a sale is never a yes to offers. Money is whole minor units,
 *  a quantity a whole number, times are whole minutes since 1970 (UTC). */
import type { Agreements } from "./chatdeal.js";
import type { CwRes } from "./chatreach.js";
import type { LiveInbox } from "./inboxlive.js";

export interface SaItem { sku: string; what: string; quantity: number; price: number }
/** Everything the business already knows from the chat; it is written once, here. */
export interface SaAsk { name: string; email: string; phone: string; lang: string; country: string; currency: string; items: SaItem[] }
/** One quote as its owner keeps it: ready once it may be shown, and its fingerprint, which changes with any word or price in it. */
export interface SaQuote { total: number; print: string; state: "in_review" | "ready" | "accepted" | "refused" | "ended" }
export interface SaRoad {
  lead(a: SaAsk, by: string, at: number): CwRes; quote(lead: string, a: SaAsk, by: string, at: number): CwRes;
  see(quote: string, at: number): SaQuote | null; yes(quote: string, print: string, at: number): CwRes; refuse(quote: string, at: number): CwRes; order(quote: string, by: string, at: number): CwRes;
}
export interface ChatSaleRow { conv: string; ask: SaAsk; by: string; at: number; lead: string; quote: string; order: string; ended: boolean }

export class ChatSale {
  all: ChatSaleRow[] = [];
  constructor(private I: LiveInbox, private road: SaRoad) {}
  /** The sale still under way in a chat; a finished one leaves room for the next. */
  of(conv: string): ChatSaleRow | undefined { return this.all.find((s) => s.conv === conv && !s.ended && !s.order); }
  /** Starts from the chat: who it is, how to reach them and what they asked for. */
  start(conv: string, ask: SaAsk, by: string, at: number): CwRes {
    const c = this.I.conv(conv); if (!c || c.state === "closed") return { ok: false, why: "conversation" };
    if (!ask.name.trim()) return { ok: false, why: "name" }; if (!ask.email.trim() && !ask.phone.trim()) return { ok: false, why: "reach" };
    if (!ask.items.length || ask.items.some((i) => !i.what.trim() || !Number.isSafeInteger(i.quantity) || i.quantity <= 0 || !Number.isSafeInteger(i.price) || i.price < 0)) return { ok: false, why: "terms" };
    if (this.of(conv)) return { ok: true, id: this.of(conv)!.lead };
    const r = this.road.lead(ask, by, at); if (!r.ok) return r;
    this.all.push({ conv, ask: { ...ask, lang: ask.lang || c.lang, items: ask.items.map((i) => ({ ...i })) }, by, at, lead: r.id!, quote: "", order: "", ended: false }); return { ok: true, id: r.id! };
  }
  quote(conv: string, by: string, at: number): CwRes {
    const s = this.of(conv); if (!s) return { ok: false, why: "missing" }; if (s.quote) return { ok: true, id: s.quote };
    const r = this.road.quote(s.lead, s.ask, by, at); if (r.ok) s.quote = r.id!; return r;
  }
  /** One sale's quote as it is now, for the business. */
  look(s: ChatSaleRow, at: number): SaQuote | null { return s.quote ? this.road.see(s.quote, at) : null; }
  /** What the customer sees in the chat: nothing until the quote may be shown. */
  shown(conv: string, at: number): (SaQuote & { quote: string; items: SaItem[]; currency: string }) | null {
    const s = this.of(conv), q = s?.quote ? this.road.see(s.quote, at) : null; return s && q && q.state !== "in_review" ? { ...q, quote: s.quote, items: s.ask.items.map((i) => ({ ...i })), currency: s.ask.currency } : null;
  }
  /** The customer's own yes, to the very quote on their screen; then the order is made, once. */
  yes(conv: string, print: string, at: number): CwRes {
    const s = this.of(conv), q = this.shown(conv, at); if (!s) { const done = [...this.all].reverse().find((x) => x.conv === conv && x.order); return done ? { ok: true, id: done.order } : { ok: false, why: "missing" }; }
    if (!q) return { ok: false, why: "wait" }; if (q.print !== print) return { ok: false, why: "changed" };
    if (q.state !== "accepted") { const y = this.road.yes(s.quote, print, at); if (!y.ok) return y; }
    const r = this.road.order(s.quote, s.by, at); if (r.ok) s.order = r.id!; return r;
  }
  refuse(conv: string, at: number): CwRes { const s = this.of(conv); if (!s) return { ok: false, why: "missing" }; if (s.quote) { const r = this.road.refuse(s.quote, at); if (!r.ok) return r; } s.ended = true; return { ok: true }; }
}

/** LynkChat on its own: the quote is an agreed card of the chat (ts/src/chatdeal.ts), open for days, and the order is that card once both said yes. */
export function saOwn(A: Agreements, business: string, end: (at: number) => { day: string; zone: string }): SaRoad {
  const asks: SaAsk[] = [], who = (a: SaAsk): string => (a.email || a.phone).trim().toLowerCase(), now = (q: string, at: number): SaQuote | null => {
    const a = A.all.get(q), v = a?.versions.at(-1); if (!a || !v) return null; if (a.state === "open" && at >= a.ends) a.state = "ended";
    return { total: v.terms.price, print: `${q}.${a.versions.length}`, state: a.state === "agreed" ? "accepted" : a.state === "refused" ? "refused" : a.state === "ended" ? "ended" : "ready" };
  };
  return {
    lead: (a) => { asks.push(a); return { ok: true, id: `as-${asks.length}` }; },
    quote: (_lead, a, _by, at) => A.propose(business, who(a), { what: a.items.map((i) => `${i.quantity} × ${i.what}`).join(", "), price: a.items.reduce((n, i) => n + i.price * i.quantity, 0), currency: a.currency, quantity: 1, date: null, notes: "" }, end(at), at),
    see: now, yes: (q, print, at) => { const a = A.all.get(q); return a ? A.sayYes(q, a.sides.find((s) => s !== business)!, Number(print.split(".").at(-1)), at) : { ok: false, why: "missing" }; },
    refuse: (q, at) => { const a = A.all.get(q); return a ? A.refuse(q, a.sides.find((s) => s !== business)!, at) : { ok: false, why: "missing" }; },
    order: (q, _by, at) => (now(q, at)?.state === "accepted" ? { ok: true, id: q } : { ok: false, why: "missing" }),
  };
}
