export class ChatSale {
    I;
    road;
    all = [];
    constructor(I, road) {
        this.I = I;
        this.road = road;
    }
    /** The sale still under way in a chat; a finished one leaves room for the next. */
    of(conv) { return this.all.find((s) => s.conv === conv && !s.ended && !s.order); }
    /** Starts from the chat: who it is, how to reach them and what they asked for. */
    start(conv, ask, by, at) {
        const c = this.I.conv(conv);
        if (!c || c.state === "closed")
            return { ok: false, why: "conversation" };
        if (!ask.name.trim())
            return { ok: false, why: "name" };
        if (!ask.email.trim() && !ask.phone.trim())
            return { ok: false, why: "reach" };
        if (!ask.items.length || ask.items.some((i) => !i.what.trim() || !Number.isSafeInteger(i.quantity) || i.quantity <= 0 || !Number.isSafeInteger(i.price) || i.price < 0))
            return { ok: false, why: "terms" };
        if (this.of(conv))
            return { ok: true, id: this.of(conv).lead };
        const r = this.road.lead(ask, by, at);
        if (!r.ok)
            return r;
        this.all.push({ conv, ask: { ...ask, lang: ask.lang || c.lang, items: ask.items.map((i) => ({ ...i })) }, by, at, lead: r.id, quote: "", order: "", ended: false });
        return { ok: true, id: r.id };
    }
    quote(conv, by, at) {
        const s = this.of(conv);
        if (!s)
            return { ok: false, why: "missing" };
        if (s.quote)
            return { ok: true, id: s.quote };
        const r = this.road.quote(s.lead, s.ask, by, at);
        if (r.ok)
            s.quote = r.id;
        return r;
    }
    /** One sale's quote as it is now, for the business. */
    look(s, at) { return s.quote ? this.road.see(s.quote, at) : null; }
    /** What the customer sees in the chat: nothing until the quote may be shown. */
    shown(conv, at) {
        const s = this.of(conv), q = s?.quote ? this.road.see(s.quote, at) : null;
        return s && q && q.state !== "in_review" ? { ...q, quote: s.quote, items: s.ask.items.map((i) => ({ ...i })), currency: s.ask.currency } : null;
    }
    /** The customer's own yes, to the very quote on their screen; then the order is made, once. */
    yes(conv, print, at) {
        const s = this.of(conv), q = this.shown(conv, at);
        if (!s) {
            const done = [...this.all].reverse().find((x) => x.conv === conv && x.order);
            return done ? { ok: true, id: done.order } : { ok: false, why: "missing" };
        }
        if (!q)
            return { ok: false, why: "wait" };
        if (q.print !== print)
            return { ok: false, why: "changed" };
        if (q.state !== "accepted") {
            const y = this.road.yes(s.quote, print, at);
            if (!y.ok)
                return y;
        }
        const r = this.road.order(s.quote, s.by, at);
        if (r.ok)
            s.order = r.id;
        return r;
    }
    refuse(conv, at) { const s = this.of(conv); if (!s)
        return { ok: false, why: "missing" }; if (s.quote) {
        const r = this.road.refuse(s.quote, at);
        if (!r.ok)
            return r;
    } s.ended = true; return { ok: true }; }
}
/** LynkChat on its own: the quote is an agreed card of the chat (ts/src/chatdeal.ts), open for days, and the order is that card once both said yes. */
export function saOwn(A, business, end) {
    const asks = [], who = (a) => (a.email || a.phone).trim().toLowerCase(), now = (q, at) => {
        const a = A.all.get(q), v = a?.versions.at(-1);
        if (!a || !v)
            return null;
        if (a.state === "open" && at >= a.ends)
            a.state = "ended";
        return { total: v.terms.price, print: `${q}.${a.versions.length}`, state: a.state === "agreed" ? "accepted" : a.state === "refused" ? "refused" : a.state === "ended" ? "ended" : "ready" };
    };
    return {
        lead: (a) => { asks.push(a); return { ok: true, id: `as-${asks.length}` }; },
        quote: (_lead, a, _by, at) => A.propose(business, who(a), { what: a.items.map((i) => `${i.quantity} × ${i.what}`).join(", "), price: a.items.reduce((n, i) => n + i.price * i.quantity, 0), currency: a.currency, quantity: 1, date: null, notes: "" }, end(at), at),
        see: now, yes: (q, print, at) => { const a = A.all.get(q); return a ? A.sayYes(q, a.sides.find((s) => s !== business), Number(print.split(".").at(-1)), at) : { ok: false, why: "missing" }; },
        refuse: (q, at) => { const a = A.all.get(q); return a ? A.refuse(q, a.sides.find((s) => s !== business), at) : { ok: false, why: "missing" }; },
        order: (q, _by, at) => (now(q, at)?.state === "accepted" ? { ok: true, id: q } : { ok: false, why: "missing" }),
    };
}
