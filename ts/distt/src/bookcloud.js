import { LiveBookingPlus } from "./bookplus.js";
const bdKey = () => [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join("");
export class BookCloud {
    call;
    h;
    book;
    /** Asked, and not yet answered: the page shows that it waits, and a second press does nothing. */ busy = false; /** The person's own passes with visits left, by business. */
    passes = new Map();
    rated = new Set(); /** Who paid their part of a booking that several people pay. */
    parts = new Map();
    at = new Map();
    keys = new Map();
    /** The business's own rules and last-minute offers, so the page and the cloud give the same price and the same free times. */ plus;
    constructor(call, h, book) {
        this.call = call;
        this.h = h;
        this.book = book;
        this.plus = new LiveBookingPlus(book, () => "");
    }
    draw() { this.h.after(); }
    of(id) { return id.slice(0, id.indexOf(".")); }
    own(m, id) { return id.startsWith(`${m}.`) ? id.slice(m.length + 1) : id; }
    /** An ask as the cloud knows it: its own ids, without the business in front. */
    bare(m, a) { return { ...a, ...(a.session ? { session: this.own(m, a.session) } : {}), ...(a.prefer ? { prefer: this.own(m, a.prefer) } : {}) }; }
    async ask(m, op, a = {}, quiet = false) {
        try {
            const r = await this.call(m, op, a);
            if (r.ok)
                return r;
            if (!quiet)
                this.h.refused(r.why ?? "");
            return null;
        }
        catch {
            if (!quiet)
                this.h.refused("offline");
            return null;
        }
    }
    /** What a business has and what is taken now, with the person's own bookings there. False when it could not be asked: what was shown before stays. */
    async open(m) {
        const [x, mine] = await Promise.all([this.ask(m, "look", {}, true), this.ask(m, "mine", {}, true)]);
        if (!x || !mine)
            return false;
        const L = x, p = (id) => `${m}.${id}`, own = mine["bookings"];
        this.passes.set(m, (mine["passes"] ?? []));
        const others = L.sessions.filter((s) => s.taken).map((s) => ({ id: p(`t-${s.id}`), service: p(s.service), units: [], session: p(s.id), seats: s.gone, from: s.from, to: s.to, guests: s.taken, customer: "", source: "own_link", quote: { lines: [], total: 0, currency: "", deposit: 0, late_fee: 0, no_show_fee: 0, rule: "flexible", free_until: null, start: s.from }, state: "confirmed", until: null, made: 0, digest: null, paid: [], back: [], owed_back: 0, cash: false, asked: null, coming: false, fee: 0, first: false, log: [], dispute: null, clash: null, ask: { guests: s.taken }, pass: null }));
        this.book.mirror(`${m}.`, {
            places: L.places.map((x) => ({ ...x, id: p(x.id) })), units: L.units.map((u) => ({ ...u, id: p(u.id), place: p(u.place) })), sessions: L.sessions.map((s) => ({ id: p(s.id), service: p(s.service), from: s.from, to: s.to, room: s.room, seats: s.seats, stopped: s.stopped })),
            services: L.services.map((s) => ({ ...s, id: p(s.id), place: p(s.place), needs: s.needs.map((n) => n.map(p)), joins: s.joins.map((n) => n.map(p)) })), busy: L.busy.map((b) => ({ ...b, unit: p(b.unit), why: "", outside: null })),
            bookings: [...others, ...own.map(({ shared, reviewed, ...b }) => { this.at.set(b.id, m); if (reviewed)
                    this.rated.add(b.id); if (shared?.length)
                    this.parts.set(b.id, shared);
                else
                    this.parts.delete(b.id); return { ...b, customer: this.h.me, digest: null, service: p(b.service), units: b.units.map(p), session: b.session ? p(b.session) : null, ask: { ...b.ask, ...(b.ask.session ? { session: p(b.ask.session) } : {}), ...(b.ask.prefer ? { prefer: p(b.ask.prefer) } : {}) } }; })],
        });
        for (const s of L.services) {
            const id = p(s.id), r = L.more?.rules[s.id], o = L.more?.last[s.id], f = L.more?.forms[s.id];
            if (r)
                this.plus.rules.set(id, r);
            else
                this.plus.rules.delete(id);
            if (o)
                this.plus.last.set(id, o);
            else
                this.plus.last.delete(id);
            if (f)
                this.plus.forms.set(id, f);
            else
                this.plus.forms.delete(id);
        }
        return true;
    }
    /** Everything on LynkBooking of one kind (or of every kind), as listings for ts/src/bookfind.ts, with what each business has and what is taken. Only businesses whose identity check is done
     *  are in the answer. Null when it could not be asked: what was found before stays. A business that does not answer is left out and never shown as free. */
    async shelf(svc = "") {
        const r = await this.ask("", "shelf", svc ? { svc } : {}, true);
        if (!r)
            return null;
        const rows = r["rows"], all = [...new Set(rows.map((x) => x.business))], there = new Set();
        for (let i = 0; i < all.length; i += 6)
            await Promise.all(all.slice(i, i + 6).map(async (m) => { if (await this.open(m))
                there.add(m); }));
        const twin = (x) => rows.some((y) => y !== x && y.business === x.business && y.svc === x.svc);
        return { more: !!r["more"], listings: rows.filter((x) => there.has(x.business)).map((x) => ({ id: x.listing.replace("/", "."), svc: x.svc, service: `${x.business}.${x.service}`, name: twin(x) ? `${x.name} · ${x.what}` : x.name, handle: x.handle, metres: null, stars: x.stars, source: "direct", checked: true, needs: x.needs })) };
    }
    /** What a page found, by kind ("" is every kind): there, being asked, or not reached. */ sought = new Map();
    more = false;
    asks = 0;
    /** Looks on LynkBooking and puts what it finds into the page's list. What was found before shows meanwhile; only the newest look changes the page. */
    async seek(svc, into) {
        if (this.sought.get(svc) === "asking")
            return;
        const had = this.sought.get(svc) === "here", n = ++this.asks;
        this.sought.set(svc, "asking");
        this.h.after();
        const r = await this.shelf(svc);
        if (r) {
            const rest = svc ? into.filter((l) => l.svc !== svc) : [];
            into.splice(0, into.length, ...rest, ...r.listings);
            if (n === this.asks)
                this.more = r.more;
        }
        this.sought.set(svc, r || had ? "here" : "lost");
        if (!r && had)
            this.h.refused("offline");
        this.h.after();
    }
    /** One step the cloud decides. The copy is asked anew after it, whether it said yes or no: somebody else may have been faster. */
    async step(m, op, a) {
        if (this.busy)
            return null;
        this.busy = true;
        this.h.after();
        const r = await this.ask(m, op, a);
        if (r?.["code"] && r["id"])
            this.h.code(r["id"], r["code"]);
        await this.open(m);
        this.busy = false;
        this.h.after();
        return r;
    }
    /** Held while the person pays. The same try sent again after a bad connection is one place, never two. */
    async hold(service, a, source = "lynkbooking") {
        const m = this.of(service), k = JSON.stringify([service, a]), key = this.keys.get(k) ?? (this.h.key ?? bdKey)();
        this.keys.set(k, key);
        const r = await this.step(m, "hold", { service: this.own(m, service), ask: this.bare(m, a), source, key });
        if (r)
            this.keys.delete(k);
        return r ? r["id"] : null;
    }
    /** A step on the person's own booking: book, cancel, change, coming, self_in, dispute, pass_on. */
    async own_step(op, booking, a = {}) { const m = this.at.get(booking); return m ? this.step(m, op, { ...a, ...(a["ask"] ? { ask: this.bare(m, a["ask"]) } : {}), booking }) : null; }
    /** How it is paid: the whole or the deposit by this person, or shared by n (1 is somebody else). The code of LynkCart's page, or null after it was said why not. */
    async pay(booking, how = {}) { const m = this.at.get(booking), r = m ? await this.step(m, how.share ? "share" : "pay", { booking, ...(how.share ? { n: how.share } : { deposit: !!how.deposit }) }) : null; return r ? { code: r["pay"], until: r["until"], parts: r["parts"] } : null; }
    passesFor(b) { const m = this.at.get(b.id); return m ? (this.passes.get(m) ?? []).filter((x) => x.services.includes(this.own(m, b.service)) && b.from < x.until) : []; }
    reviewed(booking) { return this.rated.has(booking); }
    /** A pass, a gift's code, or stars for a visit: use_pass, use_gift, review. What a gift has over comes back as a new code, given once. */
    async extra(op, booking, a) { const m = this.at.get(booking); return m ? this.step(m, op, { ...a, booking }) : null; }
    async wait(service, a) { const m = this.of(service); return !!(await this.step(m, "wait", { service: this.own(m, service), ask: this.bare(m, a) })); }
    /** After the payment partner's page: the cloud says whether it is booked. */
    async paid(booking) { const m = this.at.get(booking); if (m)
        await this.open(m); this.h.after(); return this.book.get(booking); }
}
